const Room = require('../models/Room');
const Message = require('../models/Message');

module.exports = function roomHandler(io, socket) {
  // ── room:join ─────────────────────────────────────────
  // Client joins a Socket.io room and gets added to the room's member list.
  // Broadcasts a system message so other members see who joined.
  socket.on('room:join', async ({ roomId }, callback) => {
    try {
      const room = await Room.findById(roomId);
      if (!room) {
        return callback && callback({ ok: false, error: 'Room not found' });
      }

      // Add user to room members if not already present
      if (!room.members.some((m) => m.equals(socket.user._id))) {
        room.members.push(socket.user._id);
        await room.save();
      }

      // Join the Socket.io room (enables receiving broadcasts)
      socket.join(roomId);

      // Notify others in the room
      socket.to(roomId).emit('room:userJoined', {
        roomId,
        user: {
          _id: socket.user._id,
          username: socket.user.username,
        },
      });

      // Create a system message
      await Message.create({
        room: roomId,
        sender: socket.user._id,
        content: `${socket.user.username} joined the room`,
        type: 'system',
      });

      if (callback) callback({ ok: true, room });
    } catch (err) {
      if (callback) callback({ ok: false, error: err.message });
    }
  });

  // ── room:leave ────────────────────────────────────────
  socket.on('room:leave', async ({ roomId }, callback) => {
    try {
      socket.leave(roomId);

      await Room.findByIdAndUpdate(roomId, {
        $pull: { members: socket.user._id },
      });

      socket.to(roomId).emit('room:userLeft', {
        roomId,
        user: {
          _id: socket.user._id,
          username: socket.user.username,
        },
      });

      await Message.create({
        room: roomId,
        sender: socket.user._id,
        content: `${socket.user.username} left the room`,
        type: 'system',
      });

      if (callback) callback({ ok: true });
    } catch (err) {
      if (callback) callback({ ok: false, error: err.message });
    }
  });

  // ── room:members ──────────────────────────────────────
  // Returns the current member list for a room, with online status.
  socket.on('room:members', async ({ roomId }, callback) => {
    try {
      const room = await Room.findById(roomId)
        .populate('members', 'username avatar status lastSeen');

      if (!room) {
        return callback && callback({ ok: false, error: 'Room not found' });
      }

      if (callback) callback({ ok: true, members: room.members });
    } catch (err) {
      if (callback) callback({ ok: false, error: err.message });
    }
  });
};
