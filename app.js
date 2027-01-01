import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import passport from 'passport';
import { uploadDirectory } from './config/uploads.js';
import { serveMongoUpload } from './utils/mongoUploads.js';

// Import Middleware
import errorHandler from './middleware/errorHandler.js';
import { apiLimiter } from './middleware/rateLimiter.js';

// Import Routes
import authRoutes from './routes/authRoutes.js';
import userRoutes from './routes/userRoutes.js';
import chatRoutes from './routes/chatRoutes.js';
import messageRoutes from './routes/messageRoutes.js';
import groupRoutes from './routes/groupRoutes.js';
import adminRoutes from './routes/adminRoutes.js';

// Initialize Passport Strategy
import './config/passport.js';

const app = express();

// Security Headers (Helmet)
app.use(helmet({
  crossOriginResourcePolicy: false, // Allows displaying local uploads
}));

// CORS setup
export const allowedOrigins = [
  'http://localhost:5173', // Vite default port
  'http://127.0.0.1:5173',
  process.env.FRONTEND_URL?.trim().replace(/\/+$/, '')
].filter(Boolean);

app.use(cors({
  origin: (origin, callback) => {
    // allow requests with no origin (like mobile apps or curl requests)
    if (!origin) return callback(null, true);
    if (allowedOrigins.indexOf(origin) !== -1 || process.env.NODE_ENV === 'development') {
      return callback(null, true);
    }
    return callback(new Error('CORS Policy block: Origin not allowed'), false);
  },
  credentials: true,
}));

// Request logger (morgan)
if (process.env.NODE_ENV === 'development') {
  app.use(morgan('dev'));
} else {
  app.use(morgan('combined'));
}

// Request Parsers
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Initialize Passport
app.use(passport.initialize());

// Static folder serving for local file uploads (fallback)
app.get('/uploads/stored/:name', serveMongoUpload);
app.use('/uploads', express.static(uploadDirectory), (_req, res) => {
  res.status(404).type('text').send('This shared file is unavailable. Ask the sender to upload it again.');
});

// Apply rate limiter to all API calls
app.use('/api/', apiLimiter);

// Routes mounting
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/chats', chatRoutes);
app.use('/api/messages', messageRoutes);
app.use('/api/groups', groupRoutes);
app.use('/api/admin', adminRoutes);

// Base route for server health check
app.get('/health', (req, res) => {
  res.status(200).json({ status: 'ok', message: 'ChatSphere API is healthy' });
});

// Centralized error handler
app.use(errorHandler);

export default app;
