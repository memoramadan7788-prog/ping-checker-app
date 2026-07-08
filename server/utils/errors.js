// utils/errors.js
//
// Custom error classes let errorHandler.js decide how much detail is safe
// to return to the client. A ValidationError represents an EXPECTED,
// well-understood failure (the client sent a bad host string) — its
// message is written by us, contains no internals, and is safe to return
// as-is. Any other error type (parser failure, child_process failure,
// unexpected exception) is treated as UNTRUSTED for response purposes:
// its message might contain file paths, OS details, or library internals,
// so errorHandler.js must never forward those messages to the client
// verbatim — only ValidationError gets that privilege, specifically
// because we authored its message ourselves.

class ValidationError extends Error {
  constructor(message) {
    super(message);
    this.name = 'ValidationError';
    this.statusCode = 400;
  }
}

// A specialization of ValidationError specifically for XML-security
// rejections (e.g. a request containing a DOCTYPE declaration). Extending
// ValidationError means errorHandler.js's existing `instanceof
// ValidationError` check already treats this correctly — its message is
// author-written and safe to return to the client — with no changes
// needed to the error handler itself.
class XmlSecurityError extends ValidationError {
  constructor(message) {
    super(message);
    this.name = 'XmlSecurityError';
  }
}

module.exports = {
  ValidationError,
  XmlSecurityError,
};
