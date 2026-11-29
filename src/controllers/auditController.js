const AuditModel = require('../models/AuditModel');

async function getAuditLogs(req, res, next) {
  try {
    const limit = Math.min(Number(req.query.limit) || 100, 500);
    const logs = await AuditModel.getAll(limit);
    res.json(logs);
  } catch (err) {
    next(err);
  }
}

module.exports = { getAuditLogs };
