/** Dev tool: contact-sheet stills of an episode without a full render. Usage: npx tsx tools/stills.ts episodes/<dir> outDir frame,frame,... (needs props.json) */
import { bundle } from '@remotion/bundler';
import { renderStill, selectComposition, openBrowser } from '@remotion/renderer';
import { mkdirSync, readFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { browserExecutable } from '../src/video/browser';
const [dir, out, list] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const inputProps = { ...JSON.parse(readFileSync(join(dir, 'props.json'), 'utf8')), audio: null };
const serveUrl = await bundle({ entryPoint: resolve('src/video/index.ts'), publicDir: resolve(dir) });
const browser = await openBrowser('chrome', { browserExecutable: browserExecutable(), chromiumOptions: { gl: 'swangle' } });
const composition = await selectComposition({ serveUrl, id: 'Short', inputProps, puppeteerInstance: browser });
const frames = list.split(',').map(Number), queue = [...frames];
await Promise.all([0, 1, 2, 3].map(async () => { for (let f = queue.shift(); f !== undefined; f = queue.shift())
  await renderStill({ serveUrl, composition, inputProps, frame: f, output: join(out, `${String(f).padStart(4, '0')}.jpg`), imageFormat: 'jpeg', scale: 0.4, puppeteerInstance: browser }); }));
await browser.close({ silent: true });
