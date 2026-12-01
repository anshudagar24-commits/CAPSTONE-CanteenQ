const express = require('express');
const {
  listUsers,
  createUserByAdmin,
  updateUserByAdmin,
} = require('../controllers/userController');
const { authenticate, authorizeRoles } = require('../middleware/auth');

const router = express.Router();

router.use(authenticate, authorizeRoles('admin'));

router.get('/', listUsers);
router.post('/', createUserByAdmin);
router.patch('/:id', updateUserByAdmin);

module.exports = router;
