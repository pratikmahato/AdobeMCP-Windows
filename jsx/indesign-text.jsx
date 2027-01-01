/*
 * indesign-text.jsx: text frames, threading, styles and tables.
 */

var __MAX_FLOW_PAGES = 200;

/* InDesign paragraphs are separated by \r; \n would be a soft line break. */
function __normText(s) {
  return String(s).replace(/\r\n|\n/g, '\r');
}

function __justification(align) {
  if (align === 'center') return Justification.CENTER_ALIGN;
  if (align === 'right') return Justification.RIGHT_ALIGN;
  if (align === 'justify') return Justification.LEFT_JUSTIFIED;
  return Justification.LEFT_ALIGN;
}

function __styleByName(list, name, kind) {
  for (var i = 0; i < list.length; i++) if (list[i].name === name) return list[i];
  __fail(kind + ' style not found: "' + name + '". Create it with id_style.');
}

/* Looks up fonts and styles first, so a wrong name fails before anything is drawn. */
function __resolveText(doc, a) {
  var out = {};
  if (__has(a, 'font')) out.font = __font(a.font);
  if (__has(a, 'paragraph_style')) out.para = __styleByName(doc.allParagraphStyles, a.paragraph_style, 'Paragraph');
  if (__has(a, 'character_style')) out.chars = __styleByName(doc.allCharacterStyles, a.character_style, 'Character');
  return out;
}

/* Settings shared by text and by paragraph/character styles. */
function __applyType(doc, target, a, font) {
  if (font) target.appliedFont = font;
  if (__has(a, 'size')) target.pointSize = a.size;
  if (__has(a, 'leading')) target.leading = a.leading;
  if (__has(a, 'color')) target.fillColor = __paint(doc, a.color);
  if (__has(a, 'tracking')) target.tracking = a.tracking;
  if (__has(a, 'all_caps')) target.capitalization = a.all_caps ? Capitalization.ALL_CAPS : Capitalization.NORMAL;
}

function __applyParagraph(target, a) {
  if (__has(a, 'align')) target.justification = __justification(a.align);
  if (__has(a, 'space_before')) target.spaceBefore = __pt(a.space_before);
  if (__has(a, 'space_after')) target.spaceAfter = __pt(a.space_after);
  if (__has(a, 'first_line_indent')) target.firstLineIndent = __pt(a.first_line_indent);
  if (__has(a, 'hyphenate')) target.hyphenation = a.hyphenate;
}

function __styleText(doc, text, a, found) {
  if (found.para) text.applyParagraphStyle(found.para, true);
  if (found.chars) text.applyCharacterStyle(found.chars);
  __applyType(doc, text, a, found.font);
  __applyParagraph(text, a);
}

function __resolveRuns(doc, runs) {
  var out = [];
  for (var i = 0; i < (runs || []).length; i++) out.push(__resolveText(doc, runs[i]));
  return out;
}

function __applyRuns(doc, story, runs, found) {
  for (var i = 0; i < (runs || []).length; i++) {
    var run = runs[i];
    var contents = String(story.contents);
    var start = __pick(run, 'start', 0);
    var length = __pick(run, 'length', 0);
    if (__has(run, 'match')) {
      var match = __normText(run.match);
      start = contents.indexOf(match);
      if (start < 0) __fail('runs[' + i + ']: "' + run.match + '" is not in the text.');
      length = match.length;
    }
    if (length < 1 || start + length > contents.length) __fail('runs[' + i + ']: give match, or start and length inside the text.');
    __styleText(doc, story.characters.itemByRange(start, start + length - 1).texts[0], run, found[i]);
  }
}

/* Auto height ends at the last baseline; the bottom inset keeps descenders and lower vowel signs inside. */
function __autoHeight(frame, a) {
  var p = frame.textFramePreferences;
  p.autoSizingReferencePoint = AutoSizingReferenceEnum.TOP_CENTER_POINT;
  p.autoSizingType = AutoSizingTypeEnum.HEIGHT_ONLY;
  if (frame.tables.length || !frame.parentStory.lines.length) return;
  frame.parentStory.recompose(); /* the last line is only measurable once it is visible */
  var side = __pt(__pick(a, 'inset', 0));
  p.insetSpacing = [side, side, side + frame.parentStory.lines[-1].descent, side];
}

function __frameOptions(frame, a) {
  var p = frame.textFramePreferences;
  if (__has(a, 'columns')) p.textColumnCount = a.columns;
  if (__has(a, 'balance_columns')) p.verticalBalanceColumns = a.balance_columns;
  if (__has(a, 'gutter')) p.textColumnGutter = __pt(a.gutter);
  if (__has(a, 'inset')) p.insetSpacing = [__pt(a.inset), __pt(a.inset), __pt(a.inset), __pt(a.inset)];
  if (__has(a, 'vertical_align')) {
    var v = { top: VerticalJustification.TOP_ALIGN, center: VerticalJustification.CENTER_ALIGN, bottom: VerticalJustification.BOTTOM_ALIGN };
    p.verticalJustification = v[a.vertical_align];
  }
}

/* Adds pages after the last frame's page, each with a linked frame in the same place, until the text fits. */
function __flowToNewPages(doc, frame, a) {
  var frames = [frame];
  var last = frame;
  while (last.parentStory.overflows && frames.length <= __MAX_FLOW_PAGES) {
    var page = doc.pages.add(LocationOptions.AFTER, __parentPage(last));
    var next = page.textFrames.add({ geometricBounds: __bounds(page, a.x, a.y, a.w, a.h) });
    __frameOptions(next, a);
    last.nextTextFrame = next;
    last.parentStory.recompose();
    frames.push(next);
    if (next.characters.length === 0) __fail('The text does not fit: one line or word is larger than the frame.');
    last = next;
  }
  return frames;
}

function id_add_text(a) {
  var doc = __requireDoc();
  var page = __page(doc, a.page);
  var found = __resolveText(doc, a);
  var foundRuns = __resolveRuns(doc, a.runs);
  if (!a.text && !__has(a, 'h')) __fail('An empty frame needs h.');
  if (a.flow && !__has(a, 'h')) __fail('flow needs h, the height of the frame on each page.');
  return __step('Add text', function () {
    var frame = page.textFrames.add({ geometricBounds: __bounds(page, a.x, a.y, a.w, __pick(a, 'h', 10)) });
    if (a.name) frame.name = a.name;
    __frameOptions(frame, a);
    frame.contents = __normText(a.text);
    __styleText(doc, frame.parentStory.texts[0], a, found);
    __applyRuns(doc, frame.parentStory, a.runs, foundRuns);
    __paintItem(doc, frame, { fill: a.fill });
    if (!__has(a, 'h')) __autoHeight(frame, a);
    frame.parentStory.recompose();
    var frames = a.flow ? __flowToNewPages(doc, frame, a) : [frame];
    __shapeIndic(frame.parentStory);
    var out = __itemInfo(frame);
    if (frames.length > 1) {
      out.pages_added = frames.length - 1;
      out.frames = [];
      for (var i = 0; i < frames.length; i++) out.frames.push(frames[i].id);
    }
    out.overset = frame.parentStory.overflows;
    return out;
  });
}

/* Styles the whole story the frame belongs to, which can run over several linked frames. */
function id_set_text(a) {
  var doc = __requireDoc();
  var frame = __textFrame(doc, a.item);
  __requireUnlocked(frame);
  var found = __resolveText(doc, a);
  var foundRuns = __resolveRuns(doc, a.runs);
  return __step('Edit text', function () {
    var story = frame.parentStory;
    if (__has(a, 'text')) story.contents = __normText(a.text);
    if (__has(a, 'append')) story.insertionPoints[-1].contents = __normText(a.append);
    if (story.characters.length) __styleText(doc, story.texts[0], a, found);
    __applyRuns(doc, story, a.runs, foundRuns);
    __frameOptions(frame, a);
    __shapeIndic(story);
    var out = __itemInfo(frame);
    out.overset = story.overflows;
    return out;
  });
}

function id_link_frames(a) {
  var doc = __requireDoc();
  var frames = [];
  for (var i = 0; i < a.items.length; i++) frames.push(__textFrame(doc, a.items[i]));
  for (var j = 1; j < frames.length; j++) {
    if (frames[j].contents !== '') __fail('Frame "' + a.items[j] + '" already has text; only the first frame may have any.');
  }
  return __step('Link frames', function () {
    for (var k = 1; k < frames.length; k++) frames[k - 1].nextTextFrame = frames[k];
    __shapeIndic(frames[0].parentStory);
    var ids = [];
    for (var n = 0; n < frames.length; n++) ids.push(frames[n].id);
    return { linked: ids, overset: frames[0].parentStory.overflows };
  });
}

/* ---------- styles ---------- */

function id_style(a) {
  var doc = __requireDoc();
  if (a.action === 'list') return { paragraph: __names(doc.allParagraphStyles), character: __names(doc.allCharacterStyles) };
  if (!a.name) __fail('set needs name.');
  if (/^\[/.test(a.name)) __fail('Built-in styles in [brackets] cannot be changed; choose another name.');
  var isPara = a.kind === 'paragraph';
  var font = __has(a, 'font') ? __font(a.font) : null;
  var all = isPara ? doc.allParagraphStyles : doc.allCharacterStyles;
  var base = null;
  if (__has(a, 'based_on')) base = __styleByName(all, a.based_on, isPara ? 'Paragraph' : 'Character');
  return __step('Style', function () {
    var list = isPara ? doc.paragraphStyles : doc.characterStyles;
    var style = list.itemByName(a.name);
    var created = !style.isValid;
    if (created) style = list.add({ name: a.name });
    if (base) style.basedOn = base;
    __applyType(doc, style, a, font);
    if (isPara) {
      __applyParagraph(style, a);
      if (created) style.composer = __WORLD_READY; /* sets Latin text as well, and Nepali correctly */
    }
    return { style: a.name, kind: a.kind, created: created };
  });
}

/* ---------- tables ---------- */

function __tableSize(a) {
  var cols = a.rows[0].length;
  for (var i = 0; i < a.rows.length; i++) {
    if (a.rows[i].length !== cols) __fail('rows[' + i + '] has ' + a.rows[i].length + ' cells; every row needs ' + cols + '.');
  }
  if (a.header_rows >= a.rows.length) __fail('header_rows must be smaller than the number of rows.');
  if (__has(a, 'column_widths') && a.column_widths.length !== cols) __fail('column_widths needs ' + cols + ' values.');
  if (__has(a, 'column_align') && a.column_align.length !== cols) __fail('column_align needs ' + cols + ' values.');
  return cols;
}

function __columnWidths(a, cols) {
  var out = [];
  var total = 0;
  var i;
  for (i = 0; i < cols; i++) {
    var share = __has(a, 'column_widths') ? a.column_widths[i] : 1;
    out.push(share);
    total += share;
  }
  for (i = 0; i < cols; i++) out[i] = a.w * out[i] / total;
  return out;
}

function __styleCell(doc, cell, a, isHeader, fonts, paints) {
  var inset = __pt(a.cell_inset);
  cell.topInset = inset; cell.bottomInset = inset; cell.leftInset = inset; cell.rightInset = inset;
  cell.verticalJustification = VerticalJustification.CENTER_ALIGN;
  if (isHeader && paints.headerFill) cell.fillColor = paints.headerFill;
  var text = cell.texts[0];
  text.pointSize = a.size;
  text.fillColor = isHeader ? paints.headerText : paints.text;
  var font = isHeader ? (fonts.header || fonts.body) : fonts.body;
  if (font) text.appliedFont = font;
}

/* "rows": thin grey lines under each row; "none": no lines; "grid": InDesign's black grid.
   Neighbours share an edge, so going from the last cell back sets each bottom line after the top below it. */
function __tableLines(doc, table, lines) {
  if (lines === 'grid') return;
  var cells = table.cells;
  for (var i = cells.length - 1; i >= 0; i--) {
    var cell = cells[i];
    cell.topEdgeStrokeWeight = 0;
    cell.leftEdgeStrokeWeight = 0;
    cell.rightEdgeStrokeWeight = 0;
    cell.bottomEdgeStrokeWeight = lines === 'rows' ? 0.5 : 0;
    if (lines === 'rows') {
      cell.bottomEdgeStrokeColor = __swatch(doc, 'Black');
      cell.bottomEdgeStrokeTint = 30;
    }
  }
}

function id_add_table(a) {
  var doc = __requireDoc();
  var page = __page(doc, a.page);
  var cols = __tableSize(a);
  var widths = __columnWidths(a, cols);
  var fonts = { body: __has(a, 'font') ? __font(a.font) : null, header: __has(a, 'header_font') ? __font(a.header_font) : null };
  return __step('Add table', function () {
    var paints = {
      headerFill: __has(a, 'header_fill') ? __paint(doc, a.header_fill) : null,
      headerText: __paint(doc, a.header_color), text: __paint(doc, a.color)
    };
    var frame = page.textFrames.add({ geometricBounds: __bounds(page, a.x, a.y, a.w, 10) });
    if (a.name) frame.name = a.name;
    var table = frame.insertionPoints[0].tables.add({ headerRowCount: a.header_rows, bodyRowCount: a.rows.length - a.header_rows, columnCount: cols });
    for (var c = 0; c < cols; c++) table.columns[c].width = __pt(widths[c]);
    for (var r = 0; r < a.rows.length; r++) {
      for (var k = 0; k < cols; k++) {
        var cell = table.rows[r].cells[k];
        cell.contents = __normText(a.rows[r][k]);
        __styleCell(doc, cell, a, r < a.header_rows, fonts, paints);
        if (__has(a, 'column_align')) cell.texts[0].justification = __justification(a.column_align[k]);
      }
    }
    __tableLines(doc, table, a.lines);
    __autoHeight(frame, {});
    __shapeIndic(frame.parentStory);
    var out = __itemInfo(frame);
    out.rows = a.rows.length;
    out.columns = cols;
    return out;
  });
}
