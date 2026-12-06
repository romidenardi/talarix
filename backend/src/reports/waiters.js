import { asyncHandler } from '../utils/asyncHandler.js';
import { round2 } from '../utils/numbers.js';
import { readRange } from '../utils/dates.js';
import { select, ORDERS_IN_RANGE } from './common.js';

// Mesas → Reportes → Por mozo: mesas cobradas, ventas, propinas y comisión de cada mozo en el período.
// La venta de una mesa es del mozo que la abrió. Las propinas no suman a la venta.
export const waitersReport = asyncHandler(async (req, res) => {
  const { businessId } = req.user;
  const { from, to, start, end } = readRange(req.query);
  const rows = await select(
    `SELECT COALESCE(tt.waiter_name, 'Sin mozo') AS waiter, COUNT(*) AS tables, SUM(o.total) AS sales,
       SUM(COALESCE((SELECT SUM(op.tip) FROM order_payments op WHERE op.order_id = o.id), 0)) AS tips,
       SUM(COALESCE(o.commission_amount, 0)) AS commission
     FROM orders o
     JOIN table_tabs tt ON tt.id = o.table_tab_id
     WHERE ${ORDERS_IN_RANGE}
     GROUP BY COALESCE(tt.waiter_name, 'Sin mozo')
     ORDER BY sales DESC`,
    { businessId, start, end, scope: 'tables' },
  );
  const waiters = rows.map((r) => ({
    waiter: r.waiter,
    tables: Number(r.tables),
    sales: round2(Number(r.sales)),
    tips: round2(Number(r.tips)),
    commission: round2(Number(r.commission)),
  }));
  const sum = (field) => round2(waiters.reduce((total, w) => total + w[field], 0));
  res.json({
    range: { from, to },
    waiters,
    totals: { tables: sum('tables'), sales: sum('sales'), tips: sum('tips'), commission: sum('commission') },
  });
});
