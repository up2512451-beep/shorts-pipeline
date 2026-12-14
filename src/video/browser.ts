import { existsSync } from 'node:fs';

const CANDIDATES = [
  process.env.REMOTION_CHROME,
  '/opt/pw-browsers/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell',
  '/usr/bin/google-chrome-stable',
];

/** A Chrome already on the machine, so renders don't need to download one. Null lets Remotion fetch its own. */
export const browserExecutable = (): string | null => CANDIDATES.find((p): p is string => !!p && existsSync(p)) ?? null;
