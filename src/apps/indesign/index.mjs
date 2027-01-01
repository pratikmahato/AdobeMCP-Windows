/**
 * InDesign app definition: target, JSX files and the id_* tool table.
 * Each tool runs the JSX function of the same name (jsx/indesign*.jsx)
 * unless the tool has its own handler.
 */
import { documentTools, statusTool } from './document-tools.mjs';
import { exportTools } from './export-tools.mjs';
import { itemTools } from './item-tools.mjs';
import { objectSchema } from './schemas.mjs';
import { textTools } from './text-tools.mjs';

export const INDESIGN_BUNDLE_ID = 'com.adobe.InDesign';
export const INDESIGN_PROG_ID = 'InDesign.Application';

export const INDESIGN_JSX_FILES = Object.freeze([
  'indesign.jsx',
  'indesign-document.jsx',
  'indesign-text.jsx',
  'indesign-items.jsx',
  'indesign-export.jsx',
]);

export const INDESIGN_INSTRUCTIONS = [
  'Adobe InDesign tools (id_*), for newsletters, brochures, magazines and other multi-page print work.',
  'Units: mm for positions and sizes, pt for type and strokes. x/y from the TOP-LEFT of the page, y grows DOWNWARD.',
  'Pages are counted from 1. Items are referenced by the id a tool returned (or id_get_document_info lists) or a unique name.',
  'Every id_* call that changes a document is one undo step (id_undo steps = calls).',
  'Workflow: id_status -> id_new_document/id_open -> id_style for headings and body -> id_add_text / id_place_image /',
  'id_add_table / id_add_shape -> id_preview each page and fix it -> id_save (indd) and id_export_pdf.',
  'For Nepali text pick a Devanagari font via id_list_fonts "devanagari".',
].join(' ');

const runScriptTool = {
  name: 'id_run_script',
  description:
    'Escape hatch: run raw ExtendScript (ES3, no JSON object) inside InDesign and return the value of the last expression. ' +
    'Return plain objects/arrays/strings/numbers; DOM objects come back as strings. Measurements are POINTS and dialogs are ' +
    'suppressed. Changes made here are NOT grouped into one undo step. Prefer the dedicated id_* tools when one fits.',
  inputSchema: objectSchema(
    { code: { type: 'string', minLength: 1, description: 'ExtendScript source. Example: "app.activeDocument.pages.length"' } },
    ['code'],
  ),
  annotations: { destructiveHint: true },
};

export const INDESIGN_TOOLS = Object.freeze([
  statusTool,
  ...documentTools,
  ...textTools,
  ...itemTools,
  ...exportTools,
  runScriptTool,
]);

/** id_run_script is on unless ADOBE_MCP_ALLOW_RUN_SCRIPT is "0" or "false". */
function runScriptAllowed(env) {
  return !/^(0|false)$/i.test(env.ADOBE_MCP_ALLOW_RUN_SCRIPT ?? '');
}

/** @param {Record<string,string|undefined>} env */
export function indesignApp(env = {}, platform = process.platform) {
  return Object.freeze({
    id: 'indesign',
    label: 'Adobe InDesign',
    scriptCommand: 'do_script',
    target: env.ID_APP || (platform === 'win32' ? INDESIGN_PROG_ID : INDESIGN_BUNDLE_ID),
    jsxFiles: INDESIGN_JSX_FILES,
    instructions: INDESIGN_INSTRUCTIONS,
    tools: runScriptAllowed(env) ? INDESIGN_TOOLS : INDESIGN_TOOLS.filter((t) => t !== runScriptTool),
  });
}
