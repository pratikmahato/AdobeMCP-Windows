/**
 * Preview and export id_* tools. id_preview returns the rendered page as MCP image content.
 */
import { PREVIEW_DEFAULT_SIZE, previewHandler } from '../shared-schemas.mjs';
import { documentName, filePath, objectSchema, overwrite, pageNumber, withNoClobber } from './schemas.mjs';

const preview = {
  name: 'id_preview',
  description:
    'Render one page to a PNG and return it as an image so you can SEE the layout. Also lists problems such as text that ' +
    'does not fit. Use after changes to each page, then fix what looks wrong.',
  inputSchema: objectSchema({
    document: documentName,
    page: pageNumber,
    max_size: { type: 'integer', minimum: 64, maximum: 2048, default: PREVIEW_DEFAULT_SIZE, description: 'Longest side in pixels' },
  }),
  annotations: { readOnlyHint: true },
  handler: previewHandler,
  timeoutSec: 120,
};

const exportPage = {
  name: 'id_export',
  description:
    'Export one page as a PNG or JPG (format from the extension), at ppi or at a pixel width. For print or several pages ' +
    'use id_export_pdf. An existing file is only replaced with overwrite: true.',
  inputSchema: objectSchema(
    {
      path: filePath('Output .png or .jpg'),
      document: documentName,
      page: pageNumber,
      width: { type: 'integer', minimum: 1, maximum: 30000, description: 'Output width (px); overrides ppi' },
      ppi: { type: 'number', minimum: 1, maximum: 2400, default: 150 },
      quality: { type: 'integer', minimum: 1, maximum: 100, default: 85, description: 'JPG quality' },
      overwrite,
    },
    ['path'],
  ),
  handler: withNoClobber(['path']),
  timeoutSec: 300,
};

const exportPdf = {
  name: 'id_export_pdf',
  description:
    'Export a PDF of all or chosen pages with an Adobe PDF preset: "[High Quality Print]" (default), "[PDF/X-1a:2001]" for ' +
    'CMYK-only printers, "[PDF/X-4:2008]" for modern printers, "[Smallest File Size]" for email. For a print shop set bleed ' +
    'and crop_marks. The result lists problems to fix before printing. list_presets: true lists the presets. An existing ' +
    'file is only replaced with overwrite: true.',
  inputSchema: objectSchema({
    path: filePath('Output .pdf'),
    document: documentName,
    pages: { type: 'array', items: { type: 'integer', minimum: 1 }, minItems: 1, maxItems: 1000, description: 'Pages, counted from 1' },
    preset: { type: 'string', minLength: 1, default: '[High Quality Print]' },
    bleed: { type: 'boolean', default: false, description: "Include the document's bleed" },
    crop_marks: { type: 'boolean', default: false },
    list_presets: { type: 'boolean', default: false },
    overwrite,
  }),
  handler: withNoClobber(['path']),
};

export const exportTools = Object.freeze([preview, exportPage, exportPdf]);
