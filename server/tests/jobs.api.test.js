process.env.BASE_URL = 'http://localhost:5000';

const os = require('os');
const request = require('supertest');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const app = require('../src/app');
const Job = require('../src/models/Job');
const Ping = require('../src/models/Ping');

jest.setTimeout(120000);

let mongoServer;

// Starts a throwaway MongoDB instance so tests never touch the developer's real database.
beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();

  // Jest's sandbox blocks the MongoDB driver's default dynamic import of "os", which leaves
  // client metadata empty. Passing Node's built-in os module keeps the connection handshake valid.
  await mongoose.connect(mongoServer.getUri(), { runtimeAdapters: { os } });
});

// Clears jobs and pings between tests so each test starts from the same empty state.
afterEach(async () => {
  await Job.deleteMany({});
  await Ping.deleteMany({});
});

// Stops the database and connection so Jest can exit cleanly.
afterAll(async () => {
  await mongoose.disconnect();

  if (mongoServer) {
    await mongoServer.stop();
  }
});

// Creates a valid job through the API and returns it for tests that need an existing job.
async function createJob(overrides = {}) {
  const response = await request(app)
    .post('/api/jobs')
    .send({
      name: 'Nightly backup',
      intervalMinutes: 60,
      graceMinutes: 5,
      ...overrides,
    });

  expect(response.status).toBe(201);
  return response.body;
}

// Returns valid editable fields for update requests used in routing and error tests.
function validUpdateBody() {
  return { name: 'Updated backup', intervalMinutes: 30, graceMinutes: 5 };
}

describe('GET /api/health', () => {
  // The health endpoint should confirm the API is alive without touching any job data.
  test('returns an ok status', async () => {
    const response = await request(app).get('/api/health');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: 'ok' });
  });
});

describe('POST /api/jobs', () => {
  // A valid request should create the job, generate its token, and compute its first status.
  test('creates a job with a ping URL and pending status', async () => {
    const response = await request(app).post('/api/jobs').send({
      name: '  Nightly backup  ',
      intervalMinutes: 60,
      graceMinutes: 5,
    });

    expect(response.status).toBe(201);
    expect(response.body.name).toBe('Nightly backup');
    expect(response.body.intervalMinutes).toBe(60);
    expect(response.body.graceMinutes).toBe(5);
    expect(response.body.isPaused).toBe(false);
    expect(response.body.lastPingAt).toBeNull();
    expect(response.body.status).toBe('pending');
    expect(response.body.pingToken).toMatch(/^[a-f0-9]{24}$/);
    expect(response.body.pingUrl).toBe(
      `http://localhost:5000/ping/${response.body.pingToken}`
    );
    expect(new Date(response.body.nextDeadline).getTime()).toBe(
      new Date(response.body.createdAt).getTime() + 60 * 60 * 1000
    );
  });

  // Omitting optional fields should leave the schema defaults in charge.
  test('uses default grace minutes and paused state when omitted', async () => {
    const response = await request(app).post('/api/jobs').send({
      name: 'Hourly report',
      intervalMinutes: 60,
    });

    expect(response.status).toBe(201);
    expect(response.body.graceMinutes).toBe(5);
    expect(response.body.isPaused).toBe(false);
  });

  // Missing required fields should produce a 400 and tell the client exactly what is missing.
  test('rejects missing required fields with readable details', async () => {
    const response = await request(app).post('/api/jobs').send({});

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      error: 'Validation failed',
      details: ['Name is required', 'Interval is required'],
    });
    expect(await Job.countDocuments()).toBe(0);
  });

  // Out-of-range and non-integer values should all be reported in one response.
  test('rejects invalid values with readable details', async () => {
    const response = await request(app).post('/api/jobs').send({
      name: 'A',
      intervalMinutes: 12.5,
      graceMinutes: -1,
    });

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      error: 'Validation failed',
      details: [
        'Name must be between 2 and 60 characters',
        'Interval must be a whole number between 1 and 10080',
        'Grace must be a whole number between 0 and 1440',
      ],
    });
    expect(await Job.countDocuments()).toBe(0);
  });

  // Boundary values are inclusive limits: intervalMinutes 1 and 10080, and graceMinutes 0 and 1440.
  test('accepts the boundary values for interval and grace minutes', async () => {
    const intervalOne = await request(app).post('/api/jobs').send({
      name: 'One minute job',
      intervalMinutes: 1,
      graceMinutes: 0,
    });

    expect(intervalOne.status).toBe(201);
    expect(intervalOne.body.intervalMinutes).toBe(1);
    expect(intervalOne.body.graceMinutes).toBe(0);

    const intervalMax = await request(app).post('/api/jobs').send({
      name: 'Max interval job',
      intervalMinutes: 10080,
      graceMinutes: 1440,
    });

    expect(intervalMax.status).toBe(201);
    expect(intervalMax.body.intervalMinutes).toBe(10080);
    expect(intervalMax.body.graceMinutes).toBe(1440);

    expect(await Job.countDocuments()).toBe(2);
  });

  // Clients must not be able to choose tokens or write server-managed fields directly.
  test('ignores fields that clients must not set', async () => {
    const response = await request(app).post('/api/jobs').send({
      name: 'Safe job',
      intervalMinutes: 30,
      pingToken: 'chosen-by-client',
      isPaused: true,
      lastPingAt: '2020-01-01T00:00:00.000Z',
    });

    expect(response.status).toBe(201);
    expect(response.body.pingToken).not.toBe('chosen-by-client');
    expect(response.body.isPaused).toBe(false);
    expect(response.body.lastPingAt).toBeNull();
  });
});

describe('GET /api/jobs', () => {
  // The list endpoint should compute every status on read and include each next deadline.
  test('lists jobs with computed status and nextDeadline', async () => {
    const upJob = await createJob({ name: 'Up job' });
    const lateJob = await createJob({ name: 'Late job' });
    const downJob = await createJob({ name: 'Down job' });
    const pendingJob = await createJob({ name: 'Pending job' });
    const pausedJob = await createJob({ name: 'Paused job' });

    const minute = 60 * 1000;
    const now = Date.now();

    await Job.updateOne(
      { _id: upJob._id },
      { $set: { lastPingAt: new Date(now - 10 * minute) } },
      { timestamps: false }
    );
    await Job.updateOne(
      { _id: lateJob._id },
      { $set: { lastPingAt: new Date(now - 63 * minute) } },
      { timestamps: false }
    );
    await Job.updateOne(
      { _id: downJob._id },
      { $set: { lastPingAt: new Date(now - 70 * minute) } },
      { timestamps: false }
    );
    await Job.updateOne(
      { _id: pausedJob._id },
      { $set: { isPaused: true } },
      { timestamps: false }
    );

    const response = await request(app).get('/api/jobs');

    expect(response.status).toBe(200);
    expect(response.body).toHaveLength(5);

    const jobsByName = {};
    for (const job of response.body) {
      jobsByName[job.name] = job;
    }

    expect(jobsByName['Up job'].status).toBe('up');
    expect(jobsByName['Late job'].status).toBe('late');
    expect(jobsByName['Down job'].status).toBe('down');
    expect(jobsByName['Pending job'].status).toBe('pending');
    expect(jobsByName['Paused job'].status).toBe('paused');

    expect(jobsByName['Up job'].nextDeadline).toBe(
      new Date(now - 10 * minute + 60 * minute).toISOString()
    );
    expect(jobsByName['Pending job'].nextDeadline).toBe(
      pendingJob.nextDeadline
    );
    expect(jobsByName['Up job'].pingUrl).toBe(
      `http://localhost:5000/ping/${upJob.pingToken}`
    );
  });
});

describe('GET /api/jobs/:id', () => {
  // The detail endpoint should return the job plus only its 20 newest pings, newest first.
  test('returns one job with its latest 20 pings', async () => {
    const job = await createJob();
    const now = Date.now();

    const pingDocs = Array.from({ length: 25 }, (_, index) => ({
      jobId: job._id,
      receivedAt: new Date(now - (25 - index) * 60 * 1000),
    }));
    await Ping.insertMany(pingDocs);

    const response = await request(app).get(`/api/jobs/${job._id}`);

    expect(response.status).toBe(200);
    expect(response.body.name).toBe('Nightly backup');
    expect(response.body.status).toBe('pending');
    expect(response.body.pings).toHaveLength(20);
    expect(new Date(response.body.pings[0].receivedAt).getTime()).toBe(
      pingDocs[24].receivedAt.getTime()
    );
    expect(new Date(response.body.pings[19].receivedAt).getTime()).toBe(
      pingDocs[5].receivedAt.getTime()
    );
  });

  // A well-formed id that matches no document should produce a clear 404.
  test('returns 404 when the job does not exist', async () => {
    const missingId = new mongoose.Types.ObjectId().toString();

    const response = await request(app).get(`/api/jobs/${missingId}`);

    expect(response.status).toBe(404);
    expect(response.body).toEqual({ error: 'Job not found' });
  });
});

describe('PUT /api/jobs/:id', () => {
  // An update should change only the editable fields and keep the stored job in sync.
  test('updates name, interval, and grace', async () => {
    const job = await createJob();

    const response = await request(app).put(`/api/jobs/${job._id}`).send({
      name: '  Weekly report  ',
      intervalMinutes: 120,
      graceMinutes: 0,
    });

    expect(response.status).toBe(200);
    expect(response.body.name).toBe('Weekly report');
    expect(response.body.intervalMinutes).toBe(120);
    expect(response.body.graceMinutes).toBe(0);
    expect(response.body.status).toBe('pending');

    const storedJob = await Job.findById(job._id);
    expect(storedJob.name).toBe('Weekly report');
    expect(storedJob.intervalMinutes).toBe(120);
    expect(storedJob.graceMinutes).toBe(0);
  });

  // Invalid update values should be rejected before they reach the database.
  test('rejects invalid update values', async () => {
    const job = await createJob();

    const response = await request(app)
      .put(`/api/jobs/${job._id}`)
      .send({ intervalMinutes: 0 });

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      error: 'Validation failed',
      details: ['Interval must be a whole number between 1 and 10080'],
    });

    const storedJob = await Job.findById(job._id);
    expect(storedJob.intervalMinutes).toBe(60);
  });

  // An update with nothing editable in it should explain what fields are accepted.
  test('rejects an update with no editable fields', async () => {
    const job = await createJob();

    const response = await request(app).put(`/api/jobs/${job._id}`).send({});

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      error: 'Validation failed',
      details: [
        'Provide at least one field to update: name, intervalMinutes, or graceMinutes',
      ],
    });
  });
});

describe('invalid job ids', () => {
  // Every route that takes an id should reject a malformed id before querying MongoDB.
  test('returns 400 for an invalid id on detail, update, pause, and delete', async () => {
    const badId = 'not-a-valid-object-id';

    const responses = await Promise.all([
      request(app).get(`/api/jobs/${badId}`),
      request(app).put(`/api/jobs/${badId}`).send(validUpdateBody()),
      request(app).patch(`/api/jobs/${badId}/pause`),
      request(app).delete(`/api/jobs/${badId}`),
    ]);

    for (const response of responses) {
      expect(response.status).toBe(400);
      expect(response.body).toEqual({ error: 'Invalid job id' });
    }
  });
});

describe('pings', () => {
  // A GET ping should save history, update lastPingAt, and make a new job show as up.
  test('GET /ping/:token records a ping and updates lastPingAt', async () => {
    const job = await createJob();
    const beforePing = Date.now();

    const response = await request(app).get(`/ping/${job.pingToken}`);
    const afterPing = Date.now();

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ ok: true });

    const storedJob = await Job.findById(job._id);
    const storedPings = await Ping.find({ jobId: job._id });

    expect(storedPings).toHaveLength(1);
    expect(storedJob.lastPingAt.getTime()).toBe(storedPings[0].receivedAt.getTime());
    expect(storedJob.lastPingAt.getTime()).toBeGreaterThanOrEqual(beforePing);
    expect(storedJob.lastPingAt.getTime()).toBeLessThanOrEqual(afterPing);

    const detailResponse = await request(app).get(`/api/jobs/${job._id}`);
    expect(detailResponse.body.status).toBe('up');
    expect(detailResponse.body.pings).toHaveLength(1);
  });

  // A POST ping should behave exactly like a GET ping.
  test('POST /ping/:token records a ping too', async () => {
    const job = await createJob();

    const response = await request(app).post(`/ping/${job.pingToken}`);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ ok: true });

    const storedJob = await Job.findById(job._id);
    expect(storedJob.lastPingAt).not.toBeNull();
    expect(await Ping.countDocuments({ jobId: job._id })).toBe(1);
  });

  // A paused job keeps its paused flag even though the ping is stored and lastPingAt moves.
  test('records pings for a paused job without changing the paused state', async () => {
    const job = await createJob();

    const pauseResponse = await request(app).patch(`/api/jobs/${job._id}/pause`);
    expect(pauseResponse.status).toBe(200);

    const pingResponse = await request(app).post(`/ping/${job.pingToken}`);
    expect(pingResponse.status).toBe(200);
    expect(pingResponse.body).toEqual({ ok: true });

    const storedJob = await Job.findById(job._id);
    expect(storedJob.isPaused).toBe(true);
    expect(storedJob.lastPingAt).not.toBeNull();
    expect(await Ping.countDocuments({ jobId: job._id })).toBe(1);

    const detailResponse = await request(app).get(`/api/jobs/${job._id}`);
    expect(detailResponse.body.status).toBe('paused');
  });

  // An unknown token should 404 on both methods and must not create any ping records.
  test('returns 404 for an unknown token on GET and POST', async () => {
    const getResponse = await request(app).get('/ping/not-a-real-token');
    const postResponse = await request(app).post('/ping/not-a-real-token');

    for (const response of [getResponse, postResponse]) {
      expect(response.status).toBe(404);
      expect(response.body).toEqual({ error: 'Unknown ping token' });
      expect(response.body.stack).toBeUndefined();
    }

    expect(await Ping.countDocuments()).toBe(0);
  });
});

describe('PATCH /api/jobs/:id/pause', () => {
  // Calling the pause endpoint twice should pause the job and then resume it.
  test('toggles isPaused on and off and recomputes status', async () => {
    const job = await createJob();

    const pausedResponse = await request(app).patch(`/api/jobs/${job._id}/pause`);
    expect(pausedResponse.status).toBe(200);
    expect(pausedResponse.body.isPaused).toBe(true);
    expect(pausedResponse.body.status).toBe('paused');

    const resumedResponse = await request(app).patch(`/api/jobs/${job._id}/pause`);
    expect(resumedResponse.status).toBe(200);
    expect(resumedResponse.body.isPaused).toBe(false);
    expect(resumedResponse.body.status).toBe('pending');

    const storedJob = await Job.findById(job._id);
    expect(storedJob.isPaused).toBe(false);
  });
});

describe('DELETE /api/jobs/:id', () => {
  // Deleting a job must remove its pings too, without touching another job's history.
  test('deletes a job and only its own pings', async () => {
    const jobToDelete = await createJob({ name: 'Job to delete' });
    const jobToKeep = await createJob({ name: 'Job to keep' });

    await Ping.insertMany([
      { jobId: jobToDelete._id },
      { jobId: jobToKeep._id },
    ]);

    const response = await request(app).delete(`/api/jobs/${jobToDelete._id}`);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      message: 'Job deleted',
      id: jobToDelete._id,
    });
    expect(await Job.findById(jobToDelete._id)).toBeNull();
    expect(await Ping.countDocuments({ jobId: jobToDelete._id })).toBe(0);
    expect(await Job.findById(jobToKeep._id)).not.toBeNull();
    expect(await Ping.countDocuments({ jobId: jobToKeep._id })).toBe(1);
  });
});

describe('error handling', () => {
  // Unknown routes should return JSON rather than Express's default HTML 404 page.
  test('returns JSON 404 for an unknown route', async () => {
    const response = await request(app).get('/api/does-not-exist');

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      error: 'Route not found: GET /api/does-not-exist',
    });
  });

  // Broken JSON should be treated as a client mistake, not an internal server error.
  test('returns 400 for malformed JSON', async () => {
    const response = await request(app)
      .post('/api/jobs')
      .set('Content-Type', 'application/json')
      .send('{"name": "Broken"');

    expect(response.status).toBe(400);
    expect(response.body).toEqual({ error: 'Invalid JSON body' });
  });

  // Unexpected failures should become a generic 500 and never expose internal messages.
  test('hides internal details behind a generic 500 response', async () => {
    const consoleSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    const jobId = new mongoose.Types.ObjectId().toString();
    const findSpy = jest
      .spyOn(Job, 'findById')
      .mockRejectedValueOnce(new Error('Sensitive database failure'));

    try {
      const response = await request(app).patch(`/api/jobs/${jobId}/pause`);

      expect(response.status).toBe(500);
      expect(response.body).toEqual({ error: 'Internal server error' });
      expect(JSON.stringify(response.body)).not.toContain('Sensitive database failure');
      expect(response.body.stack).toBeUndefined();
      expect(consoleSpy).toHaveBeenCalled();
    } finally {
      findSpy.mockRestore();
      consoleSpy.mockRestore();
    }
  });
});
