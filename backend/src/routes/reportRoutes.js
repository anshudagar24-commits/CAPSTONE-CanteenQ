const express = require('express');
const {
  getDailySales,
  getTopItems,
  getReportsSummary,
} = require('../controllers/reportController');
const { authenticate, authorizeRoles } = require('../middleware/auth');

const router = express.Router();

router.use(authenticate, authorizeRoles('staff', 'admin'));

router.get('/daily-sales', getDailySales);
router.get('/top-items', getTopItems);
router.get('/summary', getReportsSummary);

module.exports = router;
