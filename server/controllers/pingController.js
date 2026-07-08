// controllers/pingController.js
//
// Orchestration layer only: reads the ALREADY-VALIDATED host (set by
// validateHost.js middleware) and delegates execution to
// services/pingService.js and response formatting to utils/xmlBuilder.js.
//
// This controller deliberately never reads req.parsedXml directly anymore
// — it only trusts req.validatedHost, which is guaranteed to exist and be
// well-formed by the time this function runs, because validateHost.js
// runs earlier in the route chain (see routes/pingRoutes.js) and calls
// next(err) — skipping this controller entirely — for anything that
// fails validation. This keeps "only validated data reaches execution
// logic" enforceable by construction rather than by convention.

const pingService = require('../services/pingService');
const { buildPingResponse } = require('../utils/xmlBuilder');

async function handlePingRequest(req, res, next) {
  try {
    const result = await pingService.checkHost(req.validatedHost);

    const xmlResponse = buildPingResponse(result.reachable, result.message);
    res.status(200).type('application/xml').send(xmlResponse);
  } catch (err) {
    // Any unexpected failure (should be rare, since pingService already
    // resolves rather than rejects for ping-level failures) is forwarded
    // to the centralized error handler rather than handled here, keeping
    // this controller free of any response-writing logic for error cases.
    next(err);
  }
}

module.exports = {
  handlePingRequest,
};
