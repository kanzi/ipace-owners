const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

test('archived hero and Reel prompts point to tracked media without private references', async () => {
  const { archive } = await import('../scripts/sync-media-prompts.mjs');
  const records = archive();
  assert.equal(new Set(records.map(r => r.id)).size, records.length);
  for (const r of records) {
    assert.match(r.id, /^[a-z0-9-]+$/);
    assert.ok(r.source && r.prompts.length && r.prompts.every(p => p.trim()));
    assert.doesNotMatch(JSON.stringify(r), /\/Users\/|docs\/no-git|@[^ ]+\./);
    for (const path of r.assets) assert.ok(fs.existsSync(path), path);
  }
  const assets = records.flatMap(r => r.assets);
  for (const path of ['public/images/new-year-2027.webp', 'public/images/new-year-2027.jpg',
    ...fs.readdirSync('public').filter(p => p.endsWith('.mp4')).map(p => 'public/' + p)]) {
    assert.ok(assets.includes(path), path);
  }
});

test('prompt sync uses named databases, never overwrites and verifies existing content', async () => {
  const { archive, sync } = await import('../scripts/sync-media-prompts.mjs');
  const records = archive().slice(0, 1);
  const docs = new Map();
  async function request(url, options) {
    assert.ok(url.startsWith('https://firestore.googleapis.com/v1/projects/ipace-owners-staging/databases/ipace-owners-staging/documents/mediaPrompts'));
    if (options.method === 'POST') {
      const key = url.replace('?documentId=', '/');
      if (docs.has(key)) return { status: 409 };
      docs.set(key, JSON.parse(options.body));
      return { ok: true };
    }
    assert.equal(options.method, 'GET');
    return { ok: true, json: async () => docs.get(url) };
  }
  for (const invalid of [{ id: '../other' }, { prompts: ['/Users/private/photo'] }, { assets: ['docs/no-git/photos'] }]) {
    await assert.rejects(sync('staging', [...records, { ...records[0], ...invalid }], request), /Invalid or private/);
    assert.equal(docs.size, 0);
  }
  await assert.rejects(sync('unknown', records, request), /Expected staging/);
  await sync('staging', records, request);
  await sync('staging', records, request);
  assert.equal(docs.size, 1);
  docs.values().next().value.fields.prompts.arrayValue.values = [];
  await assert.rejects(sync('staging', records, request), /verification failed/);
  await assert.rejects(sync('production', records, async () => ({ status: 403 })), /write failed 403/);
});

test('I-PACE reference keeps owner-specific trim separate from the shared editor description', async () => {
  const appearance = require('../assets/image-prompts/ipace-ev400.json');
  const { archive } = await import('../scripts/sync-media-prompts.mjs');
  const reference = archive().find(record => record.id === 'ipace-ev400-reference');
  assert.equal(require('../src/_data/ipaceAppearance').core, appearance.core);
  assert.match(appearance.core, /short bonnet.*long wheelbase.*flush door handles/);
  assert.doesNotMatch(appearance.core, /black paint|silver blades|UK roads/);
  for (const view of ['core', 'front', 'side', 'rear', 'ownerFinish', 'motion']) {
    assert.ok(reference.prompts.includes(view + ' — ' + appearance[view]));
  }
});
