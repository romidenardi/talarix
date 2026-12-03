import pkg from 'sequelize';
import {
  Business,
  Category,
  Product,
  StockMovement,
  Payment,
  InstallmentPlan,
  Customer,
  Supplier,
  Purchase,
  PurchaseItem,
  PurchaseExpense,
  SupplierPayment,
  CustomerPayment,
  CustomerInstallment,
  Order,
  OrderItem,
  sequelize,
  OrderPayment,
  TabItem,
  KitchenTicket,
  TableTab,
  DiningTable,
  MenuItemExtra,
} from '../models/index.js';
import { httpError } from '../utils/httpError.js';
import { purchaseTotals } from '../utils/purchaseTotals.js';
import { moveStock, actorFields } from './stock.service.js';
import { priceOrder, discriminatesVatFor } from './orderPricing.js';
import { nextOrderNumber, formatOrderNumber } from './orderNumber.service.js';
import { accountPlan, createOrderInstallments } from './customerInstallment.service.js';
import { dayKey } from '../utils/dates.js';
import { menuProductFields } from './menu.service.js';

const { Op } = pkg;
const DAY_MS = 24 * 60 * 60 * 1000;
const daysAgoDate = (days) => new Date(Date.now() - days * DAY_MS);

const wipeBusinessData = async (businessId, t) => {
  const idsOf = async (Model) =>
    (await Model.findAll({ where: { businessId }, attributes: ['id'], raw: true, transaction: t })).map(
      (row) => row.id,
    );

  for (const Model of [OrderPayment, TabItem, KitchenTicket, TableTab, DiningTable, MenuItemExtra]) {
    await Model.destroy({ where: { businessId }, transaction: t });
  }

  const orderIds = await idsOf(Order);
  if (orderIds.length) await OrderItem.destroy({ where: { orderId: { [Op.in]: orderIds } }, transaction: t });
  await Order.destroy({ where: { businessId }, transaction: t });

  const purchaseIds = await idsOf(Purchase);
  if (purchaseIds.length) {
    await PurchaseItem.destroy({ where: { purchaseId: { [Op.in]: purchaseIds } }, transaction: t });
    await PurchaseExpense.destroy({ where: { purchaseId: { [Op.in]: purchaseIds } }, transaction: t });
  }
  await Purchase.destroy({ where: { businessId }, transaction: t });
  await SupplierPayment.destroy({ where: { businessId }, transaction: t });
  await CustomerPayment.destroy({ where: { businessId }, transaction: t });
  await CustomerInstallment.destroy({ where: { businessId }, transaction: t });

  await StockMovement.destroy({ where: { businessId }, transaction: t });

  const paymentIds = await idsOf(Payment);
  if (paymentIds.length)
    await InstallmentPlan.destroy({ where: { paymentId: { [Op.in]: paymentIds } }, transaction: t });
  await Payment.destroy({ where: { businessId }, transaction: t });

  await Product.destroy({ where: { businessId }, transaction: t });
  await Category.update({ parentId: null }, { where: { businessId }, transaction: t });
  await Category.destroy({ where: { businessId }, transaction: t });
  await Customer.destroy({ where: { businessId }, transaction: t });
  await Supplier.destroy({ where: { businessId }, transaction: t });
};

// ---------- Datos de ejemplo ----------
const PRODUCTS = [
  // [código, código de barras, nombre, marca, categoría, precio, costo, IVA, stock inicial]
  ['ALM-001', '7790000000011', 'Yerba mate 1 kg', 'Don Mateo', 'Almacén', 6200, 4300, 21, 8],
  ['ALM-002', '7790000000028', 'Fideos tirabuzón 500 g', 'Doña Rosa', 'Almacén', 1450, 980, 10.5, 40],
  ['ALM-003', '7790000000035', 'Aceite de girasol 900 ml', 'Sol Naciente', 'Almacén', 3100, 2200, 21, 24],
  ['ALM-004', '7790000000042', 'Azúcar 1 kg', 'Dulce Norte', 'Almacén', 1350, 900, 21, 50],
  ['ALM-005', '7790000000059', 'Café molido 250 g', 'Aroma Real', 'Almacén', 4800, 3300, 21, 2],
  ['BEB-001', '7790000000066', 'Gaseosa cola 2,25 L', 'Cola Max', 'Gaseosas', 3200, 2300, 21, 36],
  ['BEB-002', '7790000000073', 'Agua mineral 1,5 L', 'Manantial', 'Bebidas', 1300, 850, 21, 60],
  ['BEB-003', '7790000000080', 'Cerveza rubia lata 473 ml', 'Del Litoral', 'Bebidas', 1900, 1300, 21, 48],
  ['LIM-001', '7790000000097', 'Lavandina 1 L', 'Blanquita', 'Limpieza', 1100, 700, 21, 30],
  ['LIM-002', '7790000000103', 'Detergente 750 ml', 'Brillo Plus', 'Limpieza', 2400, 1600, 21, 22],
  ['GOL-001', '7790000000110', 'Alfajor triple', 'Dulce Sur', 'Golosinas', 1200, 780, 21, 80],
  ['GOL-002', '7790000000127', 'Chocolate con leche 100 g', 'Cacao Sur', 'Golosinas', 2300, 1500, 21, 35],
];

// Insumos: se compran y se usan, no se venden
const SUPPLIES = [
  // [código, nombre, unidad, costo sin IVA, IVA]
  ['INS-001', 'Bolsas camiseta 40x50', 'unit', 45, 21],
  ['INS-002', 'Rollo de papel térmico 57 mm', 'unit', 900, 21],
  ['INS-003', 'Film stretch', 'weight', 5200, 21],
  ['INS-004', 'Detergente industrial 5 L', 'unit', 6800, 21],
];

// Módulo de mesas (solo si la demo lo tiene activo): mesas, platos y adicionales
const DEMO_TABLES = [
  // [nombre, sector]
  ['1', 'Salón'],
  ['2', 'Salón'],
  ['3', 'Salón'],
  ['4', 'Salón'],
  ['5', 'Salón'],
  ['6', 'Salón'],
  ['V1', 'Vereda'],
  ['V2', 'Vereda'],
];

const MENU_EXTRAS = [
  // [código, nombre, precio]
  ['ADI-1', 'Papas fritas', 3500],
  ['ADI-2', 'Huevo frito', 1200],
  ['ADI-3', 'Queso extra', 1500],
  ['ADI-4', 'Salsa bolognesa', 2500],
  ['ADI-5', 'Crema', 1000],
  ['ADI-6', 'Helado de vainilla', 1800],
];

const MENU_DISHES = [
  // [código, nombre, categoría, precio, adicionales]
  ['MIN-1', 'Milanesa napolitana', 'Minutas', 14500, ['ADI-1', 'ADI-2']],
  ['MIN-2', 'Hamburguesa completa', 'Minutas', 12800, ['ADI-1', 'ADI-2', 'ADI-3']],
  ['MIN-3', 'Tostado de jamón y queso', 'Minutas', 7500, ['ADI-1', 'ADI-3']],
  ['PAS-1', 'Ñoquis de papa', 'Pastas', 11000, ['ADI-3', 'ADI-4']],
  ['PAS-2', 'Sorrentinos de jamón y queso', 'Pastas', 12500, ['ADI-3', 'ADI-4']],
  ['POS-1', 'Flan casero con dulce de leche', 'Postres', 5500, ['ADI-5', 'ADI-6']],
  ['POS-2', 'Panqueques con dulce de leche', 'Postres', 6000, ['ADI-5', 'ADI-6']],
  ['CAF-1', 'Café con leche y medialunas', 'Cafetería', 4800, []],
  ['CAF-2', 'Licuado de banana', 'Cafetería', 4500, []],
];

// Los datos de ejemplo usan el mismo cálculo, la misma numeración y el mismo movimiento de stock
// que los remitos y compras reales: no pueden quedar distintos.
const DEMO_ACTOR = { id: null, name: 'Datos de ejemplo' };

// payment = null y paymentCondition 'account': remito a cuenta corriente (sin forma de pago)
const seedOrder = async ({
  t,
  businessId,
  customer,
  payment = null,
  paymentCondition = 'cash',
  plan = null,
  lines,
  daysAgo,
  products,
  discountPercent = 0,
  discountAmount = 0,
}) => {
  const discriminatesVat = discriminatesVatFor(customer.fiscalCondition);
  const resolved = lines.map(([code, quantity]) => ({
    product: products[code],
    quantity,
    unitPrice: Number(products[code].price),
    vatRate: Number(products[code].vatRate) || 0,
    otherTaxes: products[code].otherTaxes ?? null,
  }));

  const totals = priceOrder({ lines: resolved, discountPercent, discountAmount, discriminatesVat, plan });
  const date = daysAgoDate(daysAgo);
  const order = await Order.create(
    {
      businessId,
      number: await nextOrderNumber(businessId, t),
      customerId: customer.id,
      paymentId: payment ? payment.id : null,
      paymentCondition,
      installmentPlanId: plan ? plan.id : null,
      date,
      grossTotal: totals.grossTotal,
      discountPercent,
      discountAmount,
      total: totals.total,
      subtotal: totals.subtotal,
      vatAmount: totals.vatAmount,
      internalTaxAmount: totals.internalTaxAmount,
      discriminatesVat,
      installmentsCount: totals.installmentsCount,
      interestRate: totals.interestRate,
      installmentAmount: totals.installmentAmount,
      totalFinanced: totals.totalFinanced,
      ...actorFields(DEMO_ACTOR),
    },
    { transaction: t },
  );

  const customerName = customer.businessName || [customer.firstName, customer.lastName].filter(Boolean).join(' ');
  for (const line of resolved) {
    await OrderItem.create(
      {
        orderId: order.id,
        productId: line.product.id,
        quantity: line.quantity,
        unitPrice: line.unitPrice,
        vatRate: line.vatRate,
        otherTaxes: line.otherTaxes,
      },
      { transaction: t },
    );
    await moveStock(
      {
        product: line.product,
        type: 'out',
        delta: -line.quantity,
        reason: `Venta, remito ${formatOrderNumber(order)} a ${customerName}`,
        actor: DEMO_ACTOR,
        date,
      },
      t,
    );
  }
  return order;
};

// lines: productos o insumos [código, cantidad, costo sin IVA]
// expenses: servicios y gastos [concepto, cantidad, importe sin IVA, IVA, categoría de gasto]
// paymentCondition: 'cash' (contado) o 'account' (cuenta corriente)
const seedPurchase = async ({
  t,
  businessId,
  supplier,
  invoiceNumber,
  daysAgo,
  paymentCondition = 'cash',
  lines = [],
  expenses = [],
  products,
}) => {
  // Costos sin IVA, con la alícuota de cada producto (igual que al cargar una compra)
  const resolved = lines.map(([code, quantity, unitCost]) => ({
    product: products[code],
    quantity,
    unitCost,
    vatRate: Number(products[code].vatRate) || 0,
  }));
  const services = expenses.map(([description, quantity, unitCost, vatRate, category = 'other']) => ({
    description,
    category,
    quantity,
    unitCost,
    vatRate,
  }));
  const { subtotal, vatAmount, total } = purchaseTotals([...resolved, ...services]);
  const date = daysAgoDate(daysAgo);

  const purchase = await Purchase.create(
    {
      businessId,
      supplierId: supplier.id,
      invoiceNumber,
      date,
      paymentCondition,
      subtotal,
      vatAmount,
      total,
      ...actorFields(DEMO_ACTOR),
    },
    { transaction: t },
  );

  for (const service of services) {
    await PurchaseExpense.create({ purchaseId: purchase.id, ...service }, { transaction: t });
  }
  for (const { product, quantity, unitCost, vatRate } of resolved) {
    await PurchaseItem.create(
      { purchaseId: purchase.id, productId: product.id, quantity, unitCost, vatRate },
      { transaction: t },
    );
    product.cost = unitCost;
    await moveStock(
      {
        product,
        type: 'in',
        delta: quantity,
        reason: `Compra a ${supplier.name}, factura ${invoiceNumber}`,
        actor: DEMO_ACTOR,
        date,
      },
      t,
    );
  }
};

const seedDemoMenu = async (businessId, t) => {
  for (const [index, [name, area]] of DEMO_TABLES.entries()) {
    await DiningTable.create({ businessId, name, area, sortOrder: index + 1 }, { transaction: t });
  }

  const categories = {};
  for (const name of [...new Set(MENU_DISHES.map((dish) => dish[2]))]) {
    categories[name] = await Category.create({ businessId, name }, { transaction: t });
  }

  const extras = {};
  for (const [code, name, price] of MENU_EXTRAS) {
    extras[code] = await Product.create(
      { ...menuProductFields('extra'), businessId, internalCode: code, name, price },
      { transaction: t },
    );
  }

  for (const [code, name, category, price, extraCodes] of MENU_DISHES) {
    const dish = await Product.create(
      {
        ...menuProductFields('dish'),
        businessId,
        internalCode: code,
        name,
        price,
        categoryId: categories[category].id,
      },
      { transaction: t },
    );
    if (extraCodes.length) {
      await MenuItemExtra.bulkCreate(
        extraCodes.map((extraCode) => ({ businessId, dishId: dish.id, extraId: extras[extraCode].id })),
        { transaction: t },
      );
    }
  }
};

const seedDemoData = async (businessId, t, { tablesEnabled = false } = {}) => {
  if (tablesEnabled) await seedDemoMenu(businessId, t);

  // Categorías
  const categories = {};
  for (const name of ['Almacén', 'Bebidas', 'Limpieza', 'Golosinas']) {
    categories[name] = await Category.create({ businessId, name }, { transaction: t });
  }
  categories.Gaseosas = await Category.create(
    { businessId, name: 'Gaseosas', parentId: categories.Bebidas.id },
    { transaction: t },
  );

  // Productos con su stock inicial
  const products = {};
  for (const [code, barcode, name, brand, category, price, cost, vatRate, stock] of PRODUCTS) {
    products[code] = await Product.create(
      {
        businessId,
        internalCode: code,
        barcode,
        name,
        brand,
        price,
        cost,
        vatRate,
        unitType: 'unit',
        stock: 0,
        categoryId: categories[category].id,
      },
      { transaction: t },
    );
    await moveStock(
      {
        product: products[code],
        type: 'adjustment',
        delta: stock,
        reason: 'Stock inicial',
        actor: DEMO_ACTOR,
        date: daysAgoDate(20),
      },
      t,
    );
  }

  // Insumos: arrancan sin stock; entran con la compra a la papelera
  for (const [code, name, unitType, cost, vatRate] of SUPPLIES) {
    products[code] = await Product.create(
      { businessId, internalCode: code, name, unitType, price: 0, cost, vatRate, stock: 0, isSupply: true },
      { transaction: t },
    );
  }

  // Clientes
  const customers = {
    mostrador: await Customer.create(
      {
        businessId,
        firstName: 'Cliente',
        lastName: 'Mostrador',
        fiscalCondition: 'Consumidor Final',
      },
      { transaction: t },
    ),
    distribuidora: await Customer.create(
      {
        businessId,
        businessName: 'Distribuidora Ejemplo S.A.',
        fiscalCondition: 'Responsable Inscripto',
        cuit: '30000000001',
        address: 'Av. Ejemplo 123',
        city: 'Rafaela',
        province: 'Santa Fe',
        email: 'compras@example.com',
      },
      { transaction: t },
    ),
    lucia: await Customer.create(
      {
        businessId,
        firstName: 'Lucía',
        lastName: 'Fernández',
        fiscalCondition: 'Monotributista',
        cuit: '27000000002',
        city: 'Rafaela',
        province: 'Santa Fe',
        email: 'lucia@example.com',
      },
      { transaction: t },
    ),
    kiosco: await Customer.create(
      {
        businessId,
        businessName: 'Kiosco La Esquina',
        fiscalCondition: 'Monotributista',
        cuit: '30000000003',
        city: 'Sunchales',
        province: 'Santa Fe',
      },
      { transaction: t },
    ),
  };

  // Proveedores
  const suppliers = {
    mayorista: await Supplier.create(
      {
        businessId,
        name: 'Mayorista Demo S.R.L.',
        cuit: '30000000004',
        city: 'Rafaela',
        province: 'Santa Fe',
        contactPerson: 'Marcos Gómez',
        email: 'ventas@example.com',
      },
      { transaction: t },
    ),
    bebidas: await Supplier.create(
      {
        businessId,
        name: 'Bebidas del Centro S.A.',
        cuit: '30000000005',
        city: 'Santa Fe',
        province: 'Santa Fe',
        contactPerson: 'Ana Ruiz',
      },
      { transaction: t },
    ),
    papelera: await Supplier.create(
      {
        businessId,
        name: 'Papelera Demo S.R.L.',
        cuit: '30000000006',
        city: 'Rafaela',
        province: 'Santa Fe',
      },
      { transaction: t },
    ),
    energia: await Supplier.create(
      { businessId, name: 'Energía Demo S.A.', cuit: '30000000007', province: 'Santa Fe' },
      { transaction: t },
    ),
    inmobiliaria: await Supplier.create(
      { businessId, name: 'Inmobiliaria Demo', cuit: '30000000008', city: 'Rafaela', province: 'Santa Fe' },
      { transaction: t },
    ),
  };

  // Formas de pago y planes de cuotas
  const efectivo = await Payment.create({ businessId, name: 'Efectivo' }, { transaction: t });
  const transferencia = await Payment.create({ businessId, name: 'Transferencia' }, { transaction: t });
  const tarjeta = await Payment.create({ businessId, name: 'Tarjeta de crédito' }, { transaction: t });
  const plans = {};
  for (const [installments, interestRate] of [
    [3, 12],
    [6, 25],
    [12, 45],
  ]) {
    plans[installments] = await InstallmentPlan.create(
      { paymentId: tarjeta.id, installments, interestRate },
      { transaction: t },
    );
  }

  // Historial de compras
  await seedPurchase({
    t,
    businessId,
    products,
    supplier: suppliers.mayorista,
    invoiceNumber: 'A-0001-00001234',
    daysAgo: 12,
    paymentCondition: 'account',
    lines: [
      ['ALM-002', 30, 980],
      ['ALM-003', 12, 2200],
      ['ALM-004', 20, 900],
    ],
  });
  await seedPurchase({
    t,
    businessId,
    products,
    supplier: suppliers.bebidas,
    invoiceNumber: 'A-0003-00000567',
    daysAgo: 5,
    lines: [
      ['BEB-001', 24, 2300],
      ['BEB-002', 36, 850],
      ['BEB-003', 24, 1300],
    ],
    expenses: [['Flete Santa Fe - Rafaela', 1, 18000, 21, 'shipping']],
  });
  // Insumos: entran al stock como cualquier compra
  await seedPurchase({
    t,
    businessId,
    products,
    supplier: suppliers.papelera,
    invoiceNumber: 'A-0002-00004410',
    daysAgo: 15,
    paymentCondition: 'account',
    lines: [
      ['INS-001', 500, 45],
      ['INS-002', 20, 900],
      ['INS-003', 3.5, 5200],
      ['INS-004', 2, 6800],
    ],
  });
  // Servicios y gastos: sin productos ni stock
  await seedPurchase({
    t,
    businessId,
    products,
    supplier: suppliers.inmobiliaria,
    invoiceNumber: 'A-0001-00000318',
    daysAgo: 10,
    expenses: [['Alquiler del local', 1, 650000, 21, 'rent']],
  });
  await seedPurchase({
    t,
    businessId,
    products,
    supplier: suppliers.energia,
    invoiceNumber: 'A-0045-01987654',
    daysAgo: 7,
    expenses: [['Energía eléctrica, período anterior', 1, 92000, 27, 'utilities']],
  });

  // Cuenta corriente: un pago a cuenta al mayorista (queda saldo) y uno que cancela la papelera
  await SupplierPayment.create(
    {
      businessId,
      supplierId: suppliers.mayorista.id,
      paymentId: transferencia.id,
      date: daysAgoDate(6),
      amount: 40000,
      reference: 'Transferencia 0001',
      ...actorFields(DEMO_ACTOR),
    },
    { transaction: t },
  );
  const papeleraDebt = await Purchase.sum('total', {
    where: { businessId, supplierId: suppliers.papelera.id, paymentCondition: 'account' },
    transaction: t,
  });
  await SupplierPayment.create(
    {
      businessId,
      supplierId: suppliers.papelera.id,
      paymentId: efectivo.id,
      date: daysAgoDate(8),
      amount: Number(papeleraDebt),
      ...actorFields(DEMO_ACTOR),
    },
    { transaction: t },
  );
  // Un proveedor con deuda de antes de usar el sistema
  await suppliers.bebidas.update({ openingBalance: 85000 }, { transaction: t });

  // Lo que se usó de los insumos (egresos de stock)
  for (const [code, quantity, daysAgo] of [
    ['INS-001', 140, 4],
    ['INS-002', 6, 3],
    ['INS-003', 1.2, 2],
  ]) {
    await moveStock(
      {
        product: products[code],
        type: 'out',
        delta: -quantity,
        reason: 'Uso en el local',
        actor: DEMO_ACTOR,
        date: daysAgoDate(daysAgo),
      },
      t,
    );
  }

  // Historial de remitos
  await seedOrder({
    t,
    businessId,
    products,
    customer: customers.mostrador,
    payment: efectivo,
    daysAgo: 9,
    lines: [
      ['ALM-001', 2],
      ['BEB-001', 3],
      ['GOL-001', 6],
    ],
  });
  await seedOrder({
    t,
    businessId,
    products,
    customer: customers.distribuidora,
    payment: transferencia,
    daysAgo: 8,
    lines: [
      ['ALM-002', 10],
      ['ALM-003', 6],
      ['ALM-004', 10],
      ['LIM-002', 4],
    ],
  });
  await seedOrder({
    t,
    businessId,
    products,
    customer: customers.lucia,
    payment: tarjeta,
    plan: plans[3],
    daysAgo: 6,
    lines: [
      ['ALM-005', 2],
      ['GOL-002', 4],
      ['BEB-003', 6],
    ],
  });
  await seedOrder({
    t,
    businessId,
    products,
    customer: customers.mostrador,
    payment: efectivo,
    daysAgo: 4,
    discountPercent: 10,
    lines: [
      ['BEB-002', 12],
      ['GOL-001', 10],
      ['LIM-001', 4],
    ],
  });
  await seedOrder({
    t,
    businessId,
    products,
    customer: customers.kiosco,
    payment: transferencia,
    daysAgo: 3,
    discountAmount: 2000,
    lines: [
      ['BEB-001', 12],
      ['BEB-003', 12],
      ['GOL-002', 10],
    ],
  });
  await seedOrder({
    t,
    businessId,
    products,
    customer: customers.distribuidora,
    payment: tarjeta,
    plan: plans[6],
    daysAgo: 1,
    lines: [
      ['ALM-001', 3],
      ['LIM-002', 6],
      ['LIM-001', 8],
    ],
  });

  // Cuenta corriente de clientes, en cuotas:
  //   - La distribuidora compró hace 5 días en 3 cuotas sin interés (vencen los 10) y ya pagó la 1ª.
  //   - Hace 40 días compró en 2 cuotas con 10 % de interés (vencen los 20): la 1ª está vencida.
  //   - El kiosco tiene deuda de antes de usar el sistema, vencida hace 45 días.
  // Así el reporte de mora muestra los tramos de 1 a 30 y de 31 a 60 días. El comercio cobra 3 %
  // mensual de recargo por mora, con 5 días de gracia, así que las cuotas vencidas ya lo muestran.
  await Business.update({ lateFeeRate: 3, lateFeeGraceDays: 5 }, { where: { id: businessId }, transaction: t });
  const accountOrder = async ({ daysAgo, lines, installments, interestRate, dueDay }) => {
    const order = await seedOrder({
      t,
      businessId,
      products,
      customer: customers.distribuidora,
      paymentCondition: 'account',
      daysAgo,
      lines,
    });
    const plan = accountPlan({ total: Number(order.total), date: order.date, installments, interestRate, dueDay });
    await order.update(
      {
        installmentsCount: installments,
        interestRate,
        installmentAmount: plan.installmentAmount,
        totalFinanced: plan.totalFinanced,
        accountDueDay: dueDay,
        lateFeeRate: 3,
        lateFeeGraceDays: 5,
      },
      { transaction: t },
    );
    return createOrderInstallments({ order, plan, transaction: t });
  };
  const recent = await accountOrder({
    daysAgo: 5,
    lines: [
      ['ALM-004', 20],
      ['BEB-002', 24],
    ],
    installments: 3,
    interestRate: 0,
    dueDay: 10,
  });
  await accountOrder({
    daysAgo: 40,
    lines: [
      ['ALM-002', 20],
      ['LIM-001', 10],
    ],
    installments: 2,
    interestRate: 10,
    dueDay: 20,
  });
  const first = recent.find((i) => i.number === 1);
  const payment = await CustomerPayment.create(
    {
      businessId,
      customerId: customers.distribuidora.id,
      paymentId: transferencia.id,
      date: daysAgoDate(3),
      amount: Number(first.amount),
      reference: 'Transferencia 0042',
      ...actorFields(DEMO_ACTOR),
    },
    { transaction: t },
  );
  await first.update({ customerPaymentId: payment.id, paidAt: daysAgoDate(3) }, { transaction: t });

  await customers.kiosco.update({ openingBalance: 18500 }, { transaction: t });
  await CustomerInstallment.create(
    {
      businessId,
      customerId: customers.kiosco.id,
      orderId: null,
      number: 1,
      installmentsCount: 1,
      dueDate: dayKey(daysAgoDate(45)),
      amount: 18500,
    },
    { transaction: t },
  );
};

const resetting = new Set();

export const resetDemoBusiness = async (businessId) => {
  const business = await Business.findByPk(businessId);
  if (!business) throw httpError('Comercio no encontrado', 404);
  // Protección: jamás se borran datos de un comercio que no sea demo
  if (business.type !== 'demo') {
    throw httpError('Solo se puede reiniciar un comercio de tipo demo.', 400);
  }
  if (resetting.has(businessId)) throw httpError('La demo ya se está reiniciando.', 409);

  resetting.add(businessId);
  const t = await sequelize.transaction();
  try {
    await wipeBusinessData(businessId, t);
    await seedDemoData(businessId, t, { tablesEnabled: business.tablesEnabled });
    await t.commit();
  } catch (error) {
    await t.rollback();
    throw error;
  } finally {
    resetting.delete(businessId);
  }
};

export const resetAllDemoBusinesses = async () => {
  const demos = await Business.findAll({ where: { type: 'demo' }, attributes: ['id', 'name'] });
  for (const demo of demos) {
    try {
      await resetDemoBusiness(demo.id);
      console.log(`[demo] Reiniciada: ${demo.name}.`);
    } catch (error) {
      console.error(`[demo] Error al reiniciar ${demo.name}:`, error.message);
    }
  }
};
