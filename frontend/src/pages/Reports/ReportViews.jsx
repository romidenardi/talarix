import {
  getSalesSummary,
  getSalesByProduct,
  getSalesByCustomer,
  getSalesByPayment,
  getVatReport,
  getPurchaseVatReport,
  getVatPosition,
  getExpensesReport,
  getCommissionsReport,
  getWaitersReport,
} from '../../api/reports.api';
import { formatRate } from '../../utils/taxes.js';
import { money, int, periodLabel, formatDay, downloadCsv } from '../../utils/reportFormat';

// Las vistas de los reportes. Las usan Reportes (ventas de productos) y Mesas → Reportes (ventas de las
// mesas, con scope 'tables'): ReportPanel.jsx arma la pantalla.

// Cómo se llama cada venta según el canal
export const salesWord = (scope) => (scope === 'tables' ? 'Mesas' : 'Remitos');

export const TABS = [
  ['summary', 'Ventas por período'],
  ['products', 'Por producto'],
  ['customers', 'Por cliente'],
  ['payments', 'Por forma de pago'],
  ['vat', 'IVA ventas'],
  ['purchaseVat', 'IVA compras'],
  ['vatPosition', 'Posición de IVA'],
  ['expenses', 'Gastos'],
  ['commissions', 'Comisiones'],
  ['internal', 'Impuestos internos'],
  ['taxes', 'IVA + internos'],
];
export const TABLE_TABS = [
  ['summary', 'Ventas por período'],
  ['menu', 'Por plato'],
  ['payments', 'Por forma de pago'],
  ['waiters', 'Por mozo'],
  ['vat', 'IVA ventas'],
  ['internal', 'Impuestos internos'],
  ['taxes', 'IVA + internos'],
];
export const PRESETS = [
  ['thisMonth', 'Este mes'],
  ['lastMonth', 'Mes anterior'],
  ['last30', 'Últimos 30 días'],
  ['thisYear', 'Este año'],
];
export const GROUPS = [
  ['day', 'Por día'],
  ['week', 'Por semana'],
  ['month', 'Por mes'],
];
export const FETCHERS = {
  summary: getSalesSummary,
  products: getSalesByProduct,
  menu: getSalesByProduct,
  waiters: getWaitersReport,
  customers: getSalesByCustomer,
  payments: getSalesByPayment,
  vat: getVatReport,
  purchaseVat: getPurchaseVatReport,
  vatPosition: getVatPosition,
  expenses: getExpensesReport,
  commissions: getCommissionsReport,
  internal: getVatReport,
  taxes: getVatReport,
};

function ExportButton({ onClick, disabled }) {
  return (
    <button type="button" className="report-export" onClick={onClick} disabled={disabled}>
      Descargar para Excel
    </button>
  );
}

function BarList({ rows, labelKey, valueKey, format = money, max = 10 }) {
  const shown = rows.slice(0, max);
  const top = Math.max(...shown.map((r) => r[valueKey]), 0);
  if (!shown.length) return null;
  return (
    <ul className="bar-list">
      {shown.map((r) => (
        <li key={r[labelKey]}>
          <span className="bar-list-label" title={r[labelKey]}>
            {r[labelKey]}
          </span>
          <span className="bar-list-track">
            <span className="bar-list-fill" style={{ width: `${top ? (r[valueKey] / top) * 100 : 0}%` }} />
          </span>
          <span className="bar-list-value">{format(r[valueKey])}</span>
        </li>
      ))}
    </ul>
  );
}

function SeriesChart({ series, groupBy, scope }) {
  const top = Math.max(...series.map((s) => s.total), 0);
  return (
    <div className="series-chart" role="img" aria-label="Ventas por período">
      {series.map((s) => (
        <div
          key={s.period}
          className="series-bar"
          title={`${periodLabel(s.period, groupBy)}: ${money(s.total)} (${s.orders} ${salesWord(scope).toLowerCase()})`}
        >
          <span style={{ height: `${top ? Math.max((s.total / top) * 100, s.total > 0 ? 2 : 0) : 0}%` }} />
        </div>
      ))}
    </div>
  );
}

function SummaryView({ data, range, scope }) {
  const { totals, series } = data;
  const word = salesWord(scope);
  const groupBy = data.range.groupBy;
  const exportCsv = () =>
    downloadCsv(
      `ventas-por-periodo_${range.from}_${range.to}.csv`,
      ['Período', word, 'Total'],
      series.map((s) => [periodLabel(s.period, groupBy), s.orders, s.total]),
    );
  return (
    <>
      <div className="stat-cards">
        <div className="stat-card">
          <span>Total vendido</span>
          <strong>{money(totals.total)}</strong>
        </div>
        <div className="stat-card">
          <span>{scope === 'tables' ? 'Mesas cobradas' : 'Remitos'}</span>
          <strong>{int(totals.orders)}</strong>
        </div>
        <div className="stat-card">
          <span>Ticket promedio</span>
          <strong>{money(totals.avgTicket)}</strong>
        </div>
        <div className="stat-card">
          <span>Descuentos dados</span>
          <strong>{money(totals.discounts)}</strong>
        </div>
        <div className="stat-card">
          <span>Vendido en cuotas</span>
          <strong>{int(totals.installmentOrders)} remitos</strong>
          <small>Financiado: {money(totals.financed)}</small>
        </div>
      </div>
      <SeriesChart series={series} groupBy={groupBy} scope={scope} />
      <div className="report-actions">
        <ExportButton onClick={exportCsv} disabled={!series.length} />
      </div>
      <table className="report-table">
        <thead>
          <tr>
            <th>Período</th>
            <th className="num">{word}</th>
            <th className="num">Total</th>
          </tr>
        </thead>
        <tbody>
          {series.map((s) => (
            <tr key={s.period}>
              <td>{periodLabel(s.period, groupBy)}</td>
              <td className="num">{int(s.orders)}</td>
              <td className="num">{money(s.total)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

function ProductsView({ data, range }) {
  const exportCsv = () =>
    downloadCsv(
      `ventas-por-producto_${range.from}_${range.to}.csv`,
      ['Código', 'Producto', 'Categoría', 'Unidades', 'Importe'],
      data.products.map((p) => [p.code, p.name, p.category, p.units, p.amount]),
    );
  return (
    <>
      <p className="report-note">
        El importe ya incluye los descuentos de cada remito, por eso la suma coincide con el total vendido en Ventas por
        período.
      </p>
      <div className="report-columns">
        <section>
          <h3>Productos más vendidos</h3>
          <BarList rows={data.products} labelKey="name" valueKey="amount" />
        </section>
        <section>
          <h3>Por categoría</h3>
          <BarList rows={data.categories} labelKey="category" valueKey="amount" />
        </section>
      </div>
      <div className="report-actions">
        <ExportButton onClick={exportCsv} disabled={!data.products.length} />
      </div>
      <table className="report-table">
        <thead>
          <tr>
            <th>Código</th>
            <th>Producto</th>
            <th>Categoría</th>
            <th className="num">Unidades</th>
            <th className="num">Importe</th>
          </tr>
        </thead>
        <tbody>
          {data.products.map((p) => (
            <tr key={p.productId}>
              <td>{p.code}</td>
              <td>{p.name}</td>
              <td>{p.category}</td>
              <td className="num">{int(p.units)}</td>
              <td className="num">{money(p.amount)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

function CustomersView({ data, range }) {
  const exportCsv = () =>
    downloadCsv(
      `ventas-por-cliente_${range.from}_${range.to}.csv`,
      ['Cliente', 'Remitos', 'Total', 'Ticket promedio', 'Última compra'],
      data.customers.map((c) => [c.name, c.orders, c.total, c.avgTicket, formatDay(c.lastPurchase)]),
    );
  return (
    <>
      <BarList rows={data.customers} labelKey="name" valueKey="total" />
      <div className="report-actions">
        <ExportButton onClick={exportCsv} disabled={!data.customers.length} />
      </div>
      <table className="report-table">
        <thead>
          <tr>
            <th>Cliente</th>
            <th className="num">Remitos</th>
            <th className="num">Total</th>
            <th className="num">Ticket promedio</th>
            <th>Última compra</th>
          </tr>
        </thead>
        <tbody>
          {data.customers.map((c) => (
            <tr key={c.customerId}>
              <td>{c.name}</td>
              <td className="num">{int(c.orders)}</td>
              <td className="num">{money(c.total)}</td>
              <td className="num">{money(c.avgTicket)}</td>
              <td>{formatDay(c.lastPurchase)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

function PaymentsView({ data, range, scope }) {
  const word = salesWord(scope);
  const exportCsv = () =>
    downloadCsv(
      `ventas-por-forma-de-pago_${range.from}_${range.to}.csv`,
      ['Forma de pago', word, 'Total', '% del total', 'Remitos en cuotas', 'Total financiado'],
      data.payments.map((p) => [p.name, p.orders, p.total, p.share, p.installmentOrders, p.financed]),
    );
  return (
    <>
      <p className="report-note">
        Las cuotas son informativas: acá se ve lo vendido en cuotas y el total financiado, no lo cobrado.
      </p>
      <BarList rows={data.payments} labelKey="name" valueKey="total" />
      <div className="report-actions">
        <ExportButton onClick={exportCsv} disabled={!data.payments.length} />
      </div>
      <table className="report-table">
        <thead>
          <tr>
            <th>Forma de pago</th>
            <th className="num">{word}</th>
            <th className="num">Total</th>
            <th className="num">% del total</th>
            <th className="num">En cuotas</th>
            <th className="num">Financiado</th>
          </tr>
        </thead>
        <tbody>
          {data.payments.map((p) => (
            <tr key={p.paymentId}>
              <td>{p.name}</td>
              <td className="num">{int(p.orders)}</td>
              <td className="num">{money(p.total)}</td>
              <td className="num">{formatRate(p.share)}</td>
              <td className="num">{int(p.installmentOrders)}</td>
              <td className="num">{money(p.financed)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

function VatView({ data, range }) {
  const exportCsv = () =>
    downloadCsv(
      `iva-ventas_${range.from}_${range.to}.csv`,
      ['Alícuota %', 'Neto', 'IVA', 'Total'],
      data.byRate.map((r) => [r.rate, r.net, r.vat, r.total]),
    );
  const { discriminated, notDiscriminated } = data;
  return (
    <>
      <p className="report-note">
        Es un apoyo para tu contador, no un libro de IVA oficial. Solo se discrimina el IVA en los remitos a
        Responsables Inscriptos; el desglose usa la alícuota que tenía cada producto al vender.
      </p>
      <div className="stat-cards">
        <div className="stat-card">
          <span>Remitos con IVA discriminado</span>
          <strong>{int(discriminated.orders)}</strong>
          <small>Total: {money(discriminated.total)}</small>
        </div>
        <div className="stat-card">
          <span>Neto gravado</span>
          <strong>{money(discriminated.net)}</strong>
        </div>
        <div className="stat-card">
          <span>IVA de ventas</span>
          <strong>{money(discriminated.vat)}</strong>
        </div>
        <div className="stat-card">
          <span>Remitos sin discriminar</span>
          <strong>{int(notDiscriminated.orders)}</strong>
          <small>Total: {money(notDiscriminated.total)}</small>
        </div>
      </div>
      <div className="report-actions">
        <ExportButton onClick={exportCsv} disabled={!data.byRate.length} />
      </div>
      <table className="report-table">
        <thead>
          <tr>
            <th className="num">Alícuota</th>
            <th className="num">Neto</th>
            <th className="num">IVA</th>
            <th className="num">Total</th>
          </tr>
        </thead>
        <tbody>
          {data.byRate.map((r) => (
            <tr key={r.rate}>
              <td className="num">{formatRate(r.rate)}</td>
              <td className="num">{money(r.net)}</td>
              <td className="num">{money(r.vat)}</td>
              <td className="num">{money(r.total)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

// Los impuestos internos se discriminan igual que el IVA: solo en remitos a Responsables Inscriptos
function InternalTaxView({ data, range }) {
  const { discriminated, notDiscriminated } = data;
  const rows = data.byInternalRate || [];
  const exportCsv = () =>
    downloadCsv(
      `impuestos-internos_${range.from}_${range.to}.csv`,
      ['Impuestos internos %', 'Neto', 'Impuestos internos', 'Total'],
      rows.map((r) => [r.rate, r.net, r.internal, r.total]),
    );
  return (
    <>
      <p className="report-note">
        Es un apoyo para tu contador. Solo se discriminan en los remitos a Responsables Inscriptos; el desglose usa el
        porcentaje que tenía cada producto al vender.
      </p>
      <div className="stat-cards">
        <div className="stat-card">
          <span>Remitos con impuestos discriminados</span>
          <strong>{int(discriminated.orders)}</strong>
          <small>Total: {money(discriminated.total)}</small>
        </div>
        <div className="stat-card">
          <span>Neto gravado</span>
          <strong>{money(discriminated.net)}</strong>
        </div>
        <div className="stat-card">
          <span>Impuestos internos de ventas</span>
          <strong>{money(discriminated.internal)}</strong>
        </div>
        <div className="stat-card">
          <span>Remitos sin discriminar</span>
          <strong>{int(notDiscriminated.orders)}</strong>
          <small>Total: {money(notDiscriminated.total)}</small>
        </div>
      </div>
      <div className="report-actions">
        <ExportButton onClick={exportCsv} disabled={!rows.length} />
      </div>
      {rows.length ? (
        <table className="report-table">
          <thead>
            <tr>
              <th className="num">Impuestos internos</th>
              <th className="num">Neto</th>
              <th className="num">Importe</th>
              <th className="num">Total</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.rate}>
                <td className="num">{formatRate(r.rate)}</td>
                <td className="num">{money(r.net)}</td>
                <td className="num">{money(r.internal)}</td>
                <td className="num">{money(r.total)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="report-note">No hay ventas con impuestos internos en este período.</p>
      )}
    </>
  );
}

function TaxesView({ data, range }) {
  const { discriminated, notDiscriminated } = data;
  const taxTotal = (Number(discriminated.vat) || 0) + (Number(discriminated.internal) || 0);
  const exportCsv = () =>
    downloadCsv(
      `iva-e-impuestos-internos_${range.from}_${range.to}.csv`,
      ['Alícuota IVA %', 'Neto', 'IVA', 'Impuestos internos', 'Total impuestos', 'Total'],
      data.byRate.map((r) => [r.rate, r.net, r.vat, r.internal, r.vat + r.internal, r.total]),
    );
  return (
    <>
      <p className="report-note">
        Suma el IVA y los impuestos internos de los remitos a Responsables Inscriptos. Es un apoyo para tu contador; el
        desglose usa la alícuota que tenía cada producto al vender.
      </p>
      <div className="stat-cards">
        <div className="stat-card">
          <span>Remitos con impuestos discriminados</span>
          <strong>{int(discriminated.orders)}</strong>
          <small>Total: {money(discriminated.total)}</small>
        </div>
        <div className="stat-card">
          <span>IVA de ventas</span>
          <strong>{money(discriminated.vat)}</strong>
        </div>
        <div className="stat-card">
          <span>Impuestos internos</span>
          <strong>{money(discriminated.internal)}</strong>
        </div>
        <div className="stat-card">
          <span>IVA + impuestos internos</span>
          <strong>{money(taxTotal)}</strong>
        </div>
        <div className="stat-card">
          <span>Remitos sin discriminar</span>
          <strong>{int(notDiscriminated.orders)}</strong>
          <small>Total: {money(notDiscriminated.total)}</small>
        </div>
      </div>
      <div className="report-actions">
        <ExportButton onClick={exportCsv} disabled={!data.byRate.length} />
      </div>
      <table className="report-table">
        <thead>
          <tr>
            <th className="num">Alícuota IVA</th>
            <th className="num">Neto</th>
            <th className="num">IVA</th>
            <th className="num">Imp. internos</th>
            <th className="num">Total impuestos</th>
            <th className="num">Total</th>
          </tr>
        </thead>
        <tbody>
          {data.byRate.map((r) => (
            <tr key={r.rate}>
              <td className="num">{formatRate(r.rate)}</td>
              <td className="num">{money(r.net)}</td>
              <td className="num">{money(r.vat)}</td>
              <td className="num">{money(r.internal)}</td>
              <td className="num">{money(r.vat + r.internal)}</td>
              <td className="num">{money(r.total)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

// Compras sin IVA cargado (registradas antes de que las compras tuvieran IVA): no entran en el cálculo
function WithoutVatNote({ info }) {
  if (!info?.purchases) return null;
  return (
    <p className="report-note">
      {info.purchases === 1 ? 'Hay 1 compra' : `Hay ${int(info.purchases)} compras`} del período sin IVA cargado (por{' '}
      {money(info.total)} en total), registradas antes de que las compras tuvieran IVA. No se incluyen en el cálculo.
    </p>
  );
}

function PurchaseVatView({ data, range }) {
  const rates = [...new Set(data.purchases.flatMap((p) => p.byRate.map((r) => r.rate)))].sort((a, b) => b - a);
  const vatOf = (purchase, rate) => purchase.byRate.find((r) => r.rate === rate)?.vat || 0;
  const exportCsv = () =>
    downloadCsv(
      `iva-compras_${range.from}_${range.to}.csv`,
      ['Fecha', 'Proveedor', 'Factura', 'Neto', ...rates.map((rate) => `IVA ${formatRate(rate)}`), 'IVA', 'Total'],
      data.purchases.map((p) => [
        new Date(p.date).toLocaleDateString('es-AR'),
        p.supplier,
        p.invoiceNumber,
        p.net,
        ...rates.map((rate) => vatOf(p, rate)),
        p.vat,
        p.total,
      ]),
    );
  return (
    <>
      <p className="report-note">
        Es un apoyo para tu contador, no un libro de IVA oficial. Toma el IVA cargado en cada compra (crédito fiscal);
        las compras anuladas no cuentan.
      </p>
      <div className="stat-cards">
        <div className="stat-card">
          <span>Compras</span>
          <strong>{int(data.totals.purchases)}</strong>
          <small>Total: {money(data.totals.total)}</small>
        </div>
        <div className="stat-card">
          <span>Neto</span>
          <strong>{money(data.totals.net)}</strong>
        </div>
        <div className="stat-card">
          <span>IVA de compras</span>
          <strong>{money(data.totals.vat)}</strong>
        </div>
      </div>
      <WithoutVatNote info={data.withoutVat} />
      <table className="report-table">
        <thead>
          <tr>
            <th className="num">Alícuota</th>
            <th className="num">Neto</th>
            <th className="num">IVA</th>
            <th className="num">Total</th>
          </tr>
        </thead>
        <tbody>
          {data.byRate.map((r) => (
            <tr key={r.rate}>
              <td className="num">{formatRate(r.rate)}</td>
              <td className="num">{money(r.net)}</td>
              <td className="num">{money(r.vat)}</td>
              <td className="num">{money(r.total)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <h2 className="report-subtitle">Detalle por factura</h2>
      <div className="report-actions">
        <ExportButton onClick={exportCsv} disabled={!data.purchases.length} />
      </div>
      {data.purchases.length ? (
        <table className="report-table">
          <thead>
            <tr>
              <th>Fecha</th>
              <th>Proveedor</th>
              <th>Factura</th>
              <th className="num">Neto</th>
              {rates.map((rate) => (
                <th key={rate} className="num">
                  IVA {formatRate(rate)}
                </th>
              ))}
              <th className="num">Total</th>
            </tr>
          </thead>
          <tbody>
            {data.purchases.map((p) => (
              <tr key={p.id}>
                <td>{new Date(p.date).toLocaleDateString('es-AR')}</td>
                <td>{p.supplier}</td>
                <td>{p.invoiceNumber || '—'}</td>
                <td className="num">{money(p.net)}</td>
                {rates.map((rate) => (
                  <td key={rate} className="num">
                    {money(vatOf(p, rate))}
                  </td>
                ))}
                <td className="num">{money(p.total)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="report-note">No hay compras con IVA cargado en este período.</p>
      )}
    </>
  );
}

function VatPositionView({ data, range }) {
  const toPay = data.balance > 0;
  const exportCsv = () =>
    downloadCsv(
      `posicion-iva_${range.from}_${range.to}.csv`,
      ['Alícuota %', 'Neto ventas', 'Débito fiscal', 'Neto compras', 'Crédito fiscal', 'Saldo'],
      data.byRate.map((r) => [r.rate, r.salesNet, r.debit, r.purchasesNet, r.credit, r.balance]),
    );
  return (
    <>
      <p className="report-note">
        Compara el IVA de las ventas (débito fiscal) con el de las compras (crédito fiscal). El débito incluye el IVA
        contenido en todas las ventas, también en los remitos a consumidores finales y monotributistas. Es una
        estimación para charlar con tu contador: no incluye retenciones, percepciones ni saldos de períodos anteriores.
        {data.debitTables > 0 &&
          ' A diferencia de los demás reportes, suma también las ventas de las mesas, porque las compras son del comercio entero.'}
      </p>
      <div className="stat-cards">
        <div className="stat-card">
          <span>Débito fiscal (ventas)</span>
          <strong>{money(data.debit)}</strong>
          {data.debitTables > 0 && (
            <small>
              Productos: {money(data.debitProducts)} · Mesas: {money(data.debitTables)}
            </small>
          )}
        </div>
        <div className="stat-card">
          <span>Crédito fiscal (compras)</span>
          <strong>{money(data.credit)}</strong>
        </div>
        <div className="stat-card">
          <span>{toPay ? 'Saldo a pagar' : 'Saldo a favor'}</span>
          <strong>{money(Math.abs(data.balance))}</strong>
        </div>
      </div>
      <WithoutVatNote info={data.purchasesWithoutVat} />
      <div className="report-actions">
        <ExportButton onClick={exportCsv} disabled={!data.byRate.length} />
      </div>
      <table className="report-table">
        <thead>
          <tr>
            <th className="num">Alícuota</th>
            <th className="num">Neto ventas</th>
            <th className="num">Débito</th>
            <th className="num">Neto compras</th>
            <th className="num">Crédito</th>
            <th className="num">Saldo</th>
          </tr>
        </thead>
        <tbody>
          {data.byRate.map((r) => (
            <tr key={r.rate}>
              <td className="num">{formatRate(r.rate)}</td>
              <td className="num">{money(r.salesNet)}</td>
              <td className="num">{money(r.debit)}</td>
              <td className="num">{money(r.purchasesNet)}</td>
              <td className="num">{money(r.credit)}</td>
              <td className="num">{money(r.balance)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

// Gastos: los servicios de las compras (alquiler, luz, fletes...) por categoría de gasto
function ExpensesView({ data, range }) {
  const exportCsv = () =>
    downloadCsv(
      `gastos_${range.from}_${range.to}.csv`,
      ['Fecha', 'Proveedor', 'Factura', 'Concepto', 'Categoría', 'Neto', 'IVA', 'Total'],
      data.expenses.map((e) => [
        new Date(e.date).toLocaleDateString('es-AR'),
        e.supplier,
        e.invoiceNumber,
        e.description,
        e.categoryLabel,
        e.net,
        e.vat,
        e.total,
      ]),
    );
  return (
    <>
      <p className="report-note">
        Suma los servicios y gastos cargados en Compras (alquiler, luz, fletes, honorarios…), por categoría. No incluye
        productos ni insumos, que van al stock. Las compras anuladas no cuentan.
      </p>
      <div className="stat-cards">
        <div className="stat-card">
          <span>Total de gastos</span>
          <strong>{money(data.totals.total)}</strong>
          <small>{int(data.totals.count)} renglones</small>
        </div>
        <div className="stat-card">
          <span>Neto</span>
          <strong>{money(data.totals.net)}</strong>
        </div>
        <div className="stat-card">
          <span>IVA</span>
          <strong>{money(data.totals.vat)}</strong>
        </div>
      </div>
      {data.categories.length ? (
        <table className="report-table">
          <thead>
            <tr>
              <th>Categoría</th>
              <th className="num">Renglones</th>
              <th className="num">Neto</th>
              <th className="num">IVA</th>
              <th className="num">Total</th>
              <th className="num">% del total</th>
            </tr>
          </thead>
          <tbody>
            {data.categories.map((c) => (
              <tr key={c.category ?? 'none'}>
                <td>{c.label}</td>
                <td className="num">{int(c.count)}</td>
                <td className="num">{money(c.net)}</td>
                <td className="num">{money(c.vat)}</td>
                <td className="num">{money(c.total)}</td>
                <td className="num">
                  {data.totals.total ? `${((c.total / data.totals.total) * 100).toFixed(1).replace('.', ',')} %` : '—'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="report-note">No hay gastos cargados en este período.</p>
      )}

      <h2 className="report-subtitle">Detalle</h2>
      <div className="report-actions">
        <ExportButton onClick={exportCsv} disabled={!data.expenses.length} />
      </div>
      {data.expenses.length > 0 && (
        <table className="report-table">
          <thead>
            <tr>
              <th>Fecha</th>
              <th>Proveedor</th>
              <th>Concepto</th>
              <th>Categoría</th>
              <th className="num">Total</th>
            </tr>
          </thead>
          <tbody>
            {data.expenses.map((e) => (
              <tr key={e.id}>
                <td>{new Date(e.date).toLocaleDateString('es-AR')}</td>
                <td>{e.supplier}</td>
                <td>{e.description}</td>
                <td>{e.categoryLabel}</td>
                <td className="num">{money(e.total)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}

// Comisiones por vendedor, con el detalle de cada remito para liquidarlas. Usa el % que tenía el
// vendedor al momento de cada venta.
function CommissionsView({ data, range }) {
  const exportCsv = () =>
    downloadCsv(
      `comisiones_${range.from}_${range.to}.csv`,
      ['Fecha', 'Remito', 'Vendedor', 'Origen', 'Total', '% comisión', 'Comisión'],
      data.orders.map((o) => [
        new Date(o.date).toLocaleDateString('es-AR'),
        o.number,
        o.seller,
        o.table ? 'Mesa' : 'Remito',
        o.total,
        o.rate,
        o.commission,
      ]),
    );
  const pct = (rate) => (rate === null || rate === undefined ? '—' : formatRate(rate));
  return (
    <>
      <p className="report-note">
        Comisión de cada vendedor sobre el total final de sus remitos (con descuento e IVA). Cada remito usa el % que
        tenía el vendedor ese día. El % de cada usuario se cambia en Usuarios. Las comisiones de los mozos están en
        Mesas → Reportes → Por mozo.
      </p>
      <div className="stat-cards">
        <div className="stat-card">
          <span>Total de comisiones</span>
          <strong>{money(data.totals.commission)}</strong>
          <small>{int(data.totals.count)} remitos</small>
        </div>
        <div className="stat-card">
          <span>Ventas con comisión</span>
          <strong>{money(data.totals.sales)}</strong>
        </div>
      </div>
      {data.sellers.length ? (
        <table className="report-table">
          <thead>
            <tr>
              <th>Vendedor</th>
              <th className="num">Remitos</th>
              <th className="num">Vendido</th>
              <th className="num">Comisión</th>
              <th className="num">% actual</th>
            </tr>
          </thead>
          <tbody>
            {data.sellers.map((s) => (
              <tr key={s.sellerId || s.name}>
                <td>{s.name}</td>
                <td className="num">{int(s.count)}</td>
                <td className="num">{money(s.sales)}</td>
                <td className="num">{money(s.commission)}</td>
                <td className="num">{pct(s.currentRate)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="report-note">No hay ventas con comisión en este período.</p>
      )}

      <h2 className="report-subtitle">Detalle</h2>
      <div className="report-actions">
        <ExportButton onClick={exportCsv} disabled={!data.orders.length} />
      </div>
      {data.orders.length > 0 && (
        <table className="report-table">
          <thead>
            <tr>
              <th>Fecha</th>
              <th>Remito</th>
              <th>Vendedor</th>
              <th className="num">Total</th>
              <th className="num">%</th>
              <th className="num">Comisión</th>
            </tr>
          </thead>
          <tbody>
            {data.orders.map((o) => (
              <tr key={o.id}>
                <td>{new Date(o.date).toLocaleDateString('es-AR')}</td>
                <td>
                  {o.number}
                  {o.table && <small> · Mesa</small>}
                </td>
                <td>{o.seller}</td>
                <td className="num">{money(o.total)}</td>
                <td className="num">{pct(o.rate)}</td>
                <td className="num">{money(o.commission)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}

// Mesas: ventas por plato y por adicional (el reporte por producto con scope 'tables')
function MenuSalesTable({ rows, title, showCategory }) {
  if (!rows.length) return null;
  return (
    <>
      <h2 className="report-subtitle">{title}</h2>
      <table className="report-table">
        <thead>
          <tr>
            <th>Código</th>
            <th>{showCategory ? 'Plato' : 'Adicional'}</th>
            {showCategory && <th>Categoría</th>}
            <th className="num">Unidades</th>
            <th className="num">Importe</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((p) => (
            <tr key={p.productId}>
              <td>{p.code}</td>
              <td>{p.name}</td>
              {showCategory && <td>{p.category}</td>}
              <td className="num">{int(p.units)}</td>
              <td className="num">{money(p.amount)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

function MenuView({ data, range }) {
  const dishes = data.products.filter((p) => p.kind !== 'extra');
  const extras = data.products.filter((p) => p.kind === 'extra');
  const exportCsv = () =>
    downloadCsv(
      `ventas-por-plato_${range.from}_${range.to}.csv`,
      ['Tipo', 'Código', 'Nombre', 'Categoría', 'Unidades', 'Importe'],
      [
        ...dishes.map((p) => ['Plato', p.code, p.name, p.category, p.units, p.amount]),
        ...extras.map((p) => ['Adicional', p.code, p.name, '', p.units, p.amount]),
      ],
    );
  return (
    <>
      <p className="report-note">
        El importe ya incluye los descuentos de cada cuenta y no incluye las propinas. Platos y adicionales suman el
        total vendido en Ventas por período.
      </p>
      <div className="report-columns">
        <section>
          <h3>Platos más vendidos</h3>
          <BarList rows={dishes} labelKey="name" valueKey="amount" />
        </section>
        <section>
          <h3>Por categoría</h3>
          <BarList rows={data.categories} labelKey="category" valueKey="amount" />
        </section>
      </div>
      <div className="report-actions">
        <ExportButton onClick={exportCsv} disabled={!data.products.length} />
      </div>
      {!data.products.length && <p className="report-note">No se vendieron platos en este período.</p>}
      <MenuSalesTable rows={dishes} title="Platos" showCategory />
      <MenuSalesTable rows={extras} title="Adicionales" />
    </>
  );
}

// Mesas: mesas cobradas, ventas, propinas y comisión de cada mozo
function WaitersView({ data, range }) {
  const showCommission = data.totals.commission > 0;
  const exportCsv = () =>
    downloadCsv(
      `ventas-por-mozo_${range.from}_${range.to}.csv`,
      ['Mozo', 'Mesas', 'Vendido', 'Propinas', 'Comisión'],
      data.waiters.map((w) => [w.waiter, w.tables, w.sales, w.tips, w.commission]),
    );
  return (
    <>
      <p className="report-note">
        La venta de cada mesa es del mozo que la abrió. Las propinas no suman a la venta ni al IVA; la comisión se
        calcula sobre lo vendido, sin propinas.
      </p>
      <div className="stat-cards">
        <div className="stat-card">
          <span>Propinas</span>
          <strong>{money(data.totals.tips)}</strong>
        </div>
        <div className="stat-card">
          <span>Vendido en mesas</span>
          <strong>{money(data.totals.sales)}</strong>
          <small>{int(data.totals.tables)} mesas cobradas</small>
        </div>
        {showCommission && (
          <div className="stat-card">
            <span>Comisiones</span>
            <strong>{money(data.totals.commission)}</strong>
          </div>
        )}
      </div>
      <div className="report-actions">
        <ExportButton onClick={exportCsv} disabled={!data.waiters.length} />
      </div>
      {data.waiters.length ? (
        <table className="report-table">
          <thead>
            <tr>
              <th>Mozo</th>
              <th className="num">Mesas</th>
              <th className="num">Vendido</th>
              <th className="num">Propinas</th>
              {showCommission && <th className="num">Comisión</th>}
            </tr>
          </thead>
          <tbody>
            {data.waiters.map((w) => (
              <tr key={w.waiter}>
                <td>{w.waiter}</td>
                <td className="num">{int(w.tables)}</td>
                <td className="num">{money(w.sales)}</td>
                <td className="num">{money(w.tips)}</td>
                {showCommission && <td className="num">{money(w.commission)}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="report-note">No hay mesas cobradas en este período.</p>
      )}
    </>
  );
}

export const VIEWS = {
  summary: SummaryView,
  products: ProductsView,
  menu: MenuView,
  waiters: WaitersView,
  customers: CustomersView,
  payments: PaymentsView,
  vat: VatView,
  purchaseVat: PurchaseVatView,
  vatPosition: VatPositionView,
  expenses: ExpensesView,
  commissions: CommissionsView,
  internal: InternalTaxView,
  taxes: TaxesView,
};
