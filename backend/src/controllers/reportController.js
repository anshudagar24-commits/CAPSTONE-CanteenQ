const Order = require('../models/Order');
const { asyncHandler } = require('../middleware/errorHandler');
const { getTodayDateKey, PICKUP_SLOTS } = require('../utils/slots');

function getPastDateKey(daysAgo) {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return getTodayDateKey(d);
}

function buildDateMatch(startDate, endDate, singleDate) {
  if (singleDate) {
    return { pickupDate: String(singleDate) };
  }
  const match = {};
  if (startDate || endDate) {
    match.pickupDate = {};
    if (startDate) match.pickupDate.$gte = String(startDate);
    if (endDate) match.pickupDate.$lte = String(endDate);
  }
  return match;
}

async function aggregateDailySales(startDate, endDate) {
  const match = buildDateMatch(startDate, endDate);
  return Order.aggregate([
    { $match: match },
    {
      $group: {
        _id: '$pickupDate',
        totalOrders: { $sum: 1 },
        totalRevenue: { $sum: '$totalAmount' },
        avgOrderValue: { $avg: '$totalAmount' },
        placedCount: {
          $sum: { $cond: [{ $eq: ['$status', 'placed'] }, 1, 0] },
        },
        preparingCount: {
          $sum: { $cond: [{ $eq: ['$status', 'preparing'] }, 1, 0] },
        },
        readyCount: {
          $sum: { $cond: [{ $eq: ['$status', 'ready'] }, 1, 0] },
        },
        totalItemsSold: {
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
    {
      $project: {
        _id: 0,
        date: '$_id',
        totalOrders: 1,
        totalRevenue: { $round: ['$totalRevenue', 2] },
        avgOrderValue: { $round: ['$avgOrderValue', 2] },
        placedCount: 1,
        preparingCount: 1,
        readyCount: 1,
        totalItemsSold: 1,
      },
    },
    { $sort: { date: -1 } },
  ]);
}

async function aggregateTopItems(startDate, endDate, singleDate, limit = 10) {
  const match = buildDateMatch(startDate, endDate, singleDate);
  const pipeline = [];
  if (Object.keys(match).length > 0) {
    pipeline.push({ $match: match });
  }
  pipeline.push(
    { $unwind: '$items' },
    {
      $group: {
        _id: '$items.menuItem',
        name: { $first: '$items.name' },
        totalQuantity: { $sum: '$items.quantity' },
        totalRevenue: { $sum: '$items.lineTotal' },
        orderCount: { $sum: 1 },
      },
    },
    {
      $lookup: {
        from: 'menuitems',
        localField: '_id',
        foreignField: '_id',
        as: 'menuDetails',
      },
    },
    {
      $addFields: {
        menuDoc: { $arrayElemAt: ['$menuDetails', 0] },
      },
    },
    {
      $project: {
        _id: 0,
        menuItemId: '$_id',
        name: 1,
        category: { $ifNull: ['$menuDoc.category', 'Unknown'] },
        isAvailable: { $ifNull: ['$menuDoc.isAvailable', false] },
        totalQuantity: 1,
        totalRevenue: { $round: ['$totalRevenue', 2] },
        orderCount: 1,
      },
    },
    { $sort: { totalQuantity: -1, totalRevenue: -1 } },
    { $limit: limit }
  );

  return Order.aggregate(pipeline);
}

async function aggregateSlotBreakdown(targetDate) {
  const agg = await Order.aggregate([
    { $match: { pickupDate: targetDate } },
    {
      $group: {
        _id: '$pickupSlot',
        totalOrders: { $sum: 1 },
        dueOrders: {
          $sum: { $cond: [{ $in: ['$status', ['placed', 'preparing']] }, 1, 0] },
        },
        placedOrders: {
          $sum: { $cond: [{ $eq: ['$status', 'placed'] }, 1, 0] },
        },
        preparingOrders: {
          $sum: { $cond: [{ $eq: ['$status', 'preparing'] }, 1, 0] },
        },
        readyOrders: {
          $sum: { $cond: [{ $eq: ['$status', 'ready'] }, 1, 0] },
        },
        totalRevenue: { $sum: '$totalAmount' },
      },
    },
  ]);

  const bySlot = new Map(agg.map((item) => [item._id, item]));
  return PICKUP_SLOTS.map((slot) => {
    const found = bySlot.get(slot.id);
    return {
      slotId: slot.id,
      label: slot.label,
      period: slot.period,
      totalOrders: found ? found.totalOrders : 0,
      dueOrders: found ? found.dueOrders : 0,
      placedOrders: found ? found.placedOrders : 0,
      preparingOrders: found ? found.preparingOrders : 0,
      readyOrders: found ? found.readyOrders : 0,
      totalRevenue: found ? Number(found.totalRevenue.toFixed(2)) : 0,
    };
  });
}

const getDailySales = asyncHandler(async (req, res) => {
  const endDate = req.query.endDate ? String(req.query.endDate) : getTodayDateKey();
  const startDate = req.query.startDate
    ? String(req.query.startDate)
    : getPastDateKey(13);

  const dailySales = await aggregateDailySales(startDate, endDate);
  res.json({ startDate, endDate, dailySales });
});

const getTopItems = asyncHandler(async (req, res) => {
  const limit = Math.min(Math.max(Number(req.query.limit) || 10, 1), 50);
  const { date, startDate, endDate } = req.query;

  const topItems = await aggregateTopItems(startDate, endDate, date, limit);
  res.json({ topItems });
});

const getReportsSummary = asyncHandler(async (req, res) => {
  const targetDate = req.query.date ? String(req.query.date) : getTodayDateKey();
  const endDate = req.query.endDate ? String(req.query.endDate) : targetDate;
  const startDate = req.query.startDate
    ? String(req.query.startDate)
    : getPastDateKey(13);
  const limit = Math.min(Math.max(Number(req.query.limit) || 10, 1), 50);

  const [todayAgg, dailySales, topItems, slotBreakdown] = await Promise.all([
    aggregateDailySales(targetDate, targetDate),
    aggregateDailySales(startDate, endDate),
    aggregateTopItems(startDate, endDate, null, limit),
    aggregateSlotBreakdown(targetDate),
  ]);

  const todayStats = todayAgg[0] || {
    date: targetDate,
    totalOrders: 0,
    totalRevenue: 0,
    avgOrderValue: 0,
    placedCount: 0,
    preparingCount: 0,
    readyCount: 0,
    totalItemsSold: 0,
  };

  res.json({
    targetDate,
    startDate,
    endDate,
    todayStats,
    dailySales,
    topItems,
    slotBreakdown,
  });
});

module.exports = {
  getDailySales,
  getTopItems,
  getReportsSummary,
};
