// server.js
//
// Boots the HTTP server. Separated from app.js so that app.js remains
// importable (e.g. for future automated tests) without the side effect of
// binding a real network port.

const app = require('./app');

const PORT = process.env.PORT || 3001;

app.listen(PORT, () => {
  console.log(`Ping-checker server listening on port ${PORT}`);
});
