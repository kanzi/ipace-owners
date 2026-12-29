const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { resolve } = require('node:path');
const test = require('node:test');

function read(path) {
  return readFileSync(resolve(__dirname, '..', path), 'utf8');
}

test('Playwright runs responsive coverage across desktop and mobile browsers', function () {
  const config = read('playwright.config.ts');
  const workflow = read('.github/workflows/playwright.yml');

  for (const project of [
    'responsive-chromium',
    'responsive-firefox',
    'responsive-webkit',
    'responsive-mobile-chrome',
    'responsive-mobile-safari',
  ]) {
    assert.match(config, new RegExp(`name: '${project}'`));
  }

  assert.match(config, /webServer:/);
  assert.match(workflow, /make test-e2e-responsive/);
  assert.match(workflow, /install --with-deps chromium firefox webkit/);
});

test('the live magic-link journey is opt-in and does not retain sensitive diagnostics', function () {
  const config = read('playwright.config.ts');
  const spec = read('tests/member-magic-link.spec.ts');
  const workflow = read('.github/workflows/gcp-firebase-staging.yml');

  assert.match(config, /name: 'member-magic-link'/);
  assert.match(config, /trace: 'off'/);
  assert.match(config, /screenshot: 'off'/);
  assert.match(spec, /E2E_RESEND_API_KEY/);
  assert.match(spec, /E2E_RESEND_INBOX/);
  assert.match(spec, /'\/emails\/receiving'/);
  assert.match(spec, /test\.skip\(!hasLiveAuthConfiguration/);
  assert.match(spec, /magicLinkFromMessage/);
  assert.match(spec, /Publish this experience and selected media on this website/);
  assert.match(spec, /I own, or have permission to supply, uploaded media/);
  assert.match(spec, /This is true to the best of my knowledge/);
  assert.match(spec, /publication permissions and uploaded video reference/);
  assert.match(spec, /getByText\('Draft', \{ exact: true \}\)/);
  assert.match(spec, /story.title === title && story.status === 'draft'/);
  assert.match(spec, /timeout: 180_000/);
  assert.match(spec, /a registered member can upload and save a private story draft/);
  assert.match(spec, /data-cookie-notice/);
  assert.match(read('scripts/auth-e2e-link.cjs'), /continuation\.origin === expectedOrigin/);
  assert.doesNotMatch(spec, /console\.(?:log|error|warn)/);
  assert.match(workflow, /PLAYWRIGHT_AUTH_E2E_ENABLED == 'true'/);
  assert.match(workflow, /E2E_RESEND_INBOX_STAGING/);
  assert.match(workflow, /E2E_RESEND_API_KEY_STAGING/);
  assert.match(workflow, /run: make test-e2e-auth/);
  const [auth, story] = workflow.split('  playwright-member-story:');
  assert.match(auth, /story_enabled: \$\{\{ steps\.story-config\.outputs\.enabled \}\}/);
  assert.match(auth, /id: story-config[\s\S]*?vars\.PLAYWRIGHT_STORY_E2E_ENABLED == 'true'[\s\S]*?enabled=\$ENABLED" >> "\$GITHUB_OUTPUT"/);
  assert.match(story, /needs\.playwright-member-auth\.result == 'success' && needs\.playwright-member-auth\.outputs\.story_enabled == 'true'/);
  assert.match(workflow, /run: make test-e2e-member-story/);
});
