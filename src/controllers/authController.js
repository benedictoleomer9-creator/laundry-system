const crypto = require('crypto');
const UserModel = require('../models/UserModel');
const { sha256 } = require('../utils/hash');
const { registerToken } = require('../middlewares/auth');

async function login(req, res, next) {
  try {
    const { username, password, role } = req.body;
    if (!username || !password) {
      return res.status(400).json({ error: 'Username and password are required.' });
    }

    const user = await UserModel.findByUsernameAndPassword(username.trim(), sha256(password));
    if (!user) {
      return res.status(401).json({ error: 'Wrong username or password.' });
    }

    // Role validation: if a role is specified, ensure it matches
    if (role && user.role !== role) {
      return res.status(403).json({ error: `This account does not have ${role} access.` });
    }

    // Staff must be verified by admin before accessing the system
    if (user.role === 'staff' && !user.is_verified) {
      return res.status(403).json({ error: 'Your account is pending admin verification. Please wait for approval.' });
    }

    const token = crypto.randomUUID();
    registerToken(token, { id: user.id, username: user.username, role: user.role, fullName: user.full_name });
    res.json({ token, username: user.username, role: user.role, fullName: user.full_name });
  } catch (err) {
    next(err);
  }
}

async function signup(req, res, next) {
  try {
    const { username, password, fullName, email } = req.body;
    if (!username || !password || !fullName) {
      return res.status(400).json({ error: 'Username, password, and full name are required.' });
    }
    if (username.trim().length < 3) {
      return res.status(400).json({ error: 'Username must be at least 3 characters.' });
    }
    if (password.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters.' });
    }

    const existing = await UserModel.findByUsername(username.trim());
    if (existing) {
      return res.status(409).json({ error: 'Username is already taken.' });
    }

    const id = await UserModel.create(username.trim(), sha256(password), fullName.trim(), email ? email.trim() : null, 'staff');
    res.json({ ok: true, id, message: 'Account created! Please wait for admin verification before you can log in.' });
  } catch (err) {
    next(err);
  }
}

async function getPendingStaff(req, res, next) {
  try {
    const list = await UserModel.getPendingStaff();
    res.json(list);
  } catch (err) {
    next(err);
  }
}

async function getAllStaff(req, res, next) {
  try {
    const list = await UserModel.getAllStaff();
    res.json(list);
  } catch (err) {
    next(err);
  }
}

async function verifyStaff(req, res, next) {
  try {
    const id = Number(req.params.id);
    if (!id) return res.status(400).json({ error: 'Valid staff ID is required.' });
    await UserModel.verifyStaff(id);
    res.json({ ok: true, message: 'Staff member has been verified and can now log in.' });
  } catch (err) {
    next(err);
  }
}

async function rejectStaff(req, res, next) {
  try {
    const id = Number(req.params.id);
    if (!id) return res.status(400).json({ error: 'Valid staff ID is required.' });
    await UserModel.rejectStaff(id);
    res.json({ ok: true, message: 'Staff registration has been rejected.' });
  } catch (err) {
    next(err);
  }
}

module.exports = { login, signup, getPendingStaff, getAllStaff, verifyStaff, rejectStaff };
