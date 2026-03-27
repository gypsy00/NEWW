# LiveChat

Real-time chat application built with **Node.js**, **Socket.io**, and **MongoDB** demonstrating event-driven architecture, WebSocket communication, and persistent data modeling.

## Features

- **Real-time messaging** — instant message delivery via WebSocket events
- **Chat rooms** — create, join, and switch between multiple channels
- **Read receipts** — per-message tracking of who read what and when
- **Unread counts** — badge indicators for unseen messages across rooms
- **Typing indicators** — live "user is typing" broadcasts (ephemeral, no DB writes)
- **Presence system** — online/offline status with multi-tab awareness
- **JWT authentication** — token-based auth for both REST and WebSocket layers
- **Message history** — cursor-based pagination for loading older messages
- **Connection resilience** — automatic reconnection with visual status feedback

## Architecture

```
Client (Vanilla JS)              Server (Express + Socket.io)              MongoDB
┌──────────────────┐            ┌─────────────────────────────┐          ┌──────────┐
│                  │            │  HTTP Server (port 3000)     │          │          │
│  Auth UI ────────┼── REST ───►│  /api/auth  (register/login)│──────────►│  Users   │
│                  │            │  /api/rooms (CRUD)           │          │  Rooms   │
│  Chat UI ────────┼── WS ────►│                              │          │  Messages│
│  ├─ Rooms        │            │  Socket.io Event Router      │          │          │
│  ├─ Messages     │◄── WS ────┤  ├─ chatHandler.js           │◄─────────┤          │
│  ├─ Typing       │            │  ├─ roomHandler.js           │          │          │
│  ├─ Presence     │            │  └─ presenceHandler.js       │          │          │
│  └─ Unread badges│            │                              │          │          │
└──────────────────┘            └─────────────────────────────┘          └──────────┘
```

### Event Flow

```
Client A                    Server                     Client B
   │                          │                           │
   ├─ message:send ─────────► │                           │
   │                          ├── persist to MongoDB      │
   │                          ├── message:new ──────────► │
   │ ◄── message:new ─────── │                           │
   │                          │ ◄── message:read ──────── │
   │ ◄── message:read ────── │                           │
   │                          │                           │
   ├─ user:typing ──────────► │ ── user:typing ─────────► │
   │                          │    (ephemeral, no DB)     │
   │                          │                           │
   │  [connects]              │ ── presence:online ─────► │
   │  [disconnects]           │ ── presence:offline ────► │
```

### Socket Events Reference

| Event | Direction | Payload | Description |
|-------|-----------|---------|-------------|
| `message:send` | Client → Server | `{ roomId, content }` | Send a message to a room |
| `message:new` | Server → Client | Full message object | New message broadcast |
| `message:read` | Client → Server | `{ messageIds, roomId }` | Mark messages as read |
| `message:read` | Server → Client | `{ messageIds, userId, username }` | Read receipt notification |
| `message:history` | Client → Server | `{ roomId, before?, limit? }` | Fetch paginated history |
| `room:join` | Client → Server | `{ roomId }` | Join a room |
| `room:leave` | Client → Server | `{ roomId }` | Leave a room |
| `room:members` | Client → Server | `{ roomId }` | Get room member list |
| `room:markRead` | Client → Server | `{ roomId }` | Update last-read timestamp |
| `room:unreadCounts` | Client → Server | — | Get unread counts for all rooms |
| `room:userJoined` | Server → Client | `{ roomId, user }` | User joined notification |
| `room:userLeft` | Server → Client | `{ roomId, user }` | User left notification |
| `user:typing` | Bidirectional | `{ roomId, isTyping }` | Typing indicator |
| `presence:online` | Server → Client | `{ userId, username }` | User came online |
| `presence:offline` | Server → Client | `{ userId, username }` | User went offline |

## Tech Stack

| Layer | Technology | Purpose |
|-------|-----------|---------|
| Runtime | Node.js | Server-side JavaScript |
| HTTP Framework | Express 5 | REST API endpoints |
| WebSocket | Socket.io 4 | Real-time bidirectional events |
| Database | MongoDB + Mongoose 9 | Data persistence and modeling |
| Auth | JWT + bcrypt | Stateless authentication |
| Client | Vanilla HTML/JS | Zero-dependency frontend |

## Project Structure

```
├── server/
│   ├── index.js                 # Express + Socket.io server entry
│   ├── config/
│   │   └── db.js                # MongoDB connection
│   ├── models/
│   │   ├── User.js              # User schema (bcrypt hashing)
│   │   ├── Room.js              # Room schema (members, lastReadBy)
│   │   └── Message.js           # Message schema (readBy receipts)
│   ├── socket/
│   │   ├── index.js             # Socket event router + auth middleware
│   │   ├── chatHandler.js       # message:send, message:read, message:history
│   │   ├── roomHandler.js       # room:join, room:leave, room:members
│   │   └── presenceHandler.js   # online/offline tracking, typing indicators
│   ├── middleware/
│   │   └── auth.js              # JWT auth for REST + Socket.io
│   └── routes/
│       ├── auth.js              # POST /register, POST /login
│       └── rooms.js             # GET/POST /rooms, GET /rooms/:id
├── client/
│   └── index.html               # Single-page chat client
├── .env                         # Environment variables
├── .gitignore
├── package.json
└── README.md
```

## Getting Started

### Prerequisites

- **Node.js** 18+
- **MongoDB** running locally (or a remote URI)

### Installation

```bash
git clone <your-repo-url>
cd livechat
npm install
```

### Configuration

Create a `.env` file (or edit the existing one):

```env
PORT=3000
MONGODB_URI=mongodb://localhost:27017/livechat
JWT_SECRET=your-secret-key-here
```

### Run

```bash
# Development (with auto-restart on file changes)
npm run dev

# Production
npm start
```

Open **two browser tabs** to `http://localhost:3000`:
1. Register as **alice** in tab 1
2. Register as **bob** in tab 2
3. Create a room, both join, and start chatting

## Design Decisions

### Read Receipts: Embedded vs. Separate Collection

Read receipts are stored as an embedded `readBy` array on each message rather than in a separate collection. This avoids costly joins since receipts are always queried with their parent message. For rooms with 1000+ members, a separate `ReadReceipt` collection would be more appropriate.

### Presence: Multi-Socket Tracking

The `onlineUsers` Map stores `userId → Set<socketId>` to handle users with multiple tabs open. A user only goes offline when their last socket disconnects — matching how Discord and Slack handle presence.

### Unread Counts: Hybrid Approach

During an active session, unread badges increment client-side on `message:new` events (instant). On reconnection or page load, counts are fetched server-side by comparing `lastReadBy` timestamps against message creation dates (accurate across sessions).

### Typing Indicators: Ephemeral Events

Typing events are broadcast-and-forget — never persisted to MongoDB. They have zero value after the moment passes, and writing them would add unnecessary database load.

## API Endpoints

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| POST | `/api/auth/register` | No | Create a new account |
| POST | `/api/auth/login` | No | Login and receive JWT |
| GET | `/api/rooms` | JWT | List all rooms |
| POST | `/api/rooms` | JWT | Create a new room |
| GET | `/api/rooms/:id` | JWT | Get room details + members |
| GET | `/api/health` | No | Server health check |

## Scaling Considerations

This project is designed for portfolio demonstration. For production scale:

- **Redis adapter** for Socket.io to support multiple server instances
- **Redis Pub/Sub** for cross-instance presence synchronization
- **Separate ReadReceipt collection** for rooms with many members
- **Message indexes** on `room + createdAt` (already included)
- **Rate limiting** on message sends and API endpoints
- **Input sanitization** beyond the current HTML escaping

## License

MIT
