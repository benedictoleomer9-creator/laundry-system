const db = require('../config/db');

class ExpenseModel {
  static async getAll() {
    const [rows] = await db.query(`
      SELECT id, category, description, amount, expense_date, recorded_by, created_at
      FROM expenses
      ORDER BY expense_date DESC, id DESC
      LIMIT 300
    `);
    return rows;
  }

  static async getSummary() {
    const [rows] = await db.query(`
      SELECT
        COALESCE(SUM(amount), 0)::NUMERIC(10,2) AS total_expenses,
        COALESCE(SUM(amount) FILTER (WHERE DATE_TRUNC('month', expense_date) = DATE_TRUNC('month', CURRENT_DATE)), 0)::NUMERIC(10,2) AS month_expenses,
        COUNT(*)::INT AS expense_count
      FROM expenses
    `);
    return rows[0] || { total_expenses: 0, month_expenses: 0, expense_count: 0 };
  }

  static async create(category, description, amount, expenseDate, actor = 'admin') {
    const [result] = await db.query(
      'INSERT INTO expenses(category, description, amount, expense_date, recorded_by) VALUES (?, ?, ?, ?, ?)',
      [category, description, amount, expenseDate || new Date().toISOString().slice(0, 10), actor]
    );
    await db.query(
      `INSERT INTO audit_logs(user_name, action, entity_name, entity_id, new_values, description)
       VALUES (?, 'INSERT', 'expenses', ?, ?::jsonb, ?)`,
      [actor, result.insertId, JSON.stringify({ category, description, amount }), `Expense recorded: ${category} - ₱${Number(amount).toFixed(2)}`]
    );
    return result.insertId;
  }

  static async delete(id, actor = 'admin') {
    const [rows] = await db.query('SELECT category, description, amount FROM expenses WHERE id = ?', [id]);
    await db.query('DELETE FROM expenses WHERE id = ?', [id]);
    if (rows[0]) {
      await db.query(
        `INSERT INTO audit_logs(user_name, action, entity_name, entity_id, old_values, description)
         VALUES (?, 'DELETE', 'expenses', ?, ?::jsonb, ?)`,
        [actor, id, JSON.stringify(rows[0]), `Expense deleted: ${rows[0].description} (₱${rows[0].amount})`]
      );
    }
  }
}

module.exports = ExpenseModel;
