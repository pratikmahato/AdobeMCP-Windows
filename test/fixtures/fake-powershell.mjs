/**
 * Fake `powershell.exe` for offline tests. Invoked by the bridge as
 *   node fake-powershell.mjs … -File run-jsx.ps1 -ProgId … -Loader … -ScriptPath <script.jsx>
 * Checks the arguments, then runs the script (see fake-host.mjs for the env knobs).
 */
import { existsSync } from 'node:fs';
import { runFakeHost } from './fake-host.mjs';

runFakeHost((argv) => {
  const value = (name) => argv[argv.indexOf(name) + 1];
  if (!existsSync(value('-File'))) return 'fake-powershell: run-jsx.ps1 not found';
  if (!/^\w+\.Application$/.test(value('-ProgId'))) return 'fake-powershell: unexpected ProgId';
  return argv.at(-2) === '-ScriptPath' ? null : 'fake-powershell: unexpected arguments';
});
