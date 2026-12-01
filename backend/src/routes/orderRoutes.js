const express = require('express');
const {
  getSlots,
  getLiveBoard,
  placeOrder,
  getMyOrders,
  getAllOrders,
  getOrderById,
  updateOrderStatus,
} = require('../controllers/orderController');
const { authenticate, authorizeRoles } = require('../middleware/auth');

const router = express.Router();

router.get('/slots', getSlots);
router.get('/live-board', getLiveBoard);
router.get('/my', authenticate, getMyOrders);
router.post('/', authenticate, placeOrder);
router.get('/', authenticate, authorizeRoles('staff', 'admin'), getAllOrders);
router.get('/:id', authenticate, getOrderById);
router.patch('/:id/status', authenticate, authorizeRoles('staff', 'admin'), updateOrderStatus);

module.exports = router;
