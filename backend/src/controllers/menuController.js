const MenuItem = require('../models/MenuItem');
const { AppError, asyncHandler } = require('../middleware/errorHandler');

const listMenuItems = asyncHandler(async (req, res) => {
  const { category, available, search, isVeg } = req.query;
  const filter = {};

  if (category && category !== 'All') {
    filter.category = category;
  }
  if (available === 'true') {
    filter.isAvailable = true;
  } else if (available === 'false') {
    filter.isAvailable = false;
  }
  if (isVeg === 'true') {
    filter.isVeg = true;
  } else if (isVeg === 'false') {
    filter.isVeg = false;
  }
  if (search && search.trim()) {
    const escaped = search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    filter.$or = [
      { name: { $regex: escaped, $options: 'i' } },
      { description: { $regex: escaped, $options: 'i' } },
    ];
  }

  const items = await MenuItem.find(filter).sort({ category: 1, name: 1 });
  res.json({
    items,
    categories: MenuItem.MENU_CATEGORIES,
  });
});

const getMenuItem = asyncHandler(async (req, res) => {
  const item = await MenuItem.findById(req.params.id);
  if (!item) {
    throw new AppError('Menu item not found', 404);
  }
  res.json({ item });
});

const createMenuItem = asyncHandler(async (req, res) => {
  const { name, description, category, price, isAvailable, isVeg, prepTimeMinutes } =
    req.body || {};

  if (!name || price === undefined || price === null) {
    throw new AppError('Name and price are required', 400);
  }

  const numericPrice = Number(price);
  if (Number.isNaN(numericPrice) || numericPrice < 0) {
    throw new AppError('Price must be a valid non-negative number', 400);
  }

  const item = await MenuItem.create({
    name: String(name).trim(),
    description: description ? String(description).trim() : '',
    category: category || 'Snacks',
    price: Number(numericPrice.toFixed(2)),
    isAvailable: isAvailable !== undefined ? Boolean(isAvailable) : true,
    isVeg: isVeg !== undefined ? Boolean(isVeg) : true,
    prepTimeMinutes: prepTimeMinutes ? Number(prepTimeMinutes) : 10,
    createdBy: req.user._id,
  });

  res.status(201).json({ item });
});

const updateMenuItem = asyncHandler(async (req, res) => {
  const item = await MenuItem.findById(req.params.id);
  if (!item) {
    throw new AppError('Menu item not found', 404);
  }

  const { name, description, category, price, isAvailable, isVeg, prepTimeMinutes } =
    req.body || {};

  if (name !== undefined) item.name = String(name).trim();
  if (description !== undefined) item.description = String(description).trim();
  if (category !== undefined) item.category = category;
  if (price !== undefined) {
    const numericPrice = Number(price);
    if (Number.isNaN(numericPrice) || numericPrice < 0) {
      throw new AppError('Price must be a valid non-negative number', 400);
    }
    item.price = Number(numericPrice.toFixed(2));
  }
  if (isAvailable !== undefined) item.isAvailable = Boolean(isAvailable);
  if (isVeg !== undefined) item.isVeg = Boolean(isVeg);
  if (prepTimeMinutes !== undefined) item.prepTimeMinutes = Number(prepTimeMinutes);

  await item.save();
  res.json({ item });
});

const toggleAvailability = asyncHandler(async (req, res) => {
  const item = await MenuItem.findById(req.params.id);
  if (!item) {
    throw new AppError('Menu item not found', 404);
  }

  if (req.body && req.body.isAvailable !== undefined) {
    item.isAvailable = Boolean(req.body.isAvailable);
  } else {
    item.isAvailable = !item.isAvailable;
  }

  await item.save();
  res.json({ item });
});

const deleteMenuItem = asyncHandler(async (req, res) => {
  const item = await MenuItem.findByIdAndDelete(req.params.id);
  if (!item) {
    throw new AppError('Menu item not found', 404);
  }
  res.json({ message: 'Menu item deleted successfully', id: item._id });
});

module.exports = {
  listMenuItems,
  getMenuItem,
  createMenuItem,
  updateMenuItem,
  toggleAvailability,
  deleteMenuItem,
};
