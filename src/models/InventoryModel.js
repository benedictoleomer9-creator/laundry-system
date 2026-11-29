const db = require('../config/db');

class InventoryModel {
  static async getAll() {
    const [rows] = await db.query(`
      SELECT id, name, category, quantity, unit, reorder_level,
             (quantity <= reorder_level) AS is_low_stock,
             updated_at, created_at
      FROM inventory_items
      ORDER BY is_low_stock DESC, name ASC
    `);
    return rows;
  }

  static async create(name, category, quantity, unit, reorderLevel, actor = 'admin') {
    const [result] = await db.query(
      `INSERT INTO inventory_items(name, category, quantity, unit, reorder_level)
       VALUES (?, ?, ?, ?, ?)`,
      [name, category || 'Supplies', quantity, unit || 'pcs', reorderLevel ?? 5]
    );
    if (quantity > 0) {
      await db.query(
        'INSERT INTO inventory_logs(item_id, change_qty, reason, actor) VALUES (?, ?, ?, ?)',
        [result.insertId, quantity, 'Initial stock', actor]
      );
    }
    return result.insertId;
  }

  static async adjustStock(id, changeQty, reason, actor = 'admin') {
    return await db.withTransaction(async (tx) => {
      const [rows] = await tx.query('SELECT id, name, quantity FROM inventory_items WHERE id = ?', [id]);
      if (!rows[0]) throw new Error('Inventory item not found.');

      const nextQty = Number(rows[0].quantity) + Number(changeQty);
      if (nextQty < 0) throw new Error(`Insufficient stock for ${rows[0].name}. Available: ${rows[0].quantity}`);

      await tx.query(
        'UPDATE inventory_items SET quantity = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
        [nextQty, id]
      );
      await tx.query(
        'INSERT INTO inventory_logs(item_id, change_qty, reason, actor) VALUES (?, ?, ?, ?)',
        [id, changeQty, reason || (changeQty >= 0 ? 'Restock' : 'Usage'), actor]
      );
      return { id, name: rows[0].name, quantity: nextQty };
    });
  }

  static async delete(id) {
    await db.query('DELETE FROM inventory_items WHERE id = ?', [id]);
  }

  static async getLogs(limit = 50) {
    const [rows] = await db.query(`
      SELECT l.id, i.name AS item_name, i.unit, l.change_qty, l.reason, l.actor, l.created_at
      FROM inventory_logs l
      JOIN inventory_items i ON i.id = l.item_id
      ORDER BY l.id DESC
      LIMIT ?
    `, [limit]);
    return rows;
  }
}

module.exports = InventoryModel;
