const OrderModel = require('../models/OrderModel');
const ServiceModel = require('../models/ServiceModel');
const PaymentModel = require('../models/PaymentModel');
const { generateTrackingCode } = require('../utils/hash');

const STATUSES = ['Received', 'Washing', 'Drying', 'Folding', 'Ready for Pickup', 'Completed', 'Cancelled'];

async function getOrders(req, res, next) {
  try {
    const orders = await OrderModel.getAll();
    res.json(orders);
  } catch (err) {
    next(err);
  }
}

async function getActiveOrders(req, res, next) {
  try {
    const orders = await OrderModel.getActive();
    res.json(orders);
  } catch (err) {
    next(err);
  }
}

async function getReadyOrders(req, res, next) {
  try {
    const orders = await OrderModel.getReady();
    res.json(orders);
  } catch (err) {
    next(err);
  }
}

async function getOrderById(req, res, next) {
  try {
    const id = Number(req.params.id);
    if (!id || id <= 0) {
      return res.status(400).json({ error: 'Valid order ID required.' });
    }
    const order = await OrderModel.getById(id);
    if (!order) {
      return res.status(404).json({ error: 'Order not found.' });
    }
    res.json(order);
  } catch (err) {
    next(err);
  }
}

async function createOrder(req, res, next) {
  try {
    const { name, phone, address, serviceId, weight, paidNow, paymentMethod } = req.body;
    const kg = parseFloat(weight);
    const sid = parseInt(serviceId);

    if (!name || !phone || isNaN(kg) || kg <= 0) {
      return res.status(400).json({ error: 'Customer name, phone number, and a positive weight are required.' });
    }

    const service = await ServiceModel.findById(sid);
    if (!service) {
      return res.status(400).json({ error: 'Selected service does not exist.' });
    }

    const trackingCode = generateTrackingCode();

    // Invokes Stored Procedure sp_create_order inside explicit Transaction
    const orderId = await OrderModel.create(
      trackingCode,
      name.trim(),
      phone.trim(),
      address ? address.trim() : '',
      sid,
      kg
    );

    // Retrieve created order summary
    const createdOrder = await OrderModel.findByTrackingCode(trackingCode);
    const totalAmount = createdOrder ? Number(createdOrder.total) : Math.round(kg * Number(service.price_per_kg) * 100) / 100;

    // Optional upfront payment
    if (paidNow && orderId && totalAmount > 0) {
      const actor = req.user ? req.user.username : 'admin';
      await PaymentModel.recordPayment(orderId, totalAmount, paymentMethod || 'Cash', '', actor, 'Paid at drop-off');
    }

    res.json({
      id: orderId,
      trackingCode,
      customer: name.trim(),
      phone: phone.trim(),
      address: address || '',
      service: service.name,
      weight: kg,
      pricePerKg: Number(service.price_per_kg),
      total: totalAmount,
      paymentStatus: paidNow ? 'Paid' : 'Unpaid'
    });
  } catch (err) {
    next(err);
  }
}

async function updateStatus(req, res, next) {
  try {
    const { id, status } = req.body;
    if (!id || !status) {
      return res.status(400).json({ error: 'Order ID and status are required.' });
    }
    if (!STATUSES.includes(status)) {
      return res.status(400).json({ error: 'Invalid status. Allowed: ' + STATUSES.join(', ') });
    }

    const actor = req.user ? req.user.username : 'admin';
    await OrderModel.updateStatus(Number(id), status, actor);
    res.json({ ok: true, id: Number(id), status });
  } catch (err) {
    next(err);
  }
}

async function deleteOrder(req, res, next) {
  try {
    const id = req.query.id || req.body.id;
    const reason = req.body.reason || 'Cancelled/Deleted by staff';
    if (!id || Number(id) <= 0) {
      return res.status(400).json({ error: 'Valid order ID is required.' });
    }

    const actor = req.user ? req.user.username : 'admin';
    await OrderModel.delete(Number(id), reason, actor);
    res.json({ ok: true, message: 'Order soft-deleted and logged successfully.' });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  getOrders,
  getActiveOrders,
  getReadyOrders,
  getOrderById,
  createOrder,
  updateStatus,
  deleteOrder
};
