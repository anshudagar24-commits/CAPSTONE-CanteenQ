const express = require('express');
const {
  listMenuItems,
  getMenuItem,
  createMenuItem,
  updateMenuItem,
  toggleAvailability,
  deleteMenuItem,
} = require('../controllers/menuController');
const { authenticate, authorizeRoles } = require('../middleware/auth');

const router = express.Router();

router.get('/', listMenuItems);
router.get('/:id', getMenuItem);
router.post('/', authenticate, authorizeRoles('staff', 'admin'), createMenuItem);
router.put('/:id', authenticate, authorizeRoles('staff', 'admin'), updateMenuItem);
router.patch('/:id', authenticate, authorizeRoles('staff', 'admin'), updateMenuItem);
router.patch(
  '/:id/availability',
  authenticate,
  authorizeRoles('staff', 'admin'),
  toggleAvailability
);
router.delete('/:id', authenticate, authorizeRoles('staff', 'admin'), deleteMenuItem);

module.exports = router;
