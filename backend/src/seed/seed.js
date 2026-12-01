const { connectDB } = require('../config/db');
const User = require('../models/User');
const MenuItem = require('../models/MenuItem');
const Order = require('../models/Order');
const { Counter } = require('../models/Counter');
const { getTodayDateKey, formatTokenCode, getSlotMeta } = require('../utils/slots');

const production = process.env.NODE_ENV === 'production';
const seedPasswords = {
  admin: process.env.SEED_ADMIN_PASSWORD || (production ? '' : 'Admin@123'),
  staff: process.env.SEED_STAFF_PASSWORD || (production ? '' : 'Staff@123'),
  student: process.env.SEED_STUDENT_PASSWORD || (production ? '' : 'Student@123'),
};

async function seedDatabase({ disconnectOnFinish = true } = {}) {
  if (production && Object.values(seedPasswords).some((password) => password.length < 12)) {
    throw new Error('Production seeding requires SEED_ADMIN_PASSWORD, SEED_STAFF_PASSWORD, and SEED_STUDENT_PASSWORD (12+ characters each).');
  }
  await connectDB();

  const usersData = [
    {
      name: 'Canteen Admin',
      email: 'admin@canteenq.edu',
      password: seedPasswords.admin,
      role: 'admin',
      campusId: 'ADM-001',
    },
    {
      name: 'Chef Arjun Verma',
      email: 'staff@canteenq.edu',
      password: seedPasswords.staff,
      role: 'staff',
      campusId: 'STF-104',
    },
    {
      name: 'Ananya Sharma',
      email: 'student@canteenq.edu',
      password: seedPasswords.student,
      role: 'student',
      campusId: 'CS-2026-042',
    },
    {
      name: 'Rohan Mehta',
      email: 'rohan@canteenq.edu',
      password: seedPasswords.student,
      role: 'student',
      campusId: 'EC-2026-019',
    },
  ];

  const userMap = new Map();
  for (const u of usersData) {
    let existing = await User.findOne({ email: u.email });
    if (!existing) {
      const passwordHash = await User.hashPassword(u.password);
      existing = await User.create({
        name: u.name,
        email: u.email,
        passwordHash,
        role: u.role,
        campusId: u.campusId,
      });
    }
    userMap.set(u.email, existing);
  }

  const staffUser = userMap.get('staff@canteenq.edu');
  const student1 = userMap.get('student@canteenq.edu');
  const student2 = userMap.get('rohan@canteenq.edu');

  const menuData = [
    {
      name: 'Masala Dosa',
      description: 'Crispy fermented rice crepe stuffed with spiced potato masala, coconut chutney, and sambar.',
      category: 'Breakfast',
      price: 65,
      isVeg: true,
      isAvailable: true,
      prepTimeMinutes: 8,
    },
    {
      name: 'Poha & Sev Bowl',
      description: 'Flattened rice tossed with mustard seeds, curry leaves, peanuts, and fresh lemon.',
      category: 'Breakfast',
      price: 40,
      isVeg: true,
      isAvailable: true,
      prepTimeMinutes: 5,
    },
    {
      name: 'Paneer Tikka Roll',
      description: 'Char-grilled cottage cheese wrapped in flaky paratha with mint chutney and crunchy onions.',
      category: 'Meals',
      price: 110,
      isVeg: true,
      isAvailable: true,
      prepTimeMinutes: 12,
    },
    {
      name: 'Chicken Biryani Bowl',
      description: 'Fragrant basmati rice layered with spiced chicken, caramelized onions, and cooling raita.',
      category: 'Meals',
      price: 145,
      isVeg: false,
      isAvailable: true,
      prepTimeMinutes: 15,
    },
    {
      name: 'Veg Thali Express',
      description: 'Dal tadka, seasonal sabzi, jeera rice, 2 rotis, salad, and sweet of the day.',
      category: 'Meals',
      price: 120,
      isVeg: true,
      isAvailable: true,
      prepTimeMinutes: 10,
    },
    {
      name: 'Samosa Duo (2 pcs)',
      description: 'Golden crisp pastry triangles filled with spiced potatoes and green peas, served with tamarind dip.',
      category: 'Snacks',
      price: 35,
      isVeg: true,
      isAvailable: true,
      prepTimeMinutes: 4,
    },
    {
      name: 'Peri-Peri Fries',
      description: 'Crispy skin-on fries dusted with tangy peri-peri seasoning.',
      category: 'Snacks',
      price: 70,
      isVeg: true,
      isAvailable: true,
      prepTimeMinutes: 7,
    },
    {
      name: 'Grilled Cheese Sandwich',
      description: 'Double-layer toasted sourdough with cheddar, mozzarella, sweet corn, and oregano.',
      category: 'Snacks',
      price: 85,
      isVeg: true,
      isAvailable: false,
      prepTimeMinutes: 8,
    },
    {
      name: 'Cold Coffee Shake',
      description: 'Chilled espresso blended with creamy milk and cocoa drizzle.',
      category: 'Beverages',
      price: 60,
      isVeg: true,
      isAvailable: true,
      prepTimeMinutes: 4,
    },
    {
      name: 'Masala Chai',
      description: 'Slow-brewed cardamom and ginger milk tea.',
      category: 'Beverages',
      price: 20,
      isVeg: true,
      isAvailable: true,
      prepTimeMinutes: 3,
    },
    {
      name: 'Fresh Lime Soda',
      description: 'Sparkling chilled lemon refresher with mint and black salt.',
      category: 'Beverages',
      price: 35,
      isVeg: true,
      isAvailable: true,
      prepTimeMinutes: 3,
    },
    {
      name: 'Chocolate Brownie',
      description: 'Warm fudgy dark chocolate square with roasted walnuts.',
      category: 'Desserts',
      price: 55,
      isVeg: true,
      isAvailable: true,
      prepTimeMinutes: 2,
    },
  ];

  const menuMap = new Map();
  for (const item of menuData) {
    let doc = await MenuItem.findOne({ name: item.name });
    if (!doc) {
      doc = await MenuItem.create({ ...item, createdBy: staffUser._id });
    }
    menuMap.set(item.name, doc);
  }

  // Seed sample orders for today only if none exist yet for today
  const today = getTodayDateKey();
  const existingTodayCount = await Order.countDocuments({ pickupDate: today });
  if (!production && existingTodayCount === 0) {
    const sampleOrders = [
      {
        student: student1,
        pickupSlot: '11:00',
        status: 'ready',
        items: [
          { doc: menuMap.get('Masala Dosa'), quantity: 1 },
          { doc: menuMap.get('Masala Chai'), quantity: 2 },
        ],
        notes: 'Extra coconut chutney please',
      },
      {
        student: student2,
        pickupSlot: '11:00',
        status: 'preparing',
        items: [
          { doc: menuMap.get('Paneer Tikka Roll'), quantity: 1 },
          { doc: menuMap.get('Cold Coffee Shake'), quantity: 1 },
        ],
        notes: '',
      },
      {
        student: student1,
        pickupSlot: '13:00',
        status: 'placed',
        items: [
          { doc: menuMap.get('Veg Thali Express'), quantity: 1 },
          { doc: menuMap.get('Fresh Lime Soda'), quantity: 1 },
        ],
        notes: 'Less spicy dal',
      },
      {
        student: student2,
        pickupSlot: '13:00',
        status: 'placed',
        items: [
          { doc: menuMap.get('Chicken Biryani Bowl'), quantity: 2 },
          { doc: menuMap.get('Chocolate Brownie'), quantity: 1 },
        ],
        notes: '',
      },
    ];

    for (let i = 0; i < sampleOrders.length; i += 1) {
      const sample = sampleOrders[i];
      const tokenNumber = i + 1;
      const slotMeta = getSlotMeta(sample.pickupSlot);
      const items = sample.items.map(({ doc, quantity }) => ({
        menuItem: doc._id,
        name: doc.name,
        unitPrice: doc.price,
        quantity,
        lineTotal: Number((doc.price * quantity).toFixed(2)),
      }));
      const totalAmount = items.reduce((sum, item) => sum + item.lineTotal, 0);
      const now = new Date();
      const history = [{ status: 'placed', changedAt: now, changedBy: sample.student._id }];
      if (sample.status === 'preparing' || sample.status === 'ready') {
        history.push({ status: 'preparing', changedAt: now, changedBy: staffUser._id });
      }
      if (sample.status === 'ready') {
        history.push({ status: 'ready', changedAt: now, changedBy: staffUser._id });
      }

      await Order.create({
        tokenNumber,
        tokenCode: formatTokenCode(tokenNumber),
        pickupDate: today,
        pickupSlot: sample.pickupSlot,
        pickupSlotLabel: slotMeta.label,
        student: sample.student._id,
        items,
        totalAmount,
        status: sample.status,
        notes: sample.notes,
        statusUpdatedAt: now,
        statusHistory: history,
      });
    }

    await Counter.findOneAndUpdate(
      { key: `order_token_${today}` },
      { $set: { seq: sampleOrders.length } },
      { upsert: true }
    );
  }

  console.log(production ? 'Seed complete.' : 'Seed complete! Demo accounts:');
  if (!production) {
    console.log('  Admin:   admin@canteenq.edu / Admin@123');
    console.log('  Staff:   staff@canteenq.edu / Staff@123');
    console.log('  Student: student@canteenq.edu / Student@123');
  }

  if (disconnectOnFinish) {
    const mongoose = require('mongoose');
    await mongoose.disconnect();
  }
}

if (require.main === module) {
  seedDatabase()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('Seed failed:', err);
      process.exit(1);
    });
}

module.exports = { seedDatabase };
