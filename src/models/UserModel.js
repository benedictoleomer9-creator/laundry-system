const db = require('../config/db');

class UserModel {
  static async findByUsernameAndPassword(username, passwordHash) {
    const [rows] = await db.query(
      'SELECT id, username, role, full_name, COALESCE(is_verified, true) AS is_verified FROM users WHERE username = ? AND password_hash = ?',
      [username, passwordHash]
    );
    return rows[0] || null;
  }

  static async create(username, passwordHash, fullName, email, role = 'staff') {
    const [result] = await db.query(
      'INSERT INTO users (username, password_hash, full_name, email, role, is_verified) VALUES (?, ?, ?, ?, ?, ?)',
      [username, passwordHash, fullName, email || null, role, role === 'admin']
    );
    return result.insertId;
  }

  static async findByUsername(username) {
    const [rows] = await db.query(
      'SELECT id, username, role, full_name, email, COALESCE(is_verified, true) AS is_verified FROM users WHERE username = ?',
      [username]
    );
    return rows[0] || null;
  }

  static async getPendingStaff() {
    const [rows] = await db.query(
      "SELECT id, username, full_name, email, role, created_at FROM users WHERE role = 'staff' AND is_verified = false ORDER BY created_at DESC"
    );
    return rows;
  }

  static async getAllStaff() {
    const [rows] = await db.query(
      "SELECT id, username, full_name, email, role, COALESCE(is_verified, true) AS is_verified, created_at FROM users WHERE role = 'staff' ORDER BY created_at DESC"
    );
    return rows;
  }

  static async verifyStaff(id) {
    await db.query('UPDATE users SET is_verified = true WHERE id = ?', [id]);
  }

  static async rejectStaff(id) {
    await db.query('DELETE FROM users WHERE id = ? AND is_verified = false', [id]);
  }
}

module.exports = UserModel;
