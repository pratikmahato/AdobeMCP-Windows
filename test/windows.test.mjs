import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { illustratorApp } from '../src/apps/illustrator/index.mjs';
import { photoshopApp } from '../src/apps/photoshop/index.mjs';
import { pathPatternFor } from '../src/apps/shared-schemas.mjs';
import { LOADER, createBridge } from '../src/bridge.mjs';
import { BridgeError, ErrorCodes } from '../src/errors.mjs';
import { RUNNER_PS1, buildPowershellArgs, classifyComError, defaultPowershell } from '../src/windows/transport.mjs';
import { imageSize } from '../scripts/lib/image-size.mjs';
import { FAKE_POWERSHELL, JSX_DIR, SAMPLE_STATE } from './helpers.mjs';

const work = mkdtempSync(join(tmpdir(), 'adobe-mcp-win-'));
after(() => rmSync(work, { recursive: true, force: true }));

const app = illustratorApp({}, 'win32');
const ctx = { appLabel: 'Adobe Illustrator', target: 'Illustrator.Application', timeoutSec: 60 };
const bridge = (opts = {}) =>
  createBridge({ jsxDir: JSX_DIR, powershell: FAKE_POWERSHELL, platform: 'win32', tmpDir: join(work, 'tmp'), ...opts });

async function withEnv(vars, fn) {
  Object.assign(process.env, vars);
  try {
    return await fn();
  } finally {
    for (const k of Object.keys(vars)) delete process.env[k];
  }
}

test('apps target COM names on Windows and bundle ids on macOS', () => {
  assert.equal(app.target, 'Illustrator.Application');
  assert.equal(photoshopApp({}, 'win32').target, 'Photoshop.Application');
  assert.equal(illustratorApp({}, 'darwin').target, 'com.adobe.illustrator');
  assert.equal(illustratorApp({ AI_APP: 'Illustrator.Application.30' }, 'win32').target, 'Illustrator.Application.30');
});

test('powershell args keep every value separate and reject bad targets', () => {
  const file = 'C:\\Users\\राम $(calc)\\a "b".jsx';
  const args = buildPowershellArgs('Illustrator.Application.30', LOADER, file);
  assert.equal(args[args.indexOf('-File') + 1], RUNNER_PS1);
  assert.equal(args.at(-1), file);
  assert.equal(args.filter((a) => a.includes('calc')).length, 1);
  assert.ok(!args.includes('-Command'));
  for (const bad of ['x; calc', 'Illustrator', '', undefined]) assert.throws(() => buildPowershellArgs(bad, LOADER, file), BridgeError);
});

test('defaultPowershell uses the system folder, not PATH', () => {
  assert.match(defaultPowershell({ SystemRoot: 'D:\\Win' }), /^D:\\Win.*System32.*powershell\.exe$/);
});

test('run-jsx.ps1 is plain ASCII, which Windows PowerShell 5.1 reads the same in every locale', () => {
  assert.ok(readFileSync(RUNNER_PS1).every((byte) => byte < 0x80));
});

test('classifyComError explains the common COM failures', () => {
  const cases = [
    ['connect 0x80040154 Class not registered', ErrorCodes.APP_NOT_FOUND, /Could not find Adobe Illustrator/],
    ['connect 0x800401F3 Invalid class string', ErrorCodes.APP_NOT_FOUND, /installed/],
    ['connect 0x80080005 Server execution failed', ErrorCodes.PERMISSION_DENIED, /close any dialog.*Run as administrator/],
    ['connect 0x80070005 Access is denied.', ErrorCodes.PERMISSION_DENIED, /\(0x80070005\)\. Run Claude/],
    ['run 0x80010001 Call was rejected by callee.', ErrorCodes.APP_BUSY, /open dialog/],
    ['run 0x800706BA The RPC server is unavailable.', ErrorCodes.APP_QUIT, /quit or crashed/],
    ['run 0x80042260 General Photoshop error occurred.', ErrorCodes.COM_FAILED, /General Photoshop error.*earlier command/],
    ['run 0x80041389 Error 54: boom', ErrorCodes.COM_FAILED, /0x80041389.*boom/],
  ];
  for (const [text, code, re] of cases) {
    const err = classifyComError({ stderr: `ADOBE_MCP_COM_ERROR ${text}\n` }, ctx);
    assert.equal(err.code, code, text);
    assert.match(err.message, re);
  }
  assert.equal(classifyComError({ killed: true }, ctx).code, ErrorCodes.TIMEOUT);
  assert.equal(classifyComError({ code: 'ENOENT' }, ctx).code, ErrorCodes.CONFIG);
  assert.match(classifyComError({ stderr: 'parse error' }, ctx).message, /parse error/);
});

test('Windows bridge runs a tool and keeps Nepali text intact', async () => {
  await withEnv({ FAKE_AI_STATE: JSON.stringify(SAMPLE_STATE) }, async () => {
    assert.equal((await bridge().call(app, 'ai_status', {})).documents.length, 2);
  });
  const text = 'भर्ना खुला छ — C:\\नमस्ते';
  assert.equal(await bridge().call(app, 'ai_run_script', { code: JSON.stringify(text) }), text);
});

test('Windows bridge stops a call at its timeout', async () => {
  await withEnv({ FAKE_OSA_DELAY_MS: '5000' }, () =>
    assert.rejects(bridge({ timeoutSec: 0.3 }).call(app, 'ai_status', {}), (e) => e.code === ErrorCodes.TIMEOUT),
  );
});

test('path pattern accepts absolute paths for each platform only', () => {
  const win = new RegExp(pathPatternFor('win32'));
  for (const p of ['C:\\a.png', 'd:/a.png', '\\\\server\\share\\a.png', '~\\a.png', '~/a.png']) assert.match(p, win);
  for (const p of ['/tmp/a.png', 'a.png', 'C:a.png', '..\\a.png', '\\a.png']) assert.doesNotMatch(p, win);
  const mac = new RegExp(pathPatternFor('darwin'));
  for (const p of ['/tmp/a.png', '~/a.png']) assert.match(p, mac);
  assert.doesNotMatch('C:\\a.png', mac);
});

test('imageSize reads PNG and JPEG headers', () => {
  const png = join(work, 'a.png');
  const jpg = join(work, 'a.jpg');
  writeFileSync(png, Buffer.from('89504e470d0a1a0a0000000d494844520000043800000780', 'hex'));
  writeFileSync(jpg, Buffer.from('ffd8ffe000040000ffc0000b080780043801011100', 'hex'));
  assert.deepEqual(imageSize(png), { width: 1080, height: 1920 });
  assert.deepEqual(imageSize(jpg), { width: 1080, height: 1920 });
});
