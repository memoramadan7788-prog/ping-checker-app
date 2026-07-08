// services/pingService.js
//
// ============================================================================
// SECURE IMPLEMENTATION — replaces the earlier intentionally vulnerable
// exec()-based version used to demonstrate Command Injection.
// ============================================================================
//
// WHY exec() WAS DANGEROUS:
// exec() spawns a shell (/bin/sh or cmd.exe) and hands it a single string
// to interpret. Any shell metacharacters in that string (`;`, `&&`, `||`,
// `|`, backticks, `$()`, newlines) are interpreted by the SHELL before the
// intended program even runs. Concatenating user input into that string
// (`"ping " + host`) meant a host value like `"127.0.0.1; whoami"` caused
// the shell to run a second, entirely unrelated command.
//
// WHY execFile() IS SAFER:
// execFile() does NOT spawn a shell by default (we never pass
// {shell: true}). It invokes the named binary directly and passes the
// argument list as an ARRAY — each array element is delivered to the OS as
// one literal, indivisible argument. There is no shell in the middle to
// re-interpret metacharacters, so a host value containing `;`, `|`, `` ` ``,
// etc. is simply treated as a literal (and by this point, already-
// validated) string — it has no special meaning at all in this execution
// model. This is a structural fix, not just a filtering one: even if
// validation were somehow bypassed, execFile alone prevents shell
// re-interpretation.
//
// DEFENSE IN DEPTH:
// This service is only ever reached AFTER validateHost.js has confirmed
// the host is a plausible hostname/IPv4/IPv6 (see hostValidator.js). The
// combination of (1) strict allow-list validation and (2) execFile's
// shell-free execution model means an attacker would need to defeat BOTH
// layers, not just one, to achieve any form of injection.
// ============================================================================

const { execFile } = require('child_process');
const { getPingArgsTemplate } = require('../utils/platform');

// Caps how long we wait for a single ping attempt. Without this, a
// hanging/unresponsive host (or an unexpected OS-level issue) could leave
// child processes accumulating indefinitely — a resource-exhaustion risk.
const PING_TIMEOUT_MS = 5000;

function checkHost(host) {
  return new Promise((resolve) => {
    const { args } = getPingArgsTemplate();

    // The command name itself ("ping") is a fixed, hardcoded literal —
    // never derived from user input in any way. Only the pre-validated
    // `host` value is included in the argument array, alongside fixed
    // flags. No string concatenation, no shell.
    execFile(
      'ping',
      [...args, host],
      { timeout: PING_TIMEOUT_MS },
      (error, _stdout, stderr) => {
        if (error) {
          // Log full detail (exit code, whether the timeout killed it,
          // and a short stderr excerpt) SERVER-SIDE ONLY. The client
          // response below contains none of this — see errorHandler.js
          // for the same principle applied to thrown errors.
          console.error(
            `[pingService] ping failed for validated host: ${JSON.stringify({
              code: error.code,
              killed: error.killed,
              signal: error.signal,
              stderr: stderr ? stderr.trim().slice(0, 500) : undefined,
            })}`
          );

          return resolve({
            reachable: false,
            message: 'Host is unreachable',
          });
        }

        resolve({
          reachable: true,
          message: 'Host is reachable',
        });
      }
    );
  });
}

module.exports = {
  checkHost,
};
