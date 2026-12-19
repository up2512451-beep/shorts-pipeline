// Finds the newest dashboard/schedule.json on any branch of the repo, so a
// batch run on its own branch updates the "next video" card without a deploy.
import { getJson } from './http.js';

const PATH = 'dashboard/schedule.json';

export async function fetchSchedule(env) {
  const repo = env.GITHUB_REPO || 'up2512451-beep/shorts-pipeline';
  const h = { Authorization: `Bearer ${env.GITHUB_TOKEN}`, Accept: 'application/vnd.github+json', 'User-Agent': 'kinetic-lab-dashboard' };
  const branches = await getJson(`https://api.github.com/repos/${repo}/branches?per_page=40`, h);
  let best = null;
  for (const b of branches) {
    const cs = await getJson(`https://api.github.com/repos/${repo}/commits?sha=${encodeURIComponent(b.name)}&path=${PATH}&per_page=1`, h);
    const c = cs[0];
    if (c && (!best || c.commit.committer.date > best.date)) best = { sha: c.sha, date: c.commit.committer.date, branch: b.name };
  }
  if (!best) return null;
  const f = await getJson(`https://api.github.com/repos/${repo}/contents/${PATH}?ref=${best.sha}`, h);
  const text = atob((f.content || '').replace(/\n/g, ''));
  const s = JSON.parse(new TextDecoder().decode(Uint8Array.from(text, (ch) => ch.charCodeAt(0))));
  return { ...s, source: { branch: best.branch, committedAt: best.date } };
}
