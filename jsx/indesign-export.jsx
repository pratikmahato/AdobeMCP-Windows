/*
 * indesign-export.jsx: previews, page images and print PDFs.
 */

var __MAX_PPI = 2400;

function __withPrefs(prefs, values, fn) {
  var saved = {};
  var k;
  for (k in values) if (values.hasOwnProperty(k)) saved[k] = prefs[k];
  try {
    for (k in values) if (values.hasOwnProperty(k)) prefs[k] = values[k];
    return fn();
  } finally {
    for (k in saved) if (saved.hasOwnProperty(k)) prefs[k] = saved[k];
  }
}

/* "+3" means the third page whatever page numbers the document shows. */
function __absolutePage(page) { return '+' + (page.documentOffset + 1); }

function __exportPage(doc, page, file, format, ppi, quality) {
  __ensureParentFolder(file);
  if (format === 'png') {
    __withPrefs(app.pngExportPreferences, {
      pngExportRange: PNGExportRangeEnum.EXPORT_RANGE, pageString: __absolutePage(page), exportResolution: ppi,
      exportingSpread: false, transparentBackground: false, pngQuality: PNGQualityEnum.MAXIMUM, pngColorSpace: PNGColorSpaceEnum.RGB
    }, function () { doc.exportFile(ExportFormat.PNG_FORMAT, file, false); });
  } else {
    __withPrefs(app.jpegExportPreferences, {
      jpegExportRange: ExportRangeOrAllPages.EXPORT_RANGE, pageString: __absolutePage(page), exportResolution: ppi,
      exportingSpread: false, jpegQuality: __jpegQuality(quality), jpegColorSpace: JpegColorSpaceEnum.RGB
    }, function () { doc.exportFile(ExportFormat.JPG, file, false); });
  }
  if (!new File(file.fsName).exists) __fail('InDesign did not write ' + file.fsName + '.');
}

function __jpegQuality(q) {
  if (q >= 90) return JPEGOptionsQuality.MAXIMUM;
  if (q >= 70) return JPEGOptionsQuality.HIGH;
  return q >= 40 ? JPEGOptionsQuality.MEDIUM : JPEGOptionsQuality.LOW;
}

/* Resolution that makes the page's longest side (or its width) come out at px pixels. */
function __ppiFor(points, px) {
  var ppi = px * 72 / points;
  if (ppi < 1 || ppi > __MAX_PPI) __fail('That size needs ' + Math.round(ppi) + ' ppi; InDesign allows 1 to ' + __MAX_PPI + '.');
  return ppi;
}

function id_preview(a) {
  var doc = __findDocument(a.document);
  var page = __page(doc, a.page);
  var b = page.bounds;
  var ppi = __ppiFor(Math.max(b[2] - b[0], b[3] - b[1]), a.max_size);
  var file = new File(a.path);
  __exportPage(doc, page, file, 'png', ppi, 100);
  return { path: file.fsName, document: doc.name, page: page.documentOffset + 1, pages: doc.pages.length, problems: __problems(doc) };
}

function id_export(a) {
  var doc = __findDocument(a.document);
  var page = __page(doc, a.page);
  var ext = String(a.path).replace(/^.*\./, '').toLowerCase();
  var format = ext === 'jpeg' ? 'jpg' : ext;
  if (format !== 'png' && format !== 'jpg') __fail('path must end in .png or .jpg. Use id_export_pdf for PDF files.');
  var b = page.bounds;
  var ppi = __has(a, 'width') ? __ppiFor(b[3] - b[1], a.width) : a.ppi;
  var file = new File(a.path);
  __exportPage(doc, page, file, format, ppi, a.quality);
  return { path: file.fsName, page: page.documentOffset + 1, ppi: __round(ppi) };
}

function __pdfPreset(name) {
  var preset = app.pdfExportPresets.itemByName(name);
  if (!preset.isValid) __fail('Unknown PDF preset "' + name + '". Available: ' + __names(app.pdfExportPresets).join(', '));
  return preset;
}

function __pageRange(doc, pages) {
  if (!pages || !pages.length) return PageRange.ALL_PAGES;
  var out = [];
  for (var i = 0; i < pages.length; i++) out.push(__absolutePage(__page(doc, pages[i])));
  return out.join(',');
}

function id_export_pdf(a) {
  if (a.list_presets) return { presets: __names(app.pdfExportPresets) };
  var doc = __findDocument(a.document);
  if (!a.path) __fail('path is required (ending in .pdf).');
  var range = __pageRange(doc, a.pages);
  var file = new File(a.path);
  /* A throwaway copy of the preset carries the marks and bleed, so the user's presets never change. */
  var preset = __pdfPreset(a.preset).duplicate();
  try {
    preset.cropMarks = a.crop_marks;
    preset.viewPDF = false;
    preset.useDocumentBleedWithPDF = a.bleed;
    if (!a.bleed) { preset.bleedTop = 0; preset.bleedBottom = 0; preset.bleedInside = 0; preset.bleedOutside = 0; }
    __ensureParentFolder(file);
    __withPrefs(app.pdfExportPreferences, { pageRange: range, viewPDF: false }, function () {
      doc.exportFile(ExportFormat.PDF_TYPE, file, false, preset);
    });
  } finally {
    preset.remove();
  }
  if (!new File(file.fsName).exists) __fail('InDesign did not write ' + file.fsName + '.');
  return {
    path: file.fsName, preset: a.preset, pages: a.pages && a.pages.length ? a.pages : 'all',
    crop_marks: a.crop_marks, bleed: a.bleed ? __mm(doc.documentPreferences.documentBleedTopOffset) : 0, problems: __problems(doc)
  };
}

/* Raw escape hatch: evaluates code and returns the value of the last expression.
   Line numbers of errors refer to the caller's code, not to the composed script. */
function id_run_script(args) {
  try {
    return eval(args.code);
  } catch (e) {
    if (e && e.__userError) throw e;
    var where = (e && e.line) ? ' (line ' + e.line + ' of your code)' : '';
    __fail('Script error: ' + ((e && e.message) ? e.message : String(e)) + where);
  }
}
