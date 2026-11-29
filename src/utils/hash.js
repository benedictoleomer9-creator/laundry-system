const crypto = require('crypto');

function sha256(str) {
  return crypto.createHash('sha256').update(String(str)).digest('hex');
}

function generateTrackingCode() {
  return 'DPT-' + crypto.randomUUID().replace(/-/g, '').substring(0, 6).toUpperCase();
}

module.exports = { sha256, generateTrackingCode };
