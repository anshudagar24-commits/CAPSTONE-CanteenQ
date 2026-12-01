const mongoose = require('mongoose');
const MenuItem = require('../models/MenuItem');
const Order = require('../models/Order');
const { getNextSequence } = require('../models/Counter');
const { AppError, asyncHandler } = require('../middleware/errorHandler');
const {
  PICKUP_SLOTS,
  normalizePickupSlot,
  getSlotMeta,
  getTodayDateKey,
  formatTokenCode,
} = require('../utils/slots');
const {
  emitOrderCreated,
  emitOrderStatusUpdated,
  sanitizeOrderForBoard,
} = require('../socket');

async function computeSlotSummaryForDate(targetDate) {
  const agg = await Order.aggregate([
    { $match: { pickupDate: targetDate } },
    {
      $group: {
        _id: '$pickupSlot',
        totalOrders: { $sum: 1 },
        placedCount: {
          $sum: { $cond: [{ $eq: ['$status', 'placed'] }, 1, 0] },
        },
        preparingCount: {
          $sum: { $cond: [{ $eq: ['$status', 'preparing'] }, 1, 0] },
        },
        readyCount: {
          $sum: { $cond: [{ $eq: ['$status', 'ready'] }, 1, 0] },
        },
        dueCount: {
          $sum: { $cond: [{ $in: ['$status', ['placed', 'preparing']] }, 1, 0] },
        },
        totalItems: {
          $sum: {
            $reduce: {
              input: '$items',
              initialValue: 0,
              in: { $add: ['$$value', '$$this.quantity'] },
            },
          },
        },
      },
    },
  ]);

  const bySlot = new Map(agg.map((entry) => [entry._id, entry]));

  return PICKUP_SLOTS.map((slot) => {
    const counts = bySlot.get(slot.id);
    return {
      ...slot,
      totalOrders: counts ? counts.totalOrders : 0,
      placedCount: counts ? counts.placedCount : 0,
      preparingCount: counts ? counts.preparingCount : 0,
      readyCount: counts ? counts.readyCount : 0,
      dueCount: counts ? counts.dueCount : 0,
      totalItems: counts ? counts.totalItems : 0,
    };
  });
}

const getSlots = asyncHandler(async (req, res) => {
  const targetDate = req.query.date ? String(req.query.date) : getTodayDateKey();
  const slots = await computeSlotSummaryForDate(targetDate);
  res.json({ date: targetDate, slots });
});

const getLiveBoard = asyncHandler(async (req, res) => {
  const targetDate = req.query.date ? String(req.query.date) : getTodayDateKey();
  const orders = await Order.find({ pickupDate: targetDate })
    .sort({ statusUpdatedAt: -1, tokenNumber: 1 })
    .limit(100);

  const slots = await computeSlotSummaryForDate(targetDate);

  res.json({
    date: targetDate,
    orders: orders.map(sanitizeOrderForBoard),
    slots,
  });
});

const placeOrder = asyncHandler(async (req, res) => {
  const { items, pickupSlot, notes } = req.body || {};

  const normalizedSlot = normalizePickupSlot(pickupSlot);
  if (!normalizedSlot) {
    const validLabels = PICKUP_SLOTS.map((s) => `${s.id} (${s.label})`).join(', ');
    throw new AppError(`Invalid pickupSlot. Choose one of: ${validLabels}`, 400);
  }
  const slotMeta = getSlotMeta(normalizedSlot);

  if (!Array.isArray(items) || items.length === 0) {
    throw new AppError('Order must include at least one menu item', 400);
  }

  // Merge duplicate menuItemId entries and validate quantities
  const quantityMap = new Map();
  for (const entry of items) {
    const menuItemId = entry?.menuItemId || entry?.id || entry?._id;
    if (!menuItemId || !mongoose.Types.ObjectId.isValid(menuItemId)) {
      throw new AppError('Each order item must have a valid menuItemId', 400);
    }

    const qty = Number(entry.quantity);
    if (!Number.isInteger(qty) || qty < 1 || qty > 50) {
      throw new AppError('Item quantity must be an integer between 1 and 50', 400);
    }

    const key = String(menuItemId);
    const updatedQty = (quantityMap.get(key) || 0) + qty;
    if (updatedQty > 50) {
      throw new AppError('Total quantity for a single item cannot exceed 50', 400);
    }
    quantityMap.set(key, updatedQty);
  }

  const itemIds = Array.from(quantityMap.keys());
  const dbItems = await MenuItem.find({ _id: { $in: itemIds } });
  const dbItemMap = new Map(dbItems.map((m) => [m._id.toString(), m]));

  const orderItems = [];
  let serverTotal = 0;

  for (const [id, quantity] of quantityMap.entries()) {
    const menuItem = dbItemMap.get(id);
    if (!menuItem) {
      throw new AppError(`Menu item ${id} was not found`, 404);
    }
    if (!menuItem.isAvailable) {
      throw new AppError(`"${menuItem.name}" is currently unavailable`, 400);
    }

    const unitPrice = Number(menuItem.price);
    const lineTotal = Number((unitPrice * quantity).toFixed(2));
    serverTotal += lineTotal;

    orderItems.push({
      menuItem: menuItem._id,
      name: menuItem.name,
      unitPrice,
      quantity,
      lineTotal,
    });
  }

  const totalAmount = Number(serverTotal.toFixed(2));
  const pickupDate = getTodayDateKey();
  const tokenNumber = await getNextSequence(`order_token_${pickupDate}`);
  const tokenCode = formatTokenCode(tokenNumber);
  const now = new Date();

  const order = await Order.create({
    tokenNumber,
    tokenCode,
    pickupDate,
    pickupSlot: normalizedSlot,
    pickupSlotLabel: slotMeta.label,
    student: req.user._id,
    items: orderItems,
    totalAmount,
    status: 'placed',
    notes: notes ? String(notes).trim().slice(0, 200) : '',
    statusUpdatedAt: now,
    statusHistory: [
      {
        status: 'placed',
        changedAt: now,
        changedBy: req.user._id,
      },
    ],
  });

  const populatedOrder = await Order.findById(order._id).populate(
    'student',
    'name email role campusId'
  );

  emitOrderCreated(populatedOrder);

  res.status(201).json({ order: populatedOrder });
});

const getMyOrders = asyncHandler(async (req, res) => {
  const { status, date, pickupSlot } = req.query;
  const filter = { student: req.user._id };

  if (status && status !== 'all') {
    filter.status = status;
  }
  if (date && date !== 'all') {
    filter.pickupDate = String(date);
  }
  if (pickupSlot && pickupSlot !== 'all') {
    const normalized = normalizePickupSlot(pickupSlot);
    if (normalized) {
      filter.pickupSlot = normalized;
    }
  }

  const orders = await Order.find(filter)
    .sort({ createdAt: -1 })
    .populate('student', 'name email role campusId');

  res.json({ orders });
});

const getAllOrders = asyncHandler(async (req, res) => {
  const { status, date, pickupSlot, search } = req.query;
  const targetDate = date === 'all' ? null : date ? String(date) : getTodayDateKey();

  const filter = {};
  if (targetDate) {
    filter.pickupDate = targetDate;
  }
  if (status && status !== 'all') {
    filter.status = status;
  }
  if (pickupSlot && pickupSlot !== 'all') {
    const normalized = normalizePickupSlot(pickupSlot);
    if (!normalized) {
      throw new AppError('Invalid pickupSlot filter', 400);
    }
    filter.pickupSlot = normalized;
  }

  let orders = await Order.find(filter)
    .sort({ pickupDate: -1, pickupSlot: 1, tokenNumber: 1 })
    .populate('student', 'name email role campusId');

  if (search && search.trim()) {
    const q = search.trim().toLowerCase();
    orders = orders.filter((order) => {
      const tokenMatch =
        order.tokenCode.toLowerCase().includes(q) ||
        String(order.tokenNumber).includes(q);
      const studentMatch =
        order.student?.name?.toLowerCase().includes(q) ||
        order.student?.email?.toLowerCase().includes(q) ||
        order.student?.campusId?.toLowerCase().includes(q);
      return tokenMatch || studentMatch;
    });
  }

  const slotSummary = await computeSlotSummaryForDate(targetDate || getTodayDateKey());

  res.json({
    date: targetDate || 'all',
    orders,
    slotSummary,
  });
});

const getOrderById = asyncHandler(async (req, res) => {
  const order = await Order.findById(req.params.id).populate(
    'student',
    'name email role campusId'
  );
  if (!order) {
    throw new AppError('Order not found', 404);
  }

  const isOwner = order.student._id.toString() === req.user._id.toString();
  const isStaff = req.user.role === 'staff' || req.user.role === 'admin';
  if (!isOwner && !isStaff) {
    throw new AppError('You do not have permission to view this order', 403);
  }

  res.json({ order });
});

const updateOrderStatus = asyncHandler(async (req, res) => {
  const { status } = req.body || {};
  if (!Order.ORDER_STATUSES.includes(status)) {
    throw new AppError(
      `Invalid status. Allowed statuses: ${Order.ORDER_STATUSES.join(', ')}`,
      400
    );
  }

  const order = await Order.findById(req.params.id);
  if (!order) {
    throw new AppError('Order not found', 404);
  }

  const allowedNext = Order.VALID_STATUS_TRANSITIONS[order.status] || [];
  if (!allowedNext.includes(status)) {
    throw new AppError(
      `Invalid status transition from "${order.status}" to "${status}"`,
      400
    );
  }

  const now = new Date();
  order.status = status;
  order.statusUpdatedAt = now;
  order.statusHistory.push({
    status,
    changedAt: now,
    changedBy: req.user._id,
  });

  await order.save();
  const populatedOrder = await Order.findById(order._id).populate(
    'student',
    'name email role campusId'
  );

  emitOrderStatusUpdated(populatedOrder);

  res.json({ order: populatedOrder });
});

module.exports = {
  getSlots,
  getLiveBoard,
  placeOrder,
  getMyOrders,
  getAllOrders,
  getOrderById,
  updateOrderStatus,
  computeSlotSummaryForDate,
};
