import { test, expect } from '@playwright/test';
import path from 'node:path';
import fs from 'node:fs';
import { insertStoryExampleMedia, prepareStoryExample } from './story-example-helper';

test('uploads a movie, retries a failure without duplicating the draft, and saves its position', async ({ page }) => {
  const saves: any[] = [];
  let uploads = 0;
  await page.route('http://story.test/**', async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.pathname === '/') return route.fulfill({ contentType: 'text/html', body: '<main data-member-stories data-view="editor"></main>' });
    if (url.pathname === '/api/member/stories' && request.method() === 'GET') return route.fulfill({ json: { eligible: true, displayName: 'Owner', vehicles: [{ id: 'car', vehicle: {} }], stories: [], limits: { images: 5, videos: 2, totalBytes: 524288000 } } });
    if (url.pathname === '/api/member/stories') { const data = request.postDataJSON(); saves.push(data); if (data.bodyMarkdown.includes('story-media:movie-1') && !data.mediaIds.includes('movie-1')) return route.fulfill({ status: 400, json: { error: 'Media links may only reference photos or videos uploaded to this experience' } }); return route.fulfill({ json: { story: { id: data.id } } }); }
    if (url.pathname === '/api/member/story-upload') return route.fulfill({ json: { mediaId: 'movie-1', uploadUrl: 'http://story.test/upload', contentType: 'video/quicktime' } });
    if (url.pathname === '/upload') { uploads++; return route.fulfill({ status: uploads === 1 ? 500 : 200, body: '' }); }
    if (url.pathname === '/api/member/story-upload-complete') return route.fulfill({ json: { ok: true } });
    return route.abort();
  });
  await page.goto('http://story.test/?id=12345678-1234-4123-a123-123456789012');
  await page.evaluate(() => { (window as any).ipaceGetIdentityToken = () => Promise.resolve('token'); (window as any).ipaceIdentityUser = {}; });
  await page.addScriptTag({ path: path.resolve('src/assets/js/story-renderer.js') });
  await page.addScriptTag({ path: path.resolve('src/assets/js/member-stories.js') });
  const editor = page.locator('[data-story-editor]');
  await editor.fill('First paragraph.\n\nSecond paragraph.');
  await page.locator('#story-media').setInputFiles(path.resolve('tests/fixtures/story-test.mp4'));
  await page.evaluate(() => { (document.activeElement as HTMLElement).blur(); window.getSelection()?.removeAllRanges(); });
  await page.getByRole('button', { name: 'Insert video' }).click();
  await expect(editor.locator('video')).toHaveCount(1);
  await expect(editor.locator('video')).toHaveAttribute('contenteditable', 'false');
  await editor.locator('video').evaluate((video: HTMLVideoElement) => video.play());
  await expect.poll(() => editor.locator('video').evaluate((video: HTMLVideoElement) => video.currentTime)).toBeGreaterThan(0);
  await editor.locator('video').evaluate((video: HTMLVideoElement) => video.pause());
  await page.getByRole('button', { name: 'Preview story' }).click();
  const preview = page.locator('[data-story-preview]');
  await expect(preview).toContainText('First paragraph.');
  const player = preview.locator('.story-markdown video');
  await expect(player).toHaveAttribute('controls', '');
  await player.evaluate((video: HTMLVideoElement) => video.play());
  await expect.poll(() => player.evaluate((video: HTMLVideoElement) => video.currentTime)).toBeGreaterThan(0);
  await page.getByRole('button', { name: 'Close preview' }).click();
  await page.locator('[data-move-pending][data-direction="up"]').click();
  await expect(editor.locator('video')).toHaveCount(1);
  await page.getByRole('button', { name: 'Save draft' }).click();
  await expect(page.locator('[data-story-status]')).toContainText('Could not upload');
  await page.getByRole('button', { name: 'Save draft' }).click();
  await expect.poll(() => saves.length).toBe(3);
  expect(saves.map(save => save.id)).toEqual(Array(3).fill('12345678-1234-4123-a123-123456789012'));
  expect(saves[2].mediaIds).toEqual(['movie-1']);
  expect(saves[2].vehicleId).toBe('car');
  expect(saves[2].bodyMarkdown).toContain('![Video](story-media:movie-1)');
  expect(uploads).toBe(2);
});

test('member confirms deletion before removing an experience', async ({ page }) => {
  let deleted = false;
  await page.route('http://story.test/**', async route => {
    const req = route.request();
    const pathname = new URL(req.url()).pathname;
    if (pathname === '/') return route.fulfill({ contentType: 'text/html', body: '<main data-member-stories></main>' });
    if (pathname === '/api/member/stories' && req.method() === 'GET') return route.fulfill({ json: { eligible: true, displayName: 'Owner', vehicles: [{ id: 'car', vehicle: {} }], stories: deleted ? [] : [{ id: 'story-1', title: 'My experience', status: 'published' }], limits: { images: 5, videos: 2, totalBytes: 524288000 } } });
    if (pathname === '/api/member/stories' && req.method() === 'DELETE') {
      expect(req.postDataJSON()).toEqual({ id: 'story-1', confirmation: 'DELETE' });
      deleted = true;
      return route.fulfill({ json: { ok: true } });
    }
    return route.abort();
  });
  await page.goto('http://story.test/');
  await page.evaluate(() => { (window as any).ipaceGetIdentityToken = () => Promise.resolve('token'); (window as any).ipaceIdentityUser = {}; });
  await page.addScriptTag({ path: path.resolve('src/assets/js/member-stories.js') });
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await page.getByLabel('Type DELETE to confirm').fill('delete');
  await page.getByRole('button', { name: 'Confirm deletion' }).click();
  await expect(page.getByText('Type DELETE to confirm.')).toBeVisible();
  expect(deleted).toBe(false);
  await page.getByLabel('Type DELETE to confirm').fill('DELETE');
  await page.getByRole('button', { name: 'Confirm deletion' }).click();
  await expect(page.getByText('My experience', { exact: true })).toHaveCount(0);
  expect(deleted).toBe(true);
});

test('public cards show a clean first paragraph rather than media Markdown', async ({ page }) => {
  await page.route('http://story.test/**', async route => {
    if (new URL(route.request().url()).pathname === '/') return route.fulfill({ contentType: 'text/html', body: '<main data-public-stories></main>' });
    return route.fulfill({ json: { stories: [{ id: 'example', title: 'An experience', displayName: 'Owner', bodyMarkdown: '## Introduction\n\n![Video](story-media:movie)\n\nFirst **paragraph** with _details_.\n\nSecond paragraph is not shown.', media: [] }] } });
  });
  await page.goto('http://story.test/');
  await page.evaluate(() => { (window as any).ipaceMemberFeatureEnabled = async () => true; (window as any).ipaceGetIdentityToken = async () => 'test-token'; });
  await page.addScriptTag({ path: path.resolve('src/assets/js/public-member-stories.js') });
  const card = page.locator('.story-grid .card');
  await expect(card).toContainText('First paragraph with details.');
  await expect(card).not.toContainText('story-media:');
  await expect(card).not.toContainText('Second paragraph');
  await expect(card.getByRole('link', { name: 'Read this story' })).toHaveAttribute('href', '/member-stories/example/');
});

test('a denied public request never renders content from the error response', async ({ page }) => {
  await page.route('http://story.test/**', async route => {
    if (new URL(route.request().url()).pathname === '/') return route.fulfill({ contentType: 'text/html', body: '<main data-public-stories></main>' });
    expect(route.request().headers().authorization).toBeUndefined();
    return route.fulfill({ status: 403, json: { stories: [{ title: 'Private draft' }] } });
  });
  await page.goto('http://story.test/');
  await page.addScriptTag({ path: path.resolve('src/assets/js/public-member-stories.js') });
  await expect(page.locator('[data-public-stories]')).toContainText('temporarily unavailable');
  await expect(page.getByText('Private draft')).toHaveCount(0);
});

test('a missing public story links back to the catalogue', async ({ page }) => {
  await page.route('http://story.test/**', async route => {
    if (new URL(route.request().url()).pathname === '/api/stories') return route.fulfill({ json: { stories: [] } });
    return route.fulfill({ contentType: 'text/html', body: '<main data-public-stories></main>' });
  });
  await page.goto('http://story.test/member-stories/example/');
  await page.addScriptTag({ path: path.resolve('src/assets/js/public-member-stories.js') });
  await expect(page.getByRole('link', { name: 'Browse published stories' })).toHaveAttribute('href', '/member-stories/');
});

test('an already signed-in admin can open stories after Firebase restores their session', async ({ page }) => {
  const html = fs.readFileSync(path.resolve('src/member-stories.njk'), 'utf8').split('---').slice(2).join('---');
  let featureRequests = 0;
  await page.route('http://story.test/**', async route => {
    const pathname = new URL(route.request().url()).pathname;
    if (pathname === '/member-stories/') return route.fulfill({ contentType: 'text/html; charset=utf-8', body: html });
    if (pathname === '/api/member/features') {
      featureRequests++;
      expect(route.request().headers().authorization).toBe('Bearer admin-token');
      return route.fulfill({ json: { features: { 'owners-stories': true } } });
    }
    if (pathname === '/api/stories') return route.fulfill({ json: { stories: [] } });
    return route.abort();
  });
  await page.goto('http://story.test/member-stories/');
  await page.evaluate(() => {
    (window as any).ipaceIdentityReadyPromise = new Promise(resolve => { (window as any).restoreIdentity = resolve; });
    (window as any).ipaceGetIdentityToken = async () => (window as any).identityRestored ? 'admin-token' : '';
  });
  await page.addScriptTag({ path: path.resolve('src/assets/js/member-features.js') });
  await page.addScriptTag({ path: path.resolve('src/assets/js/public-member-stories.js') });
  await expect(page.getByRole('heading', { name: 'Page Not Found' })).toBeHidden();
  expect(featureRequests).toBe(0);
  await page.evaluate(() => {
    (window as any).identityRestored = true;
    (window as any).restoreIdentity();
    document.dispatchEvent(new CustomEvent('identity:ready', { detail: { user: {} } }));
  });
  await expect(page.getByRole('heading', { name: 'Owners’ stories' })).toBeVisible();
  expect(featureRequests).toBe(1);
});

test('public stories can be viewed without an identity token', async ({ page }) => {
  const html = fs.readFileSync(path.resolve('src/member-stories.njk'), 'utf8').split('---').slice(2).join('---');
  await page.route('http://story.test/**', async route => {
    const pathname = new URL(route.request().url()).pathname;
    if (pathname === '/member-stories/') return route.fulfill({ contentType: 'text/html; charset=utf-8', body: html });
    expect(route.request().headers().authorization).toBeUndefined();
    if (pathname === '/api/member/features') return route.fulfill({ json: { features: { 'owners-stories': true } } });
    if (pathname === '/api/stories') return route.fulfill({ json: { stories: [{ id: 'example', title: 'Public story', displayName: 'Owner', bodyMarkdown: 'A public experience.', media: [] }] } });
    return route.abort();
  });
  await page.goto('http://story.test/member-stories/');
  await page.evaluate(() => { (window as any).ipaceGetIdentityToken = async () => ''; });
  await page.addScriptTag({ path: path.resolve('src/assets/js/member-features.js') });
  await page.addScriptTag({ path: path.resolve('src/assets/js/public-member-stories.js') });
  await expect(page.getByRole('heading', { name: 'Owners’ stories' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Public story' })).toBeVisible();
});

test('admin must confirm before soft-deleting a story', async ({ page }) => {
  let deleted = false;
  await page.route('http://story.test/**', async route => {
    const req = route.request();
    const pathname = new URL(req.url()).pathname;
    if (pathname === '/' || pathname === '/admin/member-stories/') return route.fulfill({ contentType: 'text/html', body: '<main data-admin-stories></main>' });
    if (pathname === '/admin/member-stories/edit/') return route.fulfill({ contentType: 'text/html', body: '<main data-admin-story-editor></main>' });
    if (pathname === '/api/admin/stories' && req.method() === 'GET') return route.fulfill({ json: { stories: deleted ? [] : [{ id: 'story-1', title: 'My experience', displayName: 'Owner', status: 'draft', bodyMarkdown: 'A story', consent: {}, media: [{ id: 'clip-1', name: 'repair-video.mp4', contentType: 'video/mp4', url: 'https://media.test/repair-video.mp4' }] }], total: deleted ? 0 : 1, page: 1, pageSize: 20 } });
    if (pathname === '/api/admin/stories' && req.method() === 'POST') {
      expect(req.postDataJSON()).toEqual({ id: 'story-1', action: 'delete', confirmation: 'DELETE' });
      deleted = true;
      return route.fulfill({ json: { ok: true } });
    }
    return route.abort();
  });
  await page.goto('http://story.test/');
  async function loadAdmin(editor = false) {
    await page.evaluate(() => { (window as any).ipaceGetIdentityToken = () => Promise.resolve('token'); (window as any).ipaceIdentityUser = { uid: 'admin' }; });
    await page.addScriptTag({ path: path.resolve('src/assets/js/story-renderer.js') });
    await page.addScriptTag({ path: path.resolve('src/assets/js/' + (editor ? 'admin-member-story-edit.js' : 'admin-member-stories.js')) });
  }
  async function openStory() {
    await page.getByRole('link', { name: 'My experience', exact: true }).click();
    await page.waitForURL('**/admin/member-stories/edit/?id=story-1');
    await loadAdmin(true);
  }
  await loadAdmin();
  await openStory();
  await expect(page.locator('[data-story-list-view]')).toBeHidden();
  await expect(page.getByLabel('Markdown reference for repair-video.mp4')).toHaveValue('![Video](story-media:clip-1)');
  await page.locator('[data-story-detail] [name=title]').fill('Unsaved admin edit');
  await page.locator('[name=bodyMarkdown]').fill('## Updated heading\n\nUnsaved **bold** text');
  await page.getByRole('button', { name: 'Preview story' }).click();
  await expect(page.locator('[data-story-preview] h2', { hasText: 'Updated heading' })).toBeVisible();
  await expect(page.locator('[data-story-preview] strong')).toHaveText('bold');
  await page.getByRole('button', { name: 'Close preview' }).click();
  page.once('dialog', dialog => dialog.dismiss());
  await page.getByRole('button', { name: 'Back to experiences' }).click();
  await expect(page.locator('[data-story-list-view]')).toBeHidden();
  page.once('dialog', dialog => dialog.accept());
  await page.getByRole('button', { name: 'Back to experiences' }).click();
  await page.waitForURL('**/admin/member-stories/');
  await loadAdmin();
  await expect(page.locator('[data-story-list-view]')).toBeVisible();
  await openStory();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await page.getByLabel('Type DELETE to confirm').fill('delete');
  await page.getByRole('button', { name: 'Confirm deletion' }).click();
  await expect(page.getByText('Type DELETE to confirm.')).toBeVisible();
  expect(deleted).toBe(false);
  await page.getByLabel('Type DELETE to confirm').fill('DELETE');
  await page.getByRole('button', { name: 'Confirm deletion' }).click();
  await page.waitForURL('**/admin/member-stories/');
  await loadAdmin();
  await expect(page.getByText('No experiences match these filters.')).toBeVisible();
  expect(deleted).toBe(true);
});

test('admin must confirm before soft-deleting selected experiences', async ({ page }) => {
  let deleted = false;
  await page.route('http://story.test/**', async route => {
    const req = route.request();
    const pathname = new URL(req.url()).pathname;
    if (pathname === '/') return route.fulfill({ contentType: 'text/html', body: '<main data-admin-stories></main>' });
    if (pathname === '/api/admin/stories' && req.method() === 'GET') return route.fulfill({ json: { stories: deleted ? [] : [{ id: 'story-1', title: 'First experience', status: 'draft' }, { id: 'story-2', title: 'Second experience', status: 'submitted' }], total: deleted ? 0 : 2, page: 1, pageSize: 20 } });
    if (pathname === '/api/admin/stories' && req.method() === 'POST') {
      expect(req.postDataJSON()).toEqual({ action: 'delete', ids: ['story-1', 'story-2'], confirmation: 'DELETE' });
      deleted = true;
      return route.fulfill({ json: { ok: true, failed: [] } });
    }
    return route.abort();
  });
  await page.goto('http://story.test/');
  await page.evaluate(() => { (window as any).ipaceGetIdentityToken = () => Promise.resolve('token'); });
  await page.addScriptTag({ path: path.resolve('src/assets/js/story-renderer.js') });
  await page.addScriptTag({ path: path.resolve('src/assets/js/admin-member-stories.js') });
  await page.getByLabel('Select First experience').check();
  await page.getByLabel('Select Second experience').check();
  await page.getByRole('button', { name: 'Delete selected' }).click();
  await page.getByLabel('Type DELETE to delete selected experiences').fill('delete');
  await page.getByRole('button', { name: 'Confirm selected deletion' }).click();
  await expect(page.getByText('Type DELETE to confirm.')).toBeVisible();
  expect(deleted).toBe(false);
  await page.getByLabel('Type DELETE to delete selected experiences').fill('DELETE');
  await page.getByRole('button', { name: 'Confirm selected deletion' }).click();
  await expect(page.getByText('No experiences match these filters.')).toBeVisible();
  expect(deleted).toBe(true);
});

test('dismissing a survey notice does not hide a new survey', async ({ page }) => {
  let dismissed: string[] = [];
  let hasSurvey = false;
  await page.route('http://story.test/**', async route => {
    const req = route.request();
    const pathname = new URL(req.url()).pathname;
    if (pathname === '/') return route.fulfill({ contentType: 'text/html', body: '<main data-auth-container><section data-member-survey-summary></section></main>' });
    if (pathname === '/api/member/notifications') {
      if (req.method() === 'POST') dismissed.push(req.postDataJSON().id);
      return route.fulfill({ json: { dismissed } });
    }
    if (pathname === '/api/member/surveys') return route.fulfill({ json: { surveys: hasSurvey ? [{ canRespond: true, survey: { id: 'new-survey', title: 'New survey' } }] : [{ canRespond: true, survey: { id: 'first', title: 'First survey' } }] } });
    return route.abort();
  });
  await page.goto('http://story.test/');
  await page.evaluate(() => {
    (window as any).ipaceGetIdentityToken = () => Promise.resolve('token');
    (window as any).firebase = { auth: () => ({ currentUser: { getIdToken: () => Promise.resolve('token') } }) };
  });
  await page.addScriptTag({ path: path.resolve('src/assets/js/member-notifications.js') });
  await page.addScriptTag({ path: path.resolve('src/assets/js/surveys.js') });
  await page.evaluate(() => document.dispatchEvent(new CustomEvent('member:data')));
  const notice = page.locator('[data-member-survey-summary]');
  await expect(notice).toContainText('First survey');
  await notice.getByRole('button', { name: 'Dismiss this notice' }).click();
  await expect(notice).toBeHidden();
  expect(dismissed).toEqual(['survey:open:first']);
  hasSurvey = true;
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expect(notice).toBeVisible();
  await expect(notice).toContainText('New survey');
});

test('members with stories open a separate editor and return to their list', async ({ page }) => {
  await page.route('https://story.test/**', async route => {
    const pathname = new URL(route.request().url()).pathname;
    if (pathname === '/' || pathname === '/member/stories/') return route.fulfill({ contentType: 'text/html', body: '<main data-member-stories data-view="list"></main>' });
    if (pathname === '/member/stories/edit/') return route.fulfill({ contentType: 'text/html', body: '<main data-member-stories data-view="editor"></main>' });
    return route.fulfill({ json: { eligible: true, displayName: 'Owner', vehicles: [{ id: 'car', vehicle: {} }], stories: [{ id: 'story-1', title: 'First story', status: 'draft', bodyMarkdown: 'Existing experience' }], limits: { images: 5, videos: 2, totalBytes: 524288000 } } });
  });
  await page.goto('https://story.test/');
  async function loadMember() {
    await page.evaluate(() => { (window as any).ipaceGetIdentityToken = () => Promise.resolve('token'); (window as any).ipaceIdentityUser = {}; });
    await page.addScriptTag({ path: path.resolve('src/assets/js/member-stories.js') });
  }
  await loadMember();
  await expect(page.getByText('First story')).toBeVisible();
  await expect(page.locator('[data-story-form]')).toHaveCount(0);
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await page.waitForURL('**/member/stories/edit/?id=*');
  await loadMember();
  await expect(page.locator('[data-story-editor]')).toContainText('Existing experience');
  await expect(page.getByText('First story', { exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Back to experiences' }).click();
  await page.waitForURL('**/member/stories/');
  await loadMember();
  await page.getByRole('button', { name: 'Write a new experience' }).click();
  await page.waitForURL('**/member/stories/edit/?id=*');
  await loadMember();
  await expect(page.locator('[data-story-editor]')).toBeEmpty();
  await page.locator('[data-story-editor]').fill('Unsaved change');
  page.once('dialog', dialog => dialog.dismiss());
  await page.getByRole('button', { name: 'Back to experiences' }).click();
  await expect(page.locator('[data-story-editor]')).toContainText('Unsaved change');
  page.once('dialog', dialog => dialog.accept());
  await page.getByRole('button', { name: 'Back to experiences' }).click();
  await page.waitForURL('**/member/stories/');
  await loadMember();
  await expect(page.getByText('First story')).toBeVisible();
});


test('the example story retains its image and video positions in preview', async ({ page }) => {
  const saves: any[] = [];
  let mediaNumber = 0;
  await page.route('http://story.test/**', async route => {
    const request = route.request();
    const pathname = new URL(request.url()).pathname;
    if (pathname === '/') return route.fulfill({ contentType: 'text/html', body: '<main data-member-stories data-view="editor"></main>' });
    if (pathname === '/api/member/stories' && request.method() === 'POST') { saves.push(request.postDataJSON()); return route.fulfill({ json: { story: { id: 'draft' } } }); }
    if (pathname === '/api/member/story-upload') { mediaNumber++; return route.fulfill({ json: { mediaId: 'media-' + mediaNumber, uploadUrl: 'http://story.test/upload', contentType: request.postDataJSON().contentType } }); }
    if (pathname === '/upload' || pathname === '/api/member/story-upload-complete') return route.fulfill({ json: { ok: true } });
    return route.fulfill({ json: { eligible: true, displayName: 'Owner', vehicles: [{ id: 'car', vehicle: {} }], stories: [], limits: { images: 5, videos: 2, totalBytes: 524288000 } } });
  });
  await page.goto('http://story.test/?id=12345678-1234-4123-a123-123456789012');
  await page.evaluate(() => { (window as any).ipaceGetIdentityToken = () => Promise.resolve('token'); (window as any).ipaceIdentityUser = {}; });
  await page.addScriptTag({ path: path.resolve('src/assets/js/story-renderer.js') });
  await page.addScriptTag({ path: path.resolve('src/assets/js/member-stories.js') });
  const root = page.locator('[data-member-stories]');
  const { body, placements } = prepareStoryExample(fs.readFileSync('tests/fixtures/story-example.md', 'utf8'));
  await root.locator('[data-story-editor]').fill('Automated staging story upload test\n\n' + body);
  await root.locator('#story-media').setInputFiles([path.resolve('public/images/racing-laurel-email.png'), path.resolve('tests/fixtures/story-test.mp4')]);
  await insertStoryExampleMedia(root, placements);
  await root.getByRole('button', { name: 'Preview story' }).click();
  const types = await root.locator('[data-story-preview] .story-markdown img, [data-story-preview] .story-markdown video').evaluateAll(nodes => nodes.map(node => node.tagName));
  expect(types).toEqual(['IMG', 'VIDEO', 'IMG']);
  await expect(root.locator('[data-story-preview]')).not.toContainText('E2EMEDIAPOSITION');
  await root.getByRole('button', { name: 'Close preview' }).click();
  await root.getByRole('button', { name: 'Save draft' }).click();
  await expect.poll(() => saves.length).toBe(2);
  const saved = saves[1].bodyMarkdown as string;
  expect(Array.from(saved.matchAll(/story-media:([a-z0-9-]+)/g), match => match[1])).toEqual(['media-1', 'media-2', 'media-1']);
  const actualText = saved.replace(/!\[[^\]]*\]\(story-media:[^)]+\)/g, '').replace(/\s+/g, ' ');
  for (const paragraph of body.split(/E2EMEDIAPOSITION\d+END/)) expect(actualText).toContain(paragraph.replace(/\s+/g, ' ').trim());
});

test('admin lookup loads once, keeps deleted records read-only and restores filtered results', async ({page}) => {
  let lookups = 0;
  let latest = new URLSearchParams();
  await page.route('https://story.test/**', async route => {
    const url = new URL(route.request().url());
    if (url.pathname !== '/api/admin/stories') {
      const attr = url.pathname.endsWith('/edit/') ? 'data-admin-story-editor' : 'data-admin-stories';
      return route.fulfill({contentType:'text/html', body:'<main ' + attr + '></main>'});
    }
    expect(route.request().headers().authorization).toBe('Bearer token');
    if (url.searchParams.has('id')) {
      expect(url.search).toBe('?id=story-1');
      lookups++;
    } else latest = url.searchParams;
    return route.fulfill({json:{page:Number(latest.get('page')),hasNext:true,total:50,stories:[{id:'story-1',title:'Deleted story',status:'deleted',bodyMarkdown:'Original text'}]}});
  });
  async function load(editor = false) {
    await page.evaluate(() => {
      (window as any).ipaceIdentityUser = {uid:'reviewer'};
      (window as any).ipaceGetIdentityToken = async () => 'token';
    });
    await page.addScriptTag({path:path.resolve('src/assets/js/' + (editor ? 'admin-member-story-edit.js' : 'admin-member-stories.js'))});
  }
  await page.goto('https://story.test/admin/member-stories/');
  await load();
  await page.locator('[name=q]').fill('search');
  await page.locator('[name=status]').selectOption('deleted');
  await page.locator('[name=sort]').selectOption('title');
  await page.locator('[name=direction]').selectOption('asc');
  await page.locator('[data-page=next]').click();
  await expect(page.getByText(/Page 2 of/)).toBeVisible();
  await page.getByRole('link',{name:'Open editorial page'}).click();
  await page.waitForURL('**/edit/?id=story-1');
  await load(true);
  await page.evaluate(() => {
    document.dispatchEvent(new Event('identity:login'));
    document.dispatchEvent(new Event('admin:data'));
  });
  await expect(page.locator('[name=bodyMarkdown]')).toHaveValue('Original text');
  await expect(page.locator('[name=bodyMarkdown]')).not.toBeEditable();
  await expect(page.locator('[name=title]')).not.toBeEditable();
  await expect(page.locator('[data-action], [data-delete-story]')).toHaveCount(0);
  expect(lookups).toBe(1);
  await page.locator('[data-back-to-stories]').click();
  await page.waitForURL('**/admin/member-stories/');
  await load();
  await expect(page.getByText(/Page 2 of/)).toBeVisible();
  expect(Object.fromEntries(latest)).toMatchObject({page:'2',q:'search',status:'deleted',sort:'title',direction:'asc'});
  await page.locator('[data-select="story-1"]').check();
  await page.evaluate(() => {
    document.dispatchEvent(new Event('identity:logout'));
    (window as any).ipaceIdentityUser = {uid:'another'};
    document.dispatchEvent(new Event('identity:login'));
  });
  await expect(page.getByText(/Page 1 of/)).toBeVisible();
  await expect(page.locator('[data-select="story-1"]')).not.toBeChecked();
  expect(Object.fromEntries(latest)).toMatchObject({page:'1',q:'',status:'',sort:'updatedAt',direction:'desc'});
});

test('editor drops unsaved edits and late responses across admin sessions', async ({page}) => {
  await page.route('https://story.test/**', route => route.fulfill({contentType:'text/html',body:'<main data-admin-story-editor></main>'}));
  await page.goto('https://story.test/?id=story');
  await page.evaluate(() => {
    const w = window as any;
    w.ipaceIdentityUser = {uid:'first'};
    w.ipaceGetIdentityToken = async () => w.ipaceIdentityUser.uid;
    w.fetch = async (_url: string, options: any) => {
      const title = options.headers.Authorization;
      if (title === 'Bearer second') await new Promise(resolve => {w.release = resolve;});
      return Response.json({stories:[{id:'story',title,status:'draft'}]});
    };
  });
  await page.addScriptTag({path:path.resolve('src/assets/js/admin-member-story-edit.js')});
  const title = page.locator('[name=title]');
  await title.fill('Unsaved text');
  await page.evaluate(() => {
    (window as any).ipaceIdentityUser = {uid:'second'};
    document.dispatchEvent(new Event('identity:login'));
  });
  await page.waitForFunction(() => !!(window as any).release);
  await expect(title).toHaveCount(0);
  await page.evaluate(() => {
    document.dispatchEvent(new Event('identity:logout'));
    (window as any).ipaceIdentityUser = {uid:'third'};
    document.dispatchEvent(new Event('identity:login'));
  });
  await expect(title).toHaveValue('Bearer third');
  await page.evaluate(async () => {
    (window as any).release();
    await new Promise(resolve => setTimeout(resolve,0));
  });
  await expect(title).toHaveValue('Bearer third');
});
