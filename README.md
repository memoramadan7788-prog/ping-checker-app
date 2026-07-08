# Secure Host Ping Checker

A full-stack web application that checks host reachability by executing
the operating system's `ping` command, built as a university security
assignment. The frontend and backend communicate **exclusively over XML**
— no JSON is used anywhere in the request/response cycle. The project
demonstrates identification and mitigation of Command Injection, XXE/DTD
attacks, and improper error handling / information disclosure.

---

## 1. Project Overview

The application accepts a hostname or IP address from a simple web form,
sends it to a Node.js/Express backend as an XML request, and the backend
invokes the real OS `ping` utility to determine whether the host is
reachable. The result is returned to the frontend as an XML response and
displayed to the user.

Beyond the core ping functionality, this project is structured as a
security case study: it demonstrates the difference between a naive,
vulnerable implementation and a hardened one, across three specific risk
areas mandated by the assignment brief:

1. **Command Injection** — via unsafe use of `child_process`.
2. **XXE / DTD / External Entity attacks** — via unsafe XML parsing.
3. **Improper error handling / information disclosure** — via leaking
   internals (stack traces, file paths, OS details) to the client.

---

## 2. Features

- Single-page React interface: hostname input, "Check" button, loading
  indicator, success/error messaging.
- Live "wire trace" panel showing the raw XML request and response
  exchanged with the server.
- Real OS-level `ping` execution (not simulated), with cross-platform flag
  selection (Windows vs. Linux/macOS).
- XML-only communication protocol, end to end.
- Strict allow-list hostname/IPv4/IPv6 validation.
- Defense-in-depth Command Injection prevention (`execFile`, no shell).
- Defense-in-depth XXE/DTD prevention (application-level DOCTYPE rejection
  + hardened parser configuration).
- Centralized error handling with zero information disclosure to the
  client, full detail logged server-side only.
- Configurable request body size limit to mitigate payload-based DoS.

---

## 3. Technologies Used

**Backend**
- Node.js
- Express
- `fast-xml-parser` (XML parsing and building)
- Native `child_process` module (`execFile`)
- `cors`

**Frontend**
- React
- Vite
- Native browser `DOMParser` (XML response parsing — no extra library
  needed)
- Plain CSS (custom design tokens, no framework)

**Testing / Documentation**
- Postman (importable collection provided)
- curl

---

## 4. Project Structure

```
ping-checker-app/
│
├── server/
│   ├── config/
│   │   └── xmlConfig.js          # Parser/builder options, DOCTYPE_PATTERN
│   ├── controllers/
│   │   └── pingController.js     # Orchestration: validated host → service → XML response
│   ├── routes/
│   │   └── pingRoutes.js         # POST /api/ping route chain
│   ├── services/
│   │   └── pingService.js        # execFile-based ping execution
│   ├── middleware/
│   │   ├── xmlBodyParser.js      # Raw XML → JS object (with DOCTYPE pre-check)
│   │   ├── validateHost.js       # Mandatory host-validation gate
│   │   ├── errorHandler.js       # Centralized, generic error responses
│   │   └── requestLogger.js      # Minimal request logging
│   ├── validators/
│   │   └── hostValidator.js      # Allow-list hostname/IPv4/IPv6 regex
│   ├── utils/
│   │   ├── xmlBuilder.js         # Builds <PingResponse>/<ErrorResponse>
│   │   ├── platform.js           # OS-specific ping flag selection
│   │   └── errors.js             # ValidationError / XmlSecurityError
│   ├── app.js                    # Express app assembly
│   ├── server.js                 # Server bootstrap
│   └── package.json
│
├── client/
│   ├── src/
│   │   ├── api/
│   │   │   └── pingApi.js        # Sole XML chokepoint on the frontend
│   │   ├── components/
│   │   │   ├── PingForm.jsx      # Input, button, loading/status states
│   │   │   └── XmlLog.jsx        # Wire-trace display panel
│   │   ├── App.jsx
│   │   ├── main.jsx
│   │   └── index.css
│   ├── index.html
│   ├── vite.config.js            # Dev proxy: /api → localhost:3001
│   └── package.json
│
├── README.md
├── MANUAL_TESTING_GUIDE.md
└── postman_collection.json
```

---

## 5. Installation

Requires Node.js (v18+) and npm.

```bash
git clone <repository-url>
cd ping-checker-app

# Backend dependencies
cd server
npm install

# Frontend dependencies
cd ../client
npm install
```

---

## 6. Running the Backend

```bash
cd server
npm start
```

Expected output:
```
Ping-checker server listening on port 3001
```

The backend listens on port `3001` by default (configurable via the
`PORT` environment variable) and exposes a single endpoint:
`POST /api/ping`.

---

## 7. Running the Frontend

```bash
cd client
npm run dev
```

Expected output includes:
```
➜  Local:   http://localhost:5173/
```

Open `http://localhost:5173` in a browser. The Vite dev server proxies
any request to `/api/*` through to `http://localhost:3001`, so the
backend must be running for the frontend to function.

To build a production bundle instead:
```bash
npm run build
npm run preview
```

---

## 8. API Documentation

### `POST /api/ping`

Checks whether a host is reachable.

**Request**
- **Content-Type:** `application/xml` (required — any other content type
  is treated as an empty body)
- **Body:** `<PingRequest>` element containing a single `<host>` child
  element with a hostname, IPv4, or IPv6 address as its text content.

**Response**
- **Content-Type:** `application/xml; charset=utf-8` (always, for both
  success and error responses)
- **Success (`200 OK`):** `<PingResponse>` with `<reachable>` (`true`/
  `false`) and a `<message>`.
- **Validation/security error (`400 Bad Request`):** `<ErrorResponse>`
  with a safe, specific `<message>` (e.g. invalid host format, or a
  DOCTYPE rejection).
- **Unexpected/internal error (`500 Internal Server Error`):**
  `<ErrorResponse>` with a fixed, generic `<message>` — never any
  internal detail.

---

## 9. XML Request Example

```xml
<?xml version="1.0" encoding="UTF-8"?>
<PingRequest>
  <host>192.168.1.1</host>
</PingRequest>
```

Compact form (equally valid — whitespace/formatting is not required):
```xml
<PingRequest><host>example.com</host></PingRequest>
```

---

## 10. XML Response Example

**Reachable host:**
```xml
<PingResponse><reachable>true</reachable><message>Host is reachable</message></PingResponse>
```

**Unreachable host:**
```xml
<PingResponse><reachable>false</reachable><message>Host is unreachable</message></PingResponse>
```

**Validation error:**
```xml
<ErrorResponse><message>Invalid host format</message></ErrorResponse>
```

**Internal error (generic, by design):**
```xml
<ErrorResponse><message>An error occurred</message></ErrorResponse>
```

---

## 11. Security Risks

This assignment specifically targeted the following risk categories:

1. **Command Injection** — executing OS commands built from unsanitized
   user input, allowing an attacker to run arbitrary commands alongside
   (or instead of) the intended `ping` command.
2. **XXE (XML External Entity) Injection** — an XML parser resolving
   externally- or maliciously-declared entities, enabling local file
   disclosure, Server-Side Request Forgery (SSRF), or denial-of-service
   ("billion laughs") attacks.
3. **Flag Injection** — a value that, while not a shell-injection vector,
   is interpreted as a command-line *option* by the invoked binary itself
   (e.g. a hostname value of `-c 999999`).
4. **Denial of Service via oversized input** — either an oversized request
   body or an oversized individual field value, intended to exhaust server
   resources.
5. **Information Disclosure via error responses** — returning stack
   traces, file paths, OS details, or library/version information to the
   client, which materially aids an attacker in fingerprinting and
   further attacking the system.

---

## 12. Security Mitigations

| Risk | Mitigation |
|---|---|
| Command Injection | `execFile()` with a fixed command name and an array of arguments — no shell is ever spawned |
| Flag Injection | Allow-list validation rejects any host value starting with `-` |
| XXE / DTD / External Entities | Application-level rejection of any `DOCTYPE` declaration, plus a parser with no filesystem/network I/O capability and `processEntities: false` |
| Oversized payloads | `express.text({ limit: '10kb' })` body-size cap, plus a 253-character ceiling on the host value itself |
| Information Disclosure | Centralized error handler that only ever returns author-written or fixed generic messages to the client; full detail logged server-side only |
| Invalid/malformed input reaching execution logic | Mandatory `validateHost` middleware gate between XML parsing and the controller — no request reaches `pingService`/`child_process` without first passing strict validation |

---

## 13. Secure XML Configuration

The backend uses `fast-xml-parser`, a pure-JavaScript XML parser, configured
in `server/config/xmlConfig.js`:

```js
const parserOptions = {
  ignoreAttributes: true,
  parseTagValue: false,
  processEntities: false,
};
```

- **`ignoreAttributes: true`** — the application's XML schema uses only
  element text content, never attributes, so attribute parsing is
  unnecessary surface area.
- **`parseTagValue: false`** — prevents values like `"true"`/`"false"` or
  numeric-looking strings from being silently coerced to booleans/numbers,
  keeping downstream types predictable.
- **`processEntities: false`** — disables *all* entity substitution
  (predefined XML entities and any DOCTYPE-declared internal entities).
  The application's schema never legitimately needs entity substitution,
  so the mechanism is disabled outright rather than merely trusted to
  behave safely.

In addition to the parser configuration, `server/middleware/xmlBodyParser.js`
rejects any request body containing a `DOCTYPE` declaration — matched via
`DOCTYPE_PATTERN` (`/<!\s*DOCTYPE/i`, tolerant of whitespace variations) —
**before** the body is ever handed to the parser. See Section 15 for the
full rationale.

---

## 14. Command Injection Protection

### Why `exec("ping " + host)` is dangerous

`child_process.exec()` spawns a shell (`/bin/sh` on Unix, `cmd.exe` on
Windows) and passes it a single string to interpret. Any shell
metacharacter in that string — `;`, `&&`, `||`, `|`, backticks, `$()`,
newlines — is interpreted by the **shell itself** before the intended
`ping` binary even runs. Building that string via concatenation with
user-supplied input means a host value such as:

```
127.0.0.1; cat /etc/passwd
```

causes the shell to execute **both** `ping ... 127.0.0.1` **and**
`cat /etc/passwd` — a second, entirely unrelated command with no
connection to the ping functionality at all.

### Why `execFile()` is safer

`server/services/pingService.js` uses:

```js
execFile('ping', [...args, host], { timeout: PING_TIMEOUT_MS }, callback);
```

`execFile()` does **not** spawn a shell (as long as `{ shell: true }` is
never passed, which it isn't here). It invokes the named binary directly,
and the argument list is passed as an **array** — each element is
delivered to the OS as one literal, indivisible argument. There is no
shell present to re-interpret metacharacters, so a host value containing
`;`, `` ` ``, `$()`, etc. has no special meaning in this execution model —
it would simply be treated as a single (and by that point,
already-validated) literal string.

This is a **structural** fix, not merely a filtering one: even if input
validation were somehow bypassed, `execFile` alone prevents shell
re-interpretation. Combined with `hostValidator.js`'s allow-list check
(Section 16), this is defense-in-depth — both layers would need to fail
simultaneously for injection to succeed.

### Flag injection

A related but distinct concern: even under `execFile`, a value starting
with `-` (e.g. `-c 999999`) would still be interpreted as a command-line
**flag** by the `ping` binary itself, independent of any shell. This is
addressed separately in `hostValidator.js` by explicitly rejecting any
host value with a leading hyphen.

---

## 15. XXE Protection

### Why the parser is safe

The backend uses `fast-xml-parser`, which is a pure-JavaScript
implementation with **no code path that performs filesystem or network
I/O while parsing**. Unlike parsers built on native libraries (e.g.
libxml2-based parsers), it has no mechanism to "fetch" a `SYSTEM`/`PUBLIC`
external entity even in principle. Its DOCTYPE reader unconditionally
rejects external entity declarations and parameter (`%`) entity
declarations at parse time — this is a hard, structural check, not a
configurable behavior dependent on an option being set correctly.

### Two-layer defense

**Layer 1 — Application-level rejection (`xmlBodyParser.js` +
`DOCTYPE_PATTERN`):** any request body containing a `DOCTYPE` declaration
is rejected outright, before it is ever handed to the parser. This is a
**blanket policy** — it rejects all DOCTYPEs, including ones with only
harmless internal entities, because the application's schema
(`<PingRequest><host>...</host></PingRequest>`) never legitimately needs a
DOCTYPE at all. This ensures the protection does not depend solely on
parser-internal behavior, however well-established.

**Layer 2 — Parser configuration (`processEntities: false`):** disables
all entity substitution as a second, independent layer, and the parser
additionally enforces its own built-in limits on entity size and expansion
depth, which would bound a "billion laughs" style exponential-expansion
attack even if entity processing were somehow active.

### What this prevents

- **Local file disclosure** via `<!ENTITY xxe SYSTEM "file:///etc/passwd">`
- **SSRF** via `<!ENTITY xxe SYSTEM "http://internal-service/...">`
- **Denial of service** via nested/recursive entity expansion
  ("billion laughs")
- **Parameter entity** based variants of the above

---

## 16. Input Validation

`server/validators/hostValidator.js` implements strict **allow-list**
validation — the host value must positively match one of three patterns,
rather than being checked against a list of disallowed characters:

- **Hostname** — RFC 1123-style: dot-separated labels, 1–63 alphanumeric/
  hyphen characters per label, no leading/trailing hyphen, ≤253 characters
  total.
- **IPv4** — exactly four dot-separated octets, each 0–255.
- **IPv6** — including `::` zero-compression shorthand, each group 1–4
  hex digits.

Additional checks applied before the pattern match:
- **Type/emptiness** — must be a non-empty string.
- **Length ceiling** — rejected outright above 253 characters, both as a
  sanity check and to avoid feeding pathologically long input into the
  regex engine.
- **Whitespace** — any whitespace character anywhere in the value causes
  rejection.
- **Leading hyphen** — rejected specifically to prevent flag injection
  (see Section 14).

This validation is enforced by `server/middleware/validateHost.js`, which
sits between XML parsing and the controller in the route chain
(`server/routes/pingRoutes.js`). No request reaches the controller — and
therefore no value reaches `pingService`/`child_process` — without first
passing this gate.

---

## 17. Error Handling

`server/middleware/errorHandler.js` is the **single, centralized** place
in the application allowed to write an error response to the client. Every
thrown or forwarded error (`next(err)`) — from XML parsing, validation, or
unexpected exceptions — passes through it.

Two custom error types (`server/utils/errors.js`) distinguish expected,
author-written failures from arbitrary/unknown ones:
- **`ValidationError`** (and its subtype `XmlSecurityError`) — the message
  was written by the application itself (e.g. `"Invalid host format"`),
  contains no internals, and is safe to return to the client as-is.
- Anything else — unexpected exceptions, parser internals, OS-level
  errors — is **not** trusted for client display.

Behavior:
- `ValidationError`/`XmlSecurityError` → `400 Bad Request`, the
  error's own (safe) message.
- Everything else → `500 Internal Server Error`, the fixed generic message
  `"An error occurred"`.
- In all cases, the **full** error detail (name, message, stack trace) is
  logged server-side via `console.error` — nothing is lost for debugging
  purposes, it simply never crosses into the HTTP response.

---

## 18. Information Disclosure Protection

The following are **never** present in any client-facing response, under
any error condition:
- Stack traces
- Filesystem paths
- Node.js/library version or internal module names
- Raw `child_process` stderr/exit codes
- OS-identifying details
- Default Express/Node HTML error pages (every response — success or
  error — explicitly sets `Content-Type: application/xml`)

This is enforced architecturally rather than by convention: because
`errorHandler.js` is the *only* code path permitted to write an error
response, and it only ever emits an author-written safe message or the
fixed generic string, there is no route by which internal detail could
leak — no individual catch block needs to "remember" to sanitize its
output.

---

## 19. Testing Instructions

Full test documentation is provided separately:

- **`MANUAL_TESTING_GUIDE.md`** — complete manual testing guide covering
  curl and Postman instructions, example XML requests/responses, and 42
  documented test cases across eight categories (Normal Requests, Invalid
  Hostnames, Invalid IP Addresses, Command Injection Attempts, XXE
  Attacks, Malformed XML, Large Payloads, Error Handling), each with an
  expected result and an explanation of why it should pass or fail.
- **`postman_collection.json`** — a ready-to-import Postman collection
  mirroring the same eight categories, with pre-filled XML payloads and
  automated test-script assertions for each request, runnable via
  Postman's Collection Runner for a pass/fail summary.

Refer to `MANUAL_TESTING_GUIDE.md` for the complete list of payloads,
expected HTTP status codes, expected XML response bodies, and the security
rationale behind each expected outcome.
