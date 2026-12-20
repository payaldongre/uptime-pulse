const Job = require('../models/Job');
const Ping = require('../models/Ping');
const { createHttpError } = require('../middleware/errorHandler');

// Records a heartbeat for the job that owns the token and refreshes its lastPingAt timestamp.
async function recordPing(req, res) {
  const job = await Job.findOne({ pingToken: req.params.token });

  if (!job) {
    throw createHttpError(404, 'Unknown ping token');
  }

  const now = new Date();
  await Ping.create({ jobId: job._id, receivedAt: now });

  // The same "now" goes on the ping and the job, so history and countdown always agree.
  // A paused job still gets its history updated but keeps isPaused set to true.
  job.lastPingAt = now;
  await job.save();

  res.json({ ok: true });
}

module.exports = { recordPing };
