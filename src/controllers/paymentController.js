const PaymentModel = require('../models/PaymentModel');

async function getPaymentsOverview(req, res, next) {
  try {
    const [payments, summary] = await Promise.all([
      PaymentModel.getPayments(100),
      PaymentModel.getSummary()
    ]);
    res.json({ payments, summary });
  } catch (err) {
    next(err);
  }
}

async function recordPayment(req, res, next) {
  try {
    const { orderId, amount, method, referenceNo, notes } = req.body;
    const oid = Number(orderId);
    const amt = parseFloat(amount);
    if (!oid || isNaN(amt) || amt <= 0) {
      return res.status(400).json({ error: 'Valid order ID and positive payment amount are required.' });
    }
    const actor = req.user ? req.user.username : 'admin';
    await PaymentModel.recordPayment(oid, amt, method || 'Cash', referenceNo || '', actor, notes || '');
    res.json({ ok: true, message: 'Payment recorded successfully.' });
  } catch (err) {
    next(err);
  }
}

module.exports = { getPaymentsOverview, recordPayment };
