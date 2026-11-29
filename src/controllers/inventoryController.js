const InventoryModel = require('../models/InventoryModel');

async function getInventory(req, res, next) {
  try {
    const [items, logs] = await Promise.all([
      InventoryModel.getAll(),
      InventoryModel.getLogs(40)
    ]);
    res.json({ items, logs });
  } catch (err) {
    next(err);
  }
}

async function createInventoryItem(req, res, next) {
  try {
    const { name, category, quantity, unit, reorderLevel } = req.body;
    const qty = parseFloat(quantity ?? 0);
    const reorder = parseFloat(reorderLevel ?? 5);
    if (!name || isNaN(qty) || qty < 0) {
      return res.status(400).json({ error: 'Item name and non-negative quantity are required.' });
    }
    const actor = req.user ? req.user.username : 'admin';
    const id = await InventoryModel.create(name.trim(), category || 'Supplies', qty, unit || 'pcs', reorder, actor);
    res.json({ ok: true, id });
  } catch (err) {
    next(err);
  }
}

async function adjustInventoryStock(req, res, next) {
  try {
    const id = Number(req.params.id);
    const changeQty = parseFloat(req.body.changeQty);
    const reason = (req.body.reason || '').trim();
    if (!id || isNaN(changeQty) || changeQty === 0) {
      return res.status(400).json({ error: 'Valid item ID and non-zero adjustment quantity are required.' });
    }
    const actor = req.user ? req.user.username : 'admin';
    const updated = await InventoryModel.adjustStock(id, changeQty, reason, actor);
    res.json({ ok: true, item: updated });
  } catch (err) {
    next(err);
  }
}

async function deleteInventoryItem(req, res, next) {
  try {
    const id = Number(req.params.id || req.query.id);
    if (!id || id <= 0) {
      return res.status(400).json({ error: 'Valid item ID is required.' });
    }
    await InventoryModel.delete(id);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
}

module.exports = { getInventory, createInventoryItem, adjustInventoryStock, deleteInventoryItem };
