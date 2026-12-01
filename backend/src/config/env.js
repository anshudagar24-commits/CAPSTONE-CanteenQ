const dotenv = require('dotenv');
const path = require('path');

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const NODE_ENV = process.env.NODE_ENV || 'development';
const ACCESS_TOKEN_SECRET = process.env.ACCESS_TOKEN_SECRET || '';
const REFRESH_TOKEN_SECRET = process.env.REFRESH_TOKEN_SECRET || '';
const MONGO_URI = process.env.MONGO_URI || (NODE_ENV === 'production' ? '' : 'mongodb://127.0.0.1:27017/canteenq');
const CLIENT_URL = process.env.CLIENT_URL || (NODE_ENV === 'production' ? '' : 'http://localhost:5173');

if (NODE_ENV === 'production') {
  if (ACCESS_TOKEN_SECRET.length < 32 || REFRESH_TOKEN_SECRET.length < 32) {
    throw new Error('Production requires ACCESS_TOKEN_SECRET and REFRESH_TOKEN_SECRET of at least 32 characters each.');
  }
  if (!MONGO_URI) throw new Error('Production requires MONGO_URI.');
  if (!CLIENT_URL || /localhost|127\.0\.0\.1/.test(CLIENT_URL)) {
    throw new Error('Production requires CLIENT_URL set to the deployed frontend origin.');
  }
}

const env = {
  NODE_ENV,
  PORT: Number(process.env.PORT) || 5001,
  MONGO_URI,
  ACCESS_TOKEN_SECRET: ACCESS_TOKEN_SECRET || 'dev_access_secret_fallback',
  REFRESH_TOKEN_SECRET: REFRESH_TOKEN_SECRET || 'dev_refresh_secret_fallback',
  ACCESS_TOKEN_EXPIRES_IN: process.env.ACCESS_TOKEN_EXPIRES_IN || '15m',
  REFRESH_TOKEN_EXPIRES_IN: process.env.REFRESH_TOKEN_EXPIRES_IN || '7d',
  CLIENT_URL,
};

module.exports = env;
