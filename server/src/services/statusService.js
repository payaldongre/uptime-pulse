const MS_PER_MINUTE = 60 * 1000;

// Calculates when a job is next due so every status check uses the same deadline rule.
function getNextDeadline(job) {
  const referenceTime = new Date(job.lastPingAt || job.createdAt);
  const deadlineTime = referenceTime.getTime() + job.intervalMinutes * MS_PER_MINUTE;
  return new Date(deadlineTime);
}

// Derives the job's current status on read, so no status field or background timer is needed.
function getJobStatus(job, now = new Date()) {
  if (job.isPaused) {
    return 'paused';
  }

  const currentTime = new Date(now);
  const deadline = getNextDeadline(job);
  const graceDeadline = new Date(
    deadline.getTime() + job.graceMinutes * MS_PER_MINUTE
  );

  if (currentTime <= deadline) {
    return job.lastPingAt ? 'up' : 'pending';
  }

  if (currentTime <= graceDeadline) {
    return 'late';
  }

  return 'down';
}

module.exports = { getJobStatus, getNextDeadline };
