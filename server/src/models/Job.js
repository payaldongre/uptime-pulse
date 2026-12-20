const crypto = require('crypto');
const mongoose = require('mongoose');

// Creates a random token for the job's private ping URL so the URL cannot be guessed.
function generatePingToken() {
  return crypto.randomBytes(12).toString('hex');
}

const jobSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Name is required'],
      trim: true,
      minlength: [2, 'Name must be at least 2 characters'],
      maxlength: [60, 'Name must be at most 60 characters'],
    },
    intervalMinutes: {
      type: Number,
      required: [true, 'Interval is required'],
      min: [1, 'Interval must be at least 1 minute'],
      max: [10080, 'Interval must be at most 10080 minutes'],
      validate: {
        validator: Number.isInteger,
        message: 'Interval must be a whole number',
      },
    },
    graceMinutes: {
      type: Number,
      default: 5,
      min: [0, 'Grace must be at least 0 minutes'],
      max: [1440, 'Grace must be at most 1440 minutes'],
      validate: {
        validator: Number.isInteger,
        message: 'Grace must be a whole number',
      },
    },
    pingToken: {
      type: String,
      required: true,
      unique: true,
      default: generatePingToken,
    },
    isPaused: {
      type: Boolean,
      default: false,
    },
    lastPingAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Job', jobSchema);
