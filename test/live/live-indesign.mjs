/**
 * Live test suite against the real InDesign, through the real MCP server.
 *   npm run test:live:id         (InDesign must be installed; it will be launched)
 * Works in its own new document and closes it without saving over anything; other
 * open documents are left alone. Exit code 1 if any check fails.
 */
import { existsSync, mkdtempSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { imageSize } from '../../scripts/lib/image-size.mjs';
import { writePlaceholderAssets } from '../../scripts/lib/assets.mjs';
import { startClient } from '../../scripts/lib/mcp-client.mjs';

const SAVED_NAME = 'adobe-mcp-live.indd';
const NEPALI = 'बोस्टन इन्टरनेशनल कलेज';
const work = mkdtempSync(join(tmpdir(), 'adobe-mcp-idlive-'));
const assets = writePlaceholderAssets(work);
const failures = [];
const near = (a, b, tol = 0.2) => Math.abs(a - b) <= tol;
let current = null; // name of the suite's own document

function check(label, cond, detail = '') {
  console.log(`  ${cond ? '✔' : '✘'} ${label}${cond ? '' : `  ${JSON.stringify(detail)}`}`);
  if (!cond) failures.push(label);
}

async function font(c, queries) {
  for (const query of queries) {
    const res = await c.must('id_list_fonts', { query, limit: 1 });
    if (res.fonts.length) return res.fonts[0].name;
  }
  return undefined;
}

async function documentAndStyles(c) {
  console.log('document and styles');
  const doc = await c.must('id_new_document', { width: 210, height: 297, pages: 2, facing_pages: true, margin: 15, columns: 2 });
  if (!doc.name) return;
  current = doc.name;
  check('new document', near(doc.page_width, 210) && near(doc.page_height, 297) && doc.pages === 2 && near(doc.bleed, 3), doc);
  check('margins and columns', near(doc.first_page.margins.top, 15) && doc.first_page.columns === 2, doc.first_page);
  const unsaved = await c.callTool('id_save', {});
  check('saving without a path is a clear error', unsaved.isError && /never been saved/.test(unsaved.text), unsaved.text);
  const bold = await font(c, ['arial bold', 'bold']);
  await c.must('id_style', { name: 'Body', size: 10, leading: 14, space_after: 2, align: 'justify' });
  const head = await c.must('id_style', { name: 'Heading', based_on: 'Body', font: bold, size: 24, leading: 28, color: '#C8102E' });
  check('styles created', head.created === true, head);
  const list = await c.must('id_style', { action: 'list' });
  check('styles listed', list.paragraph.includes('Body') && list.paragraph.includes('Heading'), list);
}

async function text(c) {
  console.log('text');
  const one = await c.must('id_add_text', { text: 'Spring newsletter', page: 1, x: 15, y: 15, w: 180, paragraph_style: 'Heading', name: 'Title' });
  check('frame position, auto height', near(one.x, 15) && near(one.y, 15) && near(one.w, 180) && one.h > 5 && one.h < 20 && !one.overset && one.stroke === null, one);
  check('style applied', one.style === 'Heading' && one.size === 24, one);
  const right = await c.must('id_add_text', { text: 'Second page', page: 2, x: 20, y: 20, w: 60 });
  check('position on the second page', right.page === 2 && near(right.x, 20) && near(right.y, 20), right);
  const dev = await font(c, ['devanagari', 'nirmala', 'mangal']);
  const ne = await c.must('id_add_text', { text: NEPALI, page: 1, x: 15, y: 32, w: 180, font: dev, size: 16 });
  check('Nepali text round-trips', ne.text === NEPALI && !ne.overset, ne);
  const missing = await c.callTool('id_add_text', { text: 'x', x: 0, y: 0, w: 10, font: 'NoSuchFont-Regular' });
  check('unknown font is a clear error', missing.isError && /id_list_fonts/.test(missing.text), missing.text);
  const before = (await c.must('id_get_document_info', { page: 1 })).page_list[0].items.length;
  const badRun = await c.callTool('id_add_text', { text: 'abc', page: 1, x: 15, y: 200, w: 40, runs: [{ match: 'zzz', size: 20 }] });
  const after = (await c.must('id_get_document_info', { page: 1 })).page_list[0].items.length;
  check('a call that fails halfway leaves nothing behind', badRun.isError && before === after, { before, after, text: badRun.text });
  const edited = await c.must('id_set_text', { item: 'Title', text: 'Spring news', runs: [{ match: 'news', color: 'cmyk(100,0,0,0)' }] });
  check('edit text with a styled part', edited.text === 'Spring news', edited);
  await c.must('id_undo', { steps: 1 });
  const back = (await c.must('id_get_document_info', { page: 1 })).page_list[0].items.find((i) => i.name === 'Title');
  check('one undo reverts the whole edit', back.text === 'Spring newsletter', back);
  const long = Array.from({ length: 120 }, (_, i) => `Paragraph ${i + 1}. The college opened a new library this spring for every student.`).join('\n');
  const flow = await c.must('id_add_text', { text: long, page: 2, x: 15, y: 50, w: 180, h: 230, flow: true, columns: 2, paragraph_style: 'Body' });
  check('long text flows onto new pages', flow.pages_added >= 1 && flow.overset === false, flow);
  const a = await c.must('id_add_text', { text: 'Linked '.repeat(40), page: 1, x: 15, y: 210, w: 40, h: 15, name: 'A' });
  await c.must('id_add_text', { text: '', page: 1, x: 60, y: 210, w: 60, h: 60, name: 'B' });
  const linked = await c.must('id_link_frames', { items: ['A', 'B'] });
  check('linking frames solves overset text', a.overset === true && linked.overset === false, { a, linked });
}

async function items(c) {
  console.log('shapes, images, tables');
  const rect = await c.must('id_add_shape', { shape: 'rectangle', page: 1, x: -3, y: 282, w: 216, h: 18, fill: 'cmyk(100,60,0,20)', behind: true, name: 'Footer' });
  check('rectangle in the bleed', near(rect.x, -3) && near(rect.w, 216) && rect.fill === 'C=100 M=60 Y=0 K=20', rect);
  const round = await c.must('id_add_shape', { shape: 'rectangle', page: 1, x: 130, y: 210, w: 30, h: 20, radius: 4, fill: '#FFC20E' });
  check('rounded rectangle', near(round.w, 30), round);
  const line = await c.must('id_add_shape', { shape: 'line', page: 1, x: 15, y: 45, x2: 195, y2: 45, stroke_width: 0.5 });
  check('line', near(line.x, 15) && near(line.w, 180) && line.stroke === 'Black', line);
  const photo = await c.must('id_place_image', { path: assets.photo, page: 1, x: 15, y: 50, w: 85, h: 60, name: 'Photo', text_wrap: 4 });
  check('text, shapes and images have no outline unless asked', rect.stroke === null && round.stroke === null && photo.stroke === null, { rect, round, photo });
  check('image placed', near(photo.w, 85) && near(photo.h, 60) && !!photo.image, photo);
  const moved = await c.must('id_set_item', { item: 'Photo', x: 20, y: 55, w: 80, h: 50, fit: 'fill' });
  check('move and resize', near(moved.x, 20) && near(moved.y, 55) && near(moved.w, 80) && near(moved.h, 50), moved);
  const copy = await c.must('id_set_item', { item: round.id, duplicate: true, page: 2, x: 150, y: 15 });
  check('duplicate to another page', copy.id !== round.id && copy.page === 2 && near(copy.x, 150), copy);
  const turned = await c.must('id_set_item', { item: copy.id, rotation: 15, opacity: 50 });
  check('rotate clockwise', near(turned.rotation, 15), turned);
  await c.must('id_set_item', { item: copy.id, locked: true });
  const locked = await c.callTool('id_set_item', { item: copy.id, x: 0 });
  check('locked item is a clear error', locked.isError && /locked/.test(locked.text), locked.text);
  const gone = await c.must('id_set_item', { item: copy.id, locked: false, delete: true });
  check('delete', gone.deleted === copy.id, gone);
  const table = await c.must('id_add_table', {
    rows: [['Program', 'Seats', 'Fee'], ['Science', '40', 'Rs 5,000'], [NEPALI, '60', 'Rs 4,000'], [NEPALI, '20', 'Rs 3,000']],
    size: 11, lines: 'rows', column_align: ['left', 'right', 'right'],
    page: 1, x: 15, y: 125, w: 180, column_widths: [3, 1, 1], header_fill: '#0B3D91', header_color: '#FFFFFF',
  });
  const wrong = await c.must('id_run_script', { code: `
    var bad = [], stories = app.activeDocument.stories;
    for (var s = 0; s < stories.length; s++) for (var t = 0; t < stories[s].tables.length; t++) {
      var cells = stories[s].tables[t].cells;
      for (var i = 0; i < cells.length; i++) {
        if (/[\u0900-\u097F]/.test(cells[i].contents) && !/World-Ready/.test(cells[i].texts[0].composer)) bad.push(cells[i].contents);
      }
    }
    bad;` });
  check('Nepali in every table row keeps the World-Ready composer', Array.isArray(wrong) && wrong.length === 0, wrong);
  check('table', near(table.w, 180, 1) && table.h > 10 && table.tables === 1 && !table.overset, table);
}

async function pagesAndOutput(c) {
  console.log('pages and output');
  const count = (await c.must('id_get_document_info', { page: 1 })).pages;
  const added = await c.must('id_page', { action: 'add', count: 2 });
  check('add pages', added.pages === count + 2, added);
  await c.must('id_page', { action: 'delete', page: added.pages });
  const dup = await c.must('id_page', { action: 'duplicate', page: 1 });
  check('duplicate page', dup.pages === count + 2, dup);
  await c.must('id_page', { action: 'delete', page: dup.new_page });
  await c.must('id_page_numbers', { prefix: 'Page ', position: 'outside' });
  const numbers = await c.must('id_page_numbers', { position: 'center' });
  check('page numbers on the parent pages', numbers.parent_pages >= 2, numbers);
  const shot = await c.callTool('id_preview', { page: 1, max_size: 800 });
  check('preview returns an image', !shot.isError && shot.images.length === 1, shot.text);
  const png = join(work, 'page.png');
  await c.must('id_export', { path: png, page: 2, width: 1000 });
  check('PNG at the asked width', Math.abs(imageSize(png).width - 1000) <= 2, imageSize(png));
  await c.must('id_export', { path: join(work, 'page.jpg'), page: 1, ppi: 72 });
  check('JPG written', existsSync(join(work, 'page.jpg')));
  const pdf = join(work, 'print.pdf');
  const out = await c.must('id_export_pdf', { path: pdf, bleed: true, crop_marks: true });
  check('print PDF', existsSync(pdf) && statSync(pdf).size > 1000 && near(out.bleed, 3) && out.problems.length === 0, out);
  await c.must('id_export_pdf', { path: join(work, 'one.pdf'), pages: [1], preset: '[Smallest File Size]' });
  check('one-page PDF', existsSync(join(work, 'one.pdf')));
  const again = await c.callTool('id_export_pdf', { path: pdf });
  check('existing file is not replaced', again.isError, again.text);
  const presets = await c.must('id_export_pdf', { list_presets: true });
  check('no leftover PDF presets', !presets.presets.some((p) => /copy/i.test(p)), presets);
  const saved = await c.must('id_save', { path: join(work, SAVED_NAME) });
  if (!saved.name) return;
  current = saved.name;
  check('saved', saved.name === SAVED_NAME && existsSync(join(work, SAVED_NAME)), saved);
  await c.must('id_close', { document: current });
  current = null;
  const reopened = await c.must('id_open', { path: join(work, SAVED_NAME) });
  if (!reopened.name) return;
  current = reopened.name;
  check('reopened', reopened.pages === count + 1 && reopened.problems.length === 0, reopened);
  const error = await c.callTool('id_run_script', { code: 'nope.nope' });
  check('script errors are readable', error.isError && /nope/.test(error.text), error.text);
}

/** A failed call is recorded and the run goes on, so one run shows every problem. */
function keepGoing(c) {
  return {
    ...c,
    async must(name, args) {
      const r = await c.callTool(name, args);
      if (!r.isError) return r.json ?? r;
      check(`${name} ${JSON.stringify(args ?? {}).slice(0, 120)}`, false, r.text);
      return { fonts: [], page_list: [{ items: [] }], presets: [], problems: [] };
    },
  };
}

/** Every tool acts on the active document, so never go on unless that is the suite's own. */
async function requireOwnDocument(c) {
  const { active } = await c.must('id_status');
  if (!current || active !== current) throw new Error(`the active document is "${active}", not the test document "${current}"`);
}

const client = await startClient();
try {
  const status = await client.must('id_status');
  console.log(`InDesign ${status.version}`);
  const soft = keepGoing(client);
  for (const part of [documentAndStyles, text, items, pagesAndOutput]) {
    if (part !== documentAndStyles) await requireOwnDocument(client);
    try {
      await part(soft);
    } catch (e) {
      check(`${part.name} ran to the end`, false, e.message);
    }
  }
} catch (e) {
  failures.push(e.message);
  console.error(`  ✘ stopped: ${e.message}`);
} finally {
  if (current) await client.callTool('id_close', { document: current }).catch(() => {});
  await client.close();
  rmSync(work, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 });
}
console.log(failures.length ? `\n${failures.length} failed:\n- ${failures.join('\n- ')}` : '\nAll InDesign checks passed.');
process.exitCode = failures.length ? 1 : 0;
