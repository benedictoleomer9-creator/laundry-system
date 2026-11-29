function modelErrorHandler(err, req, res, next) {
  console.error('[Error]', err);

  // Catch MySQL trigger signal violations (SQLSTATE 45000)
  if (err.sqlState === '45000') {
    return res.status(400).json({ error: err.message });
  }

  const status = err.statusCode || 500;
  const message = err.message || 'Internal server error';
  res.status(status).json({ error: message });
}

module.exports = modelErrorHandler;
