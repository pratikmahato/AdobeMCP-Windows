/**
 * Text, style and table id_* tools.
 */
import {
  fontName, itemName, itemRef, mm, objectSchema, pageNumber, paint, paintOrNone, positive, pt,
} from './schemas.mjs';

const MAX_TYPE_PT = 1296;

const typeStyle = {
  font: fontName(),
  size: pt('Font size', { minimum: 0.1, maximum: MAX_TYPE_PT }),
  leading: pt('Line spacing; default auto', { minimum: 0, maximum: 5000 }),
  color: paint('Text colour'),
  tracking: { type: 'number', minimum: -1000, maximum: 10000, description: 'Letter spacing in 1/1000 em' },
  all_caps: { type: 'boolean', description: 'Display in capitals' },
};

const paragraphFormat = {
  align: { type: 'string', enum: ['left', 'center', 'right', 'justify'] },
  space_before: mm('Space above each paragraph', { minimum: 0 }),
  space_after: mm('Space below each paragraph', { minimum: 0 }),
  first_line_indent: mm('Indent of the first line'),
  hyphenate: { type: 'boolean' },
};

const styleNames = {
  paragraph_style: { type: 'string', minLength: 1, description: 'Paragraph style from id_style' },
  character_style: { type: 'string', minLength: 1, description: 'Character style from id_style' },
};

const runs = {
  type: 'array',
  maxItems: 500,
  description: 'Style parts of the text: each run is found by match (first occurrence) or by start and length',
  items: objectSchema({
    match: { type: 'string', minLength: 1, description: 'Text to style' },
    start: { type: 'integer', minimum: 0, description: 'First character, from 0' },
    length: { type: 'integer', minimum: 1 },
    ...styleNames, ...typeStyle, ...paragraphFormat,
  }),
};

const frameOptions = {
  columns: { type: 'integer', minimum: 1, maximum: 40, description: 'Text columns inside the frame' },
  gutter: mm('Space between columns', { minimum: 0 }),
  balance_columns: { type: 'boolean', description: 'Make the columns equally long instead of filling the first one first' },
  inset: mm('Space between the frame edge and the text', { minimum: 0 }),
  vertical_align: { type: 'string', enum: ['top', 'center', 'bottom'] },
};

const addText = {
  name: 'id_add_text',
  description:
    'Add a text frame (Unicode, including Nepali/Devanagari: pick a Devanagari font via id_list_fonts). \\n starts a new ' +
    'paragraph. Without h the frame grows to fit the text. With h, overset: true in the result means the text does not fit; ' +
    'flow: true instead adds pages with linked frames in the same place until it all fits. Style with paragraph_style ' +
    'and/or direct settings; use runs for headings inside the text.',
  inputSchema: objectSchema(
    {
      text: { type: 'string', maxLength: 500000, description: 'Text; "" makes an empty frame (give h)' },
      page: pageNumber,
      x: mm('Left edge'),
      y: mm('Top edge'),
      w: mm('Width', positive),
      h: mm('Height; omit to fit the text', positive),
      flow: { type: 'boolean', default: false, description: 'Continue on new pages until the text fits (needs h)' },
      ...styleNames, ...typeStyle, ...paragraphFormat, ...frameOptions,
      fill: paintOrNone('Frame background'),
      runs,
      name: itemName,
    },
    ['text', 'x', 'y', 'w'],
  ),
  timeoutSec: 300,
};

const setText = {
  name: 'id_set_text',
  description:
    'Edit the text of a frame: replace it with text or add to the end with append, and/or change its style. Linked frames ' +
    'hold one text, so the change applies to all of it; use runs to style only parts.',
  inputSchema: objectSchema(
    {
      item: itemRef,
      text: { type: 'string', maxLength: 500000, description: 'New text' },
      append: { type: 'string', minLength: 1, maxLength: 500000, description: 'Text to add at the end' },
      ...styleNames, ...typeStyle, ...paragraphFormat, ...frameOptions,
      runs,
    },
    ['item'],
  ),
};

const linkFrames = {
  name: 'id_link_frames',
  description:
    'Link text frames so the text runs from the first into the next ones, across columns or pages. Only the first frame may ' +
    'have text; make the others with id_add_text, text: "" and h.',
  inputSchema: objectSchema(
    { items: { type: 'array', items: itemRef, minItems: 2, maxItems: 200, description: 'Text frames in reading order' } },
    ['items'],
  ),
};

const style = {
  name: 'id_style',
  description:
    'Create or change a paragraph or character style (set), or list them. Use styles for headings, body text and captions: ' +
    'changing a style later updates every text that uses it. Align, spacing, indent and hyphenate apply to paragraph styles.',
  inputSchema: objectSchema({
    action: { type: 'string', enum: ['set', 'list'], default: 'set' },
    kind: { type: 'string', enum: ['paragraph', 'character'], default: 'paragraph' },
    name: { type: 'string', minLength: 1, maxLength: 255 },
    based_on: { type: 'string', minLength: 1, description: 'Style to inherit from' },
    ...typeStyle, ...paragraphFormat,
  }),
};

const addTable = {
  name: 'id_add_table',
  description:
    'Add a table in its own frame, which grows to fit. rows is a list of rows of cell texts, all the same length; the first ' +
    'header_rows are styled as headers and repeat if the table continues.',
  inputSchema: objectSchema(
    {
      rows: {
        type: 'array', minItems: 2, maxItems: 300,
        items: { type: 'array', items: { type: 'string', maxLength: 5000 }, minItems: 1, maxItems: 30 },
      },
      page: pageNumber,
      x: mm('Left edge'),
      y: mm('Top edge'),
      w: mm('Table width', positive),
      column_widths: { type: 'array', items: { type: 'number', exclusiveMinimum: 0 }, maxItems: 30, description: 'Relative widths, e.g. [3, 1, 1]' },
      column_align: { type: 'array', items: { type: 'string', enum: ['left', 'center', 'right'] }, maxItems: 30, description: 'Alignment of each column; default left' },
      header_rows: { type: 'integer', minimum: 0, maximum: 10, default: 1 },
      font: fontName(),
      header_font: fontName('Header font'),
      size: pt('Font size', { minimum: 1, maximum: 200, default: 9 }),
      color: { ...paint('Text colour'), default: '#000000' },
      header_color: { ...paint('Header text colour'), default: '#000000' },
      header_fill: paintOrNone('Header background'),
      lines: { type: 'string', enum: ['rows', 'grid', 'none'], default: 'rows', description: 'Thin lines between rows, a full black grid, or none' },
      cell_inset: mm('Space inside each cell', { minimum: 0, maximum: 50, default: 1.5 }),
      name: itemName,
    },
    ['rows', 'x', 'y', 'w'],
  ),
  timeoutSec: 300,
};

export const textTools = Object.freeze([addText, setText, linkFrames, style, addTable]);
