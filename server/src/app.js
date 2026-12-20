const express = require('express');
const cors = require('cors');
const jobRoutes = require('./routes/jobRoutes');
const pingRoutes = require('./routes/pingRoutes');
const { notFoundHandler, errorHandler } = require('./middleware/errorHandler');

const app = express();

app.disable('x-powered-by');
app.use(cors());
app.use(express.json());

// Confirms the API process is running; useful for a quick check before opening the dashboard.
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok' });
});

app.use('/api/jobs', jobRoutes);
app.use('/ping', pingRoutes);

// Any request that reached this point did not match a route.
app.use(notFoundHandler);

// Express recognizes this as the error handler because it takes four arguments.
app.use(errorHandler);

module.exports = app;
