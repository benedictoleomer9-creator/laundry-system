const ReportModel = require('../models/ReportModel');

async function getDailyRevenueReport(req, res, next) {
  try {
    const report = await ReportModel.getDailyRevenueSummary();
    res.json(report);
  } catch (err) {
    next(err);
  }
}

async function getSalesInsights(req, res, next) {
  try {
    const insights = await ReportModel.getSalesInsights();
    res.json(insights);
  } catch (err) {
    next(err);
  }
}

module.exports = { getDailyRevenueReport, getSalesInsights };
