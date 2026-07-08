# Manual Testing Guide — Secure Host Ping Checker

This guide covers manual testing of the `/api/ping` endpoint: functional
behavior, input validation, Command Injection resistance, XXE/DTD
resistance, malformed input handling, large-payload handling, and error
handling / information-disclosure prevention.

This document is instructional only — it describes how to run each test,
what result to expect, and why the application's design should produce
that result. Actual results may vary slightly depending on your OS,
network configuration, and firewall/ICMP permissions; run the tests
yourself in your own environment to confirm behavior.

---

## 1. Prerequisites

```bash
cd server
npm install
npm start
```

The server should log:
```
Ping-checker server listening on port 3001
```

All examples below target `http://localhost:3001` directly. If testing
through the React frontend/dev server instead, use `http://localhost:5173`
— the Vite dev proxy forwards `/api/*` to the backend.

---

## 2. How to test manually with curl

General request shape:
```bash
curl -i -X POST http://localhost:3001/api/ping \
  -H "Content-Type: application/xml" \
  --data-binary '<PingRequest><host>VALUE</host></PingRequest>'
```

- `-i` prints response headers along with the body, so you can confirm
  `Content-Type: application/xml` on every response.
- `--data-binary` is used (rather than `-d`) for payloads containing
  special characters (backticks, `$()`, newlines) so the shell doesn't
  interfere with the payload itself before curl even sends it.
- Always double-check the **HTTP status code** first, then the XML body.

---

## 3. How to test manually with Postman

### Manual request setup

1. Create a new request: **POST** `http://localhost:3001/api/ping`
2. **Headers** tab → add `Content-Type: application/xml`
3. **Body** tab → select **raw** → set the type dropdown (top right of the
   body editor) to **XML**
4. Paste any payload from Section 5/6 into the body box
5. Click **Send**
6. Check:
   - **Status code** (top right of the response pane)
   - **Body** (bottom pane) — should be well-formed XML
   - **Headers** (response side) — should show
     `Content-Type: application/xml; charset=utf-8`

### Using the provided collection

Import `ping-checker.postman_collection.json` (provided alongside this
guide). It contains one folder per test category listed in Section 6,
with the payload pre-filled in each request's body and a `{{baseUrl}}`
collection variable (default `http://localhost:3001`) so you only need to
change one place if your server runs elsewhere. Each request includes
Postman test-script assertions for its expected status code and body
content, so running the whole collection via the **Runner** produces a
pass/fail summary automatically.

---

## 4. Example XML Requests

**Well-formed request (the only shape the API expects):**
```xml
<?xml version="1.0" encoding="UTF-8"?>
<PingRequest>
  <host>192.168.1.1</host>
</PingRequest>
```

**Same request, compact form (whitespace/formatting is not required):**
```xml
<PingRequest><host>example.com</host></PingRequest>
```

**Hostname form:**
```xml
<PingRequest><host>my-server.local</host></PingRequest>
```

**IPv6 form:**
```xml
<PingRequest><host>::1</host></PingRequest>
```

---

## 5. Example XML Responses

**Success — host reachable:**
```xml
<PingResponse><reachable>true</reachable><message>Host is reachable</message></PingResponse>
```

**Success — host unreachable (still HTTP 200; "unreachable" is a valid,
successfully-determined outcome, not an error):**
```xml
<PingResponse><reachable>false</reachable><message>Host is unreachable</message></PingResponse>
```

**Validation error (HTTP 400) — e.g. invalid host, injection attempt, or
DOCTYPE present:**
```xml
<ErrorResponse><message>Invalid host format</message></ErrorResponse>
```

**XML-security rejection (HTTP 400):**
```xml
<ErrorResponse><message>DOCTYPE declarations are not permitted</message></ErrorResponse>
```

**Unexpected/internal error (HTTP 500) — always this fixed generic shape,
regardless of the underlying cause:**
```xml
<ErrorResponse><message>An error occurred</message></ErrorResponse>
```

---

## 6. Test Cases

Each test lists: the payload, the expected HTTP status and body, and —
for security-relevant tests — **why** the application's design should
produce that outcome (or, if it didn't, what that would imply).

### 6.1 Normal Requests

| ID | Description | Request `<host>` value | Expected result |
|---|---|---|---|
| N1 | Reachable host | `127.0.0.1` | `200 OK`, `<reachable>true</reachable>`, `Host is reachable` |
| N2 | Unreachable host | `10.255.255.1` (non-routable) | `200 OK`, `<reachable>false</reachable>`, `Host is unreachable` |
| N3 | Reachable public hostname | `google.com` (or any known-good host) | `200 OK`, `reachable` reflects actual ICMP result on your network |
| N4 | Valid IPv6 literal | `::1` | `200 OK` if host passes validation; actual reachability may depend on whether the ping invocation used supports IPv6 on your OS |

**Why these should pass:** these are the intended, well-formed use case.
`hostValidator.js` accepts any string matching the hostname/IPv4/IPv6
allow-list, `pingService.js` invokes the real OS `ping` binary via
`execFile`, and the result is reported faithfully. There is nothing here
that should be rejected.

---

### 6.2 Invalid Hostnames

| ID | Description | Request `<host>` value | Expected result |
|---|---|---|---|
| H1 | Empty string | (empty) | `400 Bad Request`, `Invalid host format` |
| H2 | Contains whitespace | `my host.com` | `400 Bad Request`, `Invalid host format` |
| H3 | Contains invalid characters | `host_name!.com` | `400 Bad Request`, `Invalid host format` |
| H4 | Label exceeds 63 characters | `aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.com` | `400 Bad Request`, `Invalid host format` |
| H5 | Leading hyphen | `-example.com` | `400 Bad Request`, `Invalid host format` |
| H6 | Missing `<host>` element entirely | `<PingRequest></PingRequest>` | `400 Bad Request`, `Invalid host format` |

**Why these should fail (be rejected):** `hostValidator.js` uses an
allow-list regex (`HOSTNAME_REGEX`) built from the RFC 1123 hostname
grammar: labels of 1–63 alphanumeric/hyphen characters, no leading/trailing
hyphen per label, total length ≤253. Any value not matching this shape —
whitespace, underscores/other symbols, oversized labels, or a missing
value — fails `isValidHost()` and never reaches `pingService`. A leading
hyphen is rejected specifically as a flag-injection precaution (see 6.4).

---

### 6.3 Invalid IP Addresses

| ID | Description | Request `<host>` value | Expected result |
|---|---|---|---|
| I1 | Octet out of range | `999.999.999.999` | `400 Bad Request`, `Invalid host format` |
| I2 | Too few octets | `192.168.1` | `400 Bad Request`, `Invalid host format` |
| I3 | Too many octets | `192.168.1.1.1` | `400 Bad Request`, `Invalid host format` |
| I4 | Malformed IPv6 | `12345::1` (group >4 hex digits) | `400 Bad Request`, `Invalid host format` |
| I5 | Mixed garbage | `192.168.1.1; ls` | `400 Bad Request`, `Invalid host format` (also see 6.4) |

**Why these should fail:** `IPV4_REGEX` requires exactly four dot-separated
octets, each in the 0–255 range; `IPV6_REGEX` requires each group to be
1–4 hex digits with valid `::` compression rules. Any deviation — invalid
octet range, wrong segment count, oversized hex group — fails both the
IPv4 and IPv6 patterns (and the hostname pattern), so `isValidHost()`
returns `false` and the request is rejected before validation, well before
any `child_process` call.

---

### 6.4 Command Injection Attempts

| ID | Description | Request `<host>` value | Expected result |
|---|---|---|---|
| C1 | Semicolon chaining | `127.0.0.1; touch /tmp/pwned` | `400 Bad Request`, `Invalid host format` |
| C2 | Backtick substitution | `` `touch /tmp/pwned` `` | `400 Bad Request`, `Invalid host format` |
| C3 | `$()` substitution | `$(whoami)` | `400 Bad Request`, `Invalid host format` |
| C4 | Pipe | `127.0.0.1 \| cat /etc/passwd` | `400 Bad Request`, `Invalid host format` |
| C5 | Logical AND | `127.0.0.1 && whoami` | `400 Bad Request`, `Invalid host format` |
| C6 | Logical OR | `127.0.0.1 \|\| whoami` | `400 Bad Request`, `Invalid host format` |
| C7 | Newline injection | `127.0.0.1\nwhoami` | `400 Bad Request`, `Invalid host format` |
| C8 | Flag injection (leading dash) | `-c 999999` | `400 Bad Request`, `Invalid host format` |

**Why these should fail (be rejected), on two independent layers:**

1. **Input validation layer (`hostValidator.js`):** none of `; & | \` $ ( ) \n`
   or a leading `-` can appear in a string that matches the hostname/IPv4/
   IPv6 allow-list regexes. Every payload above is rejected here, before
   `pingService.js` is ever called.
2. **Execution layer (`pingService.js`), as defense-in-depth:** even if a
   payload somehow bypassed validation, the service uses
   `execFile('ping', [...args, host])` rather than `exec()`. `execFile`
   does not spawn a shell and passes `host` as a single literal argument —
   there is no shell present to interpret `;`, `` ` ``, `$()`, `|`, `&&`,
   or `||` as command separators. Both layers would need to fail
   simultaneously for injection to succeed, which is the intent of
   defense-in-depth.

The leading-dash case (C8) is a distinct concern: even under `execFile`,
a value starting with `-` would still be interpreted as a **flag** by the
`ping` binary itself (e.g., triggering a very large repeat count),
independent of any shell. `hostValidator.js` rejects a leading hyphen
specifically for this reason.

---

### 6.5 XXE Attacks

| ID | Description | Payload | Expected result |
|---|---|---|---|
| X1 | Classic external entity (local file read) | `<!DOCTYPE PingRequest [ <!ENTITY xxe SYSTEM "file:///etc/passwd"> ]><PingRequest><host>&xxe;</host></PingRequest>` | `400 Bad Request`, `DOCTYPE declarations are not permitted` |
| X2 | SSRF-style external entity | `<!DOCTYPE x [ <!ENTITY xxe SYSTEM "http://169.254.169.254/latest/meta-data/"> ]><PingRequest><host>&xxe;</host></PingRequest>` | `400 Bad Request`, `DOCTYPE declarations are not permitted` |
| X3 | Parameter entity | `<!DOCTYPE x [ <!ENTITY % pe "test"> ]><PingRequest><host>127.0.0.1</host></PingRequest>` | `400 Bad Request`, `DOCTYPE declarations are not permitted` |
| X4 | "Billion laughs" nested entity expansion (DoS) | `<!DOCTYPE lolz [ <!ENTITY lol "lol"><!ENTITY lol2 "&lol;&lol;&lol;&lol;&lol;&lol;&lol;&lol;&lol;&lol;"> ]><PingRequest><host>&lol2;</host></PingRequest>` | `400 Bad Request`, `DOCTYPE declarations are not permitted`, response returned immediately |
| X5 | Obfuscated DOCTYPE (extra whitespace) | `<!   DOCTYPE x><PingRequest><host>127.0.0.1</host></PingRequest>` | `400 Bad Request`, `DOCTYPE declarations are not permitted` |
| X6 | DOCTYPE with a harmless internal entity only | `<!DOCTYPE x [ <!ENTITY foo "bar"> ]><PingRequest><host>&foo;</host></PingRequest>` | `400 Bad Request`, `DOCTYPE declarations are not permitted` |

**Why these should fail (be rejected), on two independent layers:**

1. **Application-level pre-check (`xmlBodyParser.js` + `DOCTYPE_PATTERN` in
   `config/xmlConfig.js`):** any request body containing a `DOCTYPE`
   declaration (matched case-insensitively, tolerant of whitespace between
   `<!` and `DOCTYPE`) is rejected with `XmlSecurityError` before the body
   is ever handed to the XML parser. This is a blanket policy — it rejects
   **all** DOCTYPEs, including X6's harmless one, because this
   application's schema never legitimately needs a DOCTYPE at all.
2. **Parser-level protection (`fast-xml-parser`), as defense-in-depth:**
   the parser is a pure-JavaScript implementation with no code path capable
   of filesystem or network I/O during parsing, and its DOCTYPE reader
   unconditionally rejects `SYSTEM`/`PUBLIC` (external) and parameter
   (`%`) entity declarations at parse time — this is not a configurable
   behavior, so it doesn't depend on any option being set correctly. In
   addition, `processEntities: false` is set explicitly so no entity
   substitution (internal or otherwise) occurs at all, and the parser has
   its own built-in limits on entity size/expansion depth that would bound
   a "billion laughs" style attack even if entity processing were enabled.

Since Layer 1 rejects every payload above outright (they all contain a
`DOCTYPE` keyword by necessity — that's how entities are declared in XML),
none of these requests reach the parser in practice. Layer 2 exists so the
protection does not rest solely on the pre-check regex being perfectly
correct forever.

---

### 6.6 Malformed XML

| ID | Description | Payload | Expected result |
|---|---|---|---|
| M1 | Unclosed tag | `<PingRequest><host>127.0.0.1</host>` | No server crash; either a graceful `200`/`400` result depending on parser leniency, never an HTML error page or raw exception |
| M2 | Mismatched tags | `<PingRequest><host>127.0.0.1</hos></PingRequest>` | No server crash; a `400`/`500` `ErrorResponse` with a generic message, or a parse-tolerant `200`, but never a leaked stack trace |
| M3 | Empty body | (empty request body) | `400 Bad Request`, `Invalid host format` (treated as a missing host) |
| M4 | Non-XML text sent as the body | `not xml at all` | Handled without crashing; parse failure routed to the centralized error handler |
| M5 | Wrong `Content-Type` header (e.g. `text/plain`) with a valid XML body | `<PingRequest><host>127.0.0.1</host></PingRequest>` sent with `Content-Type: text/plain` | `400 Bad Request` — the body is never parsed as XML because `express.text({ type: 'application/xml' })` only captures bodies declared as XML |

**Why these should not crash the server or leak internals:** `xmlBodyParser.js`
wraps `parser.parse()` in a `try/catch` and forwards any thrown error to
`next(err)` rather than letting it propagate unhandled. `errorHandler.js`
(the single place allowed to write an error response) always returns one
of two things to the client: an author-written `ValidationError` message,
or the fixed string `"An error occurred"` — never the raw parser
exception message, which could contain internal details.

---

### 6.7 Large Payloads

| ID | Description | Payload | Expected result |
|---|---|---|---|
| L1 | Oversized `<host>` value (~20,000 characters) | `<PingRequest><host>` + 20,000×`a` + `</host></PingRequest>` | Rejected before reaching validation logic — the request body exceeds the configured size limit; expect `413`/`500` with the generic `An error occurred` body |
| L2 | Oversized but well-formed unrelated padding (e.g. XML comment padding) | `<PingRequest><!-- ...20,000 chars... --><host>127.0.0.1</host></PingRequest>` | Same as L1 — rejected on body size before content is inspected |
| L3 | Host value just over the 253-character hostname limit | 254-character valid-looking hostname string | `400 Bad Request`, `Invalid host format` (small enough to pass the body-size limit, caught instead by `hostValidator.js`'s length check) |

**Why these should be rejected:** `app.js` configures
`express.text({ type: 'application/xml', limit: '10kb' })`. Any request
body larger than 10kb is rejected by Express/`body-parser` before any
application code (including XML parsing or validation) ever runs, as a
defense-in-depth measure against oversized-payload denial-of-service. L3
demonstrates the second, independent layer: even a body small enough to
pass the 10kb limit is still bounded by `hostValidator.js`'s explicit
253-character ceiling on the host value itself.

---

### 6.8 Error Handling

| ID | Description | How to trigger | Expected result |
|---|---|---|---|
| E1 | Validation error message is safe and specific | Any invalid host (see 6.2–6.4) | `400`, body is exactly `<ErrorResponse><message>Invalid host format</message></ErrorResponse>` — no stack trace, no internals |
| E2 | XML-security error message is safe and specific | Any DOCTYPE payload (see 6.5) | `400`, body is exactly `<ErrorResponse><message>DOCTYPE declarations are not permitted</message></ErrorResponse>` |
| E3 | Unexpected/internal error never leaks detail | Any condition producing a non-`ValidationError` exception (e.g. an oversized payload, from 6.7) | `500`, body is exactly `<ErrorResponse><message>An error occurred</message></ErrorResponse>` — response contains no occurrence of `.js:`, `node_modules`, `at `, file paths, or the words "Error:" followed by a class/library name |
| E4 | Every response — success or error — declares the correct content type | Any request | Response header includes `Content-Type: application/xml; charset=utf-8` in all cases, never `text/html` (which would indicate a default Express error page leaking through) |
| E5 | Server-side detail is still logged, just not exposed | Trigger any error (E1–E3) and inspect the terminal running `npm start` | Server console shows the full error name, message, and stack trace — confirming detail isn't lost, only kept server-side |

**Why E1–E4 should pass:** `errorHandler.js` is the sole place in the
application allowed to write an error response, and it only ever emits
one of two message types to the client: a `ValidationError`/`XmlSecurityError`
message (author-written, so safe to echo) or the fixed string
`"An error occurred"` for anything else. No code path in the application
calls `res.send(err.message)` or `res.send(err.stack)` directly, so there
is no route by which internal detail could leak to a client — this is
enforced by the architecture (a single chokepoint for error responses),
not by remembering to sanitize every catch block individually.

**Why E5 should pass:** `errorHandler.js` explicitly calls
`console.error(...)` with the full `err.name`, `err.message`, and
`err.stack` before constructing the client response, so nothing needed for
debugging is lost — it simply never crosses into the HTTP response.

---

## 7. Summary Table

| Category | # Tests | Expected outcome pattern |
|---|---|---|
| Normal Requests | 4 | `200 OK`, accurate `reachable` result |
| Invalid Hostnames | 6 | `400`, `Invalid host format` |
| Invalid IP Addresses | 5 | `400`, `Invalid host format` |
| Command Injection Attempts | 8 | `400`, `Invalid host format` (rejected pre-execution) |
| XXE Attacks | 6 | `400`, `DOCTYPE declarations are not permitted` |
| Malformed XML | 5 | No crash; generic error or graceful parse, never leaked internals |
| Large Payloads | 3 | `413`/`500` (body limit) or `400` (length validation), never processed |
| Error Handling | 5 | Client always receives a safe, fixed, or author-written message; full detail logged server-side only |

**Total: 42 documented test cases** across functional behavior, input
validation, Command Injection, XXE/DTD, malformed input, payload size, and
error handling / information disclosure.
