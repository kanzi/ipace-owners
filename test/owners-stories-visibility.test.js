const fs = require('node:fs');
const test = require('node:test');
const assert = require('node:assert/strict');

test('the public catalogue is discoverable before sign-in and has social metadata', () => {
  const nav = JSON.parse(fs.readFileSync('src/_data/navigation.json', 'utf8'));
  assert.equal(nav.public.find(item => item.url === '/member-stories/').feature, undefined);
  assert.equal(nav.member.find(item => item.url === '/member/stories/').feature, 'owners-stories');
  const page = fs.readFileSync('src/member-stories.njk','utf8');
  assert.match(page,/title: Owners’ stories/);
  assert.doesNotMatch(page,/Page Not Found|noindex: true|data-member-feature/);
  assert.match(page,/data-public-stories/);
});
