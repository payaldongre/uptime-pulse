const express = require('express');
const { recordPing } = require('../controllers/pingController');

const router = express.Router();

// Both GET and POST are accepted because cron jobs and uptime tools use different defaults.
router.get('/:token', recordPing);
router.post('/:token', recordPing);

module.exports = router;
