const db = require('../config/db');

class ServiceModel {
  static async getAll() {
    const [rows] = await db.query('SELECT * FROM services ORDER BY id ASC');
    return rows;
  }

  static async findById(id) {
    const [rows] = await db.query('SELECT * FROM services WHERE id = ?', [id]);
    return rows[0] || null;
  }

  static async create(name, pricePerKg) {
    const [result] = await db.query('INSERT INTO services(name, price_per_kg) VALUES (?, ?)', [name, pricePerKg]);
    return result.insertId;
  }

  static async update(id, name, pricePerKg) {
    await db.query('UPDATE services SET name = ?, price_per_kg = ? WHERE id = ?', [name, pricePerKg, id]);
  }

  /**
   * Technical Requirement: Stored Procedure & Trigger
   * Updates service price using sp_update_service_price which auto-audits the change
   */
  static async updatePrice(id, newPrice, actor = 'admin') {
    await db.pool.query('CALL sp_update_service_price($1, $2, $3)', [id, newPrice, actor]);
  }
}

module.exports = ServiceModel;
