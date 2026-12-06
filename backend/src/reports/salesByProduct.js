import { Category } from '../models/index.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { round2 } from '../utils/numbers.js';
import { readRange } from '../utils/dates.js';
import { productTotals, loadProductsMap, readScope } from './common.js';

const byCategory = (rows) => {
  const map = new Map();
  for (const row of rows) {
    const c = map.get(row.category) || { category: row.category, units: 0, amount: 0 };
    c.units += row.units;
    c.amount += row.amount;
    map.set(row.category, c);
  }
  return [...map.values()].map((c) => ({ ...c, amount: round2(c.amount) })).sort((a, b) => b.amount - a.amount);
};

// Por producto (Reportes) o por plato (Mesas → Reportes, ?scope=tables). En las mesas cada renglón
// trae kind: 'dish' (plato) o 'extra' (adicional), y las categorías suman solo los platos.
export const salesByProduct = asyncHandler(async (req, res) => {
  const { businessId } = req.user;
  const { from, to, start, end } = readRange(req.query);
  const scope = readScope(req.query);

  const totals = await productTotals({ businessId, start, end, scope });

  const products = await loadProductsMap(
    businessId,
    totals.map((t) => t.productId),
  );
  const categories = await Category.findAll({ where: { businessId }, attributes: ['id', 'name'] });
  const categoryName = new Map(categories.map((c) => [c.id, c.name]));

  const rows = totals
    .map(({ productId, units, amount }) => {
      const product = products.get(productId);
      return {
        productId,
        kind: product?.menuKind || null,
        code: product?.internalCode || '',
        name: product?.name || 'Producto eliminado.',
        category: (product?.categoryId && categoryName.get(product.categoryId)) || 'Sin categoría',
        units,
        amount: round2(amount),
      };
    })
    .sort((a, b) => b.amount - a.amount);

  res.json({
    range: { from, to },
    products: rows,
    categories: byCategory(rows.filter((r) => r.kind !== 'extra')),
  });
});
