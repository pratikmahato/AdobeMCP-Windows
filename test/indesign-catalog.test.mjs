import assert from 'node:assert/strict';
import { copyFileSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { INDESIGN_JSX_FILES, INDESIGN_TOOLS, indesignApp } from '../src/apps/indesign/index.mjs';
import { createBridge } from '../src/bridge.mjs';
import { applyDefaults, validate } from '../src/validate.mjs';
import { FAKE_OSASCRIPT, FAKE_POWERSHELL, JSX_DIR, loadJsx, run } from './helpers.mjs';

const byName = Object.fromEntries(INDESIGN_TOOLS.map((t) => [t.name, t]));
const load = () => loadJsx(['common.jsx', ...INDESIGN_JSX_FILES]);

function walkSchemas(schema, visit, path = '') {
  visit(schema, path);
  for (const [k, sub] of Object.entries(schema.properties || {})) walkSchemas(sub, visit, `${path}.${k}`);
  if (schema.items) walkSchemas(schema.items, visit, `${path}[]`);
}

test('every InDesign tool is unique, prefixed id_ and has a JSX function of the same name', () => {
  const ctx = load();
  assert.equal(Object.keys(byName).length, INDESIGN_TOOLS.length);
  for (const { name } of INDESIGN_TOOLS) {
    assert.match(name, /^id_/);
    assert.equal(typeof ctx[name], 'function', `${name} missing in jsx`);
  }
});

test('id_ schemas are strict objects whose required keys exist and whose defaults validate', () => {
  for (const tool of INDESIGN_TOOLS) {
    const s = tool.inputSchema;
    assert.equal(s.additionalProperties, false, tool.name);
    for (const key of s.required || []) assert.ok(s.properties[key], `${tool.name}.${key}`);
    walkSchemas(s, (sub, path) => {
      if (sub.default !== undefined) assert.deepEqual(validate(sub, sub.default), [], `${tool.name}${path} default`);
      if (sub.pattern) assert.doesNotThrow(() => new RegExp(sub.pattern, 'u'), `${tool.name}${path} pattern`);
    });
    assert.ok(tool.description.length > 40, tool.name);
  }
});

test('typical id_ calls validate and bad ones do not', () => {
  const ok = (name, args) => assert.deepEqual(validate(byName[name].inputSchema, args), [], name);
  const bad = (name, args) => assert.notDeepEqual(validate(byName[name].inputSchema, args), [], name);
  ok('id_add_text', { text: 'नमस्ते', x: 15, y: 15, w: 180, color: 'cmyk(0, 100, 80,5.5)', runs: [{ match: 'नम', size: 20 }] });
  ok('id_add_shape', { shape: 'rectangle', x: -3, y: -3, w: 216, h: 60, fill: 'swatch:Brand', stroke: 'none' });
  ok('id_add_table', { rows: [['Class', 'Fee'], ['11', 'Rs 5,000']], x: 15, y: 100, w: 180, column_widths: [2, 1] });
  ok('id_export_pdf', { list_presets: true });
  bad('id_add_shape', { shape: 'rectangle', x: 0, y: 0, fill: 'cmyk(0,0,0,101)' });
  bad('id_add_text', { text: 'x', x: 0, y: 0, w: 10, color: 'none' });
  bad('id_page', { action: 'add', page: 0 });
  const doc = applyDefaults(byName.id_new_document.inputSchema, {});
  assert.deepEqual([doc.width, doc.height, doc.bleed, doc.pages], [210, 297, 3, 1]);
});

test('InDesign app targets ID_APP and can hide id_run_script', () => {
  assert.equal(indesignApp({}, 'darwin').target, 'com.adobe.InDesign');
  assert.equal(indesignApp({}, 'win32').target, 'InDesign.Application');
  assert.equal(indesignApp({ ID_APP: 'InDesign.Application.2026' }, 'win32').target, 'InDesign.Application.2026');
  assert.ok(!indesignApp({ ADOBE_MCP_ALLOW_RUN_SCRIPT: '0' }).tools.some((t) => t.name === 'id_run_script'));
});

/* The fake hosts reject a wrong command, and the small test function needs no InDesign objects. */
for (const platform of ['win32', 'darwin']) {
  test(`InDesign scripts are started with its own command on ${platform}`, async () => {
    const tmpDir = mkdtempSync(join(tmpdir(), 'adobe-mcp-id-'));
    try {
      copyFileSync(join(JSX_DIR, 'common.jsx'), join(tmpDir, 'common.jsx'));
      writeFileSync(join(tmpDir, 'hello.jsx'), 'function id_hello(a) { return { got: a.text }; }');
      const bridge = createBridge({ jsxDir: tmpDir, platform, powershell: FAKE_POWERSHELL, osascript: FAKE_OSASCRIPT, tmpDir });
      const app = { ...indesignApp({}, platform), jsxFiles: ['hello.jsx'] };
      assert.deepEqual(await bridge.call(app, 'id_hello', { text: 'नमस्ते' }), { got: 'नमस्ते' });
    } finally {
      rmSync(tmpDir, { recursive: true, force: true });
    }
  });
}

/* A document that only keeps what __step uses. */
const FAKE_APP = `
  var ScriptLanguage = {}, UndoModes = {};
  var app = { activeDocument: { undoHistory: ['user edit'], undo: function () { this.undoHistory.pop(); } },
    doScript: function (fn) { fn(); } };
`;

test('a failed call undoes what it did, and never the step before it', () => {
  const ctx = load();
  run(ctx, FAKE_APP);
  const attempt = (body) => run(ctx, `(function () { try { __step('t', function () { ${body} }); return 'no error'; } catch (e) { return e.message; } })()`);
  assert.equal(attempt("app.activeDocument.undoHistory.push('half'); throw new Error('boom');"), 'boom');
  assert.equal(run(ctx, 'app.activeDocument.undoHistory.join()'), 'user edit');
  assert.equal(attempt("throw new Error('early');"), 'early');
  assert.equal(run(ctx, 'app.activeDocument.undoHistory.join()'), 'user edit');
});

test('page positions convert from mm to points relative to the page', () => {
  const ctx = load();
  const b = run(ctx, '__bounds({ bounds: [0, 595.28, 841.89, 1190.55] }, 25.4, 12.7, 50.8, 25.4)');
  assert.deepEqual([...b].map((n) => Math.round(n * 100) / 100), [36, 667.28, 108, 811.28]);
  const box = run(ctx, '__box({ geometricBounds: [36, 667.28, 108, 811.28] }, { bounds: [0, 595.28, 841.89, 1190.55] })');
  assert.deepEqual({ ...box }, { x: 25.4, y: 12.7, w: 50.8, h: 25.4 });
});

test('black and white use Black and Paper; other colours are made once', () => {
  const ctx = load();
  run(ctx, `
    var ColorModel = { PROCESS: 'process' }, ColorSpace = { CMYK: 'cmyk', RGB: 'rgb' }, made = [];
    function list(make) { return { itemByName: function (n) { return make(n); }, add: function (c) { made.push(c); return c; } }; }
    var doc = {
      swatches: list(function (n) { return { isValid: n !== 'Nope', name: n }; }),
      colors: list(function (n) { for (var i = 0; i < made.length; i++) if (made[i].name === n) return { isValid: true, name: n }; return { isValid: false }; })
    };`);
  const name = (v) => run(ctx, `__paint(doc, ${JSON.stringify(v)}).name`);
  assert.equal(name('#000'), 'Black');
  assert.equal(name('#FFFFFF'), 'Paper');
  assert.equal(name('cmyk(0, 100, 80, 5)'), 'C=0 M=100 Y=80 K=5');
  assert.equal(name('#c8102e'), 'RGB C8102E');
  assert.equal(name('#C8102E'), 'RGB C8102E');
  assert.equal(run(ctx, 'made.length'), 2);
  assert.throws(() => name('swatch:Nope'), (e) => /Swatch not found/.test(e.message));
});

test('tables must be rectangular and column widths fill the table', () => {
  const ctx = load();
  assert.throws(() => run(ctx, "__tableSize({ rows: [['a', 'b'], ['c']], header_rows: 1 })"), (e) => /rows\[1\] has 1 cells/.test(e.message));
  assert.deepEqual([...run(ctx, '__columnWidths({ w: 180, column_widths: [2, 1] }, 2)')], [120, 60]);
});

test('"no stroke" never writes a stroke weight of 0, which InDesign turns into a black outline', () => {
  const ctx = load();
  run(ctx, `
    var writes = [], doc = { swatches: { itemByName: function (n) { return { isValid: true, name: n }; } } };
    function paint(a) {
      writes = [];
      var item = { set strokeWeight(v) { writes.push('weight ' + v); }, get strokeWeight() { return 0; }, set strokeColor(c) { writes.push(c.name); } };
      __paintItem(doc, item, a);
      return writes.join();
    }`);
  assert.equal(run(ctx, "paint({ stroke: 'none' })"), 'None');
  assert.equal(run(ctx, 'paint({ stroke_width: 0 })'), 'None');
  assert.equal(run(ctx, "paint({ stroke: '#000000' })"), 'Black,weight 1');
  assert.equal(run(ctx, "paint({ stroke: '#000000', stroke_width: 3 })"), 'Black,weight 3');
});

test('an exact font name is listed before longer names', () => {
  const ctx = load();
  run(ctx, `var app = { fonts: { everyItem: function () { return {
    name: ['Myriad Pro\\tBold Condensed', 'Myriad Pro\\tBold'], postscriptName: ['MyriadPro-BoldCond', 'MyriadPro-Bold'] }; } } };`);
  assert.equal(run(ctx, "id_list_fonts({ query: 'myriadpro-bold', limit: 1 }).fonts[0].name"), 'MyriadPro-Bold');
});
