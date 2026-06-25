import express from 'express';
import cors from 'cors';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { env } from './config/env.js';
import { initializeScheduler } from './services/scheduler.js';

// Route imports
import authRoutes from './routes/authRoutes.js';
import profileRoutes from './routes/profileRoutes.js';
import goalRoutes from './routes/goalRoutes.js';
import analyticsRoutes from './routes/analyticsRoutes.js';
import reportRoutes from './routes/reportRoutes.js';
import notificationRoutes from './routes/notificationRoutes.js';

const app = express();

// Set ES module directory path resolution
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Ensure public directories exist for serving reports
const publicReportsDir = path.join(process.cwd(), 'public', 'reports');
if (!fs.existsSync(publicReportsDir)) {
  fs.mkdirSync(publicReportsDir, { recursive: true });
  console.log(`📂 Created public reports directory at: ${publicReportsDir}`);
}

// Middlewares
app.use(cors({
  origin: '*', // Allow all for local presentation and testing
  credentials: true,
}));
app.use(express.json());

// Serve static reports
app.use('/reports', express.static(path.join(process.cwd(), 'public', 'reports')));

// Health check / API ping
app.get('/api/health', (req, res) => {
  res.status(200).json({ status: 'ok', timestamp: new Date() });
});

// Mount Routes
app.use('/api/auth', authRoutes);
app.use('/api', profileRoutes);
app.use('/api', goalRoutes);
app.use('/api', analyticsRoutes);
app.use('/api', reportRoutes);
app.use('/api', notificationRoutes);

// Error Handling Middleware
app.use((err: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
  console.error('Unhandled Server Error:', err);
  res.status(500).json({ error: 'Internal Server Error' });
});

// Start scheduler
initializeScheduler();

// Start server
const PORT = parseInt(env.PORT, 10);
app.listen(PORT, '0.0.0.0', () => {
  console.log(`🚀 Goal Tracker Backend API is running on http://localhost:${PORT}`);
  console.log(`📄 Static reports served at http://localhost:${PORT}/reports/`);
});

export default app;
