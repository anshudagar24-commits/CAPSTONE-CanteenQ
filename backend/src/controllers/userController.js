const User = require('../models/User');
const { AppError, asyncHandler } = require('../middleware/errorHandler');

const ALLOWED_ROLES = ['student', 'staff', 'admin'];

const listUsers = asyncHandler(async (req, res) => {
  const { role, search } = req.query;
  const filter = {};
  if (role && role !== 'all' && ALLOWED_ROLES.includes(role)) {
    filter.role = role;
  }
  if (search && search.trim()) {
    const escaped = search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    filter.$or = [
      { name: { $regex: escaped, $options: 'i' } },
      { email: { $regex: escaped, $options: 'i' } },
      { campusId: { $regex: escaped, $options: 'i' } },
    ];
  }

  const users = await User.find(filter).sort({ createdAt: -1 });
  res.json({ users: users.map((u) => u.toPublicJSON()) });
});

const createUserByAdmin = asyncHandler(async (req, res) => {
  const { name, email, password, role, campusId } = req.body || {};

  if (!name || !email || !password) {
    throw new AppError('Name, email, and password are required', 400);
  }
  if (typeof password !== 'string' || password.length < 6) {
    throw new AppError('Password must be at least 6 characters', 400);
  }

  const chosenRole = role || 'staff';
  if (!ALLOWED_ROLES.includes(chosenRole)) {
    throw new AppError(`Invalid role. Must be one of: ${ALLOWED_ROLES.join(', ')}`, 400);
  }

  const normalizedEmail = String(email).trim().toLowerCase();
  const existing = await User.findOne({ email: normalizedEmail });
  if (existing) {
    throw new AppError('An account with this email already exists', 409);
  }

  const passwordHash = await User.hashPassword(password);
  const user = await User.create({
    name: String(name).trim(),
    email: normalizedEmail,
    passwordHash,
    role: chosenRole,
    campusId: campusId ? String(campusId).trim() : '',
  });

  res.status(201).json({ user: user.toPublicJSON() });
});

const updateUserByAdmin = asyncHandler(async (req, res) => {
  const { role, isActive, name, campusId } = req.body || {};
  const user = await User.findById(req.params.id);
  if (!user) {
    throw new AppError('User not found', 404);
  }

  if (user._id.toString() === req.user._id.toString()) {
    if (isActive === false) {
      throw new AppError('You cannot deactivate your own admin account', 400);
    }
    if (role && role !== 'admin') {
      throw new AppError('You cannot demote your own admin account', 400);
    }
  }

  if (role !== undefined) {
    if (!ALLOWED_ROLES.includes(role)) {
      throw new AppError(`Invalid role. Must be one of: ${ALLOWED_ROLES.join(', ')}`, 400);
    }
    user.role = role;
  }
  if (isActive !== undefined) {
    user.isActive = Boolean(isActive);
  }
  if (name !== undefined) {
    user.name = String(name).trim();
  }
  if (campusId !== undefined) {
    user.campusId = String(campusId).trim();
  }

  await user.save();
  res.json({ user: user.toPublicJSON() });
});

module.exports = {
  listUsers,
  createUserByAdmin,
  updateUserByAdmin,
};
