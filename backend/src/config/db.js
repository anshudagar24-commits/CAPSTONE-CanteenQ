const mongoose = require('mongoose');
const env = require('./env');

async function connectDB(uri = env.MONGO_URI) {
  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }

  mongoose.set('strictQuery', true);
  const conn = await mongoose.connect(uri);
  return conn.connection;
}

module.exports = { connectDB };
