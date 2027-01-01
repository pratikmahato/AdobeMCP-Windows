/**
 * Fake `osascript` for offline tests. Invoked by the bridge as
 *   node fake-osascript.mjs -e … -e … <script.jsx>
 * Checks the AppleScript shape, then runs the script (see fake-host.mjs for the env knobs).
 */
import { runFakeHost } from './fake-host.mjs';

runFakeHost((argv) => {
  const script = argv.filter((a, i) => argv[i - 1] === '-e').join('\n');
  return /(?<!InDesign" to )do javascript ".*" with arguments \{item 1 of argv\}|InDesign" to do script ".*" language javascript with arguments \{item 1 of argv\}/.test(script) ? null : 'fake-osascript: unexpected AppleScript';
});
