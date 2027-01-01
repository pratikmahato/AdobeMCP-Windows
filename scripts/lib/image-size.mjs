/** Reads the pixel size of a PNG or JPEG without any external tool. */
import { readFileSync } from 'node:fs';

const PNG_SIGNATURE = '89504e470d0a1a0a';

/** Start-of-frame markers carry the size; C4, C8 and CC in the same range do not. */
const isFrameMarker = (m) => m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc;

export function imageSize(path) {
  const b = readFileSync(path);
  if (b.subarray(0, 8).toString('hex') === PNG_SIGNATURE) return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) };
  if (b.readUInt16BE(0) !== 0xffd8) throw new Error(`Not a PNG or JPEG: ${path}`);
  for (let i = 2; i + 9 <= b.length; ) {
    if (b[i] !== 0xff) break;
    const marker = b[i + 1];
    if (marker === 0xff) i += 1; // fill byte
    else if (isFrameMarker(marker)) return { width: b.readUInt16BE(i + 7), height: b.readUInt16BE(i + 5) };
    else i += 2 + b.readUInt16BE(i + 2);
  }
  throw new Error(`No image size found in ${path}`);
}
