// Datos de ejemplo de la cuenta demo: se cargan con insumos, servicios y consumos, y reiniciarla
// no deja nada colgado
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer, createBusiness } from './helpers.js';

let models;
let stop;
let demo;
let resetDemoBusiness;

before(async () => {
  ({ models, stop } = await startTestServer());
  // Después de arrancar el servidor de prueba, que configura la base
  ({ resetDemoBusiness } = await import('../../src/services/demo.service.js'));
  demo = await createBusiness(models, 'Demo de ejemplo');
  await models.Business.update({ type: 'demo' }, { where: { id: demo.business.id } });
});

after(async () => {
  await stop?.();
});

describe('Cuenta demo', () => {
  it('se carga con insumos, servicios y el uso de los insumos', async () => {
    await resetDemoBusiness(demo.business.id);
    const businessId = demo.business.id;

    const supplies = await models.Product.findAll({ where: { businessId, isSupply: true } });
    assert.equal(supplies.length, 4);
    const bolsas = supplies.find((p) => p.internalCode === 'INS-001');
    assert.equal(Number(bolsas.stock), 360); // 500 comprados − 140 usados

    const purchases = await models.Purchase.findAll({
      where: { businessId },
      include: [{ model: models.PurchaseExpense, as: 'expenses' }],
    });
    const expenses = purchases.flatMap((p) => p.expenses);
    assert.deepEqual(expenses.map((e) => Number(e.vatRate)).sort(), [21, 21, 27]);

    // Cuenta corriente: compras a cuenta corriente y pagos de ejemplo
    assert.equal(await models.SupplierPayment.count({ where: { businessId } }), 2);
    assert.equal(purchases.filter((p) => p.paymentCondition === 'account').length, 2);

    // Cuenta corriente de clientes: dos remitos a cuenta corriente (sin forma de pago) y una cobranza
    const accountOrders = await models.Order.findAll({ where: { businessId, paymentCondition: 'account' } });
    assert.equal(accountOrders.length, 2);
    assert.ok(accountOrders.every((o) => o.paymentId === null));
    assert.equal(await models.CustomerPayment.count({ where: { businessId } }), 1);
    // En cuotas: 3 + 2 de los remitos y 1 del saldo inicial del kiosco; una cobrada
    const installments = await models.CustomerInstallment.findAll({ where: { businessId } });
    assert.equal(installments.length, 6);
    assert.equal(installments.filter((i) => i.paidAt).length, 1);
  });

  it('reiniciarla dos veces no duplica ni deja servicios sueltos', async () => {
    await resetDemoBusiness(demo.business.id);
    const purchaseIds = (await models.Purchase.findAll({ where: { businessId: demo.business.id } })).map((p) => p.id);
    const expenses = await models.PurchaseExpense.findAll();
    const own = expenses.filter((e) => purchaseIds.includes(e.purchaseId));
    assert.equal(own.length, 3);
    assert.equal(await models.SupplierPayment.count({ where: { businessId: demo.business.id } }), 2);
    assert.equal(await models.CustomerPayment.count({ where: { businessId: demo.business.id } }), 1);
    // Ningún servicio de un comercio demo queda apuntando a una compra borrada
    const allPurchaseIds = new Set((await models.Purchase.findAll({ attributes: ['id'] })).map((p) => p.id));
    assert.ok(expenses.every((e) => allPurchaseIds.has(e.purchaseId)));
  });

  it('sin el módulo de mesas no carga mesas ni menú', async () => {
    await resetDemoBusiness(demo.business.id);
    const businessId = demo.business.id;
    assert.equal(await models.DiningTable.count({ where: { businessId } }), 0);
    assert.equal(await models.Product.count({ where: { businessId, menuKind: ['dish', 'extra'] } }), 0);
  });

  it('con el módulo de mesas carga mesas, platos y adicionales, y reiniciarla no los duplica', async () => {
    const businessId = demo.business.id;
    await models.Business.update({ tablesEnabled: true }, { where: { id: businessId } });
    try {
      for (let i = 0; i < 2; i++) {
        await resetDemoBusiness(businessId);
        assert.equal(await models.DiningTable.count({ where: { businessId } }), 8);
        const dishes = await models.Product.findAll({ where: { businessId, menuKind: 'dish' } });
        const extras = await models.Product.findAll({ where: { businessId, menuKind: 'extra' } });
        assert.equal(dishes.length, 9);
        assert.equal(extras.length, 6);
        // Sin stock y con categoría, como los que se cargan desde Mesas → Menú
        assert.ok([...dishes, ...extras].every((p) => p.trackStock === false));
        assert.ok(dishes.every((d) => d.categoryId));
        const links = await models.MenuItemExtra.findAll({ where: { businessId } });
        assert.equal(links.length, 15);
        const extraIds = new Set(extras.map((e) => e.id));
        assert.ok(links.every((l) => extraIds.has(l.extraId)));
      }
    } finally {
      await models.Business.update({ tablesEnabled: false }, { where: { id: businessId } });
    }
  });
});
