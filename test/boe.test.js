// Pruebas básicas del filtrado (se ejecutan con: npm test)
const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const { leerPalabras, extraerDisposiciones, filtrar, normalizar } = require('../boe');

// Sumario real del BOE del 18/12/2026, guardado para no depender de la red.
const ejemplo = require(path.join(__dirname, 'sumario-ejemplo.json'));

test('leerPalabras separa por comas y quita vacíos y repetidas', () => {
  assert.deepStrictEqual(leerPalabras(' vivienda, ,alquiler;vivienda '), ['vivienda', 'alquiler']);
  assert.deepStrictEqual(leerPalabras(''), []);
});

test('normalizar ignora tildes y mayúsculas', () => {
  assert.strictEqual(normalizar('Educación'), 'educacion');
});

test('extraerDisposiciones recorre todo el sumario', () => {
  const lista = extraerDisposiciones(ejemplo.data.sumario);
  assert.ok(lista.length > 50);
  for (const d of lista) {
    assert.ok(d.id && d.titulo && d.departamento && d.url && d.codigoSeccion, 'falta algún campo en ' + d.id);
  }
});

test('filtrar encuentra coincidencias sin distinguir tildes', () => {
  const lista = extraerDisposiciones(ejemplo.data.sumario);
  const r = filtrar(lista, ['REGLAMENTO DE ARMAS']);
  assert.ok(r.some((d) => d.id === 'BOE-A-2026-26478'));
  assert.deepStrictEqual(r[0].palabras, ['REGLAMENTO DE ARMAS']);
  assert.strictEqual(filtrar(lista, ['zzzpalabraquenoexiste']).length, 0);
});
