// middleware/validateHost.js
//
// Sits between xmlBodyParser and the controller in the route chain
// (see routes/pingRoutes.js). This is the ENFORCEMENT POINT for
// hostValidator.js's rule: no request reaches the controller — and
// therefore no value ever reaches pingService/child_process — without
// first passing strict allow-list validation. Putting this check in
// middleware (rather than inline in the controller) makes the "validate
// before execute" ordering visible directly in the route definition and
// impossible to accidentally skip for this route.

const { isValidHost } = require('../validators/hostValidator');
const { ValidationError } = require('../utils/errors');

function validateHost(req, res, next) {
  const host =
    req.parsedXml && req.parsedXml.PingRequest && req.parsedXml.PingRequest.host;

  if (!isValidHost(host)) {
    // A ValidationError's message is authored by us and contains no
    // internals, so errorHandler.js is able to safely return it to the
    // client as-is (unlike arbitrary caught exceptions).
    return next(new ValidationError('Invalid host format'));
  }

  // Store the validated value separately from req.parsedXml so downstream
  // code (the controller) has a single, unambiguous, already-checked
  // value to use — it never needs to re-reach into the raw parsed XML
  // structure or re-validate.
  req.validatedHost = host;
  next();
}

module.exports = validateHost;
