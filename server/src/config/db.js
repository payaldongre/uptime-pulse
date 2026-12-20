const mongoose = require('mongoose');

// Opens the one MongoDB connection the API uses, so every model reads and writes the same database.
async function connectDB() {
  const mongoUri = process.env.MONGODB_URI;

  if (!mongoUri) {
    throw new Error('MONGODB_URI is missing. Copy .env.example to .env and set it.');
  }

  await mongoose.connect(mongoUri);
  console.log(`MongoDB connected: ${mongoose.connection.host}`);
}

module.exports = connectDB;
