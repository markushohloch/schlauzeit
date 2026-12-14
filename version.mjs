// Setzt einen neuen Versionsstempel in app.js und version.json. Läuft automatisch vor jedem Commit (.githooks/pre-commit).
import { readFileSync, writeFileSync } from 'node:fs';
const datei = new URL('app.js', import.meta.url), version = new Date().toISOString().slice(0, 19);
const js = readFileSync(datei, 'utf8'), neu = js.replace(/const VERSION = '.*?'/, `const VERSION = '${version}'`);
if (neu === js) throw new Error('VERSION in app.js nicht gefunden');
writeFileSync(datei, neu);
writeFileSync(new URL('version.json', import.meta.url), JSON.stringify({ version }) + '\n');
