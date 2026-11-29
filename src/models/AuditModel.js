const db = require('../config/db');

class AuditModel {
  /**
   * Technical Requirement: Audit Trail and Database Logging
   * Fetches latest system and order events from audit_logs
   */
  static async getAll(limit = 100) {
    const [rows] = await db.query(`
      SELECT id, user_name, action, entity_name, entity_id, old_values, new_values, description, created_at
      FROM audit_logs
      ORDER BY id DESC
      LIMIT ?
    `, [limit]);
    return rows;
  }
}

module.exports = AuditModel;
