// middleware/xmlBodyParser.js
//
// Turns the raw XML request body (a string, populated by the
// express.text({ type: 'application/xml' }) middleware in app.js) into a
// plain JS object and attaches it to req.parsedXml.
//
// This is the ONLY module that parses inbound XML. Keeping XML parsing
// behind this single chokepoint means the parser configuration lives in
// exactly one place (config/xmlConfig.js) and every route benefits from it
// automatically — there's no code path where XML could be parsed with
// different, possibly weaker, settings.
//
// SECURITY: see config/xmlConfig.js for the full, tested rationale behind
// why fast-xml-parser is safe against XXE/external entities, and why
// processEntities is explicitly disabled. This file additionally rejects
// any DOCTYPE declaration BEFORE the string ever reaches the parser — a
// deliberate defense-in-depth layer on top of the parser's own protections
// (see config/xmlConfig.js for why both layers exist).

const { XMLParser } = require('fast-xml-parser');
const { parserOptions, DOCTYPE_PATTERN } = require('../config/xmlConfig');
const { XmlSecurityError } = require('../utils/errors');

const parser = new XMLParser(parserOptions);

function xmlBodyParser(req, res, next) {
  // If there's no body, or it's not a string (e.g. wrong Content-Type so
  // express.text() didn't populate req.body), just move on with
  // req.parsedXml left empty rather than throwing here — request handling
  // (missing/invalid data) is a concern for validation/controller logic,
  // not for the parsing middleware itself.
  if (typeof req.body !== 'string' || req.body.length === 0) {
    req.parsedXml = null;
    return next();
  }

  // DEFENSE-IN-DEPTH: reject any DOCTYPE declaration outright, before the
  // body is handed to the parser at all. This app's schema never
  // legitimately needs a DOCTYPE, so there is no reason to let one reach
  // the parser — even though the parser itself independently rejects
  // external/parameter entities (verified in config/xmlConfig.js), this
  // check means that protection does not rest on parser-internal behavior
  // alone.
  if (DOCTYPE_PATTERN.test(req.body)) {
    return next(
      new XmlSecurityError('DOCTYPE declarations are not permitted')
    );
  }

  try {
    req.parsedXml = parser.parse(req.body);
  } catch (err) {
    // Malformed XML, or XML the parser itself rejects (e.g. an external
    // entity that slipped past an unexpected DOCTYPE_PATTERN edge case),
    // should not crash the app or leak parser internals to the client.
    // Forward to the centralized error handler, which logs the real error
    // server-side only and returns a generic response.
    return next(err);
  }

  next();
}

module.exports = xmlBodyParser;
