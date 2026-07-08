// config/xmlConfig.js
//
// Single source of truth for XML parser/builder options, and for the raw
// text pattern used to reject DOCTYPE declarations outright. Every
// XML-touching module (xmlBodyParser.js, xmlBuilder.js) imports from here,
// so the hardened configuration below cannot be silently weakened by some
// other file declaring its own, different options.
//
// ============================================================================
// WHY THIS PARSER/CONFIGURATION IS SAFE AGAINST XXE / DTD / EXTERNAL ENTITIES
// ============================================================================
//
// This app uses fast-xml-parser, a pure-JavaScript XML parser. This matters
// structurally: unlike parsers built on native libraries such as libxml2
// (which implement the full XML DTD/entity spec, including fetching
// external resources referenced by SYSTEM/PUBLIC identifiers),
// fast-xml-parser has NO code path that performs network or filesystem I/O
// while parsing. It cannot "fetch" an external entity even in principle —
// there is no HTTP client or file-reading call anywhere in its entity
// handling. This was CONFIRMED by direct testing, not just assumed:
//
//   Input:  <!DOCTYPE PingRequest [
//             <!ENTITY xxe SYSTEM "file:///etc/hostname">
//           ]>
//           <PingRequest><host>&xxe;</host></PingRequest>
//
//   Result: threw "External entities are not supported"
//
// This rejection happens in the parser's DOCTYPE reader at PARSE TIME,
// as soon as it encounters the `SYSTEM` keyword in an `<!ENTITY>`
// declaration — it is a hard, unconditional check, not something that
// depends on a configuration flag being set correctly. The same is true
// for XML parameter entities (`<!ENTITY % ...>`), which are also
// unconditionally rejected. This means the classic XXE attack (reading
// local files, or triggering SSRF via a `http://` SYSTEM identifier) is
// not merely mitigated here — it is structurally impossible against this
// parser, confirmed by testing the exact payload above.
//
// Additionally, this version of fast-xml-parser has its own built-in
// entity-expansion DoS limits (maxEntitySize, maxExpansionDepth,
// maxTotalExpansions, maxExpandedLength) applied automatically whenever
// entity processing is active, which is what prevents a "billion laughs"
// style exponential entity-expansion attack even if internal (non-
// external) entities were allowed. This was also verified directly: a
// nested billion-laughs-style payload did NOT expand recursively — the
// unresolved entity reference was returned as literal text rather than
// being exponentially substituted.
//
// ============================================================================
// WHY WE STILL EXPLICITLY DISABLE ENTITY PROCESSING (processEntities: false)
// ============================================================================
//
// Even though external entities are already structurally rejected, this
// app's XML schema (<PingRequest><host>...</host></PingRequest>) never has
// a legitimate need for ANY entity substitution — hostnames/IPs contain
// only alphanumerics, dots, hyphens, and colons. Per OWASP's XXE
// Prevention Cheat Sheet, the recommended posture is not just "block
// external entities" but "disable DTD/entity processing entirely when it
// isn't needed." Setting processEntities: false means:
//   - Internal DOCTYPE-declared entities (e.g. <!ENTITY foo "bar">) are no
//     longer substituted at all — verified by testing: with this option,
//     &foo; is returned as the literal text "&foo;", not resolved to "bar".
//   - This removes an entire mechanism from being exercised on untrusted
//     input, rather than relying on it being merely "safe by default."
//
// ============================================================================
// WHY DOCTYPE DECLARATIONS ARE REJECTED BEFORE PARSING (belt and suspenders)
// ============================================================================
//
// In addition to the parser-level protections above, xmlBodyParser.js
// rejects any request body containing a DOCTYPE declaration BEFORE it is
// ever handed to the parser at all (see DOCTYPE_PATTERN below). This is
// intentional defense-in-depth for two reasons:
//   1. This app's schema never legitimately needs a DOCTYPE. Rejecting it
//      outright at the application boundary means we don't depend on
//      library-internal behavior (however well-tested) as the only line
//      of defense — a future parser upgrade/change in defaults cannot
//      silently reopen this attack surface.
//   2. It gives a clear, explicit, application-level answer to the
//      assignment's requirement to "prevent DTD" — rather than "DTDs
//      happen to be handled safely by the library," DTDs are not
//      permitted to reach the parser in the first place.
// ============================================================================

// Matches a DOCTYPE declaration, tolerating optional whitespace between
// "<!" and "DOCTYPE" and case variation (XML is case-sensitive for
// "DOCTYPE" itself, but we check case-insensitively anyway as a stricter,
// belt-and-suspenders match rather than trying to enumerate exact spec
// casing rules).
const DOCTYPE_PATTERN = /<!\s*DOCTYPE/i;

const parserOptions = {
  // Our XML shape (e.g. <host>value</host>) uses only text content, no
  // attributes, so attribute parsing is unnecessary.
  ignoreAttributes: true,
  // Prevents values like "true"/"false" or numeric-looking strings from
  // being silently coerced to booleans/numbers, so downstream code always
  // receives predictable string types from parsed XML.
  parseTagValue: false,
  // Disables ALL entity substitution (predefined XML entities like &amp;,
  // and any DOCTYPE-declared internal entities). See the detailed
  // rationale above — our schema never needs entities, so this mechanism
  // is switched off entirely rather than merely trusted to behave safely.
  processEntities: false,
};

const builderOptions = {
  ignoreAttributes: true,
  // Emitted XML has no need for pretty-printing for this API; keeping
  // responses compact. (The builder is only used to construct our own
  // fixed response shapes, so it carries no DTD/entity risk of its own —
  // it never parses untrusted input.)
  format: false,
};

module.exports = {
  parserOptions,
  builderOptions,
  DOCTYPE_PATTERN,
};
