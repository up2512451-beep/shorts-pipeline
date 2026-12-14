import type { Beat } from '../episode/validate';

export interface Heard { word: string; start: number; end: number }
export interface Aligned { word: string; key: boolean; start: number; end: number; beatId: string }

const ONES = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve',
  'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
const SYMBOLS: Record<string, string[]> = {
  'τ': ['tau'], '×': ['times'], '=': ['equals'], '%': ['percent'], '&': ['and'], '+': ['plus'], '÷': ['divided', 'by'],
  '∝': ['proportional', 'to'], mph: ['miles', 'per', 'hour'], kph: ['kilometres', 'per', 'hour'], 'km/h': ['kilometres', 'per', 'hour'],
  kg: ['kilograms'], km: ['kilometres'], vs: ['versus'], 'g': ['g'],
};

function numberWords(n: number): string[] {
  if (n < 20) return [ONES[n]];
  if (n < 100) return n % 10 ? [TENS[Math.floor(n / 10)], ONES[n % 10]] : [TENS[n / 10]];
  if (n < 1000) return [ONES[Math.floor(n / 100)], 'hundred', ...(n % 100 ? numberWords(n % 100) : [])];
  if (n < 1_000_000) return [...numberWords(Math.floor(n / 1000)), 'thousand', ...(n % 1000 ? numberWords(n % 1000) : [])];
  return [...numberWords(Math.floor(n / 1_000_000)), 'million', ...(n % 1_000_000 ? numberWords(n % 1_000_000) : [])];
}

/** Turn one written token into the words a narrator would say, lower-case and without punctuation. */
export function normalizeToken(token: string): string[] {
  const t = token.toLowerCase().replace(/\*/g, '');
  if (SYMBOLS[t]) return SYMBOLS[t];
  const stripped = t.replace(/^[^\p{L}\p{N}τ×=%∝+÷&]+|[^\p{L}\p{N}%]+$/gu, '');
  if (SYMBOLS[stripped]) return SYMBOLS[stripped];
  const pct = stripped.endsWith('%');
  const core = pct ? stripped.slice(0, -1) : stripped;
  if (/^\d[\d,]*(\.\d+)?$/.test(core)) {
    const [int, dec] = core.replace(/,/g, '').split('.');
    const out = numberWords(Number(int));
    if (dec) out.push('point', ...dec.split('').map((d) => ONES[Number(d)]));
    if (pct) out.push('percent');
    return out;
  }
  const words = core.replace(/[^\p{L}\p{N}'-]+/gu, ' ').trim();
  return words ? words.split(/[\s-]+/).map((x) => x.replace(/'/g, '')).filter(Boolean) : [];
}

/** Align the script's written words to whisper's heard words, so every script word gets a start and end time. */
export function alignWords(beats: Beat[], heard: Heard[]): Aligned[] {
  const script: { word: string; key: boolean; beatId: string }[] = [];
  for (const b of beats) {
    for (const raw of b.line.split(/\s+/).filter(Boolean)) {
      script.push({ word: raw.replace(/\*/g, ''), key: /\*[^*]+\*/.test(raw), beatId: b.id });
    }
  }
  const sTok: { t: string; i: number }[] = script.flatMap((w, i) => normalizeToken(w.word).map((t) => ({ t, i })));
  const hTok: { t: string; i: number }[] = heard.flatMap((w, i) => normalizeToken(w.word).map((t) => ({ t, i })));

  // Edit-distance alignment over normalised tokens.
  const n = sTok.length, m = hTok.length;
  const cost = Array.from({ length: n + 1 }, (_, a) => Array.from({ length: m + 1 }, (_, b) => (a === 0 ? b : b === 0 ? a : 0)));
  for (let a = 1; a <= n; a++) for (let b = 1; b <= m; b++) {
    const sub = cost[a - 1][b - 1] + (sTok[a - 1].t === hTok[b - 1].t ? 0 : 1);
    cost[a][b] = Math.min(sub, cost[a - 1][b] + 1, cost[a][b - 1] + 1);
  }
  const matches: [number, number][] = [];
  for (let a = n, b = m; a > 0 && b > 0;) {
    const same = sTok[a - 1].t === hTok[b - 1].t;
    if (cost[a][b] === cost[a - 1][b - 1] + (same ? 0 : 1)) { matches.push([sTok[a - 1].i, hTok[b - 1].i]); a--; b--; }
    else if (cost[a][b] === cost[a - 1][b] + 1) a--;
    else b--;
  }
  const times: ({ start: number; end: number } | null)[] = script.map(() => null);
  for (const [si, hi] of matches) {
    const h = heard[hi], cur = times[si];
    times[si] = cur ? { start: Math.min(cur.start, h.start), end: Math.max(cur.end, h.end) } : { start: h.start, end: h.end };
  }
  // Interpolate words whisper dropped between their neighbours.
  for (let i = 0; i < script.length; i++) {
    if (times[i]) continue;
    let j = i; while (j < script.length && !times[j]) j++;
    const from = i > 0 ? times[i - 1]!.end : 0;
    const to = j < script.length ? times[j]!.start : (heard.at(-1)?.end ?? from);
    const step = (to - from) / (j - i);
    for (let k = i; k < j; k++) times[k] = { start: from + step * (k - i), end: from + step * (k - i + 1) };
    i = j - 1;
  }
  return script.map((w, i) => ({ ...w, start: times[i]!.start, end: times[i]!.end }));
}
