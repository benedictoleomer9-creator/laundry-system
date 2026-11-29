const express = require('express');
const router = express.Router();

const { login, signup, getPendingStaff, getAllStaff, verifyStaff, rejectStaff } = require('../controllers/authController');
const { getServices, saveService, updateServicePrice } = require('../controllers/serviceController');
const {
  getOrders,
  getActiveOrders,
  getReadyOrders,
  getOrderById,
  createOrder,
  updateStatus,
  deleteOrder
} = require('../controllers/orderController');
const { track } = require('../controllers/trackController');
const { getStats } = require('../controllers/statsController');
const { getAuditLogs } = require('../controllers/auditController');
const { getDailyRevenueReport, getSalesInsights } = require('../controllers/reportController');
const { getCustomers, createCustomer, updateCustomer } = require('../controllers/customerController');
const { getExpenses, createExpense, deleteExpense } = require('../controllers/expenseController');
const { getInventory, createInventoryItem, adjustInventoryStock, deleteInventoryItem } = require('../controllers/inventoryController');
const { getPaymentsOverview, recordPayment } = require('../controllers/paymentController');
const { authMiddleware, adminOnly } = require('../middlewares/auth');

// ==============================================================================
// RESTful API Endpoints
// ==============================================================================

// Authentication (Public)
router.post('/login', login);
router.post('/signup', signup);
router.post('/register', signup);

// Staff Management (Admin Only)
router.get('/staff/pending', authMiddleware, adminOnly, getPendingStaff);
router.get('/staff', authMiddleware, adminOnly, getAllStaff);
router.put('/staff/:id/verify', authMiddleware, adminOnly, verifyStaff);
router.delete('/staff/:id/reject', authMiddleware, adminOnly, rejectStaff);

// Laundry Services Management
router.get('/services', getServices);
router.post('/services', authMiddleware, adminOnly, saveService);
router.put('/services/:id/price', authMiddleware, adminOnly, updateServicePrice);

// Customer Tracking (Public)
router.get('/track', track);
router.get('/track/:code', (req, res, next) => { req.query.code = req.params.code; return track(req, res, next); });

// Organized Order Management (Protected)
router.get('/orders', authMiddleware, getOrders);
router.get('/orders/active', authMiddleware, getActiveOrders);
router.get('/orders/ready', authMiddleware, getReadyOrders);
router.get('/orders/:id', authMiddleware, getOrderById);
router.post('/orders', authMiddleware, createOrder);
router.put('/orders/status', authMiddleware, updateStatus);
router.delete('/orders', authMiddleware, adminOnly, deleteOrder);

// Customer Records (Protected - Admin Only)
router.get('/customers', authMiddleware, adminOnly, getCustomers);
router.post('/customers', authMiddleware, adminOnly, createCustomer);
router.put('/customers/:id', authMiddleware, adminOnly, updateCustomer);

// Payment Monitoring (Protected)
router.get('/payments', authMiddleware, getPaymentsOverview);
router.post('/payments', authMiddleware, recordPayment);

// Expense Tracking (Protected)
router.get('/expenses', authMiddleware, adminOnly, getExpenses);
router.post('/expenses', authMiddleware, createExpense);
router.delete('/expenses/:id', authMiddleware, adminOnly, deleteExpense);

// Inventory Management (Protected)
router.get('/inventory', authMiddleware, getInventory);
router.post('/inventory', authMiddleware, createInventoryItem);
router.put('/inventory/:id/adjust', authMiddleware, adjustInventoryStock);
router.delete('/inventory/:id', authMiddleware, adminOnly, deleteInventoryItem);

// Dashboard Analytics, Sales Reports & Insights, and Audit Trail (Admin Only)
router.get('/stats', authMiddleware, getStats);
router.get('/reports/daily', authMiddleware, adminOnly, getDailyRevenueReport);
router.get('/reports/insights', authMiddleware, adminOnly, getSalesInsights);
router.get('/audit-logs', authMiddleware, adminOnly, getAuditLogs);

module.exports = router;
