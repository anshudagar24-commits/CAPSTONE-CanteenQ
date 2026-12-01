require('dotenv').config();

const mongoose = require('mongoose');
const User = require('../models/User');

async function resetAdminPassword() {
  const mongoUri = process.env.MONGO_URI;
  const password = process.env.RESET_ADMIN_PASSWORD;

  if (!mongoUri) {
    throw new Error('Set MONGO_URI to the production database connection string.');
  }
  if (!password || password.length < 12) {
    throw new Error('Set RESET_ADMIN_PASSWORD to a password at least 12 characters long.');
  }

  await mongoose.connect(mongoUri);
  try {
    const admin = await User.findOne({ email: 'admin@canteenq.edu', role: 'admin' });
    if (!admin) {
      throw new Error('No admin account with email admin@canteenq.edu was found.');
    }

    admin.passwordHash = await User.hashPassword(password);
    admin.refreshTokens = [];
    await admin.save();
    console.log('Admin password reset. Existing refresh sessions were revoked.');
  } finally {
    await mongoose.disconnect();
  }
}

resetAdminPassword().catch((error) => {
  console.error(`Admin password reset failed: ${error.message}`);
  process.exitCode = 1;
});
