const CustomerModel = require('../models/CustomerModel');

async function getCustomers(req, res, next) {
  try {
    const customers = await CustomerModel.getAllWithStats();
    res.json(customers);
  } catch (err) {
    next(err);
  }
}

async function createCustomer(req, res, next) {
  try {
    const { name, phone, address } = req.body;
    if (!name || !phone) {
      return res.status(400).json({ error: 'Customer name and phone number are required.' });
    }
    const existing = await CustomerModel.findByPhone(phone.trim());
    if (existing) {
      return res.status(409).json({ error: 'A customer with this phone number already exists.' });
    }
    const id = await CustomerModel.create(name.trim(), phone.trim(), address ? address.trim() : '');
    res.json({ ok: true, id });
  } catch (err) {
    next(err);
  }
}

async function updateCustomer(req, res, next) {
  try {
    const id = Number(req.params.id);
    const { name, phone, address } = req.body;
    if (!id || !name || !phone) {
      return res.status(400).json({ error: 'Customer ID, name, and phone number are required.' });
    }
    await CustomerModel.update(id, name.trim(), address ? address.trim() : '', phone.trim());
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
}

module.exports = { getCustomers, createCustomer, updateCustomer };
