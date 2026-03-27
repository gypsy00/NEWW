const express = require('express');
const Room = require('../models/Room');
const { authMiddleware } = require('../middleware/auth');

const router = express.Router();

// All room routes require authentication
router.use(authMiddleware);

// GET /api/rooms — list all rooms
router.get('/', async (req, res) => {
  try {
    const rooms = await Room.find()
      .populate('createdBy', 'username')
      .sort({ createdAt: -1 });
    res.json(rooms);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/rooms — create a new room
router.post('/', async (req, res) => {
  try {
    const { name, description, isPrivate } = req.body;

    if (!name) {
      return res.status(400).json({ error: 'Room name required' });
    }

    const room = await Room.create({
      name,
      description,
      isPrivate,
      createdBy: req.userId,
      members: [req.userId],
    });

    res.status(201).json(room);
  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({ error: 'Room name already exists' });
    }
    res.status(500).json({ error: err.message });
  }
});

// GET /api/rooms/:id — get single room with members
router.get('/:id', async (req, res) => {
  try {
    const room = await Room.findById(req.params.id)
      .populate('members', 'username avatar status lastSeen')
      .populate('createdBy', 'username');

    if (!room) return res.status(404).json({ error: 'Room not found' });
    res.json(room);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
