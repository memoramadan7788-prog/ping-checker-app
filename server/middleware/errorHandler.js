// middleware/errorHandler.js
//
// Centralized Express error-handling middleware (note the 4-arg signature,
// which is what tells Express this is an error handler rather than
// regular middleware).
//
// This is the ONLY place in the app allowed to write an error response to
// the client. Funneling every error here — instead of letting individual
// controllers/services send their own error responses — guarantees we
// never accidentally leak a stack trace, file path, or internal error
// message from some other spot in the codebase.
//
// INFORMATION DISCLOSURE PREVENTION:
// The response sent to the CLIENT and the detail logged on the SERVER are
// deliberately different. The client only ever receives one of two things:
//   1. A ValidationError's message — safe, because WE authored that exact
//      string ourselves in validateHost.js/hostValidator.js; it never
//      contains stack traces, paths, or OS/library internals.
//   2. A fixed, generic string ("An error occurred") for every other error
//      type — parser failures, child_process internals, unexpected
//      exceptions — since those error objects/messages are NOT under our
//      control and could easily contain filesystem paths, OS details, or
//      Node/library version information that would help an attacker
//      fingerprint the server.
// The FULL error (message + stack) is always logged server-side via
// console.error, so nothing is lost for debugging — it's simply never
// forwarded to the client.

const { ValidationError } = require('../utils/errors');
const { buildErrorResponse } = require('../utils/xmlBuilder');

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  // Full detail (name, message, stack) is logged server-side only. This is
  // the ONLY place in the whole request lifecycle where this level of
  // detail should ever be written down, and it never leaves the server.
  console.error(
    `[${new Date().toISOString()}] ${err.name || 'Error'}: ${err.message}\n${err.stack}`
  );

  // Per Express's documented error-handling contract: if a response has
  // already started being sent (rare, but possible with streaming
  // responses), we must delegate to Express's default handler instead of
  // calling res.status()/res.send() again, which would throw a second,
  // unrelated error.
  if (res.headersSent) {
    return next(err);
  }

  const isValidationError = err instanceof ValidationError;
  const statusCode = isValidationError ? err.statusCode : 500;

  // Only a ValidationError's own message is safe to echo back — see the
  // comment block above for why every other error type is collapsed into
  // a single generic message instead of being forwarded.
  const clientMessage = isValidationError ? err.message : 'An error occurred';

  const xmlResponse = buildErrorResponse(clientMessage);
  res.status(statusCode).type('application/xml').send(xmlResponse);
}

module.exports = errorHandler;
