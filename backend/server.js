require('dotenv').config();
const path = require('path');
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');

const app = express();
app.set("trust proxy", 1);
app.use(helmet({ crossOriginResourcePolicy: false }));
app.use(cors({ origin: process.env.CLIENT_URL || 'http://localhost:5173', credentials: true }));
app.use(express.json({ limit: '1mb' }));
app.use('/api/', rateLimit({ windowMs: 15 * 60 * 1000, limit: 300, standardHeaders: true, legacyHeaders: false }));
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

app.use('/api/auth', require('./routes/authRoutes'));
app.use('/api/items', require('./routes/itemRoutes'));
app.use('/api/claims', require('./routes/claimRoutes'));
app.use('/api/notifications', require('./routes/notificationRoutes'));
app.use('/api/admin', require('./routes/adminRoutes'));
app.use('/api/smart-match', require('./routes/smartMatchRoutes'));

app.get('/api/health', (_req, res) => res.json({ status: 'ok' }));
app.use((error, _req, res, _next) => {
  if (error.code === 'LIMIT_FILE_SIZE') return res.status(400).json({ message: 'Image size must be 5 MB or less' });
  if (error.message?.includes('Only JPG')) return res.status(400).json({ message: error.message });
  if (error.name === 'ValidationError') return res.status(400).json({ message: 'Invalid input', details: error.errors });
  if (error.name === 'CastError') return res.status(400).json({ message: 'Invalid ID' });
  console.error(error);
  res.status(error.status || 500).json({ message: process.env.NODE_ENV === 'production' ? 'An unexpected error occurred' : error.message });
});

const PORT = process.env.PORT || 5000;
async function start() {
  if (!process.env.MONGO_URI) {
    console.error('MONGO_URI is not configured. Copy backend/.env.example to .env and add a MongoDB Atlas connection string.');
    process.exitCode = 1;
    return;
  }
  await mongoose.connect(process.env.MONGO_URI);
  console.log('MongoDB connected');
  app.listen(PORT, () => console.log(`FindIt API running at http://localhost:${PORT}`));
}
start();
