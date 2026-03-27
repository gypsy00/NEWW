const { socketAuthMiddleware } = require('../middleware/auth');
const chatHandler = require('./chatHandler');
const roomHandler = require('./roomHandler');
const presenceHandler = require('./presenceHandler');

module.exports = function initSocket(io) {
  // Authenticate every socket connection before allowing events
  io.use(socketAuthMiddleware);

  io.on('connection', (socket) => {
    console.log(`Socket connected: ${socket.user.username} (${socket.id})`);

    // Register domain-specific event handlers
    chatHandler(io, socket);
    roomHandler(io, socket);
    presenceHandler(io, socket);

    socket.on('disconnect', (reason) => {
      console.log(`Socket disconnected: ${socket.user.username} (${reason})`);
    });
  });
};
