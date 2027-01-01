/*
 * indesign-document.jsx: documents, pages, page numbers, fonts and undo.
 */

function __docSummary(doc) {
  var p = doc.documentPreferences;
  return {
    name: doc.name, path: __docPath(doc), saved: !doc.modified, pages: doc.pages.length,
    page_width: __mm(p.pageWidth), page_height: __mm(p.pageHeight), facing_pages: p.facingPages,
    bleed: __mm(p.documentBleedTopOffset)
  };
}

function id_status() {
  var docs = [];
  for (var i = 0; i < app.documents.length; i++) docs.push(__docSummary(app.documents[i]));
  return { version: app.version, active: docs.length ? app.activeDocument.name : null, documents: docs };
}

function __pageInfo(page, withItems) {
  var b = page.bounds;
  var m = page.marginPreferences;
  var info = {
    page: page.documentOffset + 1, label: page.name, w: __mm(b[3] - b[1]), h: __mm(b[2] - b[0]),
    margins: { top: __mm(m.top), bottom: __mm(m.bottom), left: __mm(m.left), right: __mm(m.right) },
    columns: m.columnCount
  };
  if (!withItems) return info;
  info.items = [];
  var items = page.allPageItems;
  for (var i = 0; i < items.length; i++) {
    /* images are reported by the frame that holds them */
    if (/^(Image|PDF|EPS|PICT|WMF|SVG|ImportedPage)$/.test(items[i].constructor.name)) continue;
    info.items.push(__itemInfo(items[i]));
  }
  return info;
}

function __names(collection) {
  var out = [];
  for (var i = 0; i < collection.length; i++) out.push(collection[i].name);
  return out;
}

function id_get_document_info(a) {
  var doc = __findDocument(a.document);
  var out = __docSummary(doc);
  out.page_list = [];
  var first = __pick(a, 'page', 1) - 1;
  var last = __has(a, 'page') ? first : doc.pages.length - 1;
  if (__has(a, 'page')) __page(doc, a.page);
  for (var i = first; i <= last; i++) out.page_list.push(__pageInfo(doc.pages[i], true));
  out.paragraph_styles = __names(doc.allParagraphStyles);
  out.character_styles = __names(doc.allCharacterStyles);
  out.problems = __problems(doc);
  return out;
}

function __setMargins(page, m, columns, gutter) {
  page.marginPreferences.properties = {
    top: __pt(m.top), bottom: __pt(m.bottom), left: __pt(m.left), right: __pt(m.right),
    columnCount: columns, columnGutter: __pt(gutter)
  };
}

/* fn(page) for every parent page and every document page. */
function __eachPage(doc, fn) {
  var i;
  for (i = 0; i < doc.masterSpreads.length; i++) {
    for (var j = 0; j < doc.masterSpreads[i].pages.length; j++) fn(doc.masterSpreads[i].pages[j]);
  }
  for (i = 0; i < doc.pages.length; i++) fn(doc.pages[i]);
}

function id_new_document(a) {
  var zero = { top: 0, bottom: 0, left: 0, right: 0 };
  var margin = { top: a.margin, bottom: a.margin, left: a.margin, right: a.margin };
  if (a.margin * 2 >= a.width || a.margin * 2 >= a.height) __fail('margin ' + a.margin + ' mm leaves no room on the page.');
  var doc = app.documents.add(true);
  try {
    /* The default margins may not fit a small page, so they are cleared before the size changes. */
    __eachPage(doc, function (p) { __setMargins(p, zero, 1, 0); });
    var p = doc.documentPreferences;
    p.facingPages = a.facing_pages;
    p.pageWidth = __pt(a.width);
    p.pageHeight = __pt(a.height);
    p.pagesPerDocument = a.pages;
    p.documentBleedUniformSize = true;
    p.documentBleedTopOffset = __pt(a.bleed);
    doc.viewPreferences.horizontalMeasurementUnits = MeasurementUnits.MILLIMETERS;
    doc.viewPreferences.verticalMeasurementUnits = MeasurementUnits.MILLIMETERS;
    __eachPage(doc, function (pg) { __setMargins(pg, margin, a.columns, a.gutter); });
  } catch (e) {
    doc.close(SaveOptions.NO);
    throw e;
  }
  var out = __docSummary(doc);
  out.first_page = __pageInfo(doc.pages[0], false);
  return out;
}

function id_open(a) {
  if (!a.path && !a.document) __fail('Give path (a file to open) or document (the name of an open document).');
  var doc;
  if (a.path) {
    var f = new File(a.path);
    if (!f.exists) __fail('File not found: ' + a.path);
    doc = app.open(f);
  } else {
    doc = __findDocument(a.document);
    app.activeDocument = doc;
  }
  var out = __docSummary(doc);
  out.problems = __problems(doc);
  return out;
}

function id_close(a) {
  var doc = __findDocument(a.document);
  var name = doc.name;
  if (a.save && !doc.saved) __fail('Document "' + name + '" has never been saved; call id_save with a path first.');
  doc.close(a.save ? SaveOptions.YES : SaveOptions.NO);
  return { closed: name, saved: !!a.save, remaining: app.documents.length };
}

function __ensureParentFolder(file) {
  if (!file.parent.exists && !file.parent.create()) __fail('Cannot create folder: ' + file.parent.fsName);
}

function id_save(a) {
  var doc = __findDocument(a.document);
  if (!a.path) {
    if (!doc.saved) __fail('Document has never been saved; pass a path ending in .indd.');
    doc.save();
    return __docSummary(doc);
  }
  if (!/\.indd$/i.test(a.path)) __fail('path must end in .indd. Use id_export_pdf for PDF files.');
  var file = new File(a.path);
  __ensureParentFolder(file);
  /* saving under a new name can hand back a new document object */
  return __docSummary(doc.save(file) || app.activeDocument);
}

function id_page(a) {
  var doc = __requireDoc();
  return __step('Pages', function () {
    var page;
    if (a.action === 'add') {
      var after = __has(a, 'page') ? __page(doc, a.page) : doc.pages[doc.pages.length - 1];
      var at = after.documentOffset + 2;
      for (var i = 0; i < a.count; i++) after = doc.pages.add(LocationOptions.AFTER, after);
      return { added: a.count, first_new_page: at, pages: doc.pages.length };
    }
    if (!__has(a, 'page')) __fail(a.action + ' needs page.');
    page = __page(doc, a.page);
    if (a.action === 'delete') {
      if (doc.pages.length === 1) __fail('A document needs at least one page.');
      page.remove();
      return { deleted: a.page, pages: doc.pages.length };
    }
    if (a.action === 'duplicate') {
      var copy = page.duplicate(LocationOptions.AFTER, page);
      return { duplicated: a.page, new_page: copy.documentOffset + 1, pages: doc.pages.length };
    }
    if (!__has(a, 'after')) __fail('move needs after (the page it should follow).');
    if (a.after === a.page) __fail('after must be a different page.');
    page.move(LocationOptions.AFTER, __page(doc, a.after));
    return { moved: a.page, now_page: page.documentOffset + 1, pages: doc.pages.length };
  });
}

/* Puts an automatic page number at the foot of every parent page. */
function id_page_numbers(a) {
  var doc = __requireDoc();
  var font = __has(a, 'font') ? __font(a.font) : null;
  return __step('Page numbers', function () {
    var made = 0;
    for (var i = 0; i < doc.masterSpreads.length; i++) {
      var pages = doc.masterSpreads[i].pages;
      for (var j = 0; j < pages.length; j++) {
        __numberFrame(doc, pages[j], a, font);
        made += 1;
      }
    }
    return { parent_pages: made, document_pages: doc.pages.length };
  });
}

function __numberAlign(page, position) {
  if (position === 'center') return Justification.CENTER_ALIGN;
  if (position === 'left') return Justification.LEFT_ALIGN;
  if (position === 'right') return Justification.RIGHT_ALIGN;
  return page.side === PageSideOptions.LEFT_HAND ? Justification.LEFT_ALIGN : Justification.RIGHT_ALIGN;
}

function __numberFrame(doc, page, a, font) {
  var NAME = 'Page number';
  var old = page.textFrames.itemByName(NAME);
  if (old.isValid) old.remove();
  var b = page.bounds;
  var w = __mm(b[3] - b[1]);
  var h = __mm(b[2] - b[0]);
  var height = Math.max(6, __mm(a.size * 2));
  var tf = page.textFrames.add({ name: NAME, geometricBounds: __bounds(page, a.side_offset, h - a.bottom_offset - height, w - 2 * a.side_offset, height) });
  tf.contents = a.prefix;
  tf.insertionPoints[-1].contents = SpecialCharacters.AUTO_PAGE_NUMBER;
  var text = tf.parentStory.texts[0];
  text.pointSize = a.size;
  text.justification = __numberAlign(page, a.position);
  text.fillColor = __paint(doc, a.color);
  if (font) text.appliedFont = font;
  __shapeIndic(tf.parentStory);
}

/* ---------- fonts ---------- */

/* Parallel lists for every installed font. Reading them in one call is far faster than a loop. */
function __fontLists() {
  var fonts = app.fonts.everyItem();
  return { names: fonts.name, postscript: fonts.postscriptName };
}

function __fontMatches(text, words) {
  var hay = text.toLowerCase();
  for (var i = 0; i < words.length; i++) if (hay.indexOf(words[i]) < 0) return false;
  return true;
}

function id_list_fonts(a) {
  var exact = String(a.query || '').toLowerCase();
  var words = a.query ? String(a.query).toLowerCase().split(/\s+/) : [];
  var lists = __fontLists();
  var out = [];
  var matches = 0;
  for (var i = 0; i < lists.names.length; i++) {
    var name = lists.names[i].replace('\t', ' ');
    if (!__fontMatches(name + ' ' + lists.postscript[i], words)) continue;
    matches += 1;
    var font = { name: lists.postscript[i], full_name: name };
    /* an exact name comes first, so "MyriadPro-Bold" does not find MyriadPro-BoldCond */
    if (exact === font.name.toLowerCase() || exact === name.toLowerCase()) out.unshift(font);
    else if (out.length < a.limit) out.push(font);
  }
  return { total: lists.names.length, matches: matches, fonts: out.slice(0, a.limit) };
}

/* Font by PostScript name or "Family Style". */
function __font(name) {
  var lists = __fontLists();
  var wanted = String(name).toLowerCase();
  for (var i = 0; i < lists.names.length; i++) {
    if (String(lists.postscript[i]).toLowerCase() === wanted || lists.names[i].replace('\t', ' ').toLowerCase() === wanted) {
      return app.fonts.itemByName(lists.names[i]);
    }
  }
  __fail('Font not found: "' + name + '". Use id_list_fonts to find the PostScript name.');
}

function id_undo(a) {
  var doc = __requireDoc();
  for (var i = 0; i < a.steps; i++) doc.undo();
  return { undone: a.steps };
}
