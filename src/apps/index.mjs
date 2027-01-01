/**
 * App registry: every app the server drives. Tool names are prefixed per app
 * (ai_* Illustrator, ps_* Photoshop, id_* InDesign), so one server can expose them all.
 */
import { illustratorApp } from './illustrator/index.mjs';
import { indesignApp } from './indesign/index.mjs';
import { photoshopApp } from './photoshop/index.mjs';

export function loadApps(env = process.env, platform = process.platform) {
  return [illustratorApp(env, platform), photoshopApp(env, platform), indesignApp(env, platform)];
}
