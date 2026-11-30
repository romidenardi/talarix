import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HELP_SECTIONS } from '../src/pages/Help/helpContent.js';
import { visibleHelp } from '../src/utils/help.js';

const ROLES = ['admin', 'editor', 'operador', 'mozo'];
const WHEN = [undefined, 'tables', 'noTables', 'demo', 'notDemo'];
const allIds = (sections) => sections.flatMap((s) => s.items.map((i) => i.id));
const count = (sections) => allIds(sections).length;

test('contenido: ids únicos, roles y condiciones válidos', () => {
  const ids = [...HELP_SECTIONS.map((s) => s.id), ...allIds(HELP_SECTIONS)];
  assert.equal(new Set(ids).size, ids.length, 'hay ids repetidos');
  for (const section of HELP_SECTIONS) {
    assert.ok(WHEN.includes(section.when), `when inválido en ${section.id}`);
    for (const item of section.items) {
      assert.ok(item.q && (item.a || item.table), `pregunta sin respuesta: ${item.id}`);
      assert.ok(item.roles.length > 0, `sin roles: ${item.id}`);
      assert.ok(
        item.roles.every((r) => ROLES.includes(r)),
        `rol inválido en ${item.id}`,
      );
      assert.ok(WHEN.includes(item.when), `when inválido en ${item.id}`);
      assert.match(item.id, /^[a-z0-9-]+$/);
    }
  }
});

test('cada rol ve solo sus preguntas', () => {
  for (const role of ROLES) {
    const visible = visibleHelp(HELP_SECTIONS, { role, tablesEnabled: true });
    assert.ok(count(visible) > 0, `${role} no ve ninguna pregunta`);
    for (const section of visible) {
      for (const item of section.items) assert.ok(item.roles.includes(role));
    }
  }
  const admin = count(visibleHelp(HELP_SECTIONS, { role: 'admin', tablesEnabled: true }));
  const operador = count(visibleHelp(HELP_SECTIONS, { role: 'operador', tablesEnabled: true }));
  assert.ok(admin > operador);
});

test('las preguntas de mesas dependen del módulo', () => {
  const withTables = visibleHelp(HELP_SECTIONS, { role: 'admin', tablesEnabled: true });
  const without = visibleHelp(HELP_SECTIONS, { role: 'admin', tablesEnabled: false });
  assert.ok(withTables.some((s) => s.id === 'mesas'));
  assert.ok(!without.some((s) => s.id === 'mesas'));
  assert.ok(allIds(without).includes('no-veo-mesas-en-el-menu'));
  assert.ok(!allIds(withTables).includes('no-veo-mesas-en-el-menu'));
});

test('la cuenta demo no muestra usuarios ni importación, y sí la explicación de la demo', () => {
  const demo = allIds(visibleHelp(HELP_SECTIONS, { role: 'admin', isDemo: true }));
  const real = allIds(visibleHelp(HELP_SECTIONS, { role: 'admin', isDemo: false }));
  assert.ok(demo.includes('que-es-la-cuenta-demo'));
  assert.ok(!real.includes('que-es-la-cuenta-demo'));
  assert.ok(!demo.includes('como-agrego-un-usuario'));
  assert.ok(real.includes('como-agrego-un-usuario'));
});

test('la búsqueda ignora tildes y mayúsculas, y busca en las respuestas', () => {
  const found = visibleHelp(HELP_SECTIONS, { role: 'admin', query: 'CONTRASENA' });
  assert.ok(allIds(found).includes('me-olvide-la-contrasena'));
  const inAnswer = visibleHelp(HELP_SECTIONS, { role: 'admin', query: 'días de gracia' });
  assert.ok(allIds(inAnswer).includes('como-cobro-recargo-por-mora'));
  assert.equal(count(visibleHelp(HELP_SECTIONS, { role: 'admin', query: 'zzzz' })), 0);
});

test('sin rol no se muestra nada', () => {
  assert.equal(count(visibleHelp(HELP_SECTIONS, { role: null })), 0);
});
