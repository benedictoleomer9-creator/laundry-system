const OrderModel = require('../models/OrderModel');

const STEPS = ['Received', 'Washing', 'Drying', 'Folding', 'Ready for Pickup', 'Completed'];

async function track(req, res, next) {
  try {
    const code = (req.query.code || '').trim().toUpperCase();
    if (!code) {
      return res.status(400).json({ error: 'Please enter a tracking code.' });
    }

    const order = await OrderModel.findByTrackingCode(code);
    if (!order) {
      return res.status(404).json({ error: 'No order found for tracking code ' + code });
    }

    const history = await OrderModel.getHistory(code);

    // Customer privacy masking
    const parts = String(order.customer).trim().split(/\s+/);
    const maskedCustomer = parts.length > 1 ? `${parts[0]} ${parts[parts.length - 1][0]}.` : parts[0];

    res.json({
      ...order,
      customer: maskedCustomer,
      history,
      steps: STEPS
    });
  } catch (err) {
    next(err);
  }
}

module.exports = { track };
