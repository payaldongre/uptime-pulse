require('dotenv').config();

const app = require('./app');
const connectDB = require('./config/db');

const PORT = process.env.PORT || 5000;

// Connects to MongoDB first so the API never accepts requests without a working database.
async function startServer() {
  try {
    await connectDB();

    // Tell the developer which address is ready to accept requests.
    app.listen(PORT, () => {
      console.log(`Heartbeat Monitor API running at http://localhost:${PORT}`);
    });
  } catch (error) {
    console.error('Could not start server:', error.message);
    process.exit(1);
  }
}

startServer();
