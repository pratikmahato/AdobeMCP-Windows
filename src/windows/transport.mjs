/**
 * Windows transport: Node -> powershell.exe -> COM -> ExtendScript.
 * run-jsx.ps1 does the COM work; this file builds its arguments and explains its errors.
 */
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BridgeError, ErrorCodes } from '../errors.mjs';

export const RUNNER_PS1 = join(dirname(fileURLToPath(import.meta.url)), 'run-jsx.ps1');

const PROG_ID_RE = /^[A-Za-z]\w*(\.\w+)+$/;
const COM_ERROR_RE = /ADOBE_MCP_COM_ERROR (connect|run) 0x([0-9A-F]{8}) ?([\s\S]*)/;

const NOT_REGISTERED = new Set(['80040154', '800401F3']);
const BUSY = new Set(['80010001', '8001010A']);
const DISCONNECTED = new Set(['800706BA', '800706BE', '80010108', '80010007', '800401FD']);
const START_FAILED = '80080005';
/** Photoshop's "General Photoshop error"; seen on every call for a while after a Remove Background. */
const PHOTOSHOP_GENERAL = '80042260';
const ACCESS = new Set(['80070005', START_FAILED, '800702E4']);

/** Windows PowerShell 5.1, which every supported Windows has; full path so PATH cannot redirect it. */
export function defaultPowershell(env = process.env) {
  return join(env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
}

/** powershell.exe argv. Every value is its own argument after -File, so none is parsed as code. */
export function buildPowershellArgs(progId, loader, filePath, method = 'DoJavaScript') {
  if (typeof progId !== 'string' || !PROG_ID_RE.test(progId)) {
    throw new BridgeError(
      ErrorCodes.CONFIG,
      `Invalid app target ${JSON.stringify(progId)}: on Windows use a COM name such as Illustrator.Application`,
    );
  }
  return [
    '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass',
    '-File', RUNNER_PS1,
    '-ProgId', progId,
    '-Method', method,
    '-Loader', loader,
    '-ScriptPath', filePath,
  ];
}

/** Turns a failed run-jsx.ps1 call into a clear BridgeError. */
export function classifyComError({ stderr = '', killed = false, code } = {}, { appLabel, target, timeoutSec }) {
  if (killed) {
    return new BridgeError(
      ErrorCodes.TIMEOUT,
      `${appLabel} did not finish within ${timeoutSec} s. ` +
        'The script may still be running inside the app and later calls will wait for it. ' +
        'Check the app for an open dialog, or split the work into smaller calls.',
    );
  }
  if (code === 'ENOENT') {
    return new BridgeError(ErrorCodes.CONFIG, 'Windows PowerShell was not found. Set ADOBE_MCP_POWERSHELL to the full path of powershell.exe.');
  }
  const m = String(stderr).match(COM_ERROR_RE);
  if (!m) {
    return new BridgeError(ErrorCodes.COM_FAILED, `${appLabel} call failed: ${String(stderr).trim() || `PowerShell exited with code ${code}`}`);
  }
  const [, stage, hresult, rawMessage] = m;
  const message = rawMessage.trim();
  if (NOT_REGISTERED.has(hresult)) {
    return new BridgeError(
      ErrorCodes.APP_NOT_FOUND,
      `Could not find ${appLabel} (target ${JSON.stringify(target)}). Check that it is installed and has been opened at least once.`,
    );
  }
  if (BUSY.has(hresult)) {
    return new BridgeError(ErrorCodes.APP_BUSY, `${appLabel} is busy and did not run the script. Close any open dialog in the app, then retry.`);
  }
  if (DISCONNECTED.has(hresult)) {
    return new BridgeError(ErrorCodes.APP_QUIT, `${appLabel} quit or crashed during the call. Reopen it and retry.`);
  }
  if (stage === 'connect' && ACCESS.has(hresult)) {
  // Also what Windows returns when the app starts but a startup dialog keeps it from becoming ready.
  const startupHint = hresult === START_FAILED
    ? `If ${appLabel} is open or opening, close any dialog in it, such as a graphics or sign-in message, leave it open and retry. `
    : '';
    return new BridgeError(
      ErrorCodes.PERMISSION_DENIED,
      `Windows did not let this server connect to ${appLabel} (0x${hresult}). ${startupHint}Run Claude and ${appLabel} the same way: ` +
        'if one of them was started with "Run as administrator", close it and open it normally.',
    );
  }
  const busyHint = hresult === PHOTOSHOP_GENERAL
    ? ` If every call fails like this, ${appLabel} may still be busy with an earlier command: close any message in it, wait and retry, or restart it.`
    : '';
  return new BridgeError(ErrorCodes.COM_FAILED, `${appLabel} call failed (0x${hresult}): ${message}${busyHint}`);
}
