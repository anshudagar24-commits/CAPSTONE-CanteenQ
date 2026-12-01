const User = require('../models/User');
const { AppError, asyncHandler } = require('../middleware/errorHandler');
const {
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
  hashToken,
  getRefreshTokenExpiryDate,
} = require('../utils/tokens');

const MAX_REFRESH_TOKENS = 5;

function pruneAndPushRefreshToken(user, refreshToken) {
  const now = new Date();
  const validTokens = (user.refreshTokens || []).filter((t) => t.expiresAt > now);
  validTokens.push({
    tokenHash: hashToken(refreshToken),
    expiresAt: getRefreshTokenExpiryDate(refreshToken),
    createdAt: now,
  });
  user.refreshTokens = validTokens.slice(-MAX_REFRESH_TOKENS);
}

const register = asyncHandler(async (req, res) => {
  const { name, email, password, campusId, role } = req.body || {};

  if (role && role !== 'student') {
    throw new AppError(
      'Public registration only creates student accounts. Contact an admin for staff or admin access.',
      403
    );
  }

  if (!name || !email || !password) {
    throw new AppError('Name, email, and password are required', 400);
  }

  if (typeof password !== 'string' || password.length < 6) {
    throw new AppError('Password must be at least 6 characters', 400);
  }

  const normalizedEmail = String(email).trim().toLowerCase();
  const existing = await User.findOne({ email: normalizedEmail });
  if (existing) {
    throw new AppError('An account with this email already exists', 409);
  }

  const passwordHash = await User.hashPassword(password);
  const user = new User({
    name: String(name).trim(),
    email: normalizedEmail,
    passwordHash,
    role: 'student',
    campusId: campusId ? String(campusId).trim() : '',
  });

  const accessToken = signAccessToken(user);
  const refreshToken = signRefreshToken(user);
  pruneAndPushRefreshToken(user, refreshToken);
  await user.save();

  res.status(201).json({
    user: user.toPublicJSON(),
    accessToken,
    refreshToken,
  });
});

const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) {
    throw new AppError('Email and password are required', 400);
  }

  const normalizedEmail = String(email).trim().toLowerCase();
  const user = await User.findOne({ email: normalizedEmail }).select('+passwordHash +refreshTokens');
  if (!user) {
    throw new AppError('Invalid email or password', 401);
  }

  if (!user.isActive) {
    throw new AppError('Your account has been deactivated. Contact an administrator.', 403);
  }

  const isValid = await user.comparePassword(String(password));
  if (!isValid) {
    throw new AppError('Invalid email or password', 401);
  }

  const accessToken = signAccessToken(user);
  const refreshToken = signRefreshToken(user);
  pruneAndPushRefreshToken(user, refreshToken);
  await user.save();

  res.json({
    user: user.toPublicJSON(),
    accessToken,
    refreshToken,
  });
});

const refresh = asyncHandler(async (req, res) => {
  const { refreshToken } = req.body || {};
  if (!refreshToken || typeof refreshToken !== 'string') {
    throw new AppError('Refresh token is required', 400);
  }

  let decoded;
  try {
    decoded = verifyRefreshToken(refreshToken);
  } catch (_err) {
    throw new AppError('Invalid or expired refresh token', 401);
  }

  if (decoded.type !== 'refresh') {
    throw new AppError('Invalid token type', 401);
  }

  const user = await User.findById(decoded.sub).select('+refreshTokens');
  if (!user || !user.isActive) {
    throw new AppError('Account not found or deactivated', 401);
  }

  const presentedHash = hashToken(refreshToken);
  const now = new Date();
  const matchingIndex = (user.refreshTokens || []).findIndex(
    (t) => t.tokenHash === presentedHash && t.expiresAt > now
  );

  if (matchingIndex === -1) {
    throw new AppError('Refresh token has been revoked or expired', 401);
  }

  // Rotate refresh token
  user.refreshTokens.splice(matchingIndex, 1);
  const newAccessToken = signAccessToken(user);
  const newRefreshToken = signRefreshToken(user);
  pruneAndPushRefreshToken(user, newRefreshToken);
  await user.save();

  res.json({
    user: user.toPublicJSON(),
    accessToken: newAccessToken,
    refreshToken: newRefreshToken,
  });
});

const logout = asyncHandler(async (req, res) => {
  const { refreshToken } = req.body || {};
  if (refreshToken && typeof refreshToken === 'string') {
    try {
      const decoded = verifyRefreshToken(refreshToken);
      const user = await User.findById(decoded.sub).select('+refreshTokens');
      if (user) {
        const targetHash = hashToken(refreshToken);
        user.refreshTokens = (user.refreshTokens || []).filter(
          (t) => t.tokenHash !== targetHash
        );
        await user.save();
      }
    } catch (_err) {
      // Ignore invalid token on logout so logout always succeeds cleanly
    }
  }

  res.json({ message: 'Logged out successfully' });
});

const me = asyncHandler(async (req, res) => {
  res.json({ user: req.user.toPublicJSON() });
});

module.exports = {
  register,
  login,
  refresh,
  logout,
  me,
};
