const User = require('../models/User');

// Track which socket IDs belong to which user (supports multiple tabs)
const onlineUsers = new Map(); // userId -> Set<socketId>

module.exports = function presenceHandler(io, socket) {
  // ── On connect: mark user online ──────────────────────
  const userId = socket.user._id.toString();

  if (!onlineUsers.has(userId)) {
    onlineUsers.set(userId, new Set());
  }
  onlineUsers.get(userId).add(socket.id);

  // Update DB status
  User.findByIdAndUpdate(userId, { status: 'online' }).catch(() => {});

  // Broadcast online status to all connected clients
  io.emit('presence:online', {
    userId: socket.user._id,
    username: socket.user.username,
  });

  // ── user:typing ───────────────────────────────────────
  // Broadcasts typing indicator to everyone in the room except the typer.
  socket.on('user:typing', ({ roomId, isTyping }) => {
    socket.to(roomId).emit('user:typing', {
      userId: socket.user._id,
      username: socket.user.username,
      roomId,
      isTyping,
    });
  });

  // ── presence:list ─────────────────────────────────────
  // Client requests current online user list.
  socket.on('presence:list', (callback) => {
    const online = Array.from(onlineUsers.keys());
    if (callback) callback({ ok: true, onlineUserIds: online });
  });

  // ── On disconnect: mark offline if no more sockets ────
  socket.on('disconnect', () => {
    const sockets = onlineUsers.get(userId);
    if (sockets) {
      sockets.delete(socket.id);
      if (sockets.size === 0) {
        onlineUsers.delete(userId);

        User.findByIdAndUpdate(userId, {
          status: 'offline',
          lastSeen: new Date(),
        }).catch(() => {});

        io.emit('presence:offline', {
          userId: socket.user._id,
          username: socket.user.username,
          lastSeen: new Date(),
        });
      }
    }
  });
};

module.exports.onlineUsers = onlineUsers;
