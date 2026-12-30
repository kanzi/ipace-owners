const { test } = require('node:test');
const assert = require('node:assert/strict');
const { hosting } = require('../firebase.json');

function policy(source) {
  const headers = new Headers();
  for (const group of hosting.headers.filter(item => item.source === '**' || item.source === source)) {
    for (const { key, value } of group.headers) headers.set(key, value);
  }
  return headers;
}

test('public and private Hosting policies match the deployment checks', async () => {
  const { checkHostingPolicy } = await import('../scripts/hosting-policy.mjs');
  checkHostingPolicy('/', policy('**'));
  for (const area of ['member', 'admin', 'auth']) {
    const path = '/' + area + '/';
    const headers = policy(path + '**');
    checkHostingPolicy(path, headers);
    headers.set('Cache-Control', 'no-cache');
    assert.throws(() => checkHostingPolicy(path, headers), /private cache policy/);
  }
});

test('require browser restrictions and reject unexpected script origins', async () => {
  const { checkHostingPolicy } = await import('../scripts/hosting-policy.mjs');
  for (const name of ['Content-Security-Policy', 'Permissions-Policy', 'X-Content-Type-Options', 'X-Frame-Options', 'Referrer-Policy']) {
    const headers = policy('**');
    headers.delete(name);
    assert.throws(() => checkHostingPolicy('/', headers));
  }
  const headers = policy('**');
  const key = 'Content-Security-Policy';
  headers.set(key, headers.get(key).replace('www.gstatic.com', 'example.org'));
  assert.throws(() => checkHostingPolicy('/', headers), /script-src/);
});
