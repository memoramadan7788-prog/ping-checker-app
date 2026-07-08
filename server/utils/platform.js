// utils/platform.js
//
// Encapsulates OS detection so pingService stays platform-agnostic. Ping's
// CLI flags differ between Windows (-n) and Linux/macOS (-c), and isolating
// that branching logic here means the service layer never needs to know
// about os.platform() directly.

const os = require('os');

function getPingArgsTemplate() {
  const platform = os.platform();

  // -n / -c: send exactly 1 echo request, keeping the check fast.
  // (This is purely functional flag selection, unrelated to security.)
  const args = platform === 'win32' ? ['-n', '1'] : ['-c', '1'];

  return { platform, args };
}

module.exports = {
  getPingArgsTemplate,
};
