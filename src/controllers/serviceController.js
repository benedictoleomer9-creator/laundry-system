const ServiceModel = require('../models/ServiceModel');

async function getServices(req, res, next) {
  try {
    const services = await ServiceModel.getAll();
    res.json(services);
  } catch (err) {
    next(err);
  }
}

async function saveService(req, res, next) {
  try {
    const { id, name, price_per_kg } = req.body;
    const price = parseFloat(price_per_kg);
    if (!name || isNaN(price) || price < 0) {
      return res.status(400).json({ error: 'Valid service name and positive price/kg are required.' });
    }

    if (id) {
      await ServiceModel.update(parseInt(id), name.trim(), price);
    } else {
      await ServiceModel.create(name.trim(), price);
    }

    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
}

async function updateServicePrice(req, res, next) {
  try {
    const id = Number(req.params.id);
    const price = parseFloat(req.body.price);
    if (!id || isNaN(price) || price <= 0) {
      return res.status(400).json({ error: 'Valid service ID and positive price required.' });
    }
    const actor = req.user ? req.user.username : 'admin';
    await ServiceModel.updatePrice(id, price, actor);
    res.json({ ok: true, message: 'Service price updated and audited.' });
  } catch (err) {
    next(err);
  }
}

module.exports = { getServices, saveService, updateServicePrice };
