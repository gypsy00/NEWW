const Message = require('../models/Message');
const Room = require('../models/Room');

module.exports = function chatHandler(io, socket) {
  // ── message:send ──────────────────────────────────────
  // Client sends a message to a room. Server persists it,
  // then broadcasts to all room members (including sender for confirmation).
  socket.on('message:send', async ({ roomId, content }, callback) => {
    try {
      const message = await Message.create({
        room: roomId,
        sender: socket.user._id,
        content,
        readBy: [{ user: socket.user._id }], // sender has "read" their own message
      });

      const populated = await message.populate('sender', 'username avatar');

      // Broadcast to everyone in the room
      io.to(roomId).emit('message:new', {
        _id: populated._id,
        room: roomId,
        sender: {
          _id: populated.sender._id,
          username: populated.sender.username,
          avatar: populated.sender.avatar,
        },
        content: populated.content,
        type: populated.type,
        status: populated.status,
        readBy: populated.readBy,
        createdAt: populated.createdAt,
      });

      // Acknowledge back to sender with the message ID
      if (callback) callback({ ok: true, messageId: populated._id });
    } catch (err) {
      if (callback) callback({ ok: false, error: err.message });
    }
  });

  // ── message:read ──────────────────────────────────────
  // Client marks messages as read. Updates readBy array
  // and notifies the original sender so their UI can show read receipts.
  socket.on('message:read', async ({ messageIds, roomId }) => {
    try {
      // Add this user to readBy for all specified messages (if not already there)
      await Message.updateMany(
        {
          _id: { $in: messageIds },
          'readBy.user': { $ne: socket.user._id },
        },
        {
          $push: {
            readBy: { user: socket.user._id, readAt: new Date() },
          },
        }
      );

      // Notify room members that these messages were read by this user
      socket.to(roomId).emit('message:read', {
        messageIds,
        userId: socket.user._id,
        username: socket.user.username,
        readAt: new Date(),
      });
    } catch (err) {
      console.error('message:read error:', err.message);
    }
  });

  // ── message:history ───────────────────────────────────
  // Client requests paginated message history for a room.
  // Uses cursor-based pagination (before a given timestamp).
  socket.on('message:history', async ({ roomId, before, limit = 50 }, callback) => {
    try {
      const query = { room: roomId };
      if (before) {
        query.createdAt = { $lt: new Date(before) };
      }

      const messages = await Message.find(query)
        .sort({ createdAt: -1 })
        .limit(Math.min(limit, 100))
        .populate('sender', 'username avatar')
        .lean();

      if (callback) callback({ ok: true, messages: messages.reverse() });
    } catch (err) {
      if (callback) callback({ ok: false, error: err.message });
    }
  });

  // ── room:markRead ─────────────────────────────────────
  // Client tells the server "I've seen everything in this room up to now."
  // Updates the lastReadBy timestamp for this user in this room.
  socket.on('room:markRead', async ({ roomId }, callback) => {
    try {
      const now = new Date();

      // Upsert: update existing entry or push a new one
      const updated = await Room.findOneAndUpdate(
        { _id: roomId, 'lastReadBy.user': socket.user._id },
        { $set: { 'lastReadBy.$.readAt': now } },
        { new: true }
      );

      // If user had no entry yet, push one
      if (!updated) {
        await Room.findByIdAndUpdate(roomId, {
          $push: { lastReadBy: { user: socket.user._id, readAt: now } },
        });
      }

      if (callback) callback({ ok: true });
    } catch (err) {
      if (callback) callback({ ok: false, error: err.message });
    }
  });

  // ── room:unreadCounts ─────────────────────────────────
  // Returns unread message count for each room the user is a member of.
  // Counts messages created after the user's lastReadBy timestamp.
  socket.on('room:unreadCounts', async (callback) => {
    try {
      const rooms = await Room.find({
        members: socket.user._id,
      }).lean();

      const counts = await Promise.all(
        rooms.map(async (room) => {
          // Find when this user last read this room
          const entry = (room.lastReadBy || []).find(
            (e) => e.user.toString() === socket.user._id.toString()
          );
          const lastRead = entry ? entry.readAt : new Date(0);

          // Count messages newer than lastRead (excluding own messages)
          const unread = await Message.countDocuments({
            room: room._id,
            createdAt: { $gt: lastRead },
            sender: { $ne: socket.user._id },
            type: 'text',
          });

          return { roomId: room._id, name: room.name, unread };
        })
      );

      if (callback) callback({ ok: true, counts });
    } catch (err) {
      if (callback) callback({ ok: false, error: err.message });
    }
  });
};
