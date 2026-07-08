// validators/hostValidator.js
//
// Pure validation functions with NO Express dependency (no req/res here),
// which keeps this module independently testable and reusable. This is
// the MANDATORY gate every host string must pass before it is ever handed
// to child_process. It works alongside (not instead of) execFile's
// argument-array safety — defense in depth:
//
//   - execFile prevents the shell from re-interpreting metacharacters.
//   - This validator prevents anything that ISN'T a plausible
//     hostname/IPv4/IPv6 from reaching the ping binary at all, including
//     values that would otherwise be treated as command-line FLAGS by the
//     ping binary itself (a concern execFile alone does not solve).

// RFC 1123-style hostname: dot-separated labels, each 1-63 chars,
// alphanumeric with internal hyphens only (no leading/trailing hyphen per
// label), overall length capped via the lookahead. This rejects shell
// metacharacters, spaces, and most forms of malformed input by construction
// (allow-list, not deny-list) — anything not matching this shape is
// rejected rather than trying to enumerate every dangerous character.
const HOSTNAME_REGEX =
  /^(?=.{1,253}$)(([a-zA-Z0-9]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)\.)*[a-zA-Z0-9]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?$/;

// Strict IPv4 dotted-quad: each octet 0-255, exactly four octets.
const IPV4_REGEX =
  /^(25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)(\.(25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)){3}$/;

// IPv6, including the "::" zero-compression shorthand. This is a
// well-established pattern for validating the full range of legal IPv6
// literal forms (full 8-group form, compressed forms with "::", and the
// leading/trailing "::" edge cases).
const IPV6_REGEX =
  /^(([0-9a-fA-F]{1,4}:){7}[0-9a-fA-F]{1,4}|([0-9a-fA-F]{1,4}:){1,7}:|([0-9a-fA-F]{1,4}:){1,6}:[0-9a-fA-F]{1,4}|([0-9a-fA-F]{1,4}:){1,5}(:[0-9a-fA-F]{1,4}){1,2}|([0-9a-fA-F]{1,4}:){1,4}(:[0-9a-fA-F]{1,4}){1,3}|([0-9a-fA-F]{1,4}:){1,3}(:[0-9a-fA-F]{1,4}){1,4}|([0-9a-fA-F]{1,4}:){1,2}(:[0-9a-fA-F]{1,4}){1,5}|[0-9a-fA-F]{1,4}:((:[0-9a-fA-F]{1,4}){1,6})|:((:[0-9a-fA-F]{1,4}){1,7}|:))$/;

// A string made up ENTIRELY of dot-separated numeric labels (e.g.
// "999.999.999.999", "192.168.1", "192.168.1.1.1"). Real-world DNS
// prohibits all-numeric TLDs specifically to avoid this ambiguity, so any
// value matching this shape is a dotted-decimal (IPv4) ATTEMPT, never a
// legitimate hostname. Without this check, HOSTNAME_REGEX would otherwise
// accept these values too (an all-digit string is still a syntactically
// valid hostname label), silently letting a malformed IPv4 address like
// "999.999.999.999" or a wrong-octet-count value like "192.168.1" pass
// validation via the hostname path even though it correctly fails
// IPV4_REGEX. This pattern forces such values down the strict IPv4 path
// only, with no hostname fallback.
const ALL_NUMERIC_LABELS = /^\d+(\.\d+)*$/;

function isValidHost(host) {
  if (typeof host !== 'string' || host.length === 0) {
    return false;
  }

  // Hard length ceiling BEFORE running any regex. This is both a basic
  // sanity check (no legitimate hostname is this long) and a defense
  // against feeding pathologically long strings into the regex engine.
  if (host.length > 253) {
    return false;
  }

  // Reject any whitespace/control characters outright. A value like
  // "google.com\nrm -rf /" could otherwise slip past a naive regex if the
  // regex isn't anchored carefully, or could confuse downstream logging/
  // display. Rejecting whitespace up front makes the intent explicit and
  // removes an entire class of subtle bypass attempts.
  if (/\s/.test(host)) {
    return false;
  }

  // Reject a leading hyphen. This is NOT a shell-injection concern (that's
  // already handled by execFile's argument-array behavior) — it's a
  // FLAG-INJECTION concern: even passed as a single literal argument, a
  // value like "-c" or "--flood" would still be interpreted by the ping
  // BINARY ITSELF as a command-line option rather than as a target host,
  // potentially altering ping's behavior (e.g. triggering a flood mode).
  if (host.startsWith('-')) {
    return false;
  }

  // Allow-list: the value must be a plausible hostname, IPv4, or IPv6
  // literal. Anything else — including shell metacharacters, path
  // traversal sequences, or arbitrary text — is rejected by construction,
  // since it simply won't match any of these three patterns.
  //
  // A value made entirely of dot-separated numeric labels is routed
  // through IPV4_REGEX ONLY (see ALL_NUMERIC_LABELS above) — it is never
  // permitted to pass via HOSTNAME_REGEX instead, which would otherwise
  // accept malformed dotted-decimal input (wrong octet count, out-of-range
  // octets) as if it were a valid generic hostname.
  if (ALL_NUMERIC_LABELS.test(host)) {
    return IPV4_REGEX.test(host);
  }

  return HOSTNAME_REGEX.test(host) || IPV6_REGEX.test(host);
}

module.exports = {
  isValidHost,
};
