// api/pingApi.js
//
// This is the ONLY place on the frontend that builds outgoing XML or
// parses incoming XML. Concentrating both here — rather than letting the
// component build request strings or parse responses itself — mirrors the
// backend's "single chokepoint" pattern (xmlBodyParser.js / xmlBuilder.js)
// and means there's exactly one place to look if the wire format ever
// changes.
//
// No JSON is used anywhere in this module: requests are built as literal
// XML strings, sent with Content-Type: application/xml, and responses are
// parsed with the browser's native DOMParser rather than any JSON parsing
// path.

// Escapes text before it's interpolated into a hand-built XML string.
// Even though the backend performs the authoritative validation, the
// frontend should never emit structurally-broken XML just because a user
// typed a character like '<' or '&' into the input — escaping here keeps
// the request well-formed regardless of input content.
function escapeXml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function buildPingRequestXml(host) {
  return `<?xml version="1.0" encoding="UTF-8"?>\n<PingRequest><host>${escapeXml(
    host
  )}</host></PingRequest>`;
}

// Parses either a <PingResponse> (success/failure result) or an
// <ErrorResponse> (validation/server error) — both are XML shapes the
// backend can legitimately return. Uses the browser's native DOMParser,
// which does not fetch external resources or process a DTD for this kind
// of parse, so no extra XML-security configuration is needed on this side
// — unlike the backend, this parser is never handed anything the browser
// itself didn't already treat as same-origin response data.
function parseResponseXml(xmlText) {
  const doc = new DOMParser().parseFromString(xmlText, 'application/xml');

  const parserError = doc.querySelector('parsererror');
  if (parserError) {
    return { reachable: null, message: 'Received an unreadable response from the server.' };
  }

  const pingResponse = doc.querySelector('PingResponse');
  if (pingResponse) {
    const reachableText = pingResponse.querySelector('reachable')?.textContent;
    const message = pingResponse.querySelector('message')?.textContent ?? '';
    return { reachable: reachableText === 'true', message };
  }

  const errorResponse = doc.querySelector('ErrorResponse');
  if (errorResponse) {
    const message = errorResponse.querySelector('message')?.textContent ?? 'Request failed.';
    return { reachable: null, message };
  }

  return { reachable: null, message: 'Unexpected response format.' };
}

async function checkHost(host) {
  const requestXml = buildPingRequestXml(host);

  const response = await fetch('/api/ping', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/xml',
    },
    body: requestXml,
  });

  const responseXml = await response.text();
  const parsed = parseResponseXml(responseXml);

  return {
    requestXml,
    responseXml,
    ok: response.ok,
    status: response.status,
    ...parsed,
  };
}

export { checkHost };
