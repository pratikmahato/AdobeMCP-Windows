# Changelog

## Unreleased

Adobe InDesign support: 22 `id_*` tools for newsletters, brochures and other multi-page print work.

- Documents: `id_status`, `id_get_document_info`, `id_new_document`, `id_open`, `id_close`, `id_save`, `id_page`,
  `id_page_numbers`, `id_list_fonts`, `id_undo`.
- Content: `id_add_text` (can flow onto new pages), `id_set_text`, `id_link_frames`, `id_style`, `id_add_table`,
  `id_add_shape`, `id_place_image`, `id_set_item`.
- Output: `id_preview`, `id_export` (PNG/JPG), `id_export_pdf` (presets, bleed, crop marks), `id_run_script`.
- Positions are mm from the page's top-left. Every `id_*` call that changes a document is one undo step, and a call that
  fails halfway is undone. New `ID_APP` variable and `npm run test:live:id`.
- `id_add_text` and `id_set_text` can balance columns; `id_add_table` can align each column and draws thin row lines.
- `npm run demo:id` builds a four-page newsletter in English and Nepali.
- The live suite passes in InDesign 21.4 on Windows 11. Not yet tried on macOS.

Windows support for the existing Illustrator and Photoshop tools.

- The live suites pass in Illustrator 30.1 and Photoshop 28.0 (2027) on Windows 11.
- On Windows the bridge runs scripts through COM, started by `src/windows/run-jsx.ps1` in Windows PowerShell 5.1.
- File arguments accept Windows drive, network and `~\` paths when the server runs on Windows.
- Windows error messages for a missing, busy or closed app, and for apps running as administrator.
- The message for a failed start (`0x80080005`) also says to look for an open dialog in the app, and a general
  Photoshop error (`0x80042260`) says that Photoshop may still be busy with an earlier command.
- `AI_APP` / `PS_APP` take COM names on Windows. New `ADOBE_MCP_POWERSHELL` variable.
- An Illustrator document that was never saved no longer reports a made-up path on Windows, so saving it without a
  path gives a clear error instead of aiming at the Windows system folder.
- `ai_add_text` and `ps_add_text` check the font first, so a missing font no longer leaves stray text behind.
- `ai_export_pdf` reports the open document's name and whether Illustrator switched it to the PDF.
- Saved and exported PDFs no longer open in the PDF viewer, which locked the file on Windows.
- Live tests use fonts that Windows has, close documents by name, and read image sizes in Node instead of using `sips`.

## 1.2.0 (2026-11-15)

Adobe Photoshop support: 23 `ps_*` tools in the same server, next to the Illustrator ones.

- Documents: `ps_status`, `ps_get_document_info`, `ps_new_document`, `ps_open`, `ps_close`, `ps_save` (psd/tif/pdf),
  `ps_canvas` (resize image/canvas, crop, rotate, trim, flatten), `ps_list_fonts`, `ps_undo`.
- Layers: `ps_add_text`, `ps_set_text` (Nepali included, shrink-to-fit), `ps_add_shape` (vector shapes),
  `ps_place_image` (smart objects; fill mode crops with a vector mask), `ps_set_layer`, `ps_group`, `ps_align`.
- Looks: `ps_layer_style`, `ps_adjust` (adjustment layers, optionally clipped), `ps_filter` (smart filters),
  `ps_cutout` (Remove Background).
- Output: `ps_preview` (image Claude can see), `ps_export` (PNG/JPG via a throwaway copy), `ps_run_script`.
- Every `ps_*` call that changes a document is one history step.
- Shared schema helpers moved to `src/apps/shared-schemas.mjs`. New `PS_APP` variable and `npm run test:live:ps`.

Vector QR codes in Illustrator.

- `ai_qr_code`: QR Model 2 encoder written in ES3 (versions 1-40, ECC L/M/Q/H, numeric/alphanumeric/UTF-8 byte
  modes, automatic mask). Output is one compound path of traced module outlines (holes wound backwards), grouped
  with a quiet-zone background; `style: "dots"` keeps square finder eyes. Fill takes hex, swatch or gradient.
- Standalone script `plugins/illustrator/QR Code.jsx` (File › Scripts) with a dialog for text/URL, Wi-Fi, email and
  phone, built from the same sources by `npm run build:qr-plugin`.
- QR Code panel for Illustrator (CEP, Window › Extensions › QR Code) with a live preview and placement at the
  artboard or selection centre; `npm run install:qr-panel` installs it for the current user, signed with a
  throwaway self-signed certificate when `ZXPSIGNCMD` points at Adobe's ZXPSignCmd.
- JSX lint now rejects unparenthesised chained ternaries: ExtendScript parses `a ? b : c ? d : e` differently from
  JavaScript, which silently corrupted QR codes up to version 9 until it was caught live.

## 1.1.0 (2026-11-13)

Nine new tools and richer paint, so most of Illustrator's everyday features have a typed tool.

- `ai_group`: group, ungroup, clipping masks.
- `ai_pathfinder`: unite, minus front, minus back, intersect, exclude, divide.
- `ai_layer`: list, add, rename, show/hide, lock, reorder, delete (with `delete_items` for non-empty layers).
- `ai_swatch`, `ai_symbol`, `ai_graphic_style`: document swatches, symbols and graphic styles (styles merge by default
  so a style like "Drop Shadow" does not erase the item's own fill).
- `ai_distort`: warp (15 styles), twirl, roughen, pucker/bloat, solid extrusion.
- `ai_trace_image`: Image Trace to editable vectors.
- `ai_export_pdf`: print PDFs with presets, bleed, crop marks and CMYK (PDF/X-1a).
- Paths take Bézier handles; strokes take dash, cap and join; fills take `"swatch:<name>"`; `ai_set_item` takes
  `blend_mode`.
- Not possible through scripting, and documented as such: opacity masks, Illustrator's own 3D effect.

## 1.0.0 (2026-11-13)

Production hardening, plus the tools that real poster work showed were missing.

### Reliability
- Client cancellation (`notifications/cancelled`): queued calls are skipped and no reply is sent.
- Per-tool timeouts: quick read-only tools give up after 30–60 s instead of the global limit.
- Oversized JSON-RPC messages (over 16 MB) are rejected with a clear error.
- A broken stdout pipe is logged instead of crashing the server.
- Clean shutdown on SIGINT/SIGTERM. Unhandled rejections are logged; uncaught exceptions are logged before exit.
- Temp scripts are written with mode 0600. Leftovers older than a day are swept at start-up.
- Every call is logged to stderr with its duration and outcome.
- `ai_status` no longer mislabels artboards of inactive documents.
- `ai_get_document_info` tolerates text frames whose attributes cannot be read.

### Safety
- `ai_save` and `ai_export` refuse to overwrite an existing file unless `overwrite: true`.
- `ADOBE_MCP_ALLOW_RUN_SCRIPT=0` hides `ai_run_script`.

### New capabilities
- Gradient fills and strokes (linear or radial, angle, 2–12 stops) on shapes, paths and whole groups.
- `ai_set_item`:
  - `outline` converts text to a single shape, so a gradient can span a word;
  - `glow`, `shadow` and `blur` add soft effects, rendered at 300 ppi.
- `ai_add_shape` with `shape: "path"` draws open or closed paths through `vertices`.
- `runs` on `ai_add_text` / `ai_set_text` styles parts of a text (colour, font, size, tracking).
- `ai_copy_items` copies items from another open document while keeping their layout.
- `ai_open` with `document` switches to a document that is already open.

## 0.1.0

Phases 0–4: stdio MCP server, AppleScript bridge, 18 Illustrator tools, offline and live test suites, demo.
