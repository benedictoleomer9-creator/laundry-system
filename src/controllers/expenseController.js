const ExpenseModel = require('../models/ExpenseModel');

async function getExpenses(req, res, next) {
  try {
    const [items, summary] = await Promise.all([
      ExpenseModel.getAll(),
      ExpenseModel.getSummary()
    ]);
    res.json({ items, summary });
  } catch (err) {
    next(err);
  }
}

async function createExpense(req, res, next) {
  try {
    const { category, description, amount, expenseDate } = req.body;
    const amt = parseFloat(amount);
    if (!category || !description || isNaN(amt) || amt <= 0) {
      return res.status(400).json({ error: 'Category, description, and positive amount are required.' });
    }
    const actor = req.user ? req.user.username : 'admin';
    const id = await ExpenseModel.create(category.trim(), description.trim(), amt, expenseDate, actor);
    res.json({ ok: true, id });
  } catch (err) {
    next(err);
  }
}

async function deleteExpense(req, res, next) {
  try {
    const id = Number(req.params.id || req.query.id);
    if (!id || id <= 0) {
      return res.status(400).json({ error: 'Valid expense ID is required.' });
    }
    const actor = req.user ? req.user.username : 'admin';
    await ExpenseModel.delete(id, actor);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
}

module.exports = { getExpenses, createExpense, deleteExpense };
