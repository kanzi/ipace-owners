// Explicit operator command. No deployment, page request or campaign action writes this archive.
import { readFileSync, realpathSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

function read(path) {
  const file = fileURLToPath(new URL('../' + path, import.meta.url));
  if (realpathSync(file) !== file) throw new Error('Refusing linked prompt file');
  return readFileSync(file, 'utf8').trim();
}
export function archive() {
  const records = JSON.parse(read('assets/image-prompts/archive.json'));
  records.push({
    id: 'instagram-new-year-brief',
    assets: ['public/i-pace-new-year-2027-laurels.mp4'],
    source: 'Editable generation brief. The shipped Reel uses the composited New Year hero.',
    prompts: [read('functions/firebase-go/instagram-new-year-2027-prompt.txt')]
  });
  const appearance = JSON.parse(read('assets/image-prompts/ipace-ev400.json'));
  records.push({
    id: 'ipace-ev400-reference',
    assets: [],
    source: 'Reusable exterior descriptions based on owner photos. Use the core plus the relevant view. Paint and wheels are optional.',
    prompts: Object.entries(appearance).map(([view, text]) => view + ' — ' + text)
  });
  return records;
}

export async function sync(environment, records, request) {
  if (!['staging', 'production'].includes(environment)) throw new Error('Expected staging or production');
  // Check the entire batch before any upload, including IDs used in request URLs.
  for (const { id, assets, prompts, source } of records) {
    if (typeof id !== 'string' || !/^[a-z0-9-]+$/.test(id) ||
        !Array.isArray(assets) || !Array.isArray(prompts) || !prompts.length ||
        ![source, ...assets, ...prompts].every(value => typeof value === 'string' && value.trim() &&
          !/\/Users\/|docs\/no-git|@[^ ]+\./.test(value))) {
      throw new Error('Invalid or private prompt record');
    }
  }
  const project = 'ipace-owners-' + environment;
  const collection = 'https://firestore.googleapis.com/v1/projects/' + project +
    '/databases/' + project + '/documents/mediaPrompts';
  for (const record of records) {
    const revision = createHash('sha256').update(JSON.stringify(record)).digest('hex');
    const id = record.id + '-' + revision;
    const strings = items => ({ arrayValue: { values: items.map(stringValue => ({ stringValue })) } });
    const fields = {
      id: { stringValue: record.id }, source: { stringValue: record.source },
      assets: strings(record.assets), prompts: strings(record.prompts)
    };
    const created = await request(collection + '?documentId=' + id, {
      method: 'POST', body: JSON.stringify({ fields })
    });
    if (!created.ok && created.status !== 409) throw new Error(record.id + ' write failed ' + created.status);
    const check = await request(collection + '/' + id, { method: 'GET' });
    if (!check.ok) throw new Error(record.id + ' read failed ' + check.status);
    const saved = (await check.json()).fields;
    for (const key of ['assets', 'prompts']) {
      const values = saved[key]?.arrayValue?.values ?? [];
      if (JSON.stringify(values.map(v => v.stringValue)) !== JSON.stringify(record[key])) {
        throw new Error(record.id + ' verification failed for ' + key);
      }
    }
    if (saved.id?.stringValue !== record.id || saved.source?.stringValue !== record.source) {
      throw new Error(record.id + ' metadata mismatch');
    }
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const records = archive();
  const environment = process.argv[2];
  if (!['staging', 'production'].includes(environment)) throw new Error('Specify staging or production');
  const token = execFileSync('gcloud', ['auth', 'application-default', 'print-access-token', '--quiet'],
    { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] }).trim();
  await sync(environment, records, (url, options) => fetch(url, {
    ...options, redirect: 'error', signal: AbortSignal.timeout(20000),
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }
  }));
  console.log('Verified ' + records.length + ' prompt records in ' + environment);
}
