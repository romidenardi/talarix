import { matchesSearch } from './search.js';

// ¿La pregunta corresponde a este comercio? (módulo de mesas, cuenta demo)
const fitsBusiness = (when, { tablesEnabled, isDemo }) => {
  if (!when) return true;
  if (when === 'tables') return tablesEnabled;
  if (when === 'noTables') return !tablesEnabled;
  if (when === 'demo') return isDemo;
  if (when === 'notDemo') return !isDemo;
  return false;
};

// Texto de la pregunta en el que se busca: la pregunta, la respuesta y, si tiene, la tabla
const searchableText = (item) => [
  item.q,
  item.a,
  ...(item.table ? [...item.table.head, ...item.table.rows.flat()] : []),
];

// Devuelve las secciones con solo las preguntas que ve este usuario y que coinciden con la búsqueda.
// Las secciones que quedan vacías no se devuelven.
export const visibleHelp = (sections, { role, tablesEnabled = false, isDemo = false, query = '' }) => {
  const context = { tablesEnabled: Boolean(tablesEnabled), isDemo: Boolean(isDemo) };
  return sections
    .filter((section) => fitsBusiness(section.when, context))
    .map((section) => ({
      ...section,
      items: section.items.filter(
        (item) =>
          item.roles.includes(role) &&
          fitsBusiness(item.when, context) &&
          matchesSearch(query, [section.title, ...searchableText(item)]),
      ),
    }))
    .filter((section) => section.items.length > 0);
};
