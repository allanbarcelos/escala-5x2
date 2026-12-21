// Checks that every URL in src/db/sources.json still answers. Run weekly by
// .github/workflows/links.yml; it never blocks a deploy.
// Usage: node scripts/check-links.mjs
// Exit code 1 only for hard failures (404, 5xx, DNS, timeout). Government and court sites often
// block bots (403, 429, or a 202 challenge page), so those are only warnings.
import { readFileSync } from 'node:fs';

const TIMEOUT_MS = 20000;
const SOFT = new Set([202, 401, 403, 405, 429]);
const HEADERS = { 'user-agent': 'Mozilla/5.0 (compatible; escala-5x2-link-check)', accept: 'text/html,application/pdf,*/*' };

const { sources } = JSON.parse(readFileSync(new URL('../src/db/sources.json', import.meta.url), 'utf8'));

async function request(url, method) {
  const response = await fetch(url, { method, headers: HEADERS, redirect: 'follow', signal: AbortSignal.timeout(TIMEOUT_MS) });
  await response.body?.cancel();
  return response.status;
}

// HEAD first (cheap); some servers reject it, so fall back to GET.
async function check(url) {
  try {
    let status = await request(url, 'HEAD');
    if (status >= 400) status = await request(url, 'GET');
    return { status };
  } catch (error) {
    return { status: 0, error: error.cause?.code ?? error.name ?? String(error) };
  }
}

const urls = [...new Set(sources.map((s) => s.url))];
const results = await Promise.all(urls.map(async (url) => ({ url, ids: sources.filter((s) => s.url === url).map((s) => s.id), ...(await check(url)) })));

let failures = 0;
for (const r of results) {
  const label = `${r.ids.join(', ')} → ${r.url}`;
  if (r.status >= 200 && r.status < 400 && r.status !== 202) console.log(`✓ ${r.status} ${label}`);
  else if (SOFT.has(r.status)) console.warn(`⚠ ${r.status} (site blocks bots, check by hand) ${label}`);
  else {
    failures += 1;
    console.error(`✗ ${r.status || r.error} ${label}`);
  }
}
console.log(`${urls.length} URLs, ${failures} broken.`);
if (failures) process.exit(1);
