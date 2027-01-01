/**
 * InDesign-specific JSON-schema fragments; app-neutral ones come from ../shared-schemas.mjs.
 * Positions and sizes are mm; type sizes, leading and strokes are points.
 */
import { px } from '../shared-schemas.mjs';

export { filePath, objectSchema, overwrite, withNoClobber, withPaths } from '../shared-schemas.mjs';

const PERCENT = '(?:100|[1-9]?[0-9])(?:\\.[0-9]+)?';
const HEX = '#?(?:[0-9A-Fa-f]{6}|[0-9A-Fa-f]{3})';
const CMYK = `cmyk\\(${PERCENT}(?:, ?${PERCENT}){3}\\)`;
export const PAINT_PATTERN = `^(?:${HEX}|${CMYK}|swatch:.+)$`;
export const PAINT_OR_NONE_PATTERN = `^(?:none|${HEX}|${CMYK}|swatch:.+)$`;

const PAINT_HELP = '"#RRGGBB", "cmyk(c,m,y,k)" in % (best for print) or "swatch:<name>"';

export const QUICK_TIMEOUT_SEC = 60;

export const mm = (description, extra = {}) => ({ ...px('', extra), description: `${description} (mm)` });
export const pt = (description, extra = {}) => ({ ...px('', extra), description: `${description} (pt)` });
export const positive = { exclusiveMinimum: 0 };

export const paint = (description) => ({ type: 'string', pattern: PAINT_PATTERN, description: `${description}: ${PAINT_HELP}` });
export const paintOrNone = (description) => ({
  type: 'string', pattern: PAINT_OR_NONE_PATTERN, description: `${description}: ${PAINT_HELP}, or "none"`,
});

export const pageNumber = {
  type: 'integer', minimum: 1, description: 'Page, counted from 1 whatever number is printed on it. Default: the page shown in the window.',
};

export const documentName = {
  type: 'string', minLength: 1, description: 'Name of an open document (see id_status). Default: the active document.',
};

export const itemRef = {
  type: ['string', 'integer'], description: 'Item id (from id_get_document_info or a create tool) or its unique name',
};

export const itemName = { type: 'string', minLength: 1, maxLength: 255, description: 'Item name' };

export const fontName = (description = 'Font') => ({
  type: 'string', minLength: 1, description: `${description}: PostScript name from id_list_fonts, e.g. "MyriadPro-Bold"`,
});

export const textWrap = {
  type: 'number', minimum: -1, maximum: 500, description: 'Push text away from this item by this distance (mm); -1 turns wrapping off',
};

export const opacity = { type: 'number', minimum: 0, maximum: 100, description: 'Opacity %' };
