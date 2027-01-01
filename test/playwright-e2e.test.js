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
  assert.ok(spec.includes(`root.locator('input[name="websiteConsent"][type="checkbox"]').check()`));
  assert.match(spec, /!story\.consent\?\.website/);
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
  const live = workflow.split('  playwright-member-auth:')[1].split('  cleanup-merged-preview:')[0];
  assert.equal((live.match(/playwright install/g) || []).length, 1);
  assert.match(live, /make test-e2e-auth[\s\S]*if: success\(\) && vars\.PLAYWRIGHT_STORY_E2E_ENABLED == 'true'[\s\S]*make test-e2e-member-story/);
  assert.match(workflow, /run: make test-e2e-member-story/);
});
