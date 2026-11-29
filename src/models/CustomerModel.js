const db = require('../config/db');

class CustomerModel {
  static async getAllWithStats() {
    const [rows] = await db.query(`
      SELECT
        c.id,
        c.name,
        c.phone,
        c.address,
        c.created_at,
        COUNT(o.id) FILTER (WHERE o.deleted_at IS NULL)::INT AS order_count,
        COALESCE(SUM(o.total) FILTER (WHERE o.deleted_at IS NULL AND o.status <> 'Cancelled'), 0)::NUMERIC(10,2) AS total_spent,
        COALESCE(SUM(GREATEST(o.total - COALESCE(o.amount_paid, 0), 0)) FILTER (WHERE o.deleted_at IS NULL AND o.status <> 'Cancelled'), 0)::NUMERIC(10,2) AS unpaid_balance,
        MAX(o.created_at) FILTER (WHERE o.deleted_at IS NULL) AS last_order_at
      FROM customers c
      LEFT JOIN orders o ON o.customer_id = c.id
      GROUP BY c.id
      ORDER BY total_spent DESC, c.id DESC
    `);
    return rows;
  }

  static async findByPhone(phone) {
    const [rows] = await db.query('SELECT id, name, phone, address FROM customers WHERE phone = ?', [phone]);
    return rows[0] || null;
  }

  static async create(name, phone, address) {
    const [result] = await db.query(
      'INSERT INTO customers(name, phone, address) VALUES (?, ?, ?)',
      [name, phone, address || '']
    );
    return result.insertId;
  }

  static async update(id, name, address, phone = null) {
    if (phone) {
      await db.query('UPDATE customers SET name = ?, phone = ?, address = ? WHERE id = ?', [name, phone, address || '', id]);
    } else {
      await db.query('UPDATE customers SET name = ?, address = ? WHERE id = ?', [name, address || '', id]);
    }
  }
}

module.exports = CustomerModel;
