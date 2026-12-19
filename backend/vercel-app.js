const express = require('express');

const app = express();
let nestHandler = null;
let loadError = null;

try {
  nestHandler = require('./dist/vercel-entry');
} catch (err) {
  loadError = err instanceof Error ? err : new Error(String(err));
  console.error('Failed to load ./dist/vercel-entry:', loadError);
}

app.use((req, res, next) => {
  if (loadError || !nestHandler) {
    return res.status(500).json({
      success: false,
      statusCode: 500,
      message: `Server module load error: ${loadError ? loadError.message : 'Handler unavailable'}`,
      path: req.url,
      timestamp: new Date().toISOString(),
    });
  }
  return nestHandler(req, res, next);
});

module.exports = app;
