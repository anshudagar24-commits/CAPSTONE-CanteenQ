const mongoose = require('mongoose');

const MENU_CATEGORIES = ['Breakfast', 'Meals', 'Snacks', 'Beverages', 'Desserts'];

const menuItemSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Menu item name is required'],
      trim: true,
      unique: true,
      minlength: [2, 'Item name must be at least 2 characters'],
      maxlength: [100, 'Item name cannot exceed 100 characters'],
    },
    description: {
      type: String,
      trim: true,
      default: '',
      maxlength: [300, 'Description cannot exceed 300 characters'],
    },
    category: {
      type: String,
      enum: MENU_CATEGORIES,
      default: 'Snacks',
    },
    price: {
      type: Number,
      required: [true, 'Price is required'],
      min: [0, 'Price cannot be negative'],
    },
    isAvailable: {
      type: Boolean,
      default: true,
    },
    isVeg: {
      type: Boolean,
      default: true,
    },
    prepTimeMinutes: {
      type: Number,
      default: 10,
      min: [1, 'Prep time must be at least 1 minute'],
      max: [120, 'Prep time cannot exceed 120 minutes'],
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
  },
  { timestamps: true }
);

menuItemSchema.index({ category: 1, isAvailable: 1 });

const MenuItem = mongoose.model('MenuItem', menuItemSchema);
MenuItem.MENU_CATEGORIES = MENU_CATEGORIES;

module.exports = MenuItem;
