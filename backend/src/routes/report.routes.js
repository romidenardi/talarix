import { Router } from 'express';
import {
  salesSummary,
  salesByProduct,
  salesByCustomer,
  salesByPayment,
  vatReport,
  purchaseVatReport,
  vatPositionReport,
  expensesReport,
  commissionsReport,
  waitersReport,
  dashboard,
} from '../controllers/report.controller.js';

const router = Router();

router.get('/dashboard', dashboard);
router.get('/sales-summary', salesSummary);
router.get('/sales-by-product', salesByProduct);
router.get('/sales-by-customer', salesByCustomer);
router.get('/sales-by-payment', salesByPayment);
router.get('/vat', vatReport);
router.get('/purchase-vat', purchaseVatReport);
router.get('/vat-position', vatPositionReport);
router.get('/expenses', expensesReport);
// Comisiones por vendedor (opcionales: solo si algún usuario tiene %)
router.get('/commissions', commissionsReport);
// Mesas: ventas, propinas y comisión por mozo
router.get('/waiters', waitersReport);

// Todos los reportes de ventas aceptan ?scope=tables para ver solo las mesas (Mesas → Reportes);
// sin eso muestran solo los remitos.

export default router;
