// middleware/requestLogger.js
//
// Minimal request logging. Deliberately logs only method, path, and a
// timestamp — NOT the request body — since the body may contain user input
// that we don't want duplicated into logs beyond what's necessary, and
// logging full XML bodies by default is unnecessary exposure surface.
//
// SKELETON NOTE: kept intentionally simple; no rotation/formatting library
// is introduced since this is a university assignment, not production
// infrastructure.

function requestLogger(req, res, next) {
  const timestamp = new Date().toISOString();
  console.log(`[${timestamp}] ${req.method} ${req.path}`);
  next();
}

module.exports = requestLogger;
