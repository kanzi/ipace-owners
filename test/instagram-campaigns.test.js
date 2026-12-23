const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const assert = require('node:assert/strict');

const root = path.join(__dirname, '..');
const page = fs.readFileSync(path.join(root, 'src/admin/instagram-campaigns.njk'), 'utf8');
const script = fs.readFileSync(path.join(root, 'src/assets/js/instagram-campaigns.js'), 'utf8');
const layout = fs.readFileSync(path.join(root, 'src/_includes/layouts/base.njk'), 'utf8');
const makefile = fs.readFileSync(path.join(root, 'Makefile'), 'utf8');

test('Instagram campaign follows the gated preview and exact-confirmation pattern', function () {
  assert.match(page, /data-admin-container/);
  assert.match(page, /Previewing never posts/i);
  assert.match(page, /I watched the complete final video.*match this campaign/i);
  assert.match(page, /data-instagram-publish-button disabled/);
  assert.match(page, /\/api\/admin\/instagram-preview/);
  assert.match(page, /\/api\/admin\/instagram-publish/);
  assert.match(page, /\/api\/admin\/instagram-generate/);
  assert.match(page, /\/api\/admin\/instagram-generation-status/);
  assert.match(page, /\/api\/admin\/instagram-campaign-history/);
  assert.match(page, /Previous Instagram campaigns/);
  assert.match(page, /data-instagram-name/);
  assert.match(page, /GENERATE VIDEO/);
  assert.match(page, /data-veo-prompt[^>]*><\/textarea>/);
  assert.equal((page.match(/data-veo-context=/g) || []).length, 2);
  assert.doesNotMatch(page, /lock chirps|normal, controlled stop|no people|no dialogue/i);
  assert.match(script, /prompt: generatePrompt.value/);
  assert.match(layout, /instagramCampaigns[\s\S]*instagram-campaigns\.js/);
});

test('browser sends only an admin token and the reviewed draft', function () {
  assert.match(script, /getIdToken\(\)/);
  assert.match(script, /mediaReviewed: mediaReviewed\.checked/);
  assert.match(script, /confirmation: confirm\.value/);
  assert.match(script, /invalidate\(\)/);
  assert.match(script, /pollGeneration/);
  assert.match(script, /requestId: requestID\(\)/);
  assert.match(script, /mediaPath\.value = result\.mediaPath/);
  assert.match(script, /publishButton\.disabled = !current\.configured/);
  assert.match(script, /sourceCampaignId: sourceCampaignID/);
  assert.match(script, /Edit and repost/);
  assert.match(script, /loadHistory/);
  assert.doesNotMatch(script, /INSTAGRAM_ACCESS_TOKEN/);
});

test('deployment allows enough time for Meta container processing without weakening preview gates', function () {
  assert.match(makefile, /gcloud functions deploy[\s\S]*--timeout=180s/);
  assert.match(page, /data-instagram-media-path value="\/i-pace-owners-insta-launch-with-text\.mp4"/);
});


test('Instagram campaign workspace defaults to the approved launch Reel', function () {
  assert.match(page, /value="\/i-pace-owners-insta-launch-with-text\.mp4"/);
  assert.match(page, /data-instagram-approved-reel/);
  assert.match(page, /Approved launch Reel/);
  assert.match(page, /src="\/i-pace-owners-insta-launch-with-text\.mp4"/);
  assert.match(script, /defaultMediaPath = '\/i-pace-owners-insta-launch-with-text\.mp4'/);
});
