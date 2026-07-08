// app.js
//
// Assembles the Express application: registers global middleware in a
// deliberate order, mounts routes, and registers the error handler LAST
// (Express requires error-handling middleware to be registered after
// everything else in order to catch errors from prior middleware/routes).
//
// Kept separate from server.js (which binds the port) so this module can
// be imported directly in tests without starting an actual network
// listener.

const express = require('express');
const cors = require('cors');

const requestLogger = require('./middleware/requestLogger');
const errorHandler = require('./middleware/errorHandler');
const pingRoutes = require('./routes/pingRoutes');

const app = express();

// CORS is restricted to the known frontend origins (Vite's dev server and
// preview server) rather than left open to any origin. This API carries
// no authentication/cookies, so a wide-open CORS policy would not expose
// user credentials, but scoping it to known origins is still the more
// correct default: it means only this project's own frontend can call the
// API cross-origin, rather than any arbitrary website.
app.use(
  cors({
    origin: ['http://localhost:5173', 'http://localhost:4173'],
  })
);

// Body is read as raw text (NOT express.json()) because the API is
// XML-only end-to-end — parsing as JSON would be both wrong and would
// silently accept a content-type we don't support. Restricting `type` to
// 'application/xml' means express.text() only populates req.body (as a
// string) for requests that actually declare themselves as XML; anything
// else is left unparsed by this middleware.
//
// The `limit` caps request body size well above any legitimate
// <PingRequest> payload (a hostname is at most 253 characters) but well
// below anything that could meaningfully stress the server — this is a
// defense-in-depth measure against oversized-payload denial-of-service,
// independent of the hostname length check already enforced in
// hostValidator.js.
app.use(express.text({ type: 'application/xml', limit: '10kb' }));

app.use(requestLogger);

app.use('/api', pingRoutes);

// Error handler must be registered last.
app.use(errorHandler);

module.exports = app;
