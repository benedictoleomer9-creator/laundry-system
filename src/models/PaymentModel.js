const db = require('../config/db');

class PaymentModel {
  static async getPayments(limit = 100) {
    const [rows] = await db.query(`
      SELECT p.id, p.order_id, o.tracking_code, c.name AS customer, p.amount, p.method, p.reference_no, p.paid_by, p.notes, p.paid_at
      FROM payments p
      JOIN orders o ON o.id = p.order_id
      JOIN customers c ON c.id = o.customer_id
      ORDER BY p.id DESC
      LIMIT ?
    `, [limit]);
    return rows;
  }

  static async getSummary() {
    const [rows] = await db.query(`
      SELECT
        COALESCE(SUM(total) FILTER (WHERE status <> 'Cancelled' AND deleted_at IS NULL), 0)::NUMERIC(10,2) AS gross_billed,
        COALESCE(SUM(amount_paid) FILTER (WHERE status <> 'Cancelled' AND deleted_at IS NULL), 0)::NUMERIC(10,2) AS total_collected,
        COALESCE(SUM(GREATEST(total - COALESCE(amount_paid, 0), 0)) FILTER (WHERE status <> 'Cancelled' AND deleted_at IS NULL), 0)::NUMERIC(10,2) AS total_unpaid,
        COUNT(*) FILTER (WHERE payment_status = 'Paid' AND status <> 'Cancelled' AND deleted_at IS NULL)::INT AS paid_count,
        COUNT(*) FILTER (WHERE payment_status <> 'Paid' AND status <> 'Cancelled' AND deleted_at IS NULL)::INT AS unpaid_count
      FROM orders
    `);
    return rows[0] || {};
  }

  static async recordPayment(orderId, amount, method = 'Cash', referenceNo = '', actor = 'admin', notes = '') {
    await db.pool.query(
      'CALL sp_record_payment($1, $2, $3, $4, $5, $6)',
      [orderId, amount, method, referenceNo, actor, notes]
    );
  }
}

module.exports = PaymentModel;
