const Job = require('../models/Job');
const Ping = require('../models/Ping');
const { getJobStatus, getNextDeadline } = require('../services/statusService');
const { createHttpError } = require('../middleware/errorHandler');

const OBJECT_ID_PATTERN = /^[a-fA-F0-9]{24}$/;

// Adds the fields the API computes on read, so stored jobs never contain a stale status.
function buildJobResponse(job, now = new Date()) {
  const jobObject = job.toObject();
  delete jobObject.__v;

  const baseUrl = (process.env.BASE_URL || 'http://localhost:5000').replace(/\/+$/, '');

  return {
    ...jobObject,
    pingUrl: `${baseUrl}/ping/${jobObject.pingToken}`,
    status: getJobStatus(jobObject, now),
    nextDeadline: getNextDeadline(jobObject),
  };
}

// Loads a job by id or throws a safe 400/404 error that the central error handler formats.
async function findJobOrThrow(id) {
  if (!OBJECT_ID_PATTERN.test(id)) {
    throw createHttpError(400, 'Invalid job id');
  }

  const job = await Job.findById(id);

  if (!job) {
    throw createHttpError(404, 'Job not found');
  }

  return job;
}

// Creates a new heartbeat job; validation middleware has already cleaned req.body.
async function createJob(req, res) {
  const job = await Job.create(req.body);
  res.status(201).json(buildJobResponse(job));
}

// Lists every job with a freshly computed status; one shared "now" keeps the list consistent.
async function listJobs(req, res) {
  const now = new Date();
  const jobs = await Job.find().sort({ createdAt: -1 });

  // Compute each job's status against the same moment in time.
  res.json(jobs.map((job) => buildJobResponse(job, now)));
}

// Returns one job together with its 20 most recent pings for the detail panel.
async function getJob(req, res) {
  const job = await findJobOrThrow(req.params.id);

  const pings = await Ping.find({ jobId: job._id })
    .sort({ receivedAt: -1, _id: -1 })
    .limit(20)
    .lean();

  res.json({ ...buildJobResponse(job), pings });
}

// Updates only the editable fields; validation middleware removes everything else from req.body.
async function updateJob(req, res) {
  const job = await findJobOrThrow(req.params.id);

  job.set(req.body);
  await job.save();

  res.json(buildJobResponse(job));
}

// Flips the paused flag on or off without touching ping history.
async function togglePause(req, res) {
  const job = await findJobOrThrow(req.params.id);

  job.isPaused = !job.isPaused;
  await job.save();

  res.json(buildJobResponse(job));
}

// Removes a job and all of its pings so no orphaned history is left behind.
async function deleteJob(req, res) {
  const job = await findJobOrThrow(req.params.id);

  await Ping.deleteMany({ jobId: job._id });
  await job.deleteOne();

  res.json({ message: 'Job deleted', id: job._id });
}

module.exports = {
  createJob,
  listJobs,
  getJob,
  updateJob,
  togglePause,
  deleteJob,
};
