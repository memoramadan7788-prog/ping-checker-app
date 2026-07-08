// routes/pingRoutes.js
//
// Declares the /api/ping route and defines the middleware order for it:
//   1. xmlBodyParser — parse inbound XML into req.parsedXml
//   2. validateHost  — mandatory gate; rejects anything that isn't a
//      plausible hostname/IPv4/IPv6 BEFORE the controller/service ever run
//   3. handlePingRequest — only reached with an already-validated host
// This ordering is deliberately explicit and visible here, rather than
// buried inside the controller, so it's obvious at a glance that no
// request can reach child_process without first passing validation.

const express = require('express');
const router = express.Router();

const xmlBodyParser = require('../middleware/xmlBodyParser');
const validateHost = require('../middleware/validateHost');
const { handlePingRequest } = require('../controllers/pingController');

router.post('/ping', xmlBodyParser, validateHost, handlePingRequest);

module.exports = router;
