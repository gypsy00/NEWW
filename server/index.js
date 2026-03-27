require('dotenv').config();

const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const path = require('path');

const connectDB = require('./config/db');
const initSocket = require('./socket');
const authRoutes = require('./routes/auth');
const roomRoutes = require('./routes/rooms');

const app = express();
const server = http.createServer(app);

// Socket.io — attach to the HTTP server so Express and WebSockets share a port
const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST'],
  },
});

// Middleware
app.use(cors());
app.use(express.json());

// Serve the test client
app.use(express.static(path.join(__dirname, '..', 'client')));

// REST routes
app.use('/api/auth', authRoutes);
app.use('/api/rooms', roomRoutes);

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', uptime: process.uptime() });
});

// Initialize WebSocket event handlers
initSocket(io);

// Start
const PORT = process.env.PORT || 3000;

connectDB().then(() => {
  server.listen(PORT, () => {
    console.log(`
╔══════════════════════════════════════════╗
║   LiveChat Server running on port ${PORT}    ║
║                                          ║
║   REST API:  http://localhost:${PORT}/api    ║
║   Client:    http://localhost:${PORT}        ║
║   WebSocket: ws://localhost:${PORT}          ║
╚══════════════════════════════════════════╝
    `);
  });
});
