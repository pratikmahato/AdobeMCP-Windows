/*
 * indesign-items.jsx: shapes, images and changes to existing items.
 */

function __roundCorners(item, radius) {
  var corners = ['topLeft', 'topRight', 'bottomLeft', 'bottomRight'];
  for (var i = 0; i < corners.length; i++) {
    item[corners[i] + 'CornerOption'] = radius > 0 ? CornerOptions.ROUNDED_CORNER : CornerOptions.NONE;
    if (radius > 0) item[corners[i] + 'CornerRadius'] = __pt(radius);
  }
}

function __wrap(item, a) {
  if (!__has(a, 'text_wrap')) return;
  var p = item.textWrapPreferences;
  if (a.text_wrap < 0) { p.textWrapMode = TextWrapModes.NONE; return; }
  var d = __pt(a.text_wrap);
  p.textWrapMode = TextWrapModes.BOUNDING_BOX_TEXT_WRAP;
  p.textWrapOffset = [d, d, d, d];
}

function __addLine(page, a) {
  if (!__has(a, 'x2') || !__has(a, 'y2')) __fail('line needs x2 and y2.');
  var p = page.bounds;
  var line = page.graphicLines.add();
  line.paths[0].entirePath = [[p[1] + __pt(a.x), p[0] + __pt(a.y)], [p[1] + __pt(a.x2), p[0] + __pt(a.y2)]];
  return line;
}

function id_add_shape(a) {
  var doc = __requireDoc();
  var page = __page(doc, a.page);
  if (a.shape !== 'line' && (!__has(a, 'w') || !__has(a, 'h'))) __fail(a.shape + ' needs w and h.');
  return __step('Add shape', function () {
    var item;
    if (a.shape === 'line') {
      item = __addLine(page, a);
      __paintItem(doc, item, { stroke: __pick(a, 'stroke', '#000000'), stroke_width: __pick(a, 'stroke_width', 1), opacity: a.opacity });
    } else {
      var list = a.shape === 'ellipse' ? page.ovals : page.rectangles;
      item = list.add({ geometricBounds: __bounds(page, a.x, a.y, a.w, a.h) });
      if (a.shape === 'rectangle') __roundCorners(item, __pick(a, 'radius', 0));
      __paintItem(doc, item, { fill: __pick(a, 'fill', 'none'), stroke: __pick(a, 'stroke', 'none'), stroke_width: a.stroke_width, opacity: a.opacity });
    }
    if (a.name) item.name = a.name;
    __wrap(item, a);
    if (a.behind) item.sendToBack();
    return __itemInfo(item);
  });
}

function __fit(item, mode) {
  if (mode === 'none') return;
  if (mode === 'stretch') { item.fit(FitOptions.CONTENT_TO_FRAME); return; }
  item.fit(mode === 'fill' ? FitOptions.FILL_PROPORTIONALLY : FitOptions.PROPORTIONALLY);
  item.fit(FitOptions.CENTER_CONTENT);
}

function id_place_image(a) {
  var doc = __requireDoc();
  var page = __page(doc, a.page);
  var file = new File(a.path);
  if (!file.exists) __fail('Image not found: ' + a.path);
  return __step('Place image', function () {
    var item = page.rectangles.add({ geometricBounds: __bounds(page, a.x, a.y, a.w, a.h) });
    __paintItem(doc, item, { fill: 'none', stroke: 'none' });
    if (__has(a, 'radius')) __roundCorners(item, a.radius);
    item.place(file);
    __fit(item, a.mode);
    if (a.name) item.name = a.name;
    __wrap(item, a);
    if (a.behind) item.sendToBack();
    return __itemInfo(item);
  });
}

/* Moves and resizes in the coordinates of the item's page. */
function __setBox(item, page, a) {
  var now = __box(item, page);
  if (__has(a, 'w') || __has(a, 'h')) {
    if (item.rotationAngle) __fail('Set rotation to 0 before resizing this item.');
    item.geometricBounds = __bounds(page, now.x, now.y, __pick(a, 'w', now.w), __pick(a, 'h', now.h));
    if (item.constructor.name === 'TextFrame') __shapeIndic(item.parentStory);
    now = __box(item, page);
  }
  if (__has(a, 'x') || __has(a, 'y')) {
    item.move(undefined, [__pt(__pick(a, 'x', now.x) - now.x), __pt(__pick(a, 'y', now.y) - now.y)]);
  }
}

function id_set_item(a) {
  var doc = __requireDoc();
  var item = __item(doc, a.item);
  var target = __has(a, 'page') ? __page(doc, a.page) : null;
  if (a.locked !== false) __requireUnlocked(item);
  return __step('Edit item', function () {
    if (a.locked === false) item.locked = false;
    if (a['delete']) {
      var id = item.id;
      item.remove();
      return { deleted: id };
    }
    if (a.duplicate) item = item.duplicate();
    if (target) item.move(target);
    var page = target || __parentPage(item);
    if (!page) __fail('This item is not on a page; give page to put it on one.');
    __setBox(item, page, a);
    if (__has(a, 'rotation')) item.rotationAngle = -a.rotation;
    __paintItem(doc, item, a);
    if (__has(a, 'radius')) __roundCorners(item, a.radius);
    __wrap(item, a);
    if (__has(a, 'fit')) __fit(item, a.fit);
    if (__has(a, 'name')) item.name = a.name;
    if (a.arrange === 'front') item.bringToFront();
    if (a.arrange === 'back') item.sendToBack();
    if (a.arrange === 'forward') item.bringForward();
    if (a.arrange === 'backward') item.sendBackward();
    var info = __itemInfo(item);
    if (a.locked === true) { item.locked = true; info.locked = true; }
    return info;
  });
}
