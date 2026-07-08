// utils/xmlBuilder.js
//
// Responsible for building all outbound XML (success and error payloads).
// This is the single chokepoint for XML generation on the way out: using
// fast-xml-parser's XMLBuilder (rather than hand-written template strings)
// means text content is escaped automatically — verified directly: a
// message value containing <, >, &, and " characters is emitted as
// &lt;, &gt;, &amp;, and &quot; rather than being interpolated raw — so a
// message string can never corrupt the XML structure of our own response.
//
// SECURITY NOTE: builderOptions (config/xmlConfig.js) is only used to
// construct our own fixed response shapes from trusted, application-
// generated data (never from untrusted input), so it carries no DTD/XXE
// risk of its own. The parsing-side hardening (DOCTYPE rejection,
// processEntities: false, etc.) lives in xmlConfig.js/xmlBodyParser.js and
// applies only to inbound, untrusted XML.

const { XMLBuilder } = require('fast-xml-parser');
const { builderOptions } = require('../config/xmlConfig');

const builder = new XMLBuilder(builderOptions);

function buildPingResponse(reachable, message) {
  const xmlObject = {
    PingResponse: {
      reachable,
      message,
    },
  };

  return builder.build(xmlObject);
}

// Used exclusively by errorHandler.js. Routing error responses through this
// same builder (rather than a separate hand-written string) guarantees
// error messages get the same automatic escaping as success responses, and
// keeps XML generation for the ENTIRE app behind this one module.
function buildErrorResponse(message) {
  const xmlObject = {
    ErrorResponse: {
      message,
    },
  };

  return builder.build(xmlObject);
}

module.exports = {
  buildPingResponse,
  buildErrorResponse,
};
