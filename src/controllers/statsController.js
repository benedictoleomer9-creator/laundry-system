const OrderModel = require('../models/OrderModel');

async function getStats(req, res, next) {
  try {
    const stats = await OrderModel.getStats();
    res.json(stats);
  } catch (err) {
    next(err);
  }
}

module.exports = { getStats };
