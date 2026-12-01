const { Server } = require('socket.io');
const env = require('../config/env');
const User = require('../models/User');
const Order = require('../models/Order');
const { verifyAccessToken } = require('../utils/tokens');

let ioInstance = null;

function sanitizeOrderForBoard(order) {
  return {
    id: order._id.toString(),
    tokenNumber: order.tokenNumber,
    tokenCode: order.tokenCode,
    pickupDate: order.pickupDate,
    pickupSlot: order.pickupSlot,
    pickupSlotLabel: order.pickupSlotLabel,
    status: order.status,
    statusUpdatedAt: order.statusUpdatedAt,
    createdAt: order.createdAt,
  };
}

function initSocket(httpServer) {
  const allowedOrigins = env.CLIENT_URL.split(',').map((s) => s.trim());

  ioInstance = new Server(httpServer, {
    cors: {
      origin: allowedOrigins,
      methods: ['GET', 'POST', 'PATCH'],
      credentials: true,
    },
  });

  ioInstance.use(async (socket, next) => {
    try {
      const token =
        socket.handshake.auth?.token ||
        (socket.handshake.headers.authorization || '').replace(/^Bearer\s+/i, '');

      if (!token) {
        socket.user = null;
        return next();
      }

      const decoded = verifyAccessToken(token);
      if (decoded.type !== 'access') {
        return next(new Error('Invalid token type'));
      }

      const user = await User.findById(decoded.sub);
      if (!user || !user.isActive) {
        return next(new Error('Account inactive or missing'));
      }

      socket.user = {
        id: user._id.toString(),
        role: user.role,
        name: user.name,
      };
      return next();
    } catch (_err) {
      return next(new Error('Authentication error'));
    }
  });

  ioInstance.on('connection', (socket) => {
    socket.join('board');

    if (socket.user) {
      socket.join(`user:${socket.user.id}`);
      if (socket.user.role === 'staff' || socket.user.role === 'admin') {
        socket.join('staff');
      }
    }

    socket.on('order:subscribe', async (orderId) => {
      try {
        if (!socket.user || !orderId) return;
        const order = await Order.findById(orderId).select('student');
        if (!order) return;

        const isOwner = order.student.toString() === socket.user.id;
        const isStaff = socket.user.role === 'staff' || socket.user.role === 'admin';
        if (isOwner || isStaff) {
          socket.join(`order:${orderId}`);
        }
      } catch (_err) {
        // Ignore invalid subscription attempts
      }
    });
  });

  return ioInstance;
}

function getIO() {
  return ioInstance;
}

function emitOrderCreated(order) {
  if (!ioInstance) return;
  const studentId = order.student?._id
    ? order.student._id.toString()
    : order.student.toString();

  ioInstance.to('staff').emit('order:created', order);
  ioInstance.to(`user:${studentId}`).emit('order:created', order);
  ioInstance.to('board').emit('board:updated', sanitizeOrderForBoard(order));
}

function emitOrderStatusUpdated(order) {
  if (!ioInstance) return;
  const studentId = order.student?._id
    ? order.student._id.toString()
    : order.student.toString();

  ioInstance.to(`user:${studentId}`).emit('order:statusUpdated', order);
  ioInstance.to(`order:${order._id.toString()}`).emit('order:statusUpdated', order);
  ioInstance.to('staff').emit('order:statusUpdated', order);
  ioInstance.to('board').emit('board:updated', sanitizeOrderForBoard(order));
}

module.exports = {
  initSocket,
  getIO,
  emitOrderCreated,
  emitOrderStatusUpdated,
  sanitizeOrderForBoard,
};
