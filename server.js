import http from 'http';
import { Server } from 'socket.io';
import dotenv from 'dotenv';
import app from './app.js';
import connectDB from './config/db.js';
import socketHandler from './socket/socketHandler.js';

// Load environment variables (restarted to apply latest environment configs)
dotenv.config();

// Connect to MongoDB Database
connectDB();

// Create HTTP server
const server = http.createServer(app);

// Mount Socket.io Server
const io = new Server(server, {
  cors: {
    origin: [
      'http://localhost:5173',
      'http://127.0.0.1:5173',
      process.env.FRONTEND_URL
    ].filter(Boolean),
    methods: ['GET', 'POST', 'PUT', 'DELETE'],
    credentials: true,
  },
});

// Load Socket listeners
socketHandler(io);

// Expose global Socket io instance for REST controller emissions if necessary
app.set('io', io);

// Define PORT
const PORT = process.env.PORT || 5000;

// Start Server
server.listen(PORT, () => {
  console.log(`ChatSphere Server running in ${process.env.NODE_ENV || 'development'} mode on port ${PORT}`);
});

// Handle unhandled promise rejections
process.on('unhandledRejection', (err, promise) => {
  console.error(`Unhandled Rejection Error: ${err.message}`);
  // Close server & exit process
  server.close(() => process.exit(1));
});
