const db = require('../config/db');

class OrderModel {
  /**
   * Technical Requirement: Database View
   * Retrieves all non-deleted orders using vw_order_details
   */
  static async getAll() {
    const [rows] = await db.query(`
      SELECT * FROM vw_order_details
      ORDER BY id DESC
      LIMIT 300
    `);
    return rows;
  }

  /**
   * Technical Requirement: Database View
   * Retrieves active orders currently in progress
   */
  static async getActive() {
    const [rows] = await db.query(`
      SELECT * FROM vw_active_orders
      ORDER BY id DESC
    `);
    return rows;
  }

  /**
   * Technical Requirement: Database View
   * Retrieves orders ready for pickup
   */
  static async getReady() {
    const [rows] = await db.query(`
      SELECT * FROM vw_ready_orders
      ORDER BY id DESC
    `);
    return rows;
  }

  /**
   * Technical Requirement: Database View
   */
  static async getById(id) {
    const [rows] = await db.query(`
      SELECT * FROM vw_order_details
      WHERE id = ?
    `, [id]);
    return rows[0] || null;
  }

  /**
   * Technical Requirement: User-Defined Function
   * Calls PL/pgSQL function fn_get_order_summary(p_tracking_code)
   */
  static async findByTrackingCode(code) {
    const [rows] = await db.query(`
      SELECT * FROM fn_get_order_summary(?)
    `, [code.toUpperCase()]);
    if (!rows || rows.length === 0) return null;
    const r = rows[0];
    return {
      id: r.order_id,
      tracking_code: r.tracking_code,
      status: r.status,
      weight_kg: r.weight_kg,
      total: r.total,
      created_at: r.created_at,
      updated_at: r.updated_at,
      service: r.service_name,
      price_per_kg: r.price_per_kg,
      customer: r.customer_name,
      phone: r.phone
    };
  }

  static async getHistory(trackingCode) {
    const [rows] = await db.query(`
      SELECT l.status, l.changed_at
      FROM order_status_log l
      JOIN orders o ON o.id = l.order_id
      WHERE UPPER(o.tracking_code) = ?
      ORDER BY l.id ASC
    `, [trackingCode.toUpperCase()]);
    return rows;
  }

  /**
   * Technical Requirement: Stored Procedure & Transaction Management
   * Calls PL/pgSQL procedure sp_create_order inside an explicit BEGIN/COMMIT/ROLLBACK block
   */
  static async create(trackingCode, customerName, phone, address, serviceId, weightKg) {
    return await db.withTransaction(async (tx) => {
      const res = await tx.raw.query(
        'CALL sp_create_order($1, $2, $3, $4, $5, $6, $7)',
        [customerName, phone, address || '', serviceId, weightKg, trackingCode, null]
      );
      const orderId = res.rows[0]?.p_order_id;
      return orderId;
    });
  }

  /**
   * Technical Requirement: Stored Procedure & Database Triggers
   * Calls PL/pgSQL procedure sp_update_order_status
   */
  static async updateStatus(id, status, actor = 'admin') {
    await db.pool.query('CALL sp_update_order_status($1, $2, $3)', [id, status, actor]);
  }

  /**
   * Technical Requirement: Stored Procedure (Soft Delete & Audit Log)
   * Calls PL/pgSQL procedure sp_soft_delete_order
   */
  static async delete(id, reason = 'Cancelled by staff', actor = 'admin') {
    await db.pool.query('CALL sp_soft_delete_order($1, $2, $3)', [id, reason, actor]);
  }

  /**
   * Technical Requirement: User-Defined Function
   * Calls PL/pgSQL function fn_get_dashboard_stats()
   */
  static async getStats() {
    const [rows] = await db.query('SELECT * FROM fn_get_dashboard_stats()');
    const s = rows[0] || {};
    return {
      totalOrders: Number(s.total_orders || 0),
      activeOrders: Number(s.active_orders || 0),
      readyOrders: Number(s.ready_orders || 0),
      completedOrders: Number(s.completed_orders || 0),
      totalRevenue: Number(s.total_revenue || 0),
      dbEngine: 'PostgreSQL (with PL/pgSQL Functions, Procedures & Triggers)'
    };
  }
}

module.exports = OrderModel;
