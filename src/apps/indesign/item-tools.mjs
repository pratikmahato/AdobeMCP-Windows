/**
 * Shape, image and item-editing id_* tools.
 */
import {
  filePath, itemName, itemRef, mm, objectSchema, opacity, pageNumber, paintOrNone, positive, pt, textWrap, withPaths,
} from './schemas.mjs';

const FIT_MODES = ['fill', 'fit', 'stretch', 'none'];
const behind = { type: 'boolean', default: false, description: 'Put it behind everything else on the page' };
const strokeWidth = pt('Stroke width', { minimum: 0, maximum: 800 });
const radius = mm('Rounded corner radius', { minimum: 0 });

const addShape = {
  name: 'id_add_shape',
  description:
    'Add a rectangle, ellipse or line: colour blocks, rules and frames. For printing to the edge, extend shapes 3 mm past the ' +
    'page (x: -3, w: page width + 6).',
  inputSchema: objectSchema(
    {
      shape: { type: 'string', enum: ['rectangle', 'ellipse', 'line'] },
      page: pageNumber,
      x: mm('Left edge, or line start'),
      y: mm('Top edge, or line start'),
      w: mm('Width', positive),
      h: mm('Height', positive),
      x2: mm('Line end x'),
      y2: mm('Line end y'),
      radius,
      fill: paintOrNone('Fill'),
      stroke: paintOrNone('Stroke'),
      stroke_width: strokeWidth,
      opacity,
      text_wrap: textWrap,
      behind,
      name: itemName,
    },
    ['shape', 'x', 'y'],
  ),
};

const placeImage = {
  name: 'id_place_image',
  description:
    'Place an image or PDF page (jpg, png, tif, psd, ai, pdf) in a frame, linked to the file. mode fill crops to cover the ' +
    'frame, fit shows all of it. text_wrap makes surrounding text flow around it.',
  inputSchema: objectSchema(
    {
      path: filePath('Image file'),
      page: pageNumber,
      x: mm('Left edge'),
      y: mm('Top edge'),
      w: mm('Width', positive),
      h: mm('Height', positive),
      mode: { type: 'string', enum: FIT_MODES, default: 'fill' },
      radius,
      text_wrap: textWrap,
      behind,
      name: itemName,
    },
    ['path', 'x', 'y', 'w', 'h'],
  ),
  handler: withPaths(['path']),
};

const setItem = {
  name: 'id_set_item',
  description:
    'Change an item: position, size, page, rotation (degrees clockwise), fill, stroke, opacity, corner radius, text wrap, ' +
    'stacking, name, lock; refit an image with fit; duplicate it (changes apply to the copy) or delete it. Resizing a text ' +
    'frame reflows its text.',
  inputSchema: objectSchema(
    {
      item: itemRef,
      page: { ...pageNumber, description: 'Move it to this page (from 1)' },
      x: mm('Left edge'),
      y: mm('Top edge'),
      w: mm('Width', positive),
      h: mm('Height', positive),
      rotation: { type: 'number', minimum: -360, maximum: 360 },
      fill: paintOrNone('Fill'),
      stroke: paintOrNone('Stroke'),
      stroke_width: strokeWidth,
      opacity,
      radius,
      text_wrap: textWrap,
      fit: { type: 'string', enum: FIT_MODES, description: 'Refit the image to its frame' },
      arrange: { type: 'string', enum: ['front', 'forward', 'backward', 'back'] },
      name: itemName,
      locked: { type: 'boolean' },
      duplicate: { type: 'boolean', default: false },
      delete: { type: 'boolean', default: false },
    },
    ['item'],
  ),
  annotations: { destructiveHint: true },
};

export const itemTools = Object.freeze([addShape, placeImage, setItem]);
