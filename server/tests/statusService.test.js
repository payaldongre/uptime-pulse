const { getJobStatus, getNextDeadline } = require('../src/services/statusService');

const CREATED_AT = new Date('2026-01-01T00:00:00.000Z');
const ONE_MINUTE_IN_MS = 60 * 1000;

// Builds a complete fake job so each test only has to state the fields it cares about.
function makeJob(overrides = {}) {
  return {
    createdAt: CREATED_AT,
    lastPingAt: null,
    intervalMinutes: 60,
    graceMinutes: 5,
    isPaused: false,
    ...overrides,
  };
}

// Returns a Date a number of minutes after the job was created, keeping test times readable.
function minutesAfterCreated(minutes) {
  return new Date(CREATED_AT.getTime() + minutes * ONE_MINUTE_IN_MS);
}

// Returns a Date exactly one millisecond after the given moment to test strict boundaries.
function oneMillisecondAfter(date) {
  return new Date(date.getTime() + 1);
}

describe('getJobStatus', () => {
  // A new job should be pending, not up, until its first ping arrives.
  test('returns pending before the first ping is due', () => {
    const job = makeJob();

    expect(getJobStatus(job, minutesAfterCreated(30))).toBe('pending');
  });

  // Exactly at the deadline is still on time, so a never-pinged job remains pending.
  test('returns pending exactly at the first deadline', () => {
    const job = makeJob();

    expect(getJobStatus(job, minutesAfterCreated(60))).toBe('pending');
  });

  // A job that pinged recently should be up before its next deadline.
  test('returns up after a ping and before the next deadline', () => {
    const job = makeJob({ lastPingAt: minutesAfterCreated(10) });

    expect(getJobStatus(job, minutesAfterCreated(30))).toBe('up');
  });

  // Reaching the deadline exactly is not late yet; a pinged job is still up.
  test('returns up exactly at the deadline', () => {
    const job = makeJob({ lastPingAt: minutesAfterCreated(10) });

    expect(getJobStatus(job, minutesAfterCreated(70))).toBe('up');
  });

  // One millisecond past the deadline starts the grace period.
  test('returns late one millisecond after the deadline', () => {
    const job = makeJob({ lastPingAt: minutesAfterCreated(10) });

    expect(getJobStatus(job, oneMillisecondAfter(minutesAfterCreated(70)))).toBe('late');
  });

  // The end of the grace period is inclusive, so the job is still late at that exact moment.
  test('returns late exactly at the end of the grace period', () => {
    const job = makeJob({ lastPingAt: minutesAfterCreated(10) });

    expect(getJobStatus(job, minutesAfterCreated(75))).toBe('late');
  });

  // One millisecond after the grace period ends, the job is down.
  test('returns down one millisecond after the grace period', () => {
    const job = makeJob({ lastPingAt: minutesAfterCreated(10) });

    expect(getJobStatus(job, oneMillisecondAfter(minutesAfterCreated(75)))).toBe('down');
  });

  // A paused job must always be paused, even when its last ping is long overdue.
  test('returns paused regardless of how old the last ping is', () => {
    const job = makeJob({
      isPaused: true,
      lastPingAt: minutesAfterCreated(10),
    });

    expect(getJobStatus(job, minutesAfterCreated(500))).toBe('paused');
  });

  // A paused job that has never pinged must also be paused, not pending.
  test('returns paused for a paused job that has never pinged', () => {
    const job = makeJob({ isPaused: true });

    expect(getJobStatus(job, minutesAfterCreated(500))).toBe('paused');
  });

  // With zero grace, a pinged job is up at the deadline and down immediately after it.
  test('skips late when grace is zero and the job has pinged', () => {
    const job = makeJob({
      lastPingAt: minutesAfterCreated(10),
      graceMinutes: 0,
    });

    expect(getJobStatus(job, minutesAfterCreated(70))).toBe('up');
    expect(getJobStatus(job, oneMillisecondAfter(minutesAfterCreated(70)))).toBe('down');
  });

  // With zero grace, a never-pinged job is pending at the deadline and down right after.
  test('skips late when grace is zero and the job has never pinged', () => {
    const job = makeJob({ graceMinutes: 0 });

    expect(getJobStatus(job, minutesAfterCreated(60))).toBe('pending');
    expect(getJobStatus(job, oneMillisecondAfter(minutesAfterCreated(60)))).toBe('down');
  });
});

describe('getNextDeadline', () => {
  // Before any ping, the first deadline is measured from when the job was created.
  test('uses createdAt when the job has never pinged', () => {
    const job = makeJob();

    expect(getNextDeadline(job)).toEqual(minutesAfterCreated(60));
  });

  // After a ping, the next deadline is measured from that ping, not from creation time.
  test('uses lastPingAt after the job has pinged', () => {
    const job = makeJob({ lastPingAt: minutesAfterCreated(10) });

    expect(getNextDeadline(job)).toEqual(minutesAfterCreated(70));
  });
});
