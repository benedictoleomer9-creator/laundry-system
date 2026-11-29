const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
require('dotenv').config();

const routes = require('./src/routes');
const modelErrorHandler = require('./src/middlewares/modelErrorHandler');
const db = require('./src/config/db');

// Ensure staff auth columns exist (idempotent startup migration)
db.pool.query(`
  ALTER TABLE IF EXISTS users ADD COLUMN IF NOT EXISTS email VARCHAR(150);
  ALTER TABLE IF EXISTS users ADD COLUMN IF NOT EXISTS is_verified BOOLEAN NOT NULL DEFAULT true;
`).catch(() => {});

const app = express();
const PORT = process.env.PORT || 8080;

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// API Routes
app.use('/api', routes);

// Serve Frontend Static Files
const frontendPath = path.join(__dirname, 'frontend');
app.use(express.static(frontendPath));

// Fallback to index.html for root
app.get('/', (req, res) => {
  res.sendFile(path.join(frontendPath, 'index.html'));
});

// Centralized Error Handling Middleware
app.use(modelErrorHandler);

// Start Server
app.listen(PORT, '0.0.0.0', () => {
  const os = require('os');
  let networkIp = 'localhost';
  const nets = os.networkInterfaces();
  for (const name of Object.keys(nets)) {
    for (const net of nets[name]) {
      if (net.family === 'IPv4' && !net.internal) {
        networkIp = net.address;
        break;
      }
    }
    if (networkIp !== 'localhost') break;
  }

  console.log('=================================================');
  console.log('  Laundry Shop Management System is RUNNING!');
  console.log(`  PC Access:      http://localhost:${PORT}`);
  console.log(`  Login Page:     http://localhost:${PORT}/login.html`);
  console.log(`  Admin Panel:    http://localhost:${PORT}/admin.html`);
  console.log(`  Staff Panel:    http://localhost:${PORT}/staff.html`);
  console.log(`  Phone Browser:  http://${networkIp}:${PORT}`);
  console.log('  Admin Login:    admin / admin123');
  console.log('=================================================');
});
