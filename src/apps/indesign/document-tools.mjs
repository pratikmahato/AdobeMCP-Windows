/**
 * Document, page and font id_* tools.
 */
import {
  QUICK_TIMEOUT_SEC, documentName, filePath, fontName, mm, objectSchema, overwrite, pageNumber, paint, positive, pt, withNoClobber, withPaths,
} from './schemas.mjs';

const MAX_PAGE_MM = 5486;
const MAX_PAGES = 500;

export const statusTool = {
  name: 'id_status',
  description:
    'Report the InDesign version and every open document (name, path, saved state, pages, page size in mm, bleed). ' +
    'Call this first to check that InDesign is reachable.',
  inputSchema: objectSchema({}),
  annotations: { readOnlyHint: true },
  timeoutSec: QUICK_TIMEOUT_SEC,
};

const getDocumentInfo = {
  name: 'id_get_document_info',
  description:
    'Describe a document page by page: size, margins, columns and every item (id, name, type, x/y/w/h in mm from the page ' +
    'top-left, fill, stroke; text frames add text, font, size, style, overset and linked frames; image frames add the file). ' +
    'Also lists styles and problems: text that does not fit, missing images and missing fonts. Pass page for long documents.',
  inputSchema: objectSchema({ document: documentName, page: { ...pageNumber, description: 'Only this page (from 1). Default: all pages.' } }),
  annotations: { readOnlyHint: true },
  timeoutSec: 120,
};

const newDocument = {
  name: 'id_new_document',
  description:
    'Create a print document. Sizes in mm: A4 210x297 (default), A5 148x210, A3 297x420, Letter 215.9x279.4. Use ' +
    'facing_pages for books and magazines that open flat. Keep the 3 mm bleed for anything printed to the edge.',
  inputSchema: objectSchema({
    width: mm('Page width', { ...positive, maximum: MAX_PAGE_MM, default: 210 }),
    height: mm('Page height', { ...positive, maximum: MAX_PAGE_MM, default: 297 }),
    pages: { type: 'integer', minimum: 1, maximum: MAX_PAGES, default: 1 },
    facing_pages: { type: 'boolean', default: false },
    margin: mm('Margin on every side', { minimum: 0, default: 15 }),
    columns: { type: 'integer', minimum: 1, maximum: 20, default: 1, description: 'Column guides per page' },
    gutter: mm('Space between columns', { minimum: 0, default: 5 }),
    bleed: mm('Bleed on every side', { minimum: 0, maximum: 100, default: 3 }),
  }),
};

const open = {
  name: 'id_open',
  description:
    'Open an InDesign file (.indd, .idml, .indt) and make it active, or pass document to switch to one that is already ' +
    'open (all other tools work on the active document). Reports missing fonts and images.',
  inputSchema: objectSchema({
    path: filePath('File to open'),
    document: { type: 'string', minLength: 1, description: 'Name of an open document to make active (see id_status)' },
  }),
  handler: withPaths(['path']),
};

const close = {
  name: 'id_close',
  description: 'Close a document. Unsaved changes are discarded unless save is true (which needs a previously saved document).',
  inputSchema: objectSchema({
    document: documentName,
    save: { type: 'boolean', default: false, description: 'Save before closing' },
  }),
  annotations: { destructiveHint: true },
};

const save = {
  name: 'id_save',
  description:
    'Save the document as .indd. Without a path re-saves the existing file. Missing folders are created. An existing file ' +
    'is only replaced with overwrite: true. For PDF use id_export_pdf.',
  inputSchema: objectSchema({ path: filePath('Target .indd'), document: documentName, overwrite }),
  handler: withNoClobber(['path']),
};

const page = {
  name: 'id_page',
  description:
    'Add, delete, duplicate or move pages. add puts count new pages after page (default: at the end). duplicate copies a page ' +
    'with its items right after it. move puts page after the page given in after.',
  inputSchema: objectSchema(
    {
      action: { type: 'string', enum: ['add', 'delete', 'duplicate', 'move'] },
      page: { ...pageNumber, description: 'Page to act on, counted from 1' },
      count: { type: 'integer', minimum: 1, maximum: MAX_PAGES, default: 1, description: 'Pages to add' },
      after: { ...pageNumber, description: 'For move: the page it should follow' },
    },
    ['action'],
  ),
  annotations: { destructiveHint: true },
};

const pageNumbers = {
  name: 'id_page_numbers',
  description:
    'Put automatic page numbers at the foot of every page by adding them to the parent (master) pages. Running it again ' +
    'replaces the earlier ones. position "outside" follows the outer edge of facing pages.',
  inputSchema: objectSchema({
    position: { type: 'string', enum: ['center', 'left', 'right', 'outside'], default: 'center' },
    prefix: { type: 'string', maxLength: 200, default: '', description: 'Text before the number, e.g. "Page "' },
    bottom_offset: mm('Distance from the page bottom', { minimum: 0, default: 7 }),
    side_offset: mm('Distance from the page sides', { minimum: 0, default: 15 }),
    size: pt('Font size', { minimum: 1, maximum: 200, default: 9 }),
    font: fontName(),
    color: { ...paint('Colour'), default: '#000000' },
  }),
};

const listFonts = {
  name: 'id_list_fonts',
  description:
    'Search installed fonts by name. Returns PostScript names to pass as font to the other id_* tools. For Nepali text ' +
    'search "devanagari".',
  inputSchema: objectSchema({
    query: { type: 'string', description: 'Words that must all appear, e.g. "myriad bold" or "devanagari"' },
    limit: { type: 'integer', minimum: 1, maximum: 1000, default: 50 },
  }),
  annotations: { readOnlyHint: true },
  timeoutSec: QUICK_TIMEOUT_SEC,
};

const undo = {
  name: 'id_undo',
  description: 'Undo. Every id_* tool that changes a document is ONE undo step, so steps = tool calls to undo.',
  inputSchema: objectSchema({ steps: { type: 'integer', minimum: 1, maximum: 100, default: 1 } }),
  timeoutSec: QUICK_TIMEOUT_SEC,
};

export const documentTools = Object.freeze([getDocumentInfo, newDocument, open, close, save, page, pageNumbers, listFonts, undo]);
