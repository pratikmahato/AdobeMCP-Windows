/*
 * indesign.jsx: InDesign runtime shared by all id_* tools.
 * Loaded after common.jsx and before the indesign-*.jsx tool files.
 *
 * COORDINATES: mm from the TOP-LEFT of the page, y DOWN. Script units are forced to
 * points for every call and converted here, so the document's rulers do not matter.
 * Positions are measured against page.bounds, so the ruler origin does not matter either.
 * Type sizes, leading and strokes are points.
 *
 * UNDO: tools that change a document run inside __step(), which makes the whole call
 * one undo step, so id_undo steps == tool calls.
 */

var __PT_PER_MM = 72 / 25.4;
var __INDIC_RE = /[\u0900-\u0DFF]/;
/* Locale-independent name of the Adobe World-Ready Paragraph Composer. */
var __WORLD_READY = '$ID/HL Composer Optyca';
var __TEXT_PREVIEW_CHARS = 200;

function __pt(mm) { return mm * __PT_PER_MM; }
function __mm(pt) { return __round(pt / __PT_PER_MM, 2); }

/* ---------- per-call setup / teardown (called by __run) ---------- */

function __beforeCall() {
  var prefs = app.scriptPreferences;
  var state = { ui: prefs.userInteractionLevel, unit: prefs.measurementUnit, redraw: prefs.enableRedraw };
  prefs.userInteractionLevel = UserInteractionLevels.NEVER_INTERACT;
  prefs.measurementUnit = MeasurementUnits.POINTS;
  return state;
}

function __afterCall(state) {
  if (!state) return;
  var prefs = app.scriptPreferences;
  prefs.measurementUnit = state.unit;
  prefs.userInteractionLevel = state.ui;
  prefs.enableRedraw = state.redraw;
}

/* ---------- documents ---------- */

function __requireDoc() {
  if (app.documents.length === 0) __fail('No document is open. Use id_new_document or id_open first.');
  return app.activeDocument;
}

function __findDocument(name) {
  if (!name) return __requireDoc();
  var names = [];
  for (var i = 0; i < app.documents.length; i++) {
    if (app.documents[i].name === name) return app.documents[i];
    names.push(app.documents[i].name);
  }
  __fail('Document not open: "' + name + '". Open documents: ' + (names.join(', ') || 'none') + '.');
}

/* doc.saved means "has a file"; doc.modified means "has unsaved changes". */
function __docPath(doc) {
  return doc.saved ? doc.fullName.fsName : null;
}

/* Runs fn as ONE undo step named label. If fn fails halfway, what it already did is undone. */
var __STEP = { fn: null, result: null, error: null };

function __stepRun() {
  try { __STEP.result = __STEP.fn(); } catch (e) { __STEP.error = e; }
}

function __step(label, fn) {
  var doc = app.activeDocument;
  var before = doc.undoHistory.length;
  __STEP = { fn: fn, result: null, error: null };
  app.doScript(__stepRun, ScriptLanguage.JAVASCRIPT, [], UndoModes.ENTIRE_SCRIPT, 'MCP: ' + label);
  if (__STEP.error) {
    /* only when this call added a step, so the user's own last change is never undone */
    if (doc.undoHistory.length > before) doc.undo();
    throw __STEP.error;
  }
  return __STEP.result;
}

/* ---------- pages and boxes ---------- */

/* The page shown in the window; the first page when that is a parent page or another document. */
function __shownPage(doc) {
  try {
    var page = app.activeWindow.activePage;
    if (app.activeDocument.id === doc.id && page.parent.constructor.name === 'Spread') return page;
  } catch (e) { /* no layout window */ }
  return doc.pages[0];
}

/* Page by 1-based position; without a number, the page shown in the window. */
function __page(doc, number) {
  if (number === undefined || number === null) return __shownPage(doc);
  if (number < 1 || number > doc.pages.length) {
    __fail('Page ' + number + ' does not exist (document has ' + doc.pages.length + ', numbered from 1).');
  }
  return doc.pages[number - 1];
}

/* {x, y, w, h} in mm on a page -> [top, left, bottom, right] in points. */
function __bounds(page, x, y, w, h) {
  var p = page.bounds;
  var top = p[0] + __pt(y);
  var left = p[1] + __pt(x);
  return [top, left, top + __pt(h), left + __pt(w)];
}

function __box(item, page) {
  var b = item.geometricBounds;
  var p = page ? page.bounds : [0, 0];
  return { x: __mm(b[1] - p[1]), y: __mm(b[0] - p[0]), w: __mm(b[3] - b[1]), h: __mm(b[2] - b[0]) };
}

function __parentPage(item) {
  try { return item.parentPage && item.parentPage.isValid ? item.parentPage : null; } catch (e) { return null; }
}

/* ---------- items ---------- */

function __item(doc, ref) {
  var all = doc.allPageItems;
  var found = [];
  var i;
  for (i = 0; i < all.length; i++) if (String(all[i].id) === String(ref)) return all[i];
  for (i = 0; i < all.length; i++) if (all[i].name === String(ref)) found.push(all[i]);
  if (found.length === 1) return found[0];
  if (found.length > 1) __fail('Item name "' + ref + '" is used ' + found.length + ' times; use the id instead.');
  __fail('Item not found: "' + ref + '". Use id_get_document_info to list items.');
}

function __textFrame(doc, ref) {
  var item = __item(doc, ref);
  if (item.constructor.name !== 'TextFrame') __fail('Item "' + ref + '" is a ' + item.constructor.name + ', not a text frame.');
  return item;
}

function __requireUnlocked(item) {
  if (item.locked) __fail('Item "' + (item.name || item.id) + '" is locked; unlock it first with id_set_item locked: false.');
}

function __swatchName(item, key) {
  try { return item[key].name || null; } catch (e) { return null; }
}

function __textInfo(info, frame) {
  var text = String(frame.contents);
  info.text = text.length > __TEXT_PREVIEW_CHARS ? text.substr(0, __TEXT_PREVIEW_CHARS) + '...' : text;
  info.overset = frame.overflows;
  if (frame.previousTextFrame) info.previous = frame.previousTextFrame.id;
  if (frame.nextTextFrame) info.next = frame.nextTextFrame.id;
  if (frame.tables.length) info.tables = frame.tables.length;
  if (frame.characters.length) {
    var first = frame.characters[0];
    info.size = __round(first.pointSize);
    info.style = first.appliedParagraphStyle.name;
    try { info.font = first.appliedFont.postscriptName; } catch (e) { info.font = null; }
  }
}

function __imageInfo(info, item) {
  try {
    if (!item.graphics.length) return;
    var link = item.graphics[0].itemLink;
    info.image = link ? link.filePath : 'embedded';
    if (link && link.status === LinkStatus.LINK_MISSING) info.image_missing = true;
  } catch (e) { /* this kind of item cannot hold an image */ }
}

function __itemInfo(item) {
  var page = __parentPage(item);
  var info = { id: item.id, name: item.name || null, type: item.constructor.name, page: page ? page.documentOffset + 1 : null };
  var box = __box(item, page);
  info.x = box.x; info.y = box.y; info.w = box.w; info.h = box.h;
  if (item.rotationAngle) info.rotation = __round(-item.rotationAngle);
  info.fill = __swatchName(item, 'fillColor');
  info.stroke = item.strokeWeight > 0 ? (__swatchName(item, 'strokeColor') || 'unnamed colour') : null;
  if (info.stroke) info.stroke_width = __round(item.strokeWeight);
  if (item.locked) info.locked = true;
  if (info.type === 'TextFrame') __textInfo(info, item);
  else __imageInfo(info, item);
  return info;
}

/* ---------- colours ---------- */

function __swatch(doc, name) {
  var s = doc.swatches.itemByName(name);
  if (!s.isValid) __fail('Swatch not found: "' + name + '".');
  return s;
}

function __addColor(doc, name, space, value) {
  var c = doc.colors.itemByName(name);
  if (c.isValid) return c;
  return doc.colors.add({ name: name, model: ColorModel.PROCESS, space: space, colorValue: value });
}

/* "none", "#RRGGBB", "cmyk(c,m,y,k)" or "swatch:Name" -> swatch. Pure black and white use the
   document's Black (100% K) and Paper, which print cleanly. */
function __paint(doc, value) {
  if (value === 'none') return __swatch(doc, 'None');
  if (value.indexOf('swatch:') === 0) return __swatch(doc, value.substr(7));
  var m = value.match(/^cmyk\(([^)]*)\)$/);
  if (m) {
    var parts = m[1].split(',');
    for (var i = 0; i < parts.length; i++) parts[i] = Number(parts[i]);
    return __addColor(doc, 'C=' + parts[0] + ' M=' + parts[1] + ' Y=' + parts[2] + ' K=' + parts[3], ColorSpace.CMYK, parts);
  }
  var c = __parseHex(value);
  var hex = __toHex(c.r, c.g, c.b);
  if (hex === '#000000') return __swatch(doc, 'Black');
  if (hex === '#ffffff') return __swatch(doc, 'Paper');
  return __addColor(doc, 'RGB ' + hex.substr(1).toUpperCase(), ColorSpace.RGB, [c.r, c.g, c.b]);
}

function __paintItem(doc, item, a) {
  if (__has(a, 'fill')) item.fillColor = __paint(doc, a.fill);
  /* "No stroke" is only ever set through the colour: InDesign answers strokeWeight = 0 on an item
     without a stroke by giving it a 1 pt black one. */
  if (a.stroke === 'none' || a.stroke_width === 0) {
    item.strokeColor = __paint(doc, 'none');
  } else if (__has(a, 'stroke')) {
    var width = __pick(a, 'stroke_width', item.strokeWeight || 1);
    item.strokeColor = __paint(doc, a.stroke);
    item.strokeWeight = width;
  } else if (__has(a, 'stroke_width')) {
    item.strokeWeight = a.stroke_width;
  }
  if (__has(a, 'opacity')) item.transparencySettings.blendingSettings.opacity = a.opacity;
}

/* ---------- Nepali and other Indic scripts ---------- */

/* These scripts only shape correctly with the World-Ready composer. InDesign drops that setting from
   text that does not fit its frame yet, so this runs after the frame has its final size. */
function __shapeIndic(story) {
  for (var t = 0; t < story.tables.length; t++) {
    var cells = story.tables[t].cells;
    for (var i = 0; i < cells.length; i++) {
      if (__INDIC_RE.test(String(cells[i].contents))) cells[i].texts[0].composer = __WORLD_READY;
    }
  }
  if (__INDIC_RE.test(String(story.contents))) story.texts[0].composer = __WORLD_READY;
  story.recompose();
}

/* ---------- things that would print wrong ---------- */

function __problems(doc) {
  var out = [];
  var i;
  for (i = 0; i < doc.stories.length; i++) {
    var story = doc.stories[i];
    if (!story.overflows) continue;
    var frames = story.textContainers;
    out.push('Text does not fit in frame ' + frames[frames.length - 1].id + '.');
  }
  for (i = 0; i < doc.links.length; i++) {
    if (doc.links[i].status === LinkStatus.LINK_MISSING) out.push('Missing image: ' + doc.links[i].name);
    if (doc.links[i].status === LinkStatus.LINK_OUT_OF_DATE) out.push('Image changed since it was placed: ' + doc.links[i].name);
  }
  for (i = 0; i < doc.fonts.length; i++) {
    if (doc.fonts[i].status !== FontStatus.INSTALLED) out.push('Font not available: ' + doc.fonts[i].name.replace('\t', ' '));
  }
  return out;
}
