const db = require('../config/db');

class ReportModel {
  static async getDailyRevenueSummary() {
    const [rows] = await db.query(`
      SELECT order_date, total_orders, completed_orders, cancelled_orders, daily_revenue
      FROM vw_daily_revenue_summary
      LIMIT 30
    `);
    return rows;
  }

  static async getSalesInsights() {
    const [[kpi]] = await db.query(`
      SELECT
        COALESCE(SUM(total) FILTER (WHERE status <> 'Cancelled' AND deleted_at IS NULL), 0)::NUMERIC(10,2) AS gross_revenue,
        COALESCE(SUM(amount_paid) FILTER (WHERE status <> 'Cancelled' AND deleted_at IS NULL), 0)::NUMERIC(10,2) AS collected_revenue,
        COALESCE(SUM(GREATEST(total - COALESCE(amount_paid, 0), 0)) FILTER (WHERE status <> 'Cancelled' AND deleted_at IS NULL), 0)::NUMERIC(10,2) AS pending_receivables,
        COUNT(*) FILTER (WHERE status <> 'Cancelled' AND deleted_at IS NULL)::INT AS valid_orders,
        COALESCE(AVG(total) FILTER (WHERE status <> 'Cancelled' AND deleted_at IS NULL), 0)::NUMERIC(10,2) AS avg_order_value
      FROM orders
    `);

    const [[exp]] = await db.query(`
      SELECT COALESCE(SUM(amount), 0)::NUMERIC(10,2) AS total_expenses FROM expenses
    `);

    const [topServices] = await db.query(`
      SELECT
        s.name AS service,
        COUNT(o.id)::INT AS order_count,
        COALESCE(SUM(o.weight_kg), 0)::NUMERIC(10,2) AS total_kg,
        COALESCE(SUM(o.total), 0)::NUMERIC(10,2) AS revenue
      FROM services s
      LEFT JOIN orders o ON o.service_id = s.id AND o.deleted_at IS NULL AND o.status <> 'Cancelled'
      GROUP BY s.id, s.name
      ORDER BY revenue DESC
    `);

    const [paymentMethods] = await db.query(`
      SELECT method, COUNT(*)::INT AS tx_count, COALESCE(SUM(amount), 0)::NUMERIC(10,2) AS total_amount
      FROM payments
      GROUP BY method
      ORDER BY total_amount DESC
    `);

    const [dailySummary] = await db.query(`
      SELECT
        d.order_date,
        d.total_orders,
        d.completed_orders,
        d.daily_revenue,
        COALESCE(e.daily_expense, 0)::NUMERIC(10,2) AS daily_expense,
        (d.daily_revenue - COALESCE(e.daily_expense, 0))::NUMERIC(10,2) AS net_profit
      FROM vw_daily_revenue_summary d
      LEFT JOIN (
        SELECT expense_date, SUM(amount) AS daily_expense
        FROM expenses
        GROUP BY expense_date
      ) e ON e.expense_date = d.order_date
      ORDER BY d.order_date DESC
      LIMIT 15
    `);

    const [[lowStock]] = await db.query(`
      SELECT COUNT(*)::INT AS low_stock_count FROM inventory_items WHERE quantity <= reorder_level
    `);

    const grossRevenue = Number(kpi?.gross_revenue || 0);
    const totalExpenses = Number(exp?.total_expenses || 0);

    return {
      kpis: {
        grossRevenue,
        collectedRevenue: Number(kpi?.collected_revenue || 0),
        pendingReceivables: Number(kpi?.pending_receivables || 0),
        totalExpenses,
        netProfit: Math.round((grossRevenue - totalExpenses) * 100) / 100,
        validOrders: Number(kpi?.valid_orders || 0),
        avgOrderValue: Number(kpi?.avg_order_value || 0),
        lowStockCount: Number(lowStock?.low_stock_count || 0)
      },
      topServices,
      paymentMethods,
      dailySummary
    };
  }
}

module.exports = ReportModel;
