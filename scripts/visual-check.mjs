/* global document, getComputedStyle, window */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { chromium } from 'playwright-core';
import { expect } from '@playwright/test';

const baseURL = (process.env.VISUAL_BASE_URL || 'http://127.0.0.1:8080').replace(/\/$/, '');
const outputDir = process.env.VISUAL_OUTPUT_DIR || 'visual-artifacts';
const executablePath = [
  process.env.CHROME_PATH,
  '/usr/bin/google-chrome',
  '/usr/bin/google-chrome-stable',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Google Chrome Canary.app/Contents/MacOS/Google Chrome Canary'
].filter(Boolean).find((candidate) => fs.existsSync(candidate));

assert.ok(executablePath, 'Chrome executable not found; set CHROME_PATH');
fs.mkdirSync(outputDir, { recursive: true });

let siteReady = false;
for (let attempt = 0; attempt < 30; attempt += 1) {
  try {
    const response = await fetch(baseURL + '/admin/outreach/');
    if (response.ok) { siteReady = true; break; }
  } catch {
    // The Eleventy server may still be starting.
  }
  await new Promise((resolve) => setTimeout(resolve, 1000));
}
assert.equal(siteReady, true, `site did not become ready at ${baseURL}`);
const browser = await chromium.launch({ executablePath, headless: true });
const expectedAdminDestinations = [
  '/admin/',
  '/admin/support/',
  '/admin/members/',
  '/admin/stats/',
  '/admin/evidence-dashboard/',
  '/admin/member-stories/',
  '/admin/press/',
  '/admin/outreach/',
  '/admin/email-campaigns/',
  '/admin/marketing-messages/',
  '/admin/instagram-campaigns/',
  '/admin/surveys/'
];
const serviceProviders = JSON.parse(fs.readFileSync('src/assets/data/jaguar-uk-service-providers.json', 'utf8')).providers;
const providerFixture = serviceProviders.find((provider) => provider.name && provider.postcode && provider.town && provider.county && Array.isArray(provider.addressLines) && provider.addressLines[0]);
assert.ok(providerFixture, 'service-provider fixture needs name, postcode, town, county, and address data');
const escapeRegExp = (value) => String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

async function revealAdminState(page) {
  await page.evaluate(function () {
    document.querySelectorAll('[data-requires-auth]').forEach(function (element) {
      element.style.display = '';
    });
    document.querySelectorAll('[data-requires-admin]').forEach(function (element) {
      element.style.display = '';
    });
    document.querySelectorAll('[data-requires-guest]').forEach(function (element) {
      element.style.display = 'none';
    });
    document.querySelectorAll('#identity-login-btn, #identity-mobile-header-login-btn, #identity-mobile-login-btn').forEach(function (element) {
      element.style.display = 'none';
    });
    document.querySelectorAll('#identity-logout-btn, #identity-mobile-logout-btn').forEach(function (element) {
      element.style.display = '';
    });
    document.querySelectorAll('[data-admin-content]').forEach(function (element) {
      element.hidden = false;
    });
    document.querySelectorAll('[data-auth-pending], [data-auth-login-gate], [data-admin-only-gate]').forEach(function (element) {
      element.hidden = true;
    });
    document.querySelectorAll('.cookie-notice').forEach(function (element) {
      element.hidden = true;
    });
  });
}

async function mockMemberPresentation(page) {
  await page.route('**/api/member/features', (route) => route.fulfill({
    contentType: 'application/json',
    body: JSON.stringify({ features: { 'owners-stories': true } })
  }));
  await page.route('**/api/member/notifications', (route) => route.fulfill({
    contentType: 'application/json',
    body: route.request().method() === 'GET' ? JSON.stringify({ dismissed: [] }) : JSON.stringify({ dismissed: 'ok' })
  }));
}

async function assertAdminBreadcrumb(page, currentLabel) {
  const breadcrumb = page.locator('.site-context-nav');
  assert.equal(await breadcrumb.isVisible(), true);
  assert.equal(await breadcrumb.getAttribute('aria-label'), 'Admin breadcrumb');
  assert.equal(await breadcrumb.locator('.site-context-nav__current').textContent(), currentLabel);
  assert.equal(await breadcrumb.locator('.site-context-nav__current').getAttribute('aria-current'), 'page');
  assert.equal(await breadcrumb.locator('.site-context-nav__list').evaluate((element) => {
    const items = Array.from(element.children).map((item) => item.getBoundingClientRect());
    const firstCentre = items[0].top + (items[0].height / 2);
    return items.every((item) => Math.abs((item.top + (item.height / 2)) - firstCentre) < 1);
  }), true, 'admin breadcrumbs must remain on one line');
}

async function checkDesktopAdminHeader() {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  await page.goto(baseURL + '/admin/outreach/', { waitUntil: 'load' });
  await revealAdminState(page);
  await assertAdminBreadcrumb(page, 'Facebook outreach');

  const header = page.locator('.site-header');
  const primary = page.locator('.site-header__inner');
  const title = page.locator('.page-header');
  const admin = page.locator('.site-header__actions a[href="/admin/"][data-requires-admin]');
  await admin.waitFor({ state: 'visible' });
  assert.equal(await admin.textContent(), 'Admin');
  assert.equal(await page.locator('.site-admin-nav').count(), 0);
  assert.equal(await page.locator('#identity-user-display').count(), 0);
  assert.equal(await page.locator('.site-header__actions [data-requires-auth] > a[href="/member/account/"]').textContent(), 'My Account');

  const headerBox = await header.boundingBox();
  const primaryBox = await primary.boundingBox();
  const titleBox = await title.boundingBox();
  assert.ok(headerBox && primaryBox && titleBox);
  assert.ok(headerBox.height <= 125, 'admin breadcrumb must keep the shared header compact');
  assert.ok(titleBox.y >= headerBox.y + headerBox.height, 'page title must start below the header');
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), true);
  await page.screenshot({ path: path.join(outputDir, 'admin-outreach-desktop.png'), fullPage: true });
  await page.close();
}

async function checkMobileAdminDrawer() {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await page.goto(baseURL + '/admin/outreach/', { waitUntil: 'networkidle' });
  await assertAdminBreadcrumb(page, 'Facebook outreach');
  assert.equal(await page.locator('#identity-mobile-header-login-btn').isVisible(), true);
  await page.locator('#mobile-menu-toggle').click();
  assert.equal(await page.locator('#identity-mobile-login-btn').isVisible(), true);
  assert.equal(await page.locator('.mobile-nav__admin').count(), 0);
  assert.equal(await page.locator('.mobile-nav__identity a[href="/admin/"]').isVisible(), false);
  const mobileLogin = page.locator('#identity-mobile-login-btn');
  assert.equal(await mobileLogin.isVisible(), true, 'signed-out mobile navigation must show Sign in');
  assert.equal(await mobileLogin.evaluate((element) => getComputedStyle(element).color), 'rgb(255, 255, 255)');
  assert.equal(await page.locator('.mobile-nav__identity-label').textContent(), 'Member');
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), true);
  await page.screenshot({ path: path.join(outputDir, 'admin-outreach-mobile.png'), fullPage: true });
  await revealAdminState(page);
  assert.equal(await page.locator('.mobile-nav__identity [data-requires-auth] > a[href="/member/account/"]').textContent(), 'My Account');
  await page.locator('[aria-controls="mobile-account"]').click();
  await expect(page.locator('.mobile-nav__identity a[href="/member/dashboard/"]')).toBeVisible();
  assert.equal(await page.locator('.mobile-nav__identity a[href="/admin/"]').isVisible(), true);
  assert.equal(await page.locator('#identity-mobile-logout-btn').isVisible(), true);
  assert.equal(await page.locator('#identity-mobile-header-login-btn').isVisible(), false);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), true);
  await page.screenshot({ path: path.join(outputDir, 'admin-outreach-mobile-signed-in.png'), fullPage: true });
  await page.close();
}

async function checkCampaignControls(viewport, screenshotName) {
  const page = await browser.newPage({ viewport });
  await page.route('**/api/admin/reengagement-preview', (route) => route.fulfill({
    contentType: 'application/json',
    body: JSON.stringify({
      campaignId: 'registration-reminder-visual',
      eligible: 12,
      sent: 0,
      failed: 0,
      remaining: 12,
      emailPreview: {
        subject: 'Finish joining the I-PACE Owners group',
        html: '<!doctype html><html><body><h1>Finish joining</h1></body></html>',
        text: 'Finish joining'
      }
    })
  }));
  await page.goto(baseURL + '/admin/email-campaigns/', { waitUntil: 'load' });
  await revealAdminState(page);
  await assertAdminBreadcrumb(page, 'Registration reminders');
  await page.evaluate(() => {
    window.firebase = { auth: () => ({ currentUser: { getIdToken: async () => 'visual-admin-token' } }) };
  });
  assert.equal(await page.locator('[data-email-campaign]').count(), 1);
  assert.equal(await page.locator('[data-custom-email-campaign]').count(), 0);
  const reminderButton = page.locator('[data-campaign-send-button]');
  assert.equal(await reminderButton.isVisible(), true);
  assert.equal(await reminderButton.isDisabled(), true);
  await page.locator('[data-campaign-preview]').click();
  await page.frameLocator('[data-campaign-email-html]').getByText('Finish joining').waitFor({ state: 'visible' });
  assert.equal(await reminderButton.isDisabled(), false);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), true);
  await page.screenshot({ path: path.join(outputDir, screenshotName), fullPage: true });
  await page.close();
  if (baseURL.includes('legacy-campaign-checks')) {

  const placeholders = [
    'membersJoined', 'membersVerified', 'memberFirstName', 'memberLastName', 'memberTittle',
    'memberTitle', 'memberJoined', 'memberVerified', 'memberVehicles',
    'vehiclesRegisteredCount', 'vehiclesSoHReadingsCount', 'serviceFaultRecordsCount'
  ];
  await page.route('**/api/admin/email-campaign-history', (route) => route.fulfill({
    contentType: 'application/json',
    body: JSON.stringify({
      placeholders,
      feedbackAvailable: true,
      feedbackRefreshedAt: '2026-07-27T12:05:00Z',
      campaigns: [{
        campaignId: 'email-campaign_example',
        kind: 'custom-member',
        name: 'July member update',
        subject: 'A member update for {{memberFirstName}}',
        markdown: 'Hi {{memberFirstName}},\n\nWe now have {{membersJoined}} members.',
        status: 'sending',
        eligible: 389,
        sent: 371,
        delivered: 360,
        opened: 244,
        clicked: 91,
        awaitingDelivery: 3,
        bounced: 4,
        suppressed: 1,
        providerFailed: 0,
        delayed: 3,
        complained: 1,
        undeliverable: 5,
        failed: 1,
        remaining: 18,
        batchCount: 38,
        updatedAt: '2026-07-24T12:00:00Z'
      }]
    })
  }));
  await page.route('**/api/admin/jlr-contact-preview', (route) => route.fulfill({
    contentType: 'application/json',
    body: JSON.stringify({
      campaignId: 'jlr-contact-staging-2026-08-13',
      eligible: 412,
      sent: 0,
      batchSent: 0,
      remaining: 412,
      emailPreview: {
        subject: 'We have contact with Jaguar Land Rover',
        html: '<!doctype html><html lang="en"><body><h1>We have contact with Jaguar Land Rover</h1><p>We have made initial contact with Jaguar Land Rover.</p></body></html>',
        text: 'We have made initial contact with Jaguar Land Rover.'
      }
    })
  }));
  await page.route('**/api/admin/survey-campaign-preview', (route) => route.fulfill({
    contentType: 'application/json',
    body: JSON.stringify({
      campaignId: 'survey-september-2026-staging-2026-09-05',
      eligible: 412,
      sent: 0,
      batchSent: 0,
      remaining: 412,
      emailPreview: {
        subject: 'Have your say before our September meeting with JLR',
        html: '<!doctype html><html lang="en"><body><h1>Preferred outcomes — September meeting</h1><p>Our founding member will meet Jaguar Land Rover the day after this survey closes.</p></body></html>',
        text: 'Preferred outcomes — September meeting\n\nOur founding member will meet Jaguar Land Rover the day after this survey closes.'
      }
    })
  }));
  await page.route('**/api/admin/custom-campaign-preview', (route) => route.fulfill({
    contentType: 'application/json',
    body: JSON.stringify({
      campaignId: 'email-campaign_preview',
      sourceCampaignId: 'email-campaign_example',
      name: 'July member update — rerun',
      eligible: 389,
      sent: 0,
      failed: 0,
      batchSent: 0,
      remaining: 389,
      emailPreview: {
        subject: 'A member update for Alex',
        html: '<!doctype html><html lang="en"><body style="font-family:Arial;background:#f7f8fb;padding:24px"><main style="max-width:600px;margin:auto;background:white;padding:32px"><h1 style="color:#12324a">A member update for Alex</h1><p>Hi Alex,</p><p>We now have 412 members.</p></main></body></html>',
        text: 'Hi Alex,\n\nWe now have 412 members.'
      }
    })
  }));
  await page.route('**/api/admin/all-members-drive-preview', (route) => route.fulfill({
    contentType: 'application/json',
    body: JSON.stringify({
      campaignId: 'all-members-drive-staging-2026-07-27',
      eligible: 412,
      registered: 0,
      sent: 0,
      batchSent: 0,
      remaining: 412,
      emailPreview: {
        subject: 'Thanks for joining — help us reach 1,000 I-PACE owners',
        html: '<!doctype html><html lang="en"><body style="font-family:Arial;background:#f7f8fb;padding:24px"><main style="max-width:600px;margin:auto;background:white;padding:32px"><h1 style="color:#12324a">Thank you for joining and adding your voice</h1><p>We launched on 17 July—less than two weeks ago.</p><p>I-PACE owners are stronger together.</p><h2>Suggested text to share</h2><p>Own an I-PACE? Add your voice and help us reach 1,000 members. Free to join: https://ipace-owners.org/</p><p><a href="https://www.facebook.com/">Facebook</a> <a href="https://wa.me/">WhatsApp</a></p></main></body></html>',
        text: 'Thank you for joining and adding your voice. We launched on 17 July—less than two weeks ago.\\n\\nI-PACE owners are stronger together.\\n\\nSuggested text to share\\n\\nOwn an I-PACE? Add your voice and help us reach 1,000 members. Free to join: https://ipace-owners.org/'
      }
    })
  }));
  await page.goto(baseURL + '/admin/email-campaigns/', { waitUntil: 'load' });
  await revealAdminState(page);
  await assertAdminBreadcrumb(page, 'Email campaigns');
  await page.evaluate(() => {
    window.firebase = { auth: () => ({ currentUser: { getIdToken: async () => 'visual-admin-token' } }) };
  });
  assert.equal(await page.locator('[data-email-campaign]').count(), 5);
  assert.equal(await page.locator('[data-custom-email-campaign]').count(), 1);
  assert.equal(await page.locator('[data-custom-placeholder]').count(), 12);
  if (viewport.width < 640) {
    assert.equal(await page.locator('[data-campaign-tab]').evaluateAll((tabs) => tabs.every((tab) => {
      const rect = tab.getBoundingClientRect();
      return rect.left >= 0 && rect.right <= document.documentElement.clientWidth;
    })), true, 'all campaign tabs must be fully visible on mobile');
  }
  assert.equal(await page.locator('[data-campaign-tab="registration"]').getAttribute('aria-selected'), 'true');
  assert.equal(await page.locator('[data-campaign-panel="registration"]').isVisible(), true);
  assert.equal(await page.locator('[data-campaign-panel="freeform"]').isVisible(), false);
  await page.locator('[data-campaign-tab="jlr-contact"]').click();
  assert.equal(await page.locator('[data-campaign-panel="jlr-contact"]').isVisible(), true);
  await page.locator('[data-campaign-panel="jlr-contact"] [data-campaign-preview]').click();
  await page.frameLocator('[data-campaign-panel="jlr-contact"] [data-campaign-email-html]').getByText('We have contact with Jaguar Land Rover').waitFor({ state: 'visible' });
  assert.equal(await page.locator('[data-campaign-panel="jlr-contact"] [data-campaign-send-button]').isDisabled(), false,
    'JLR Contact send controls must unlock only after preview');
  await page.locator('[data-campaign-tab="september-survey"]').click();
  assert.equal(await page.locator('[data-campaign-panel="september-survey"]').isVisible(), true);
  await page.locator('[data-campaign-panel="september-survey"] [data-campaign-preview]').click();
  await page.frameLocator('[data-campaign-panel="september-survey"] [data-campaign-email-html]').getByText('Preferred outcomes — September meeting').waitFor({ state: 'visible' });
  assert.equal(await page.locator('[data-campaign-panel="september-survey"] [data-campaign-send-button]').isDisabled(), false,
    'September Survey send controls must unlock only after preview');
  await page.locator('[data-campaign-open-tab="freeform"]').click();
  assert.equal(await page.locator('[data-campaign-tab="freeform"]').getAttribute('aria-selected'), 'true');
  assert.equal(await page.locator('[data-custom-campaign-markdown]').isVisible(), true);
  assert.equal(await page.locator('[data-custom-campaign-send-button]').isDisabled(), true);
  await page.locator('[data-campaign-history-refresh]').click();
  await page.locator('.email-campaign-history__item').waitFor({ state: 'visible' });
  assert.equal(await page.locator('.email-campaign-history__item').count(), 1);
  assert.equal(await page.locator('.email-campaign-history__item button').count(), 1);
  await page.locator('.email-campaign-history__item details summary').click();
  assert.equal(await page.locator('.email-campaign-history__item .email-campaign-history__secondary-stats').isVisible(), true);
  await page.locator('.email-campaign-history__item .btn--secondary').getByText('Tweak and rerun').click();
  assert.equal(await page.locator('[data-custom-campaign-name]').inputValue(), 'July member update — rerun');
  await page.locator('[data-custom-campaign-preview]').click();
  await page.locator('[data-custom-campaign-email-preview]').waitFor({ state: 'visible' });
  await page.waitForFunction(() => !document.querySelector('[data-custom-campaign-send-button]').disabled);
  assert.equal(await page.locator('[data-custom-campaign-send-button]').isDisabled(), false);
  await page.locator('[data-custom-campaign-subject]').fill('A revised member update');
  assert.equal(await page.locator('[data-custom-campaign-send-button]').isDisabled(), true, 'editing must invalidate the preview');
  await page.locator('[data-custom-campaign-preview]').click();
  await page.waitForFunction(() => !document.querySelector('[data-custom-campaign-send-button]').disabled);
  await page.frameLocator('[data-custom-campaign-email-html]').locator('h1').waitFor({ state: 'visible' });
  assert.equal(await page.locator('[data-custom-campaign-send-button]').isDisabled(), false);
  const buttons = page.locator('[data-campaign-send-button]');
  assert.equal(await buttons.count(), 5);
  for (let index = 0; index < await buttons.count(); index += 1) {
    const button = buttons.nth(index);
    const panelName = await button.locator('xpath=ancestor::*[@data-campaign-panel]').getAttribute('data-campaign-panel');
    if (panelName === 'jlr-contact' || panelName === 'september-survey') continue;
    await page.locator(`[data-campaign-tab="${panelName}"]`).focus();
    await page.keyboard.press('Enter');
    await button.scrollIntoViewIfNeeded();
    assert.equal(await button.isVisible(), true, 'send controls must be visible before preview');
    assert.equal(await button.isDisabled(), true, 'send controls must remain disabled before preview');
    assert.ok(Number(await button.evaluate((element) => getComputedStyle(element).opacity)) < 0.8, 'disabled send controls must look disabled');
  }
  await page.locator('[data-campaign-tab="registration"]').focus();
  await page.keyboard.press('ArrowRight');
  assert.equal(await page.locator('[data-campaign-tab="referral"]').getAttribute('aria-selected'), 'true');
  assert.equal(await page.locator('[data-campaign-panel="referral"]').isVisible(), true);
  await page.keyboard.press('End');
  assert.equal(await page.locator('[data-campaign-tab="freeform"]').getAttribute('aria-selected'), 'true');
  await page.locator('[data-campaign-tab="registration"]').focus();
  await page.keyboard.press('Enter');
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), true);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: path.join(outputDir, screenshotName), fullPage: true });
  assert.equal(
    await page.locator('.email-campaign-history__item').evaluate((element) => element.getBoundingClientRect().right <= document.documentElement.clientWidth),
    true,
    'campaign history must fit within the viewport'
  );
  await page.locator('[data-campaign-tab="freeform"]').focus();
  await page.keyboard.press('Enter');
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: path.join(outputDir, screenshotName.replace('.png', '-freeform.png')), fullPage: true });
  await page.locator('[data-campaign-tab="member-drive"]').focus();
  await page.keyboard.press('Enter');
  await page.locator('[data-campaign-panel="member-drive"] [data-campaign-preview]').click();
  await page.frameLocator('[data-campaign-panel="member-drive"] [data-campaign-email-html]').getByText('Suggested text to share').waitFor({ state: 'visible' });
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: path.join(outputDir, screenshotName.replace('.png', '-member-drive.png')), fullPage: true });
  await page.close();
  }
}

async function checkAdminDashboard() {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  await page.route('**/api/admin/campaign-summary', (route) => route.fulfill({
    contentType: 'application/json',
    body: JSON.stringify({
      email: { available: true, runs: 4, sent: 412, delivered: 401, opened: 278, clicked: 103, awaitingDelivery: 3, bounced: 4, suppressed: 1, providerFailed: 0, delayed: 3, undeliverable: 5, failed: 1, remaining: 8 },
      instagram: { available: true, runs: 3, published: 2, drafts: 1, views: 3200, reach: 2400, totalInteractions: 186 },
      facebook: { available: false, message: 'Manual outreach only. Facebook Page Insights are not connected.' }
    })
  }));
  await page.goto(baseURL + '/admin/', { waitUntil: 'networkidle' });
  await page.evaluate(() => {
    window.firebase = { auth: () => ({ currentUser: { getIdToken: async () => 'visual-admin-token' } }) };
  });
  await revealAdminState(page);
  await assertAdminBreadcrumb(page, 'Dashboard');
  const intro = await page.locator('.admin-dashboard-tools-intro p').last().boundingBox();
  const tiles = await page.locator('.admin-dashboard-grid').boundingBox();
  assert.equal(intro.width, tiles.width, 'Admin introduction spans the tiles');
  assert.equal(await page.locator('.admin-dashboard-grid .card').count(), expectedAdminDestinations.length - 1);
  assert.equal(await page.locator('.admin-dashboard-grid .admin-tool-logo svg').count(), expectedAdminDestinations.length - 1);
  assert.equal(await page.locator('.admin-dashboard-grid .btn--primary').count(), expectedAdminDestinations.length - 1);
  assert.deepEqual(await page.locator('.admin-dashboard-grid .btn').allTextContents(), [
    'Open Support', 'Manage members', 'View statistics', 'Review evidence', 'Review experiences', 'Manage coverage', 'Facebook Assistant', 'Registration Reminders', 'Mass Mailings', 'Instagram Campaigns', 'Member Surveys'
  ]);
  assert.deepEqual(await page.locator('.admin-dashboard-grid a').evaluateAll((links) => links.map((link) => link.getAttribute('href'))), expectedAdminDestinations.slice(1));
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), true);
  await page.screenshot({ path: path.join(outputDir, 'admin-dashboard-desktop.png'), fullPage: true });
  await page.goto(baseURL + '/admin/stats/', { waitUntil: 'networkidle' });
  await page.evaluate(() => { window.firebase = { auth: () => ({ currentUser: { getIdToken: async () => 'visual-admin-token' } }) }; });
  await revealAdminState(page);
  await page.locator('[data-campaign-summary-refresh]').click();
  await page.locator('.campaign-summary-card').first().waitFor({ state: 'visible' });
  assert.equal(await page.locator('.campaign-summary-card').count(), 3);
  await page.screenshot({ path: path.join(outputDir, 'admin-statistics-desktop.png'), fullPage: true });
  await page.close();
}

async function checkMemberStories(viewport, screenshotName) {
  const page = await browser.newPage({ viewport });
  await mockMemberPresentation(page);
  await page.route('**/api/member/stories', (route) => route.fulfill({ contentType: 'application/json', body: JSON.stringify({
    eligible: true,
    displayName: 'Alex',
    limits: { images: 5, videos: 2, totalBytes: 262144000 },
    vehicles: [{ id: 'vehicle-1', vehicle: { registration: 'AB12 CDE', modelYear: '2020' } }, { id: 'vehicle-2', vehicle: { registration: 'XY34 ZZZ', modelYear: '2022' } }],
    serviceEvents: [{ id: 'event-1', vehicleId: 'vehicle-1', occurredAt: '2026-05-04', eventType: 'executive-office-contact', title: 'Executive Office escalation' }],
    sohReadings: [{ id: 'soh-1', vehicleId: 'vehicle-1', battery: { measuredAt: '2026-04-10', stateOfHealth: 78 } }],
    stories: [
      { id: 'story-1', title: 'Three modules and still waiting', bodyMarkdown: 'My I-PACE needed three battery modules replaced. One replacement later failed again and I am still waiting for a lasting resolution.', displayName: 'Alex Owner', status: 'needs-member-clarification', memberMessage: 'Please add the date of the replacement-module failure.', consent: { website: true, thirdParty: true, copyright: true, truthful: true }, evidence: { vehicleId: 'vehicle-1', serviceEventIds: ['event-1'], sohReadingIds: ['soh-1'] }, media: [{ id: 'photo-1', name: 'battery-warning.png', contentType: 'image/png', status: 'ready', url: '/images/racing-laurel-email.png' }] },
      { id: 'story-2', slug: 'published-experience', title: 'A published experience', bodyMarkdown: 'Published story.', displayName: 'Alex', status: 'published', publishedAt: '2026-10-28T12:00:00Z', consent: {}, evidence: {}, media: [] }
    ]
  }) }));
  await page.goto(baseURL + '/member/stories/', { waitUntil: 'networkidle' });
  async function revealMember() {
    await page.evaluate(() => {
      window.ipaceGetIdentityToken = async () => 'visual-member-token';
      document.dispatchEvent(new CustomEvent('identity:login'));
    });
    await page.locator('[data-new-story], [data-story-form]').waitFor({ state: 'attached' });
    await page.evaluate(() => {
      document.querySelectorAll('[data-auth-content]').forEach((element) => { element.hidden = false; });
      document.querySelectorAll('[data-auth-pending], [data-auth-login-gate], .cookie-notice').forEach((element) => { element.hidden = true; });
    });
  }
  await revealMember();
  await page.getByRole('button', { name: 'Write a new experience' }).waitFor({ state: 'visible' });
  assert.equal(await page.getByText('Published 28/10/2026').count(), 1);
  assert.equal(await page.getByRole('link', { name: 'View published experience' }).getAttribute('href'), '/member-stories/published-experience/');
  await page.screenshot({ path: path.join(outputDir, screenshotName.replace('.png', '-list.png')), fullPage: true });
  await page.getByRole('button', { name: 'Write a new experience' }).click();
  await page.waitForURL(/\/member\/stories\/edit\/\?id=/);
  await revealMember();
  await expect(page.locator('[data-story-form]')).toHaveAttribute('data-story-id', new URL(page.url()).searchParams.get('id'));
  await page.locator('[data-story-form]').waitFor({ state: 'visible' });
  await page.locator('[name="vehicleId"]').selectOption('vehicle-1', { force: true });
  await page.locator('#story-media').setInputFiles([
    { name: 'owner-photo.png', mimeType: 'image/png', buffer: fs.readFileSync('public/images/racing-laurel-email.png') },
    { name: 'owner-video.mp4', mimeType: 'video/mp4', buffer: fs.readFileSync('tests/fixtures/story-test.mp4') }
  ]);
  await page.locator('[data-story-media-previews] img').waitFor({ state: 'visible' });
  assert.equal(await page.locator('[data-story-media-previews] img').evaluate((image) => image.src.startsWith('blob:') && image.naturalWidth > 1), true);
  assert.equal(await page.locator('[name="title"]').count(), 0);
  assert.equal(await page.locator('[data-story-editor]').count(), 1);
  assert.equal(await page.getByRole('link', { name: 'My Account' }).count() > 0, true);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), true);
  await page.screenshot({ path: path.join(outputDir, screenshotName), fullPage: true });
  await page.locator('[data-story-editor]').fill('A story about my I-PACE.');
  // A late member snapshot must not replace draft text or selected media.
  await page.evaluate(() => {
    document.dispatchEvent(new CustomEvent('member:data'));
  });
  await page.getByRole('button', { name: 'Insert video' }).click();
  await expect(page.locator('[data-story-editor] video')).toHaveCount(1);
  await expect(page.locator('[data-story-editor]')).toContainText('A story about my I-PACE.');
  await page.getByRole('button', { name: 'Preview story' }).click();
  await page.screenshot({ path: path.join(outputDir, screenshotName.replace('.png', '-preview.png')), fullPage: true });
  await page.getByRole('button', { name: 'Close preview' }).click();
  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: 'Back to experiences' }).click();
  await page.waitForURL('**/member/stories/');
  await revealMember();
  await page.getByRole('button', { name: 'Edit' }).click();
  await page.waitForURL('**/member/stories/edit/?id=story-1');
  await revealMember();
  const insertImage = page.getByRole('button', { name: 'Insert image' });
  await insertImage.waitFor({ state: 'visible' });
  await insertImage.click();
  assert.equal(await page.locator('[data-story-editor] img[data-story-media-id="photo-1"]').count(), 1);
  await page.close();
}

async function checkAdminMemberStories(viewport, screenshotName) {
  const page = await browser.newPage({ viewport });
  await page.route('**/api/admin/stories**', (route) => route.fulfill({ contentType: 'application/json', body: JSON.stringify({
    promptVersion: 'member-story-editor-v1', impact: { 'story-1': { readers: 42, views: 57, engaged: 31, ctas: 9, shares: 6, registrations: 3, sharePlatforms: { facebook: 3, instagram: 2, copy: 1 } } }, stories: [{
      id: 'story-1', title: 'Three modules and still waiting', bodyMarkdown: 'My I-PACE needed three battery modules replaced. One replacement later failed again.', displayName: 'Alex Owner', contactName: 'Alex Owner', contactEmail: 'alex@example.com', status: 'submitted', updatedAt: '2026-10-28T14:00:00Z',
      consent: { website: true, thirdParty: true, copyright: true, truthful: true }, evidence: { vehicleLabel: 'AB12 CDE', serviceEventCount: 3, sohReadingCount: 2 }, media: [{ id: 'photo-1', name: 'battery-module.jpg', contentType: 'image/jpeg', url: '/images/jlr-response-october-2026-hero.jpg' }], memberMessage: 'Please clarify the date of the repeat failure.',
      analysis: { promptVersion: 'member-story-editor-v1', sentiment: 'frustrated', keywords: ['battery modules', 'repeat failure'], grammar: ['No corrections suggested.'], structure: ['Clarify the dates if known.'], claims: ['Three modules were replaced.'], privacyFlags: [] }
    }], page: 1, pageSize: 20, total: 1, hasNext: false, hasPrevious: false
  }) }));
  await page.goto(baseURL + '/admin/member-stories/', { waitUntil: 'networkidle' });
  await page.evaluate(() => {
    window.ipaceGetIdentityToken = async () => 'visual-admin-token';
    document.dispatchEvent(new CustomEvent('identity:login'));
  });
  await revealAdminState(page);
  await page.getByRole('link', {name:'Open editorial page'}).first().waitFor({ state: 'visible' });
  assert.ok(await page.locator('.admin-story-row p').first().evaluate(element => element.clientWidth >= 140));
  await expect(page.locator('.admin-story-filters label').filter({hasText:'Sort direction'})).toBeVisible();
  const bounds = await page.locator('.admin-story-filters input, .admin-story-filters select, [data-refresh]').evaluateAll(
    controls => controls.map(control => control.getBoundingClientRect().toJSON())
  );
  assert.equal(bounds.length, 5);
  for (const box of bounds) {
    if (viewport.width >= 1024) {
      assert.equal(box.bottom, bounds[0].bottom);
      assert.equal(box.top, bounds[0].top);
    } else if (viewport.width < 672) {
      assert.equal(box.width, bounds[0].width);
      assert.ok(box.right <= viewport.width);
    }
  }
  await page.locator('[data-select="story-1"]').check();
  assert.equal(await page.getByRole('button', { name: 'Approve selected' }).isEnabled(), true);
  await page.screenshot({ path: path.join(outputDir, screenshotName.replace('.png', '-list.png')), fullPage: true });
  await page.getByRole('button', { name: 'Delete selected' }).click();
  await page.locator('[data-confirm-bulk-delete]').waitFor({ state: 'visible' });
  await page.screenshot({ path: path.join(outputDir, screenshotName.replace('.png', '-bulk-delete.png')), fullPage: true });
  await page.getByRole('button', { name: 'Cancel' }).click();
  await page.getByRole('link', {name:'Open editorial page'}).first().click();
  await page.waitForURL('**/admin/member-stories/edit/?id=story-1');
  await page.evaluate(() => {
    window.ipaceGetIdentityToken = async () => 'visual-admin-token';
    document.dispatchEvent(new CustomEvent('identity:login'));
  });
  await revealAdminState(page);
  await page.getByRole('button', { name: 'Run AI analysis' }).waitFor({ state: 'visible' });
  await page.getByLabel('Markdown reference for battery-module.jpg').waitFor({ state: 'visible' });
  assert.equal(await page.locator('[data-story-list-view]').isHidden(), true);
  assert.equal(await page.getByText('Share clicks by platform: copy: 1, facebook: 3, instagram: 2').count(), 1);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), true);
  await page.screenshot({ path: path.join(outputDir, screenshotName), fullPage: true });
  await page.getByRole('button', { name: 'Preview story' }).click();
  await page.screenshot({ path: path.join(outputDir, screenshotName.replace('.png', '-preview.png')), fullPage: true });
  await page.getByRole('button', { name: 'Close preview' }).click();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await page.locator('[data-confirm-delete]').waitFor({ state: 'visible' });
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: path.join(outputDir, screenshotName.replace('.png', '-delete.png')), fullPage: true });
  await page.close();
}

async function checkEarlyAccessRollout(viewport) {
  const page = await browser.newPage({viewport});
  const calls = [];
  await page.route('**/api/admin/members?*', route => {
    const url = new URL(route.request().url());
    assert.equal(url.searchParams.get('preference'), 'tester');
    const offset = Number(url.searchParams.get('offset'));
    const results = offset === 0 ? [{name:'Pending one',email:'one@example.org',identityUserId:'one',betaTester:true,previewApproved:false},{name:'Approved',email:'approved@example.org',identityUserId:'approved',betaTester:true,previewApproved:true}] : [{name:'Pending two',email:'two@example.org',identityUserId:'two',betaTester:true,previewApproved:false},{name:'Unknown',email:'unknown@example.org',betaTester:true,previewApproved:null}];
    return route.fulfill({json:{total:4,hasMore:offset===0,results}});
  });
  await page.route('**/api/admin/feature-testers', route=>{
    const data=route.request().postDataJSON(); calls.push(data.uid);
    assert.equal(data.approved,true);
    return route.fulfill(data.uid==='two'?{status:409,json:{error:'Preference changed'}}:{json:{message:'Approved'}});
  });
  await page.goto(baseURL+'/admin/feature-testers/',{waitUntil:'networkidle'});
  await page.evaluate(()=>{window.ipaceGetIdentityToken=async()=> 'visual-admin-token';});
  await revealAdminState(page);
  await page.getByRole('button',{name:'Load opted-in members'}).click();
  await expect(page.getByRole('button',{name:'Approve all 2 pending testers'})).toBeVisible();
  await expect(page.locator('[data-feature-testers-status]')).toContainText('4 opted in; 1 approved; 2 pending; 1 account status unavailable');
  await page.getByRole('button',{name:'Approve all 2 pending testers'}).click();
  await expect(page.locator('[data-feature-testers-status]')).toContainText('1 approved, 1 held for review');
  assert.deepEqual(calls,['one','two']);
  await expect(page.getByRole('button',{name:'Approve all 1 pending testers'})).toBeVisible();
  await page.screenshot({path:path.join(outputDir,'early-access-queue-'+viewport.width+'.png'),fullPage:true});
  await page.route('**/api/admin/marketing-message-templates',route=>route.fulfill({json:{templates:[{id:'impact-early-access-boxing-day',name:'Journey Impact Calculator — early access',subject:'What will the 90% capacity limit mean for you?',markdown:'Hi {{firstName}}',description:'Approved testers only'}]}}));
  await page.route('**/api/admin/marketing-message-preview',route=>{assert.equal(route.request().postDataJSON().templateId,'impact-early-access-boxing-day');return route.fulfill({json:{eligible:2,subject:'What will the 90% capacity limit mean for you?',html:'<html><body>Welcome</body></html>',text:'Welcome',confirmation:'SEND 2',notice:'Approved testers only'}});});
  await page.goto(baseURL+'/admin/marketing-messages/',{waitUntil:'load'});
  await revealAdminState(page);
  await page.evaluate(()=>{window.firebase={auth:()=>({currentUser:{getIdToken:async()=> 'visual-admin-token'}})};});
  await page.locator('[data-marketing-message-template]').selectOption('impact-early-access-boxing-day');
  await expect(page.locator('[data-marketing-message-subject]')).toHaveValue('What will the 90% capacity limit mean for you?');
  assert.equal(await page.locator('[data-marketing-message-markdown]').evaluate(field=>field.readOnly),true);
  await page.locator('[data-marketing-message-form]').evaluate(form=>form.requestSubmit());
  await expect(page.locator('[data-marketing-message-audience]')).toContainText('opted-in, access-enabled, verified and communication-consented testers');
  await page.frameLocator('[data-marketing-message-html]').getByText('Welcome').waitFor({state:'visible'});
  await page.screenshot({path:path.join(outputDir,'early-access-mail-'+viewport.width+'.png'),fullPage:true});
  await page.close();
}

async function checkAdminMemberSearch(viewport, screenshotName) {
  const page = await browser.newPage({ viewport });
  await page.route('**/api/admin/members?*', (route) => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ total: 1, hasMore: false, results: [{
    name: 'Alex Owner', email: 'alex@example.com', country: 'GB', registrations: ['AB12 CDE'], expertise: 'Solicitor with consumer law experience', willingToHelp: true, pressStory: true, betaTester: true, previewApproved: false, storyCount: 1
  }] }) }));
  await page.route('**/api/admin/feature-testers', (route) => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ message: 'Approved' }) }));
  await page.goto(baseURL + '/admin/members/', { waitUntil: 'networkidle' });
  await page.evaluate(() => { window.ipaceGetIdentityToken = async () => 'visual-admin-token'; });
  await revealAdminState(page);
  await page.locator('#admin-member-query').fill('Alex');
  await page.locator('#admin-member-preference').selectOption('tester');
  await page.locator('#admin-member-country').selectOption('unset');
  await page.getByRole('button', { name: 'Find members' }).click();
  await page.locator('[data-results] .card').waitFor({ state: 'visible' });
  assert.equal(await page.getByRole('heading', { name: 'Alex Owner' }).count(), 1);
  assert.equal(await page.getByRole('button', { name: 'Approve feature preview' }).isVisible(), true);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), true);
  await page.screenshot({ path: path.join(outputDir, screenshotName), fullPage: true });
  await page.close();
}

async function checkPublicStoryCards(viewport, screenshotName) {
  const page = await browser.newPage({ viewport });
  await page.route('**/api/member/features', (route) => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ features: {} }) }));
  const stories = [
    { id: 'story-one', title: 'A long wait for repairs', displayName: 'An owner', bodyMarkdown: '## What happened\n\n![Video](story-media:clip)\n\nMy I-PACE spent months waiting for a battery repair. **The uncertainty affected our family.**\n\nMore detail follows in the full story.', media: [], evidence: {} },
    { id: 'story-two', title: 'Finding a way forward', displayName: 'Another owner', bodyMarkdown: 'We want clear communication and a lasting solution for every owner.', media: [], evidence: {} }
  ];
  await page.route('**/api/stories', (route) => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ stories }) }));
  const anonymousStories = page.waitForRequest('**/api/stories');
  await page.goto(baseURL + '/member-stories/', { waitUntil: 'load' });
  assert.equal((await anonymousStories).headers().authorization, undefined);
  const mobile = viewport.width < 768;
  if (mobile) await page.locator('#mobile-menu-toggle').click();
  const menu = page.locator(mobile ? '#mobile-nav' : '.site-nav');
  await expect(menu.getByRole('link', { name: 'Owners’ stories' })).toBeVisible();
  const homeToggle = menu.getByRole('button', { name: 'Home menu' });
  await homeToggle.focus();
  await homeToggle.press('Enter');
  const dashboard = menu.getByRole('link', { name: 'Evidence dashboard' });
  await expect(dashboard).toBeVisible();
  await expect(dashboard).toHaveAttribute('href', '/evidence-dashboard/');
  await page.screenshot({path: path.join(outputDir, 'home-menu-' + viewport.width + '.png')});
  await homeToggle.press('Escape');
  if (mobile) await page.locator('#mobile-menu-toggle').click();
  await page.locator('.story-grid .card').first().waitFor({ state: 'visible' });
  await expect(page.getByRole('link', {name:'Owners’ stories RSS feed'})).toHaveAttribute('href', '/api/stories.xml');
  await page.evaluate(() => document.querySelectorAll('.cookie-notice').forEach((element) => { element.hidden = true; }));
  assert.equal(await page.locator('.story-grid .card').first().innerText().then(text => text.includes('story-media:')), false);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), true);
  await page.screenshot({ path: path.join(outputDir, screenshotName), fullPage: true });
  await page.close();
}

async function checkPublicMemberStory(viewport, screenshotName) {
  const page = await browser.newPage({ viewport });
  await page.route('**/api/member/features', (route) => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ features: {} }) }));
  await page.route('**/api/stories', (route) => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ stories: [{ id: 'story-1', slug: 'three-modules-story-1', title: 'Three modules and still waiting', displayName: 'Alex Owner', bodyMarkdown: '## What happened\n\nMy I-PACE needed **three battery modules** replaced. One replacement later failed again.\n\n## The impact\n\nI want a fair, timely and lasting solution.', evidence: { vehicleLabel: 'I-PACE', modelYear: '2020', serviceEventCount: 3, sohReadingCount: 2 }, media: [] }] }) }));
  const storyPath = '/member-stories/three-modules-story-1/?site-mode=full';
  const response = await page.goto(baseURL + storyPath, { waitUntil: 'networkidle' });
  const html = await response.text();
  assert.match(html,/property="og:title" content="Owners’ stories/);
  assert.match(html,/name="twitter:title" content="Owners’ stories/);
  assert.doesNotMatch(html,/Page Not Found|property="og:url"|rel="canonical"/);
  await expect(page).toHaveTitle(/Three modules and still waiting/);
  const headline = page.locator('.member-story > h2:first-child');
  await expect(headline).toHaveText('Three modules and still waiting');
  await expect(headline).toHaveCSS('margin-top', '0px');
  await expect(page.locator('.member-story > h2 + .lede')).toHaveText('By Alex Owner');
  await page.evaluate(() => document.querySelectorAll('.cookie-notice').forEach((element) => { element.hidden = true; }));
  await page.getByRole('button', { name: 'Share this story' }).click();
  await page.locator('[data-story-share-options]').waitFor({ state: 'visible' });
  assert.equal(await page.locator('[data-story-share-options]').getByRole('link', { name: 'Facebook' }).getAttribute('href').then((href) => href.startsWith('https://www.facebook.com/sharer/')), true);
  await page.getByRole('button', { name: 'Copy for Instagram' }).waitFor({ state: 'visible' });
  await page.getByRole('button', { name: 'Copy for TikTok' }).waitFor({ state: 'visible' });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), true);
  await page.evaluate(() => window.scrollTo({top: 0, behavior: 'instant'}));
  await page.screenshot({ path: path.join(outputDir, screenshotName), fullPage: true });
  await page.close();
}

async function checkServiceExport(viewport, suffix) {
  const page = await browser.newPage({ viewport, acceptDownloads: true });
  let completeExport;
  await page.route('**/api/admin/service-export', async (route) => {
    assert.equal(route.request().headers().authorization, 'Bearer visual-admin-token');
    await new Promise((resolve) => { completeExport = resolve; });
    await route.fulfill({ contentType: 'text/csv', body: 'event_type,title\nrepair,Battery repair\n' });
  });
  await page.goto(baseURL + '/admin/stats/', { waitUntil: 'load' });
  await revealAdminState(page);
  await page.evaluate(() => {
    window.ipaceGetIdentityToken = async () => 'visual-admin-token';
    document.querySelector('[data-service-stats] [data-stat="totalEvents"]').textContent = '203';
    document.querySelector('[data-service-stats] [data-stat="eventsWithFinalFix"]').textContent = '128';
    document.querySelector('[data-service-event-type-aggregates] tbody').innerHTML = [
      '<tr><td>Fault</td><td>82</td><td>51</td><td>28</td><td>51.8</td><td>0–120</td></tr>',
      '<tr><td>Recall</td><td>46</td><td>31</td><td>91</td><td>158.3</td><td>0–474</td></tr>',
      '<tr><td>Service</td><td>39</td><td>18</td><td>2</td><td>8.6</td><td>0–38</td></tr>'
    ].join('');
    document.querySelector('[data-service-disputes]').hidden = false;
    document.querySelector('[data-service-dispute-table] tbody').innerHTML = [
      '<tr><td>Still disputed</td><td>11</td></tr>',
      '<tr><td>Resolved after escalation</td><td>8</td></tr>'
    ].join('');
    document.querySelector('[data-service-provider-aggregates] tbody').innerHTML = [
      '<tr><td>Example Jaguar North</td><td>14</td><td>9</td><td>42</td><td>61.4</td><td>0–180</td></tr>',
      '<tr><td>Example Jaguar South</td><td>8</td><td>5</td><td>21</td><td>29.2</td><td>2–70</td></tr>'
    ].join('');
  });
  const section = page.locator('[aria-labelledby="service-section-title"]');
  await section.scrollIntoViewIfNeeded();
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), true);
  await page.screenshot({ path: path.join(outputDir, 'service-export-idle-' + suffix + '.png') });
  await page.locator('[data-service-export]').click();
  await page.waitForFunction(() => document.querySelector('[data-service-export-status]').textContent === 'Preparing service CSV…');
  while (!completeExport) await new Promise((resolve) => setTimeout(resolve, 10));
  assert.equal(await page.locator('[data-service-export]').isDisabled(), true);
  await page.screenshot({ path: path.join(outputDir, 'service-export-preparing-' + suffix + '.png') });
  const downloaded = page.waitForEvent('download');
  completeExport();
  const download = await downloaded;
  assert.equal(download.suggestedFilename(), 'ipace-service-data-redacted.csv');
  await page.waitForFunction(() => !document.querySelector('[data-service-export]').disabled);
  assert.match(await page.locator('[data-service-export-status]').textContent(), /downloaded/);
  await page.screenshot({ path: path.join(outputDir, 'service-export-success-' + suffix + '.png') });
  await page.unroute('**/api/admin/service-export');
  await page.route('**/api/admin/service-export', (route) => route.fulfill({ status: 403, contentType: 'application/json', body: '{}' }));
  await page.locator('[data-service-export]').click();
  await page.waitForFunction(() => document.querySelector('[data-service-export-status]').textContent.includes('Could not export'));
  assert.equal(await page.locator('[data-service-export]').isDisabled(), false);
  await page.screenshot({ path: path.join(outputDir, 'service-export-error-' + suffix + '.png') });
  await page.close();
}

async function checkInstagramCampaigns(viewport, screenshotName) {
  const page = await browser.newPage({ viewport });
  await page.route('**/api/admin/instagram-campaign-history', (route) => route.fulfill({
    contentType: 'application/json',
    body: JSON.stringify({
      insightsConfigured: true,
      campaigns: [
        {
          campaignId: 'instagram-published-example',
          name: 'Owners together launch',
          status: 'published',
          mediaPath: '/ipace-owners-instagram-launch-reel.mp4',
          caption: 'I-PACE owners are stronger when we speak together.',
          updatedAt: '2026-07-26T12:00:00Z',
          insights: { available: true, views: 3200, reach: 2400, totalInteractions: 186 }
        },
        {
          campaignId: 'instagram-new-year-2027',
          name: 'New Year 2027 — Together Stronger',
          status: 'draft',
          durationSeconds: 15,
          mediaPath: '/i-pace-new-year-2027-laurels.mp4',
          prompt: fs.readFileSync('functions/firebase-go/instagram-new-year-2027-prompt.txt', 'utf8').trim(),
          caption: fs.readFileSync('functions/firebase-go/instagram-new-year-2027.txt', 'utf8').trim(),
          updatedAt: '2026-12-31T00:00:00Z',
          insights: { available: false }
        }
      ]
    })
  }));
  await page.goto(baseURL + '/admin/instagram-campaigns/', { waitUntil: 'networkidle' });
  await page.evaluate(() => {
    window.firebase = { auth: () => ({ currentUser: { getIdToken: async () => 'visual-admin-token' } }) };
  });
  await revealAdminState(page);
  await assertAdminBreadcrumb(page, 'Instagram campaigns');
  await page.locator('[data-instagram-history-refresh]').click();
  await page.locator('.email-campaign-history__item').first().waitFor({ state: 'visible' });
  assert.equal(await page.locator('.email-campaign-history__item').count(), 2);
  assert.equal(await page.getByRole('button', { name: 'Edit and repost' }).count(), 1);
  assert.equal(await page.getByRole('button', { name: 'Edit draft' }).count(), 1);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), true);
  await page.screenshot({ path: path.join(outputDir, screenshotName), fullPage: true });
  const prompt = page.locator('[data-veo-prompt]');
  const confirmation = page.locator('[data-veo-confirm]');
  const model = page.locator('[data-veo-model]');
  await expect(model.locator('option')).toHaveText([
    'Standard · Best quality · $3.20', 'Fast · Best value · $0.96', 'Lite · Cheapest drafts · $0.64'
  ]);
  await expect(model).toHaveValue('veo-3.1-generate-001');
  const duration = page.locator('[data-veo-duration]');
  await expect(duration).toHaveValue('8');
  await expect(prompt).toHaveValue('');
  await page.getByRole('button', { name: 'Edit draft' }).click();
  await expect(prompt).toHaveValue(/fixed circular wreath of gold racing laurels[\s\S]*Only the words inside the wreath change[\s\S]*Together Stronger/);
  await expect(confirmation).toHaveValue('');
  await page.locator('[data-veo-generate]').screenshot({
    path: path.join(outputDir, 'new-year-prompt-' + viewport.width + '.png'),
    style: '.site-header { position: static !important; }'
  });
  const selected = page.locator('[data-instagram-approved-reel]');
  await expect(selected).toHaveAttribute('src', '/i-pace-new-year-2027-laurels.mp4');
  await expect.poll(() => selected.evaluate(video => video.duration)).toBeCloseTo(15, 1);
  await expect(page.locator('[data-instagram-caption]')).toHaveValue(/safe and joyful 2027[\s\S]*ipace-owners.org\/join\//);
  await expect(page.locator('[data-instagram-media-reviewed]')).not.toBeChecked();
  await expect(page.locator('[data-instagram-publish-button]')).toBeDisabled();
  await expect(duration).toHaveValue('15');
  await selected.evaluate(async video => {
    video.muted = true;
    await video.play();
  });
  await expect.poll(() => selected.evaluate(video => video.currentTime)).toBeGreaterThan(0.35);
  await selected.evaluate(video => { video.pause(); video.muted = false; });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), true);
  await page.locator('[data-instagram-draft]').screenshot({
    path: path.join(outputDir, 'new-year-' + viewport.width + '.png'),
    style: '.site-header { position: static !important; }'
  });
  for (const invalid of ['https://example.com/reel.mp4', '/<test>.mp4', '//example.com/reel.mp4']) {
    await page.locator('[data-instagram-media-path]').fill(invalid);
    await expect(selected).toBeHidden();
    await expect(selected).not.toHaveAttribute('src', /.+/);
  }
  await page.locator('[data-instagram-new]').click();
  await expect(selected).toHaveAttribute('src', '/i-pace-owners-insta-launch-with-text.mp4');
  await expect(duration).toHaveValue('8');
  const brief = 'An adult driver speaks as snow falls.';
  await prompt.fill(brief);
  await confirmation.fill('GENERATE VIDEO');
  await page.getByRole('button', { name: /Add I[-‑]PACE details/ }).click();
  await expect(confirmation).toHaveValue('');
  const carOnly = await prompt.inputValue();
  const appearance = JSON.parse(fs.readFileSync('assets/image-prompts/ipace-ev400.json', 'utf8'));
  assert.equal(carOnly, brief + '\n\n' + appearance.core);
  await page.getByRole('button', { name: /Add I[-‑]PACE details/ }).click();
  await expect(prompt).toHaveValue(carOnly);
  const roads = page.getByRole('button', { name: 'Add UK road details' });
  await roads.click();
  await roads.click();
  const combined = await prompt.inputValue();
  assert.equal(combined.split('UK roads').length, 2);
  assert.match(combined, /right-hand drive.*keeps left.*white.*yellow/);
  // Element captures can span multiple screens. Keep the sticky nav outside the crop.
  const captureForm = state => page.locator('[data-veo-generate]').screenshot({
    path: path.join(outputDir, 'veo-' + state + '-' + viewport.width + '.png'),
    style: '.site-header { position: static !important; }'
  });
  await captureForm('context');
  await confirmation.fill('GENERATE VIDEO');
  await model.selectOption('veo-3.1-fast-generate-001');
  await expect(confirmation).toHaveValue('');

  // Intercept the billable endpoint before confirming anything.
  let submitted;
  await page.route('**/api/admin/instagram-generate', route => {
    submitted = route.request().postDataJSON();
    if (submitted.durationSeconds === 15) {
      return route.fulfill({ json: { jobId: 'veo-test', durationSeconds: 15, status: 'completed',
        message: 'The private 15-second master is ready.', mediaPath: '/i-pace-owners-insta-launch.mp4' } });
    }
    return route.fulfill({ json: { jobId: 'veo-test', durationSeconds: 8, status: 'failed', message: 'Veo filtered the clip.' } });
  });
  await confirmation.fill('GENERATE VIDEO');
  await prompt.fill(brief);
  await expect(confirmation).toHaveValue('');
  await confirmation.fill('GENERATE VIDEO');
  await page.locator('[data-veo-generate-button]').click();
  await expect(page.locator('[data-veo-status]')).toContainText('The selected video has not changed.');
  assert.equal(submitted.prompt, brief);
  assert.equal(submitted.modelId, 'veo-3.1-fast-generate-001');
  assert.equal(submitted.durationSeconds, 8);
  await expect(page.locator('[data-veo-download]')).toBeHidden();
  await expect(page.locator('[data-veo-video]')).toBeHidden();
  await expect(page.locator('[data-instagram-publish-button]')).toBeDisabled();
  await captureForm('filtered');
  await confirmation.fill('GENERATE VIDEO');
  await model.selectOption('veo-3.1-lite-generate-001');
  await confirmation.fill('GENERATE VIDEO');
  await duration.selectOption('15');
  await expect(confirmation).toHaveValue('');
  await confirmation.fill('GENERATE VIDEO');
  await page.locator('[data-veo-generate-button]').click();
  await expect(page.locator('[data-veo-download]')).toHaveAttribute('href', '/i-pace-owners-insta-launch.mp4');
  assert.equal(submitted.modelId, 'veo-3.1-lite-generate-001');
  assert.equal(submitted.durationSeconds, 15);
  await expect(page.locator('[data-instagram-publish-button]')).toBeDisabled();

  const saves = [];
  const privatePath = '/api/instagram-media/veo-' + 'a'.repeat(24) + '/' + 'b'.repeat(43) + '.mp4';
  await page.route('**/api/admin/instagram-preview', route => {
    const input = route.request().postDataJSON();
    assert.equal(input.saveOnly, true);
    assert.equal(input.mediaReviewed, false);
    assert.equal(input.confirmation, undefined);
    saves.push(input);
    return route.fulfill({ json: { ...input, name: 'Winter', status: 'draft', campaignId: 'instagram-saved00000' } });
  });
  await page.route('**/api/admin/instagram-campaign-history', route => route.fulfill({ json: { campaigns: [
    { campaignId: 'instagram-published-example', status: 'published', name: 'Original', caption: 'Original post', mediaPath: '/reel.mp4' },
    { ...saves.at(-1), name: 'Winter', status: 'draft', campaignId: 'instagram-saved00000' }
  ] } }));
  await page.locator('[data-instagram-name]').fill('Winter');
  await page.locator('[data-instagram-caption]').fill('');
  await page.locator('[data-instagram-media-path]').fill(privatePath);
  await page.locator('[data-instagram-save]').first().click();
  await expect(page.locator('[data-instagram-history-list] h3').first()).toHaveText('Winter');
  assert.equal(saves[0].prompt, brief);
  assert.equal(saves[0].campaignId, '');
  await page.locator('[data-instagram-new]').click();
  await expect(prompt).toHaveValue('');
  await page.getByRole('button', { name: 'Edit draft' }).click();
  await expect(prompt).toHaveValue(brief);
  await expect(page.locator('[data-veo-video]')).toHaveAttribute('src', privatePath);
  await expect(page.locator('[data-veo-download]')).toHaveAttribute('href', privatePath);
  await page.locator('[data-instagram-media-path]').fill(privatePath + '?invalid');
  await expect(page.locator('[data-instagram-renew]')).toBeHidden();
  await page.locator('[data-instagram-media-path]').fill('');
  await expect(model).toHaveValue('veo-3.1-lite-generate-001');
  await expect(duration).toHaveValue('15');
  await expect(confirmation).toHaveValue('');
  await expect(page.locator('[data-instagram-media-reviewed]')).not.toBeChecked();
  await page.locator('[data-instagram-caption]').fill('Revised caption');
  await page.locator('[data-instagram-save]').last().click();
  await expect(page.locator('[data-instagram-save-status]').last()).toHaveText('Draft saved.');
  assert.equal(saves[1].campaignId, 'instagram-saved00000');
  assert.equal(saves[1].caption, 'Revised caption');
  await expect(page.locator('[data-instagram-publish-button]')).toBeDisabled();
  await captureForm('saved');
  await page.getByRole('button', { name: 'Edit and repost' }).click();
  await page.locator('[data-instagram-save]').first().click();
  await expect(page.locator('[data-instagram-save-status]').first()).toHaveText('Draft saved.');
  assert.equal(saves[2].campaignId, '');
  assert.equal(saves[2].sourceCampaignId, 'instagram-published-example');
  await page.close();
}

async function checkMemberExport(viewport, screenshotName) {
  const page = await browser.newPage({ viewport });
  await page.goto(baseURL + '/member/account/', { waitUntil: 'networkidle' });
  const isMobile = viewport.width < 640;
  assert.equal(await page.locator('.site-context-nav').isVisible(), true);
  assert.equal(await page.locator('.site-context-nav__current').textContent(), 'Account');
  assert.equal(await page.locator('.site-context-nav__current').getAttribute('aria-current'), 'page');
  assert.equal(await page.locator('.site-context-nav__list').evaluate((element) => {
    const items = Array.from(element.children).map((item) => item.getBoundingClientRect());
    const firstCentre = items[0].top + (items[0].height / 2);
    return items.every((item) => Math.abs((item.top + (item.height / 2)) - firstCentre) < 1);
  }), true, 'member breadcrumbs must remain on one line');
  assert.equal(await page.locator('#identity-login-btn').isVisible(), !isMobile);
  assert.equal(await page.locator('#identity-mobile-header-login-btn').isVisible(), isMobile);
  await page.evaluate(() => {
    document.querySelectorAll('[data-auth-content]').forEach((element) => { element.hidden = false; });
    document.querySelectorAll('[data-auth-pending], [data-auth-login-gate]').forEach((element) => { element.hidden = true; });
    document.querySelectorAll('[data-requires-auth]').forEach((element) => { element.style.display = ''; });
    document.querySelectorAll('[data-requires-guest], #identity-login-btn, #identity-mobile-header-login-btn, #identity-mobile-login-btn').forEach((element) => { element.style.display = 'none'; });
    document.querySelectorAll('#identity-logout-btn, #identity-mobile-logout-btn').forEach((element) => { element.style.display = ''; });
    document.querySelectorAll('.cookie-notice').forEach((element) => { element.hidden = true; });
  });
  assert.equal(await page.locator('[data-member-export]').count(), 2);
  assert.equal(await page.getByRole('heading', { name: 'Export your data' }).isVisible(), true);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), true);
  await page.locator('[data-member-export]').first().scrollIntoViewIfNeeded();
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: path.join(outputDir, screenshotName), fullPage: true });
  await page.close();
}

async function checkJoinCountry(viewport, mode, screenshotName) {
  const page = await browser.newPage({ viewport });
  const query = mode === 'full' ? '?site-mode=full' : '';
  await page.goto(baseURL + '/join/' + query, { waitUntil: 'networkidle' });
  const form = page.locator(mode === 'full' ? 'form[name="join"]' : 'form[name="join-launch"]');
  await form.waitFor({ state: 'visible' });
  const country = form.locator('[name="country"]');
  assert.equal(await country.isVisible(), true, 'country should be visible in both Join variants');
  assert.equal(await country.getAttribute('required'), '');
  assert.equal(await country.inputValue(), '', 'members should actively choose their country');
  assert.equal(await country.locator('option[value="GR"]').textContent(), 'Greece');
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), true);
  await page.screenshot({ path: path.join(outputDir, screenshotName), fullPage: true });
  await page.close();
}

async function checkMemberAccountManagement(viewport, screenshotName) {
  const page = await browser.newPage({ viewport });
  await mockMemberPresentation(page);
  // The account script waits for Firebase's settled identity state before asking
  // the protected endpoint for member data. Supply that state here so this test
  // exercises the authenticated account, rather than the intentionally shown
  // sign-in gate used when Firebase is unavailable in local visual builds.
  await page.addInitScript(() => {
    const user = {
      uid: 'visual-member',
      email: 'member@example.test',
      metadata: {},
      getIdToken: async () => 'visual-member-token'
    };
    const auth = {
      currentUser: user,
      setPersistence: async () => {},
      isSignInWithEmailLink: () => false,
      onIdTokenChanged: (listener) => {
        Promise.resolve().then(() => listener(user));
        return () => {};
      }
    };
    const app = { auth: () => auth };
    window.ipaceFirebaseConfig = { apiKey: 'visual-test' };
    window.firebase = {
      apps: [],
      initializeApp: () => app,
      app: () => app,
      auth: Object.assign(() => auth, { Auth: { Persistence: { LOCAL: 'LOCAL' } } })
    };
  });
  await page.route('**/api/member-data', async (route) => {
    await route.fulfill({ contentType: 'application/json', body: JSON.stringify({
      joinRecords: [{ createdAt: '2026-06-22T12:00:00Z', consents: { contact: true, anonymisedAnalysis: true, notLegalClaim: true }, membership: { relationship: 'current-owner-one' } }],
      vehicleRecords: [{ id: 'vehicle-example', createdAt: '2026-06-22T12:00:00Z', updatedAt: '2026-06-22T12:00:00Z', vehicle: { registration: 'EXAMPLE', country: 'GB', modelYear: '2021', mileage: 42000, ownedSince: '2024-01-01', firstRegistrationDate: '2021-03-01' }, battery: { stateOfHealth: 89, measuredAt: '2026-06-21T12:00:00Z' } }],
      batteryReadings: []
    }) });
  });
  const surveys = [];
  await page.route('**/api/member/surveys', route => route.fulfill({json:{surveys}}));
  await page.route('**/api/member-profile', async (route) => {
    await route.fulfill({ contentType: 'application/json', body: JSON.stringify({
      profile: { name: 'Alex Example', country: 'United Kingdom', represent: false },
      defaultDisplayName: 'Alex',
      representationWording: "I authorise the I-PACE Owners' Advocacy Group to represent my interests in preparatory legal engagement with JLR. This does not authorise issuing proceedings or accepting costs on my behalf."
    }) });
  });
  await page.goto(baseURL + '/member/account/', { waitUntil: 'load' });
  await expect(page.locator('[data-toggle-preferences]')).toBeVisible();
  await expect(page.getByRole('heading', {name:'Export your data'})).toBeVisible();
  await expect(page.locator('[data-vehicle-container]')).toHaveCount(0);
  await expect(page.locator('[data-edit-member-profile]')).toHaveText('Edit contact details');
  const emptyNotice = page.locator('[data-member-survey-summary]');
  await expect(emptyNotice).toBeHidden();
  await page.screenshot({ path: path.join(outputDir, screenshotName.replace('.png', '-no-surveys.png')), fullPage: true });
  surveys.push({canRespond:true,survey:{id:'survey_what_next_october_2026',title:'What next?'}},
    {canRespond:false,survey:{id:'past',status:'closed',startsOn:'2025-01-01'}});
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  const surveyCallout = page.locator('[data-member-survey-summary]');
  await surveyCallout.getByRole('link', { name: 'Take the survey' }).waitFor({ state: 'visible' });
  assert.equal(await surveyCallout.locator('ul').count(), 0, 'survey callout must not repeat its title as a bullet');
  assert.equal(await surveyCallout.getByRole('link', { name: 'Past surveys' }).count(), 1);
  await expect(page.locator('.member-experience-callout').getByRole('link', { name: 'Share your experience' })).toHaveCount(1);
  assert.equal(await page.locator('.member-experience-callout').getByRole('button', { name: 'Dismiss this notice' }).count(), 1);
  const noticeLayout = await page.locator('.member-account-notices').evaluate((element) => ({
    firstTop: element.children[0].getBoundingClientRect().top,
    secondTop: element.children[1].getBoundingClientRect().top,
    columns: getComputedStyle(element).gridTemplateColumns
  }));
  if (viewport.width >= 1025) {
    assert.equal(noticeLayout.firstTop, noticeLayout.secondTop, 'account notices should share one desktop row');
    assert.equal(noticeLayout.columns.split(' ').length, 2, 'account notices should use two desktop columns');
    for (const notice of await page.locator('.member-account-notices .survey-dashboard-callout').all()) {
      const regions = await notice.locator(':scope > .survey-dashboard-callout__content, :scope > .survey-dashboard-callout__actions').evaluateAll((elements) => elements.map((element) => element.getBoundingClientRect()).map((rect) => ({ top: rect.top, right: rect.right, bottom: rect.bottom, left: rect.left })));
      assert.ok(regions.length < 2 || regions[0].bottom <= regions[1].top, 'notice content and actions must not overlap');
    }
  } else {
    assert.notEqual(noticeLayout.firstTop, noticeLayout.secondTop, 'account notices should stack on small screens');
  }
  assert.equal(await page.locator('[data-preferences-form]').isHidden(), true, 'preferences should be an explicit action');
  await page.getByRole('button', { name: 'Edit preferences' }).click();
  assert.equal(await page.locator('[data-preferences-form]').isVisible(), true);
  assert.equal(await page.locator('[data-preferences-form] [name="displayName"]').inputValue(), 'Alex');
  await page.locator('[data-preferences-form]').scrollIntoViewIfNeeded();
  await page.screenshot({ path: path.join(outputDir, screenshotName.replace('.png', '-preferences.png')), fullPage: true });
  await page.getByRole('button', { name: 'Cancel' }).first().click();
  surveys.length = 0;
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expect(surveyCallout).toBeHidden();
  const dashboardLink = page.locator(viewport.width >= 1024 ? '#desktop-account a[href="/member/dashboard/"]' : '#mobile-account a[href="/member/dashboard/"]');
  await expect(dashboardLink).toHaveText('Vehicles');
  await expect(dashboardLink).toBeHidden();
  await page.getByRole('link', { name:'Vehicles', exact:true }).click();
  await expect(page.getByRole('heading', {name:/My I[\u2011-]PACE Data/})).toBeVisible();
  await expect(page.locator('[data-member-survey-summary]')).toBeHidden();
  await page.getByRole('button', { name: 'Edit vehicle' }).click();
  await expect(page.locator('#vehicle-edit-registration')).toHaveValue('EXAMPLE');
  const editor = page.locator('[data-vehicle-edit-panel]');
  assert.equal(await editor.isVisible(), true);
  assert.equal(await editor.evaluate((element) => element.scrollWidth <= element.clientWidth), true, 'vehicle editor must fit its panel');
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), true);
  await editor.scrollIntoViewIfNeeded();
  await page.screenshot({ path: path.join(outputDir, screenshotName), fullPage: true });
  await page.locator('[data-close-edit-vehicle]').click();
  await page.getByRole('button',{name:'Delete vehicle'}).click();
  await expect(page.locator('[data-delete-copy]')).toContainText('EXAMPLE');
  await page.locator('[data-close-delete]').click();
  await page.close();
}

async function checkJourneyImpact(viewport) {
  const page = await browser.newPage({ viewport });
  await mockMemberPresentation(page);
  let approved = false;
  await page.route('**/api/member/features', (route) => route.fulfill({
    json: {features: {'owners-stories': true, 'incontrol-journeys': approved}}
  }));
  let summary = null;
  let rows = [];
  let writes = 0;
  let expectedBody, receipt, contribution;
  await page.route('**/api/member/journeys**', async (route) => {
    const request = route.request();
    assert.equal(request.headers().authorization, 'Bearer visual-member-token');
    if (request.url().endsWith('?contribution=1')) {
      const code = request.headers()['x-journey-receipt'];
      assert.match(code,/^[a-f0-9]{64}$/);
      if (receipt) assert.equal(code, receipt);
      receipt = code;
      if (request.method() === 'POST') {
        writes++;
        contribution = request.postDataJSON();
        assert.deepEqual(contribution,expectedBody);
        assert.doesNotMatch(request.postData(),/vehicle|revision|rows|key|range|address|coordinates|timestamp|memberId|userId|[a-f0-9]{32}/i);
        const {research, ...countsOnly} = contribution;
        assert.doesNotMatch(JSON.stringify(countsOnly), /speed|seconds/i);
        if (research) assert.ok(research.profiles.every(group => group.trips >= 5));
      } else {
        assert.equal(request.method(),'DELETE');
        contribution = null;
      }
      return route.fulfill({json:{ok:true}});
    }
    assert.equal(request.headers()['x-journey-receipt'],undefined);
    if (request.method() === 'POST') {
      writes++;
      assert.doesNotMatch(request.postData(), /Private|01\/02\/202[56]|02:00|9876543210123|csv|address|latitude/i);
      const body = request.postDataJSON();
      assert.deepEqual(body, expectedBody);
      assert.equal(body.vehicleId, 'vehicle-example');
      rows = body.rows;
      assert.equal(rows.length, 3);
      for (const row of rows) {
        assert.match(row.dayKey, /^[a-f0-9]{32}$/);
        assert.match(row.key, /^[a-f0-9]{32}$/);
      }
      summary = body.summary;
    }
    if (request.method() === 'DELETE') { summary = null; rows = []; }
    await route.fulfill({json:{summary,rows,tagKey:'visual-example'}});
  });
  await page.goto(baseURL + '/member/account/', {waitUntil:'networkidle'});
  await page.evaluate(() => {
    document.querySelector('[data-auth-content]').hidden = false;
    document.querySelectorAll('[data-auth-pending], [data-auth-login-gate], .cookie-notice').forEach(el => { el.hidden = true; });
  });
  await expect(page.locator('[data-auth-content] a[href="/support/"]')).toBeVisible();
  await expect(page.locator('[data-edit-member-profile]')).toHaveClass(/btn--primary/);
  await page.evaluate(() => {
    document.querySelectorAll('[data-requires-auth], #identity-logout-btn, #identity-mobile-logout-btn').forEach(el => { el.style.display = ''; });
    document.querySelectorAll('[data-requires-guest], #identity-login-btn, #identity-mobile-login-btn, #identity-mobile-header-login-btn').forEach(el => { el.style.display = 'none'; });
  });
  const mobile = viewport.width < 600;
  if (mobile) await page.click('#mobile-menu-toggle');
  const nav = page.locator(mobile ? '#mobile-nav' : '.site-header');
  for (const name of ['Home', 'My Account']) {
    const button = nav.getByRole('button', {name:name + ' menu',exact:true});
    if (mobile) await button.click();
    else await nav.locator('.nav-group > a').filter({hasText:name}).hover();
    await expect(button).toHaveAttribute('aria-expanded', 'true');
    await expect(nav.locator('.nav-group__links:visible').getByText(name === 'Home' ? 'FAQ' : 'Vehicles')).toBeVisible();
    if (name === 'My Account') {
      const logout = nav.getByRole('button', {name:'Sign out', exact:true});
      await expect(logout).toHaveCSS('background-color', 'rgb(185, 28, 28)');
      await expect(logout).toHaveCSS('color', 'rgb(255, 255, 255)');
    }
    await page.screenshot({path:path.join(outputDir, 'navigation-' + name.toLowerCase().replace(' ', '-') + '-' + viewport.width + '.png')});
    await page.keyboard.press('Escape');
    await expect(button).toBeFocused();
    await button.press('Enter');
    await expect(button).toHaveAttribute('aria-expanded', 'true');
    await page.keyboard.press('Escape');
  }
  if (mobile) await page.keyboard.press('Escape');
  const shortcut = page.getByRole('link', {name:'H572 Journey Calculator'});
  await expect(shortcut).toBeHidden();
  approved = true;
  await page.evaluate(() => document.dispatchEvent(new CustomEvent('member:data')));
  await expect(shortcut).toBeVisible();
  await shortcut.locator('..').screenshot({path:path.join(outputDir, 'journey-shortcut-' + viewport.width + '.png')});
  approved = false;
  await shortcut.click();
  await page.waitForURL('**/member/dashboard/#journey-impact-calculator', {waitUntil:'networkidle'});
  // Also exercise an ordinary dashboard visit without the calculator shortcut.
  if (viewport.width < 600) await page.goto(baseURL + '/member/dashboard/', {waitUntil:'networkidle'});
  await page.evaluate(() => {
    window.ipaceIdentityUser = { uid: 'visual-member' };
    window.ipaceGetIdentityToken = async () => 'visual-member-token';
    document.querySelectorAll('[data-auth-content]').forEach((element) => { element.hidden = false; });
    document.querySelectorAll('[data-auth-pending], [data-auth-login-gate]').forEach((element) => { element.hidden = true; });
    document.querySelectorAll('[data-requires-auth]').forEach((element) => { element.style.display = ''; });
    document.querySelectorAll('[data-requires-guest], .cookie-notice').forEach((element) => {
      if (element.classList.contains('cookie-notice')) element.hidden = true;
      else element.style.display = 'none';
    });
    const container = document.querySelector('[data-auth-container]');
    document.addEventListener('member:data', e => { window.visualMember = e.detail; }, {once:true});
    document.dispatchEvent(new CustomEvent('member:data', {
      detail: {
        container,
        data: {
          vehicleRecords: [{
            id: 'vehicle-example',
            vehicle: { registration: 'EXAMPLE', modelYear: window.innerWidth < 600 ? '2020' : '2021', country: 'United Kingdom', mileage: 42000 }
          }],
          batteryReadings: [
            {vehicleId:'vehicle-example',battery:{stateOfHealth:76.5,measuredAt:'2026-03-01'}},
            {vehicleId:'vehicle-other',battery:{stateOfHealth:99,measuredAt:'2026-04-01'}},
            {vehicleId:'vehicle-example',battery:{stateOfHealth:88,measuredAt:'2025-03-01'}}
          ],
          serviceEvents: []
        }
      }
    }));
  });
  await page.waitForFunction(() => document.querySelector('[data-vehicle-workspace]').dataset.serviceProvidersReady === 'true');
  const widget = page.locator('[data-journey-root]');
  await expect(widget).toHaveCount(1);
  await expect(widget).toHaveAttribute('hidden', '');
  await expect(widget.locator('summary').first()).toBeHidden();
  approved = true;
  const load = page.waitForResponse('**/api/member/journeys**');
  await page.evaluate(() => document.dispatchEvent(new CustomEvent('member:data', {detail:window.visualMember})));
  await expect(widget.locator('summary').first()).toBeVisible();
  await expect(widget.getByRole('link',{name:'How to use the calculator'})).toHaveAttribute('href','/updates/90-percent-charge-limit/#how-to-use');
  await expect(widget.locator('[data-drop]')).toContainText('300 journeys');
  if (await page.locator('[data-support-dialog]').count()) {
    await expect(widget.locator('[data-report-bug]')).toBeVisible();
    await expect(widget.locator('[data-report-bug]')).toHaveText('Report a bug');
    await widget.locator('[data-report-bug]').click();
    await expect(page.locator('[data-support-details]')).toContainText('Impact calculator');
    await page.locator('[data-support-close]').click();
  } else {
    await expect(widget.locator('[data-report-bug]')).toBeHidden();
  }
  await expect(widget.locator('details').first()).toHaveJSProperty('open', true);
  await load;
  await expect(widget.locator('summary h2')).toContainText('H572 Journey Calculator');
  await expect(widget.locator('summary h2 span')).toBeVisible();
  await widget.screenshot({path:path.join(outputDir, 'journey-open-' + viewport.width + '.png')});
  await widget.locator('summary').first().click();
  await page.evaluate(() => document.dispatchEvent(new CustomEvent('member:features')));
  await expect(widget.locator('details').first()).toHaveJSProperty('open', false);
  await page.evaluate(() => { window.history.replaceState(null, '', window.location.pathname); window.location.hash = '#journey-impact-calculator'; });
  await expect(widget.locator('details').first()).toHaveJSProperty('open', true);
  await expect(widget.locator('summary').first()).toBeFocused();
  await widget.locator('input[type=file]').setInputFiles([{name:'Private.csv', mimeType:'text/csv', buffer:Buffer.from([
    '9876543210123,01/02/2025,02:00,01/02/2025,04:00,"Private, address",End',
    '9876543210124,01/02/2025,09:00,01/02/2025,10:50,End,Private',
    '9876543210125,01/02/2026,12:00,01/02/2026,12:10,Private,End'
  ].join('\n'))}, {name:'archive.json', mimeType:'application/json', buffer:Buffer.from(JSON.stringify([{
    startDateInUserFormat:'01/02/2026',endDateInUserFormat:'01/02/2026',startTimeInUserFormat:'12:00',endTimeInUserFormat:'12:10',
    tripDistance:'8',distanceUnit:'miles',tripAverageSpeed:'48',speedUnit:'mph',averageEnergyConsumption:'42',
    averageEnergyConsumptionUnit:'kWh/100miles',energyRegenerated:'0.4',energyRegeneratedUnit:'kWh',startAddress:'Private'
  }]))}]);
  assert.equal(await widget.locator('form, [name]').count(),0);
  await expect(widget.locator('[data-drop] label')).toHaveText('Add more files');
  await expect(widget.locator('[data-read]')).toContainText('1 duplicate');
  await expect(widget.locator('#j-health')).toHaveValue('76.5');
  await expect(widget.locator('#j-health-source')).toContainText('2026-03-01');
  await expect(widget.locator('[data-adjust]')).toBeHidden();
  await page.addStyleTag({content: '.site-header {position:static !important}'});
  await widget.locator('.journey-form').screenshot({path:path.join(outputDir, 'journey-ready-' + viewport.width + '.png')});
  await widget.getByRole('button', {name:'Analyse',exact:true}).click();
  await expect(widget.locator('[data-assumptions]')).toContainText('154 mi');
  await expect(widget.locator('[data-assumptions]')).toContainText('48 mph');
  await expect(widget.locator('[data-energy-headline]')).toContainText('1 return journey');
  await expect(widget.locator('[data-energy-headline]')).toContainText('No additional top-ups');
  await expect(widget.locator('[data-energy-headline]')).not.toContainText('0 more');
  await expect(widget.locator('[data-storage]')).toHaveJSProperty('open',true);
  await expect(widget.locator('[data-payload]')).toHaveJSProperty('open',false);
  const explanation = widget.locator('[data-method-panel]');
  await expect(explanation).toHaveJSProperty('open', false);
  await expect(explanation).toContainText('2 of your 3 trips into 1 return journey');
  await expect(explanation).not.toContainText('0 incomplete');
  await expect(explanation).toContainText('without charging on this trip');
  assert.equal(writes, 0);
  await widget.locator('[data-preview]').screenshot({path:path.join(outputDir, 'journey-first-' + viewport.width + '.png')});
  await expect(widget.locator('[data-impact]')).toHaveJSProperty('open', true);
  await widget.locator('[data-impact] summary').click();
  await expect(widget.locator('[data-energy-headline]')).toBeHidden();
  await widget.locator('[data-impact] summary').click();
  await expect(widget.locator('[data-impact] .journey-range')).toHaveCount(0);
  await expect(widget.locator('[data-preview] details[open]')).toHaveCount(1);
  await widget.getByRole('button',{name:'Expand all sections'}).click();
  await expect(widget.locator('[data-method]')).toBeVisible();
  await widget.getByRole('button',{name:'Collapse all sections'}).click();
  await expect(widget.locator('[data-preview] details[open]')).toHaveCount(1);
  await widget.getByRole('link',{name:'Adjust Assumptions'}).click();
  await expect(widget.locator('[data-edit-assumptions]')).toBeFocused();
  await widget.locator('[data-setting=range]').fill('200');
  await widget.locator('[data-setting=speed]').fill('50');
  await widget.locator('#j-daily-reserve').fill('15');
  await expect(widget.locator('output[for="j-daily-reserve"]')).toHaveText('15% (about 30 mi)');
  await widget.locator('[data-adjust]').screenshot({path:path.join(outputDir, 'journey-adjust-' + viewport.width + '.png')});
  await widget.locator('#j-daily-reserve').fill('10');
  await widget.locator('[data-setting=capLimit]').selectOption('split');
  await widget.locator('[data-setting=change]').fill('2026-01-01');
  await widget.getByRole('button', {name:'Analyse again'}).click();
  await expect(widget.locator('[data-result]')).toContainText('10% left (about 20 mi)');
  await expect(widget.locator('[data-result]')).toContainText('160 mi');
  await expect(widget.locator('[data-result]')).toContainText('90% cap');
  assert.equal(writes, 0);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.addStyleTag({content: '.site-header {position:static !important}'});
  await expect(widget.locator('#j-reserve')).toHaveValue('charge10');
  await expect(widget.locator('[data-home-report]')).toContainText('10% charge left');
  await expect(widget.locator('[data-home-report]')).toContainText('20 mi');
  await expect(widget.locator('[data-break-panel]')).toHaveJSProperty('open',false);
  await widget.locator('[data-break-panel] summary').click();
  await expect(widget.locator('[data-break-report]')).toBeVisible();
  await expect(widget.locator('[data-breakdown]')).toBeHidden();
  await widget.getByRole('button',{name:'Expand all sections'}).click();
  await expect(widget.locator('[data-break-panel]')).toContainText('Could I charge during my usual stops?');
  await expect(widget.locator('[data-break-panel]')).toContainText('ramps up over two minutes');
  await expect(widget.locator('[data-break-panel]')).not.toContainText('22.5 kWh in 15 min');
  await expect(widget.locator('[data-arrival-panel]')).toContainText('Arrival Estimates');
  const reserves = widget.locator('[data-breakdown] .journey-reserves');
  await expect(reserves.locator('thead th')).toHaveText(['Arrival reserve','At 100%','At 90%','Additional top-ups']);
  await expect(reserves).toContainText('Battery depleted');
  await widget.locator('[data-result] .journey-range').screenshot({path:path.join(outputDir, 'journey-daily-' + viewport.width + '.png')});
  await reserves.screenshot({path:path.join(outputDir, 'journey-reserves-' + viewport.width + '.png')});
  await expect(widget.getByRole('rowheader', {name:/11 kW AC/})).toHaveCount(viewport.width < 600 ? 0 : 1);
  await expect(widget.locator('[data-energy-headline]')).toContainText('10% of your starting charge left');
  await expect(widget.locator('[data-energy-headline]')).toContainText('1 return journey');
  await widget.screenshot({path:path.join(outputDir, `journey-impact-${viewport.width}.png`)});
  assert.deepEqual(await widget.locator('[data-preview] > details > summary, [data-result] > details > summary').allTextContents(),
    ['What will the 90% capacity limit mean for me?','What if I needed to get home?','Could I charge during my usual stops?','Arrival Estimates','Daily Distance Check','How we counted your trips','Battery Capacity and Arrival Reserve','Charging Costs']);
  await expect(widget.locator('[data-energy-report]')).toContainText('Minimum extra charging time at 7 kW');
  await expect(widget.locator('#j-minimum')).toHaveValue('25');
  await expect(widget.locator('#j-minimum-hint')).toContainText('16.2 kWh');
  await widget.locator('#j-minimum').fill('0');
  await expect(widget.locator('#j-minimum-hint')).toContainText('just enough');
  await widget.locator('#j-minimum').fill('25');
  await expect(widget.locator('#j-home')).toHaveValue('0.2632');
  await expect(widget.locator('#j-away')).toHaveValue('0.54');
  await widget.locator('#j-power').fill('150');
  await expect(widget.locator('#j-away')).toHaveValue('0.83');
  await expect(widget.locator('[data-energy-report]')).toContainText('Minimum extra charging time at 100 kW');
  await widget.locator('#j-capacity').fill('84');
  await widget.locator('#j-home').fill('0.10');
  await widget.locator('#j-away').fill('0.80');
  await widget.locator('#j-power').fill('7');
  await expect(widget.locator('#j-away')).toHaveValue('0.80');
  await expect(widget.locator('[data-energy-report]')).toContainText('£');
  await expect(widget.locator('[data-energy-report]')).toContainText('72%');
  await expect(widget.locator('[data-energy-report]')).toContainText('Cost difference');
  assert.equal(writes,0);
  assert.equal(new URL(page.url()).search,'');
  await widget.locator('[data-scenarios]').screenshot({path:path.join(outputDir, `journey-energy-${viewport.width}.png`)});
  for (const selector of ['[data-breakdown]', '[data-result] .journey-range', '[data-energy-report]']) {
    await expect(widget.locator(selector).first()).toBeVisible();
  }
  assert.equal(await widget.evaluate(el => el.querySelector('[data-storage]').getBoundingClientRect().bottom <= el.querySelector('.journey-form').getBoundingClientRect().top), true);
  const actions = widget.locator('.journey-save-actions');
  const buttons = await actions.getByRole('button').allTextContents();
  assert.deepEqual(buttons, ['Share my results', 'Save Privately']);
  assert.equal(await actions.evaluate(el => el.children[0].offsetTop === el.children[1].offsetTop), true);
  await widget.locator('[data-storage]').screenshot({path:path.join(outputDir, 'journey-save-' + viewport.width + '.png')});
  const payload = widget.locator('[data-payload-json]');
  await widget.locator('[data-payload] summary').click();
  await expect(payload).toContainText('capLimit');
  expectedBody = JSON.parse(await payload.textContent());
  assert.deepEqual(expectedBody.groups.map(g => g.capLimit),[100,90]);
  assert.equal('research' in expectedBody,false);
  await widget.locator('[data-research]').check();
  await expect(widget.locator('[data-research-note]')).toContainText('No groups of five');
  await widget.locator('[data-research]').uncheck();
  await widget.locator('#journey-preview-mode').selectOption('private');
  const privateBody = JSON.parse(await payload.textContent());
  assert.equal(privateBody.summary,null);
  assert.equal(privateBody.vehicleId,'vehicle-example');
  assert.ok(privateBody.rows.every(row => 'capLimit' in row && !('period' in row)));
  await widget.locator('#journey-preview-mode').selectOption('share');
  assert.equal(writes,0);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
  await widget.locator('[data-storage]').screenshot({path:path.join(outputDir, 'journey-payload-' + viewport.width + '.png')});
  await widget.locator('[data-save]').click();
  await expect(widget.locator('[data-status]')).toContainText('Results shared');
  assert.equal(writes, 1);
  assert.deepEqual(rows,[]);
  const {groups, returns, distanceFull, arrivalCharge10} = contribution;
  assert.equal(distanceFull.length,4);
  assert.equal(returns[0],1);
  assert.equal(arrivalCharge10[0],1);
  await expect(payload).toBeEmpty();
  await widget.locator('[data-save]').click();
  await expect(widget.locator('[data-status]')).toContainText('Results shared');
  await expect(widget.locator('[data-storage] [data-withdraw]')).toBeVisible();
  await widget.locator('[data-storage]').screenshot({path:path.join(outputDir, 'journey-shared-' + viewport.width + '.png')});
  assert.equal(writes,2);
  expectedBody = privateBody;
  await widget.locator('[data-private-save]').click();
  await expect(widget.locator('[data-status]')).toContainText('Journeys saved privately');
  assert.equal(summary, null);
  assert.equal(rows.length, 3);
  await widget.locator('[data-resume]').screenshot({path:path.join(outputDir, 'journey-resume-' + viewport.width + '.png')});
  await widget.locator('[data-view-saved]').click();
  await expect(widget.locator('[data-preview]')).toBeVisible();
  assert.equal(writes, 3);
  await widget.locator('[data-clear]').click();
  await expect(widget.locator('[data-add-journeys]')).toBeVisible();
  page.once('dialog', (dialog) => dialog.accept());
  await widget.locator('[data-remove]').click();
  await expect(widget.locator('[data-status]')).toContainText('Private journeys deleted');
  assert.ok(contribution);
  await widget.locator('[data-storage] > summary').click();
  await expect(widget.locator('[data-private-save]')).toBeHidden();
  page.once('dialog', dialog => dialog.accept());
  await widget.locator('[data-withdraw]').click();
  await expect(widget.locator('[data-status]')).toContainText('withdrawn');
  assert.equal(contribution,null);
  page.once('dialog', dialog => dialog.accept(receipt));
  await widget.locator('[data-code]').click();
  await expect(widget.locator('[data-withdraw]')).toBeVisible();
  assert.equal(summary, null);
  await widget.locator('#journey-files').setInputFiles({name:'visits.csv',mimeType:'text/csv',buffer:Buffer.from([
    'Start Date,Start Time,End Date,End Time,Distance (miles),Energy Used (kWh),Start location,End location',
    '01/03/2025,08:00,01/03/2025,10:00,75,28,House,School',
    '02/03/2025,08:00,02/03/2025,10:00,70,22,House,School',
    '03/03/2025,08:00,03/03/2025,10:00,60,21,House,Office',
    '04/03/2025,08:00,04/03/2025,08:10,4,2,House,Shop'
  ].join('\n'))});
  await expect(widget.locator('[data-read]')).toContainText('4 unique journeys');
  await widget.locator('[data-calculate]').click();
  await widget.locator('[data-home-panel] summary').click();
  const home = widget.locator('[data-home-report]');
  await expect(home.locator('h4').first()).toHaveText('Destinations over 50 miles from home');
  await expect(home).toContainText('1 of 2 destinations (50%)');
  await expect(home).toContainText('1 of 3 destinations (33.3%)');
  await expect(home).toContainText('1 of 3 visits (33.3%)');
  await expect(home).toContainText('1 of 2 visits (50%)');
  await expect(home).not.toContainText('School');
  await widget.locator('[data-home-panel]').screenshot({path:path.join(outputDir, 'journey-home-' + viewport.width + '.png')});
  const frenchTrips = ['Start date,Start time,End date,End time,Distance(km),Start location,End location',
    ...[1,2,3,4,5].map(d => d + '/07/2025,08:00,' + d + '/07/2025,09:00,40,"Rue A, France","Rue B, France"')];
  await widget.locator('#journey-files').setInputFiles({name:'country.csv',mimeType:'text/csv',buffer:Buffer.from(frenchTrips.join('\n'))});
  await expect(widget.locator('[data-read]')).toContainText('9 unique journeys');
  await widget.locator('[data-calculate]').click();
  await widget.locator('[data-research]').check();
  await widget.locator('[data-payload] summary').click();
  await expect(payload).toContainText('profiles');
  await widget.locator('[data-storage]').screenshot({path:path.join(outputDir, 'journey-research-' + viewport.width + '.png')});
  expectedBody = JSON.parse(await payload.textContent());
  assert.equal(expectedBody.research.profiles[0].country,'FR');
  assert.equal(expectedBody.research.profiles[0].season,'JJA');
  assert.equal(expectedBody.research.latestSohBand,75);
  assert.doesNotMatch(JSON.stringify(expectedBody),/Rue A|2025|EXAMPLE|vehicleId|dayKey/);
  await widget.locator('#journey-preview-mode').selectOption('private');
  await expect(payload).not.toContainText('research');
  await widget.locator('#journey-preview-mode').selectOption('share');
  await widget.locator('[data-save]').click();
  await expect(widget.locator('[data-status]')).toContainText('Results shared');
  assert.deepEqual(contribution,expectedBody);
  await page.route('**/api/admin/journeys', (route) => route.fulfill({json:{estimated:{contributions:1, groups, returns, distanceFull, arrivalCharge10}}}));
  await page.goto(baseURL + '/admin/', {waitUntil:'load'});
  await revealAdminState(page);
  await page.evaluate(() => { window.ipaceGetIdentityToken = async () => 'visual-admin-token'; });
  await page.locator('[data-journey-totals]').click();
  await expect(page.locator('[data-journey-report]')).toContainText('Includes estimated distances');
  await expect(page.locator('[data-journey-report]')).toContainText('10% charge reserve on arrival');
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
  await page.addStyleTag({content: '.site-header {position:static !important}'});
  await page.locator('.journey-widget').screenshot({path:path.join(outputDir, `journey-admin-${viewport.width}.png`)});
  await page.close();
}

async function checkServiceRecordForm(viewport, screenshotName) {
  const page = await browser.newPage({ viewport });
  await mockMemberPresentation(page);
  await page.goto(baseURL + '/member/dashboard/', { waitUntil: 'networkidle' });
  await page.evaluate(() => {
    window.ipaceGetIdentityToken = async () => 'visual-member-token';
    document.querySelectorAll('[data-auth-content]').forEach((element) => { element.hidden = false; });
    document.querySelectorAll('[data-auth-pending], [data-auth-login-gate]').forEach((element) => { element.hidden = true; });
    document.querySelectorAll('[data-requires-auth]').forEach((element) => { element.style.display = ''; });
    document.querySelectorAll('[data-requires-guest], .cookie-notice').forEach((element) => {
      if (element.classList.contains('cookie-notice')) element.hidden = true;
      else element.style.display = 'none';
    });
    const container = document.querySelector('[data-auth-container]');
    document.dispatchEvent(new CustomEvent('member:data', {
      detail: {
        container,
        data: {
          vehicleRecords: [{
            id: 'vehicle-example',
            vehicle: { registration: 'EXAMPLE', modelYear: '2021', country: 'United Kingdom', mileage: 42000 }
          }],
          batteryReadings: [],
          serviceEvents: []
        }
      }
    }));
  });
  await page.waitForFunction(() => document.querySelector('[data-vehicle-workspace]').dataset.serviceProvidersReady === 'true');
  assert.equal(await page.locator('.member-experience-callout').getByRole('link', { name: 'Share your experience' }).count(), 1);
  const history = page.getByRole('region', { name: 'Vehicle history' });
  assert.equal(await history.getByRole('link', { name: 'Share your experience' }).count(), 1);
  await history.getByRole('button', { name: 'Add record' }).click();
  const recordType = page.getByLabel('Record type');
  await recordType.selectOption('service', { force: true });
  const provider = page.locator('[data-service-provider-lookup]');
  await expect(recordType).toHaveValue('service');
  await expect(provider).toBeVisible();
  await expect(provider).toBeEnabled();
  const providerName = new RegExp(escapeRegExp(providerFixture.name));
  for (const query of [providerFixture.name, providerFixture.town, providerFixture.postcode, providerFixture.county, providerFixture.addressLines[0]]) {
    await page.locator('[data-service-provider-lookup]').fill(query);
    assert.equal(await page.getByRole('option', { name: providerName }).isVisible(), true);
  }
  await page.locator('[data-service-provider-lookup]').fill(providerFixture.postcode);
  await page.locator('[data-service-provider-lookup]').press('ArrowDown');
  await page.locator('[data-service-provider-lookup]').press('Enter');
  await page.waitForFunction(({ name, postcode }) => {
    return document.querySelector('[data-service-provider-lookup]').value === name + ' — ' + postcode;
  }, { name: providerFixture.name, postcode: providerFixture.postcode });
  assert.equal(await page.locator('.campaign-selector').evaluate((element) => {
    return getComputedStyle(element).display === 'grid'
      && element.scrollWidth <= element.clientWidth;
  }), true, 'campaign choices must wrap without horizontal overflow');
  assert.equal(await page.locator('[data-service-event-form]').evaluate((element) => {
    return element.scrollWidth <= element.clientWidth;
  }), true, 'the service record form must not overflow its container');
  assert.equal(await page.getByText('Calculated automatically when both dates are entered').isVisible(), true);
  assert.equal(await page.getByText('Goodwill payment received').isVisible(), true);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), true);
  await page.locator('[data-event-panel]').scrollIntoViewIfNeeded();
  await page.screenshot({ path: path.join(outputDir, screenshotName), fullPage: true });
  await page.close();
}

async function checkPublicContentPage(url, heading, viewport, screenshotName) {
  const page = await browser.newPage({ viewport });
  await page.goto(baseURL + url, { waitUntil: 'load' });
  await page.evaluate(() => {
    document.querySelectorAll('.cookie-notice').forEach((element) => { element.hidden = true; });
  });
  await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
  if (url === '/updates/year-in-review-2026/') {
    const hero = page.locator('.update-article__hero img');
    for (const reducedMotion of ['no-preference', 'reduce']) {
      await page.emulateMedia({ reducedMotion });
      const expected = reducedMotion === 'reduce' ? '/images/responsive/new-year-2027.jpg-' : '/images/new-year-2027.webp';
      await expect.poll(() => hero.evaluate(image => image.currentSrc)).toContain(expected);
      await hero.evaluate(image => image.decode());
      if (reducedMotion === 'no-preference') {
        await page.getByRole('button', { name: 'Pause fireworks' }).click();
        await expect.poll(() => hero.evaluate(image => image.currentSrc)).toContain('/images/responsive/new-year-2027.jpg-');
        await page.getByRole('button', { name: 'Play fireworks' }).click();
        await expect.poll(() => hero.evaluate(image => image.currentSrc)).toContain(expected);
      } else {
        await expect(page.locator('.fireworks button')).toBeHidden();
      }
      const box = await hero.boundingBox();
      assert.ok(Math.abs(box.width / box.height - 16 / 9) < 0.01);
    }
  }
  if (url.endsWith('#battery-recalls')) {
    const headingBounds = await page.locator('#battery-recalls').boundingBox();
    const header = await page.locator('.site-header').boundingBox();
    assert.ok(headingBounds.y >= header.y + header.height && headingBounds.y + headingBounds.height <= viewport.height,
      'The linked recall heading should be visible below the sticky header');
    await page.screenshot({ path: path.join(outputDir, screenshotName) });
    await page.close();
    return;
  }
  if (url === '/updates/') {
    const reminderLink = page.locator('.dashboard-panel__title a[href="/updates/survey-final-straight/"]');
    assert.equal(await reminderLink.isVisible(), true);
    for (const slug of ['group-launched', 'data-collection-planned', 'methodology-published', 'dashboard-prototype']) {
      await expect(page.locator('.dashboard-panel__title a[href="/updates/' + slug + '/"]')).toBeVisible();
    }
  }
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), true);
  await page.screenshot({ path: path.join(outputDir, screenshotName), fullPage: true });
  await page.close();
}

async function checkPublicEvidenceCounters(url, viewport, screenshotName, showMemberCta = false, publicStatsOverrides = {}, expectedJoinedCountSize = '') {
  const page = await browser.newPage({ viewport });
  const isEvidence = url.startsWith('/admin/evidence-dashboard/');
  let authorized = false;
  await page.route(isEvidence ? '**/api/admin/evidence' : '**/api/public-stats?v=8', (route) => {
    if (isEvidence) {
      assert.equal(route.request().headers().authorization, 'Bearer visual-token');
      if (!authorized) return route.fulfill({status:403, json:{}});
    }
    return route.fulfill({
    contentType: 'application/json',
    body: JSON.stringify(Object.assign({
      schemaVersion: 8,
      generatedAt: '2026-07-29T09:30:00Z',
      joinedOwners: 429,
      registeredMembers: 401,
      ownersContributed: 287,
      vehiclesRegistered: 1042,
      vehiclesWithSoh: 196,
      sohReadings: 634,
      serviceEventsLogged: 148,
      vehiclesWithRepeatSoh: 83,
      averageReportedSoh: 87.4,
      medianReportedSoh: 89.5,
      modalReportedSoh: [90, 92],
      sohModeCount: 11,
      sohByMileage: [{ label: '50,000–74,999 miles', count: 30, averageReportedSoh: 85.4, medianReportedSoh: 86.5, approxMedianAgeYears: 5 }],
      sohByModelYear: [{ label: '2020', count: 50, averageReportedSoh: 87.4, medianReportedSoh: 89.5, approxMedianAgeYears: 6 }],
      sohByModelYearAndMileage: [{ label: '2020 · 50,000–74,999 miles', count: 12, averageReportedSoh: 84.3, medianReportedSoh: 85, approxMedianAgeYears: 6 }],
      averageSohChange: -2.7,
      sohDistribution: [
        { label: '90-100%', count: 61 },
        { label: '80-89.9%', count: 102 },
        { label: '70-79.9%', count: 28 },
        { label: 'Below 70%', count: 5 }
      ],
      serviceTypes: [{label:'Executive Office',count:33},{label:'Fault',count:85}],
      faultFixTimes: [{label:'7–27 days',count:18},{label:'90+ days',count:12}],
      modelYearDistribution: [
        { label: '2019', count: 92 },
        { label: '2020', count: 118 },
        { label: '2021', count: 102 }
      ]
    }, publicStatsOverrides))
    });
  });
  await page.goto(baseURL + url, { waitUntil: 'networkidle' });
  if (isEvidence) {
    const panel = page.locator('[data-admin-content]');
    await expect(page.locator('[data-auth-login-gate]')).toBeVisible();
    await expect(panel).toBeHidden();
    const login = uid => page.evaluate(id => {
      window.ipaceIdentityUser = {uid:id};
      window.ipaceGetIdentityToken = async () => 'visual-token';
      document.dispatchEvent(new CustomEvent('identity:login'));
    }, uid);
    await login('member');
    await expect(page.locator('[data-admin-only-gate]')).toBeVisible();
    await expect(panel).toBeHidden();
    authorized = true;
    await login('admin');
    await expect(panel).toBeVisible();
    await expect(panel.locator('[data-public-stat="vehiclesRegistered"]')).toHaveText('1,042');
    const introductions = panel.locator(':scope > p');
    await expect(introductions).toHaveCount(2);
    for (const paragraph of await introductions.all()) {
      const aligned = await paragraph.evaluate(element => {
        const text = element.getBoundingClientRect();
        const grid = element.nextElementSibling.getBoundingClientRect();
        return text.left === grid.left && text.right === grid.right;
      });
      assert.ok(aligned, 'Evidence paragraphs should span the grid below');
    }
  }
  if (expectedJoinedCountSize) {
    const joinedOwners = page.locator('[data-public-stat="joinedOwners"]').first();
    await joinedOwners.waitFor({ state: 'visible' });
    assert.equal(await joinedOwners.getAttribute('data-count-size'), expectedJoinedCountSize);
  }
  await page.evaluate(() => {
    document.querySelectorAll('.cookie-notice').forEach((element) => { element.hidden = true; });
  });
  if (showMemberCta) {
    await page.locator('.launch-hero__evidence').evaluate((element) => {
      element.style.display = '';
    });
    assert.equal(await page.getByRole('link', { name: 'Add Your Vehicle Data' }).isVisible(), true);
    assert.equal(
      await page.getByRole('link', { name: 'Add Your Vehicle Data' }).getAttribute('href'),
      '/member/dashboard/'
    );
    if (viewport.width < 640) {
      const mobileCtaComposition = await page.locator('.launch-hero__evidence-cta').evaluate((element) => {
        const bounds = element.getBoundingClientRect();
        const heroBounds = element.closest('.launch-hero').getBoundingClientRect();
        const textBounds = element.querySelector('p').getBoundingClientRect();
        const buttonBounds = element.querySelector('.btn').getBoundingClientRect();
        return {
          contained: bounds.left >= 0
            && bounds.right <= document.documentElement.clientWidth
            && bounds.top >= heroBounds.top
            && bounds.bottom <= heroBounds.bottom,
          vertical: getComputedStyle(element).flexDirection === 'column'
            && buttonBounds.top >= textBounds.bottom,
          compactButton: buttonBounds.width < bounds.width * 0.8
        };
      });
      assert.equal(mobileCtaComposition.contained, true,
        'the signed-in evidence CTA must remain fully contained by the mobile hero');
      assert.equal(mobileCtaComposition.vertical, true,
        'the signed-in evidence CTA must place its button below its text');
      assert.equal(mobileCtaComposition.compactButton, true,
        'the signed-in evidence CTA button must not dominate the mobile subsection');
    }
  }
  if (url === '/' && !showMemberCta) {
    assert.equal(await page.locator('.launch-hero__evidence').isVisible(), false,
      'the homepage evidence module must stay hidden for signed-out visitors');
    assert.equal(await page.getByRole('link', { name: 'Add Your Vehicle Data' }).isVisible(), false);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), true);
    await page.screenshot({ path: path.join(outputDir, screenshotName), fullPage: true });
    await page.close();
    return;
  }
  if (url.startsWith('/evidence-dashboard/')) {
    await expect(page.getByRole('heading', { level: 1, name: 'Evidence dashboard' })).toBeVisible();
    const introduction = page.locator('.public-evidence > p').first();
    await expect(introduction).toHaveCSS('max-width', 'none');
    const intro = await introduction.boundingBox();
    const chart = await page.locator('.public-evidence .bar-chart').first().boundingBox();
    assert.equal(intro.x, chart.x, 'Evidence introduction and charts share a left edge');
    assert.equal(intro.width, chart.width, 'Evidence introduction spans the chart width');
    await expect(page.locator('[data-public-distribution="model-year"]')).toContainText('2020');
    await expect(page.locator('[data-public-distribution="service-types"]')).toContainText('Executive Office');
    await expect(page.locator('[data-public-distribution="fault-fix"]')).toContainText('90+ days');
    await expect(page.locator('[data-public-distribution="soh"]')).toHaveCount(0);
    await expect(page.locator('[data-public-stat="vehiclesWithSoh"]')).toHaveText('196');
    await expect(page.locator('[data-public-stat="medianReportedSoh"]')).toHaveText('89.5%');
    await expect(page.locator('[data-public-stat="modalReportedSoh"]')).toHaveText('90%, 92%');
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), true);
    await page.screenshot({path: path.join(outputDir, screenshotName), fullPage: true});
    await page.close();
    return;
  }
  if (url.startsWith('/updates/90-percent-charge-limit/')) {
    await expect(page.locator('.update-header__title')).toHaveText('What does a 90% charge limit mean for a regular family journey?');
    const title = await page.locator('.update-header__title').textContent();
    const titleLayout = await page.locator('.update-header__title').evaluate((heading) => {
      const text = heading.firstChild;
      const range = document.createRange();
      const start = text.textContent.indexOf('mean for');
      range.setStart(text, 0);
      range.setEnd(text, 1);
      const firstTop = range.getBoundingClientRect().top;
      range.setStart(text, start);
      range.setEnd(text, start + 4);
      return { meanOnFirstLine: Math.abs(range.getBoundingClientRect().top - firstTop) < 1, wrap: getComputedStyle(heading).textWrapStyle, topPadding: getComputedStyle(heading.closest('.update-header')).paddingTop };
    });
    assert.equal(titleLayout.wrap, 'auto', 'headlines should wrap naturally rather than balance');
    assert.equal(titleLayout.topPadding, '24px', 'article header should use compact top padding');
    if (page.viewportSize().width === 804) {
      assert.ok(titleLayout.meanOnFirstLine, 'split-pane headline should fit mean on the first line');
    }
    assert.ok(title.includes('90%\u00a0charge\u00a0limit'), 'the charge-limit phrase must stay together');
    await expect(page.locator('.update-article__hero img')).toHaveAttribute('src', '/images/seaside-journey.jpg');
    await page.locator('.update-article__hero img').evaluate((img) => img.decode());
    await expect(page.locator('[data-public-stat="medianReportedSoh"]')).toHaveText('89.5%');
    await expect(page.locator('[data-public-stat="modalReportedSoh"]')).toHaveText('90%, 92%');
    await expect(page.locator('[data-public-stat="sohModeCount"]')).toHaveText('11');
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), true);
    await page.screenshot({ path: path.join(outputDir, screenshotName), fullPage: true });
    await page.close();
    return;
  }
  await page.locator('[data-public-stat="serviceEventsLogged"]').first().waitFor({ state: 'visible' });
  assert.equal(await page.locator('[data-public-stat="vehiclesRegistered"]').first().textContent(), '1,042');
  assert.equal(await page.locator('[data-public-stat="sohReadings"]').first().textContent(), '634');
  assert.equal(await page.locator('[data-public-stat="serviceEventsLogged"]').first().textContent(), '148');
  if (url.startsWith('/admin/evidence-dashboard/')) {
    assert.equal(await page.locator('[data-public-stat="medianReportedSoh"]').textContent(), '89.5%');
    assert.equal(await page.locator('[data-public-stat="modalReportedSoh"]').textContent(), '90%, 92%');
    assert.match(await page.locator('[data-public-cohorts="sohByModelYearAndMileage"]').textContent(), /2020 · 50,000–74,999 miles/);
  }
  if (url === '/') {
    assert.equal(await page.locator('.launch-hero .hero__media > .launch-hero__evidence').count(), 1);
    assert.equal(await page.locator('.launch-evidence-wreaths .launch-member-count').count(), 3);
    assert.equal(await page.locator('.launch-evidence-wreaths .launch-member-count__laurels').count(), 3);
    const numberClearance = await page.locator('.launch-evidence-wreaths .launch-member-count').evaluateAll((wreaths) => wreaths.map((wreath) => ({
      numberWidth: wreath.querySelector('.launch-member-count__value').getBoundingClientRect().width,
      wreathWidth: wreath.getBoundingClientRect().width
    })));
    assert.equal(numberClearance.every(({ numberWidth, wreathWidth }) => numberWidth <= wreathWidth * 0.6), true,
      'all evidence counts need visible clearance inside their laurels');
    const evidenceComposition = await page.evaluate(() => {
      const hero = document.querySelector('.launch-hero');
      const heroInner = hero.querySelector('.hero__inner');
      const media = heroInner.querySelector('.hero__media');
      const image = media.querySelector('img');
      const evidence = hero.querySelector('.launch-hero__evidence');
      const wreaths = Array.from(evidence.querySelectorAll('.launch-member-count'));
      const heroBounds = hero.getBoundingClientRect();
      const imageBounds = image.getBoundingClientRect();
      const evidenceBounds = evidence.getBoundingClientRect();
      const wreathBounds = wreaths.map((wreath) => wreath.getBoundingClientRect());
      const headlineWreathBounds = heroInner.querySelector('.launch-member-count').getBoundingClientRect();
      const memberCta = hero.querySelector('.launch-hero__evidence-cta');
      return {
        background: getComputedStyle(evidence).backgroundColor,
        borderTopWidth: getComputedStyle(evidence).borderTopWidth,
        ctaBorderTopWidth: getComputedStyle(memberCta).borderTopWidth,
        followsHeroImage: evidenceBounds.top >= imageBounds.bottom,
        belongsToMediaColumn: evidence.parentElement === media,
        containedByHero: evidenceBounds.bottom <= heroBounds.bottom,
        subordinateSize: wreathBounds.every((bounds) => bounds.width < headlineWreathBounds.width),
        oneRow: Math.max(...wreathBounds.map((bounds) => bounds.top))
          - Math.min(...wreathBounds.map((bounds) => bounds.top)) < 2
      };
    });
    assert.equal(evidenceComposition.background, 'rgba(0, 0, 0, 0)');
    assert.equal(evidenceComposition.borderTopWidth, '0px');
    assert.equal(evidenceComposition.ctaBorderTopWidth, '0px');
    assert.equal(evidenceComposition.followsHeroImage, true);
    assert.equal(evidenceComposition.belongsToMediaColumn, true);
    assert.equal(evidenceComposition.containedByHero, true);
    assert.equal(evidenceComposition.subordinateSize, true);
    assert.equal(evidenceComposition.oneRow, true);
  }
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), true);
  await page.screenshot({ path: path.join(outputDir, screenshotName), fullPage: true });
  await page.close();
}

let decemberEmailHTML;
let yearEndHTML;
const yearEnd = {
  id: 'year-in-review-2026', name: '2026 in review', description: 'Year-end review',
  subject: '2026 - Look how far we came, and where we are heading in 2027',
  markdown: fs.readFileSync('functions/firebase-go/email-templates/year-in-review-2026.md', 'utf8').split('\n---\n')[1].trim()
};

async function checkMarketingMessages(viewport, screenshotName, reminder = false, previewOnly = false, broadcast = false) {
  const reduced = viewport.width === 390;
  const page = await browser.newPage({ viewport, reducedMotion: reduced ? 'reduce' : 'no-preference' });
  const december = {
    id: 'member-progress-december-2026',
    name: 'December 2026 — five months on',
    description: 'Update all consented members on H572, legal preparations and how to help.',
    subject: 'H572 and the journeys we used to make on one charge',
    markdown: fs.readFileSync('functions/firebase-go/email-templates/member-progress-december-2026.md', 'utf8').split('\n---\n')[1].trim()
  };
  const response = {
    id: 'jlr-response-october-2026',
    name: 'JLR response — 2 October 2026',
    description: 'Update verified members on JLR’s response.',
    subject: 'JLR has replied: we hoped for more',
    markdown: 'Hello {{firstName}},\n\n[Read our assessment](https://ipace-owners.org/updates/jlr-response-2-october-2026/){.button}'
  };
  const survey = {
    id: reminder ? 'survey-closing-reminder-september-2026' : 'survey-september-2026',
    name: 'September 2026 — Preferred outcomes survey',
    description: 'Invite every consented member to the September preferred-outcomes survey.',
    subject: 'Have your say before our September meeting with JLR',
    markdown: 'Hi {{firstName}},\n\n[Have your say — tell us what you need](https://ipace-owners.org/member/survey-response/?id=survey_38447815d17b0e954a4edbca1b9600c9){.button}'
  };
  await page.route('**/api/admin/marketing-message-templates', (route) => route.fulfill({
    contentType: 'application/json',
    body: JSON.stringify({ templates: [yearEnd, december, response, survey] })
  }));
  await page.route('**/api/admin/marketing-message-preview', (route) => route.fulfill({
    contentType: 'application/json',
    body: JSON.stringify({
      previewOnly,
      eligible: previewOnly ? 0 : 412,
      subject: survey.subject,
      html: '<!doctype html><html><body><h1>September survey</h1>' + (previewOnly ? '<img src="https://ipace-owners.org/images/september-survey-reminder-2026-hero.jpg" alt="Campaign hero" style="max-width:100%">' : '') + '</body></html>',
      text: 'September survey',
      previewDigest: broadcast ? 'example' : '',
      confirmation: broadcast ? 'PREPARE 412' : previewOnly ? '' : 'SEND 412',
      notice: previewOnly ? 'Layout preview only: survey missing in this environment. Dated figures; sending disabled.' : 'Only members who opted in to group communications are included.'
    })
  }));
  await page.goto(baseURL + '/admin/marketing-messages/', { waitUntil: 'load' });
  await revealAdminState(page);
  await assertAdminBreadcrumb(page, 'Mass mailings');
  await page.evaluate(() => {
    window.firebase = { auth: () => ({ currentUser: { getIdToken: async () => 'visual-admin-token' } }) };
  });
  await page.locator('[data-marketing-message-template]').selectOption(response.id);
  await page.waitForFunction((expectedName) => document.querySelector('[data-marketing-message-name]').value === expectedName, response.name);
  assert.equal(await page.locator('[data-marketing-message-markdown]').evaluate((field) => field.readOnly), true);
  await page.locator('[data-marketing-message-template]').selectOption(survey.id);
  await page.waitForFunction((expectedName) => document.querySelector('[data-marketing-message-name]').value === expectedName, survey.name);
  assert.equal(await page.locator('[data-marketing-message-name]').inputValue(), survey.name);
  assert.equal(await page.locator('[data-marketing-message-markdown]').evaluate((field) => field.readOnly), reminder);
  await page.locator('[data-marketing-message-form]').evaluate((form) => form.requestSubmit());
  await page.frameLocator('[data-marketing-message-html]').getByText('September survey').waitFor({ state: 'visible' });
  assert.equal(await page.locator('[data-marketing-message-send]').isVisible(), !previewOnly);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), true);
  await page.screenshot({ path: path.join(outputDir, screenshotName), fullPage: true });
  if (broadcast) {
    await page.route('**/api/admin/mail-report', route => route.fulfill({json:{
      configured:true, broadcasts:{sample:{Name:'December update',Messages:120,Delivered:118,Opened:52,Clicked:18,Bounced:1,Complaints:1,Failed:0,Suppressed:0,Delayed:1}},
      issues:[{Address:'owner@example.org',Category:'Sign-in',Reason:'Temporary bounce',At:'2026-12-28T10:00:00Z'},
        {Address:'second@example.org',Category:'December update',Reason:'Spam complaint',At:'2026-12-27T10:00:00Z'}]
    }}));
    const report = page.locator('[data-mail-report]');
    await report.locator('button').click();
    await expect(report).toContainText('118 delivered');
    await expect(report).toContainText('Spam complaint');
    await report.locator('input').fill('Sign-in');
    await expect(report.locator('li')).toHaveCount(1);
    await expect(report.locator('li')).toContainText('owner@example.org');
    await report.screenshot({path:path.join(outputDir,'report-' + screenshotName)});
    await page.route('**/api/admin/marketing-message-send', route => {
      const body = route.request().postDataJSON();
      assert.equal(body.confirmation, 'PREPARE 412');
      return route.fulfill({ json: { prepared:true, importId:'example', confirmation:'BROADCAST 412' } });
    });
    await page.locator('[data-marketing-message-confirm]').fill('PREPARE 412');
    await page.locator('[data-marketing-message-send-button]').click();
    await expect(page.locator('[data-marketing-message-confirm-hint]')).toContainText('BROADCAST 412');
    await page.locator('[data-marketing-message-send]').screenshot({path:path.join(outputDir, 'prepared-' + screenshotName)});
    const trace = '0123456789abcdef0123456789abcdef';
    await page.evaluate(() => { window.ipaceIdentityUser = {uid:'test-admin'}; });
    await page.route('**/api/admin/marketing-message-send', route => {
      const body = route.request().postDataJSON();
      if (body.confirmation === 'BROADCAST 412') {
        return route.fulfill({ json:{ partialDigest:'subset', confirmation:'BROADCAST 410 OF 412',
          mailCount:410, missing:['example@invalid.c','missing@example.nl9'] } });
      }
      assert.equal(body.confirmation, 'BROADCAST 410 OF 412');
      assert.equal(body.partialDigest, 'subset');
      return route.fulfill({status:409, headers:{'X-Trace-Id':trace}, json:{error:'Eligibility changed. Preview again.'}});
    });
    const send = page.locator('[data-marketing-message-send]');
    const confirm = send.locator('[data-marketing-message-confirm]');
    await confirm.fill('BROADCAST 412');
    await send.locator('[type=submit]').click();
    await expect(send).toContainText('Only 410 members can be mailed. 2 failed to import.');
    await expect(confirm).toHaveValue('');
    await expect(send.locator('[data-mail-missing] li')).toHaveCount(2);
    await expect(send.locator('[data-mail-missing]')).toContainText('example@invalid.c');
    await page.screenshot({path:path.join(outputDir,'partial-' + screenshotName)});
    await confirm.fill('BROADCAST 410 OF 412');
    await send.locator('[type=submit]').click();
    await expect(send.locator('[data-mail-feedback]')).toContainText(trace);
    const traces = page.locator('.admin-traces');
    await expect(traces).toContainText('HTTP 409');
    await expect(traces).toContainText(trace);
    await traces.screenshot({path:path.join(outputDir,'trace-' + screenshotName)});
    await send.locator('[data-report-bug]').click();
    const details = page.locator('[data-support-details]');
    await expect(details).toContainText(trace);
    await expect(details).not.toContainText('invalid.c');
    await page.locator('[data-support-close]').click();
    await page.route('**/api/admin/marketing-message-preview', route => route.fulfill({json:{
      testOnly:true,eligible:0,previewDigest:'test-digest',subject:survey.subject,html:'<p>Preview</p>',text:'Preview',
      notice:'No eligible recipients. You can still send a test to your verified admin address.'
    }}));
    await page.locator('[data-marketing-message-form]').evaluate(form => form.requestSubmit());
    await expect(page.locator('[data-mail-action]')).toHaveText('Test this email');
    await expect(page.locator('[data-marketing-message-confirm]')).toBeHidden();
    await expect(page.locator('[data-marketing-message-send-button]')).toBeHidden();
    await page.locator('[data-marketing-message-send]').screenshot({path:path.join(outputDir,'self-test-' + screenshotName)});
    await page.route('**/api/admin/marketing-message-send', route => {
      assert.equal(route.request().postDataJSON().confirmation,'TEST');
      return route.fulfill({json:{test:true}});
    });
    await page.locator('[data-mail-test]').click();
    await expect(page.locator('[data-marketing-message-status]')).toContainText('Test sent to your account only');
    await page.close();
    return;
  }
  if (previewOnly) {
    const previewImage = page.frameLocator('[data-marketing-message-html]').locator('img');
    await previewImage.waitFor({ state: 'visible' });
    const imageWidth = await previewImage.evaluate((img) => {
      if (img.complete) return img.naturalWidth;
      return new Promise((resolve, reject) => {
        img.addEventListener('load', () => resolve(img.naturalWidth), { once: true });
        img.addEventListener('error', () => reject(new Error('Campaign hero did not load.')), { once: true });
      });
    });
    assert.equal(imageWidth, 1120);
    assert.equal(await page.frameLocator('[data-marketing-message-html]').locator('img').getAttribute('src'), baseURL + '/images/september-survey-reminder-2026-hero.jpg');
    assert.match(await page.locator('[data-marketing-message-audience]').textContent(), /sending disabled/);
    let sends = 0;
    await page.route('**/api/admin/marketing-message-send', (route) => { sends += 1; return route.abort(); });
    await page.locator('[data-marketing-message-send]').evaluate((form) => form.dispatchEvent(new Event('submit', { cancelable: true })));
    assert.equal(sends, 0, 'layout previews cannot invoke sending, even via a synthetic submit');
  }
  if (reminder && !previewOnly) {
    assert.match(await page.locator('[data-marketing-message-audience]').textContent(), /have not yet answered/);
    await page.locator('[data-marketing-message-template]').selectOption('');
    assert.equal(await page.locator('[data-marketing-message-markdown]').evaluate((field) => field.readOnly), false);
    assert.equal(await page.locator('[data-marketing-message-send]').isVisible(), false);
  }
  if (!reminder) {
    let sends = 0;
    await page.route('https://ipace-owners.org/images/member-progress-motorway-v7.png', route => route.fulfill({ path: 'public/images/member-progress-motorway-v7.png' }));
    await page.route('**/api/admin/marketing-message-send', (route) => { sends += 1; return route.abort(); });
    await page.route('**/api/admin/marketing-message-preview', (route) => route.fulfill({
      json: {
        eligible: 412, subject: december.subject, confirmation: 'SEND 412',
        html: decemberEmailHTML,
        text: december.markdown,
        notice: 'Only members who opted in to group communications are included.'
      }
    }));
    await page.locator('[data-marketing-message-template]').selectOption(december.id);
    await expect(page.locator('[data-marketing-message-subject]')).toHaveValue(december.subject);
    await expect(page.locator('[data-marketing-message-markdown]')).toHaveValue(december.markdown);
    await expect(page.locator('[data-marketing-message-send]')).toBeHidden();
    const previewRequest = page.waitForRequest('**/api/admin/marketing-message-preview');
    await page.getByRole('button', { name: 'Preview consented audience' }).click();
    assert.equal((await previewRequest).postDataJSON().templateId, december.id);
    await expect(page.frameLocator('[data-marketing-message-html]').getByText('Read the five-month update')).toBeVisible();
    await expect(page.locator('[data-marketing-message-audience]')).toContainText('412 registered members');
    await expect(page.locator('[data-marketing-message-confirm-hint]')).toContainText('SEND 412');
    assert.equal(sends, 0);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
    await page.screenshot({ path: path.join(outputDir, screenshotName.replace('marketing-messages', 'december-update')), fullPage: true });
    await page.route('**/api/admin/marketing-message-preview', route => route.fulfill({
      json: { eligible: 412, subject: yearEnd.subject, testOnly: true, html: yearEndHTML, text: yearEnd.markdown }
    }));
    await page.locator('[data-marketing-message-template]').selectOption(yearEnd.id);
    await expect(page.locator('[data-marketing-message-subject]')).toHaveValue(yearEnd.subject);
    await page.locator('[data-marketing-message-markdown]').fill(yearEnd.markdown + '\nThanks!');
    const edited = page.waitForRequest('**/api/admin/marketing-message-preview');
    await page.getByRole('button', { name: 'Preview consented audience' }).click();
    const draft = (await edited).postDataJSON();
    assert.equal(draft.templateId, '');
    assert.equal(draft.newYearHero, true);
    const hero = page.frameLocator('[data-marketing-message-html]').locator('picture img');
    await expect(hero).toBeVisible();
    await expect.poll(() => hero.evaluate(img => img.currentSrc)).toBe(baseURL + '/images/new-year-2027.' + (reduced ? 'jpg' : 'webp'));
    await expect.poll(() => hero.evaluate(img => img.naturalWidth)).toBe(reduced ? 1672 : 1080);
    await page.screenshot({path: path.join(outputDir, 'year-end-admin-' + viewport.width + '.png'), fullPage:true});
    assert.equal(sends, 0);
  }
  await page.close();
}

async function checkSurveyReminder() {
  const fixtureDir = fs.mkdtempSync(path.join(os.tmpdir(), 'survey-reminder-'));
  const fixturePath = path.join(fixtureDir, 'email.html');
  try {
    execFileSync('go', ['test', '-count=1', '-run', '^TestRenderSurveyReminderEmailFixture$', '.'], {
      cwd: 'functions/firebase-go', env: { ...process.env, SURVEY_REMINDER_PREVIEW: fixturePath }
    });
    const html = fs.readFileSync(fixturePath, 'utf8');
    assert.ok(fs.statSync('public/images/september-survey-reminder-2026-hero.jpg').size < 250 * 1024);
    for (const width of [800, 390]) {
      for (const blocked of [false, true]) {
        const page = await browser.newPage({ viewport: { width, height: 900 } });
        await page.route('https://ipace-owners.org/images/**', (route) => blocked
          ? route.abort()
          : route.fulfill({ path: path.join('public/images', path.basename(new URL(route.request().url()).pathname)) }));
        await page.setContent(html, { waitUntil: 'load' });
        assert.equal(await page.getByText('540', { exact: true }).isVisible(), true);
        assert.equal(await page.locator('a[href*="sharer"], a[href*="wa.me"], a[href*="twitter.com/intent"], a[href*="linkedin.com/sharing"]').count(), 4);
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
        if (!blocked) {
          assert.deepEqual(await page.locator('img').evaluate((img) => [img.naturalWidth, img.naturalHeight]), [1120, 630]);
        }
        await page.screenshot({ path: path.join(outputDir, `survey-reminder-email-${width}${blocked ? '-images-blocked' : ''}.png`), fullPage: true });
        await page.close();
      }
    }
    for (const width of [1440, 390]) {
      for (const offline of [false, true]) {
        const page = await browser.newPage({ viewport: { width, height: 1000 } });
        await page.route('**/api/public-stats*', (route) => offline ? route.abort() : route.fulfill({
          json: { joinedOwners: 1477, vehiclesRegistered: 721, sohReadings: 130, serviceEventsLogged: 182 }
        }));
        await page.route('**/api/survey-participation', (route) => offline ? route.abort() : route.fulfill({ json: { responses: 541 } }));
        await page.goto(baseURL + '/updates/survey-final-straight/', { waitUntil: 'networkidle' });
        assert.equal(await page.locator('[data-survey-participation] strong').textContent(), offline ? '540' : '541');
        assert.equal(await page.locator('[data-public-stat="joinedOwners"]').textContent(), offline ? '1477' : '1,477');
        assert.equal(await page.locator('.survey-reminder-pill').first().evaluate((link) => getComputedStyle(link).borderRadius), '999px');
        assert.equal(await page.locator('.prose .social-share__link').first().evaluate((link) => getComputedStyle(link).color), 'rgb(15, 118, 110)');
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
        await page.screenshot({ path: path.join(outputDir, `survey-reminder-update-${width}${offline ? '-fallback' : ''}.png`), fullPage: true });
        await page.close();
      }
    }
    const closingFixturePath = path.join(fixtureDir, 'closing-email.html');
    execFileSync('go', ['test', '-count=1', '-run', '^TestRenderSurveyClosingReminderEmailFixture$', '.'], {
      cwd: 'functions/firebase-go', env: { ...process.env, SURVEY_CLOSING_REMINDER_PREVIEW: closingFixturePath }
    });
    const closingHTML = fs.readFileSync(closingFixturePath, 'utf8');
    for (const width of [800, 390]) {
      const page = await browser.newPage({ viewport: { width, height: 900 } });
      await page.route('https://ipace-owners.org/images/**', (route) => route.fulfill({ path: path.join('public/images', path.basename(new URL(route.request().url()).pathname)) }));
      await page.setContent(closingHTML, { waitUntil: 'load' });
      assert.equal(await page.getByText('Less than 24 hours to go.').isVisible(), true);
      assert.equal(await page.locator('a[href*="survey-closing-tomorrow"]').count(), 4);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
      await page.screenshot({ path: path.join(outputDir, `survey-closing-email-${width}.png`), fullPage: true });
      await page.close();
    }
    for (const width of [1440, 390]) {
      const page = await browser.newPage({ viewport: { width, height: 1000 } });
      await page.route('**/api/public-stats*', (route) => route.abort());
      await page.route('**/api/survey-participation', (route) => route.abort());
      await page.goto(baseURL + '/updates/survey-closing-tomorrow/', { waitUntil: 'networkidle' });
      assert.equal(await page.locator('[data-survey-participation] strong').textContent(), '738');
      assert.equal(await page.locator('[data-public-stat="joinedOwners"]').textContent(), '1550');
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
      await page.screenshot({ path: path.join(outputDir, `survey-closing-update-${width}.png`), fullPage: true });
      await page.close();
    }
  } finally {
    fs.rmSync(fixtureDir, { recursive: true, force: true });
  }
}

async function checkPostMeetingNextSteps() {
  const fixtureDir = fs.mkdtempSync(path.join(os.tmpdir(), 'post-meeting-next-steps-'));
  const fixturePath = path.join(fixtureDir, 'email.html');
  try {
    execFileSync('go', ['test', '-count=1', '-run', '^TestRenderPostMeetingNextStepsEmailFixture$', '.'], {
      cwd: 'functions/firebase-go', env: { ...process.env, POST_MEETING_NEXT_STEPS_PREVIEW: fixturePath }
    });
    const html = fs.readFileSync(fixturePath, 'utf8');
    for (const width of [800, 390]) {
      const page = await browser.newPage({ viewport: { width, height: 900 } });
      await page.route('https://ipace-owners.org/images/**', (route) => route.fulfill({
        path: path.join('public/images', path.basename(new URL(route.request().url()).pathname))
      }));
      await page.setContent(html, { waitUntil: 'load' });
      assert.equal(await page.getByText('What we have asked JLR to do next', { exact: true }).isVisible(), true);
      assert.equal(await page.getByText('1624 members', { exact: false }).isVisible(), true);
      assert.equal(await page.locator('a[href*="sharer"], a[href*="wa.me"], a[href*="twitter.com/intent"], a[href*="linkedin.com/sharing"]').count(), 4);
      assert.equal(await page.locator('a[href*="what-we-have-asked-jlr-to-do-next"]').first().evaluate((link) => getComputedStyle(link).borderRadius), '999px');
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
      await page.screenshot({ path: path.join(outputDir, `post-meeting-next-steps-email-${width}.png`), fullPage: true });
      await page.close();
    }
    for (const width of [1440, 390]) {
      const page = await browser.newPage({ viewport: { width, height: 1000 } });
      await page.route('**/api/public-stats*', (route) => route.fulfill({ json: { joinedOwners: 1624 } }));
      await page.goto(baseURL + '/updates/what-we-have-asked-jlr-to-do-next/', { waitUntil: 'networkidle' });
      assert.equal(await page.locator('[data-public-stat="joinedOwners"]').textContent(), '1,624');
      assert.equal(await page.getByText('Response deadline: Friday 2 October 2026').isVisible(), true);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
      await page.screenshot({ path: path.join(outputDir, `post-meeting-next-steps-update-${width}.png`), fullPage: true });
      await page.close();
    }
  } finally {
    fs.rmSync(fixtureDir, { recursive: true, force: true });
  }
}

async function checkCampaignEmail(testName, envKey, imageName, imageWidth, prefix) {
  const fixtureDir = fs.mkdtempSync(path.join(os.tmpdir(), prefix + '-'));
  const fixturePath = path.join(fixtureDir, 'email.html');
  try {
    execFileSync('go', ['test', '-count=1', '-run', '^' + testName + '$', '.'], {
      cwd: 'functions/firebase-go', env: { ...process.env, [envKey]: fixturePath }
    });
    const html = fs.readFileSync(fixturePath, 'utf8');
    for (const width of [800, 390]) {
      const reduced = prefix === 'year-end-email' && width === 390;
      const page = await browser.newPage({ viewport: { width, height: 900 }, reducedMotion: reduced ? 'reduce' : 'no-preference' });
      await page.route('https://ipace-owners.org/images/**', (route) => route.fulfill({
        path: path.join('public/images', path.basename(new URL(route.request().url()).pathname))
      }));
      await page.setContent(html, { waitUntil: 'load' });
      const hero = page.locator(`img[src*="${imageName}"]`);
      assert.equal(await hero.count(), 1);
      if (prefix === 'year-end-email') {
        assert.equal(await hero.evaluate(img => img.currentSrc), 'https://ipace-owners.org/images/new-year-2027.' + (reduced ? 'jpg' : 'webp'));
      }
      assert.equal(await hero.evaluate((img) => img.naturalWidth), reduced ? 1672 : imageWidth);
      if (prefix === 'december-progress-email') {
        await expect(page.getByText('Read the five-month update')).toBeVisible();
        await expect(page.locator('a[href*="email-unsubscribe"]')).toBeVisible();
      }
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
      await page.screenshot({ path: path.join(outputDir, `${prefix}-${width}.png`), fullPage: true });
      await page.close();
    }
    return html;
  } finally {
    fs.rmSync(fixtureDir, { recursive: true, force: true });
  }
}

async function checkPostMeetingCampaignAdmin(viewport, screenshotName) {
  const page = await browser.newPage({ viewport });
  const campaign = {
    id: 'post-meeting-next-steps',
    name: 'September 2026 — What we have asked JLR to do next',
    description: 'Explain the post-meeting request and deadline to verified members.',
    subject: 'What we have asked JLR to do next',
    markdown: 'Hi {{firstName}},\n\n[Read the full member update](https://ipace-owners.org/updates/what-we-have-asked-jlr-to-do-next/){.button}'
  };
  await page.route('**/api/admin/marketing-message-templates', (route) => route.fulfill({
    contentType: 'application/json', body: JSON.stringify({ templates: [campaign] })
  }));
  await page.route('**/api/admin/marketing-message-preview', (route) => route.fulfill({
    contentType: 'application/json',
    body: JSON.stringify({
      eligible: 1280,
      campaignId: 'post-meeting-next-steps-staging-2026-09-28',
      subject: campaign.subject,
      html: '<!doctype html><html><body><h1>What we have asked JLR to do next</h1><p>Verified member preview.</p></body></html>',
      text: 'What we have asked JLR to do next',
      confirmation: 'SEND 1280',
      notice: 'Only communication-consented members with a verified account are included.'
    })
  }));
  await page.goto(baseURL + '/admin/marketing-messages/', { waitUntil: 'load' });
  await revealAdminState(page);
  await page.evaluate(() => {
    window.firebase = { auth: () => ({ currentUser: { getIdToken: async () => 'visual-admin-token' } }) };
  });
  await page.locator('[data-marketing-message-template]').selectOption(campaign.id);
  await page.waitForFunction((expectedName) => document.querySelector('[data-marketing-message-name]').value === expectedName, campaign.name);
  assert.equal(await page.locator('[data-marketing-message-markdown]').evaluate((field) => field.readOnly), true);
  await page.locator('[data-marketing-message-form]').evaluate((form) => form.requestSubmit());
  await page.frameLocator('[data-marketing-message-html]').getByText('Verified member preview.').waitFor({ state: 'visible' });
  assert.match(await page.locator('[data-marketing-message-audience]').textContent(), /verified members who have signed in at least once/);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
  await page.screenshot({ path: path.join(outputDir, screenshotName), fullPage: true });
  await page.close();
}

async function checkSurveyInsights(viewport, suffix) {
  const page = await browser.newPage({ viewport });
  let insightRequests = 0;
  await page.addInitScript(() => {
    window.firebase = { auth: () => ({ currentUser: { getIdToken: () => Promise.resolve('visual-token') } }) };
  });
  await page.route('**/api/admin/survey-insights', (route) => {
    insightRequests += 1;
    if (insightRequests <= (suffix === 'mobile' ? 3 : 1)) {
      return route.fulfill({ status: 504, contentType: 'text/html', body: '<html>Gateway timeout</html>' });
    }
    return route.fulfill({
    contentType: 'application/json',
    body: JSON.stringify({
      survey: { id: 'visual-survey', title: 'Owner priorities', question: 'Which outcomes would you support?', options: [
        { id: 'repair', name: 'Full HV Replacement', description: 'A reliable replacement without repeat visits.' },
        { id: 'buyback', name: 'A Fair Buy Back', description: 'A fair price despite the affected market value.' },
        { id: 'neither', name: 'None of the above', description: 'Neither primary route meets my needs.' },
        { id: 'compensation', name: 'Fair Compensation', description: 'For disruption and repeat visits.' },
        { id: 'concerns', name: 'Additional Concerns', description: 'Other faults also need rectifying.' }
      ] },
      counts: { repair: 8, buyback: 5, neither: 1, compensation: 3, concerns: 2 }, preferredCounts: { repair: 6, buyback: 2 }, textCounts: { repair: 4, buyback: 3, neither: 1, compensation: 2, concerns: 1 },
      totalResponses: 10, offset: 0, nextOffset: 10, hasMore: false,
      items: [{ optionId: 'repair', sentiment: 'negative', themes: ['battery', 'service'], signals: [{ name: 'repair-delays', sentiment: 'negative' }] }, { optionId: 'buyback', sentiment: 'mixed', themes: ['warranty'], signals: [{ name: 'resale-value', sentiment: 'negative' }] }, { optionId: 'repair', sentiment: 'unclassified', themes: [] }],
      quotes: ['ugly', 'bad', 'good'].flatMap((kind) => [1, 2, 3].map((index) => ({ kind, optionId: kind === 'ugly' ? 'buyback' : 'repair', sentiment: kind === 'good' ? 'positive' : 'negative', text: `${kind} comment ${index}: The owner described how the car and service experience affected them.` }))),
      finding: 'Battery repair delays affected several comments.'
    })
    });
  });
  await page.route('**/api/admin/survey-insights-summary', (route) => route.fulfill({
    contentType: 'application/json',
    body: JSON.stringify({ overview: 'Owners raised battery repair delays and warranty uncertainty.', actions: ['Set out a lasting repair plan', 'Publish repair-time targets', 'Clarify warranty terms'] })
  }));
  let savedReport = null;
  let savedDeck = null;
  await page.route('**/api/admin/survey-insight-archive**', (route) => {
    const url = new URL(route.request().url());
    if (route.request().method() === 'POST') {
      savedReport = route.request().postDataJSON();
      return route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify({ id: 'analysis_test', createdAt: '2026-09-22T10:00:00Z' }) });
    }
    if (url.searchParams.has('analysisId')) return route.fulfill({ contentType: 'application/json', body: JSON.stringify(savedReport) });
    return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ analyses: savedReport ? [{ id: 'analysis_test', createdAt: '2026-09-22T10:00:00Z', responseCount: 10, commentCount: 3, decks: savedDeck ? [{ id: 'deck_test', createdAt: '2026-09-22T11:00:00Z', quoteIndexes: savedDeck.quoteIndexes, overview: savedDeck.overview, actions: savedDeck.actions }] : [] }] : [] }) });
  });
  await page.route('**/api/admin/survey-insight-deck**', (route) => {
    if (route.request().method() === 'POST') {
      savedDeck = route.request().postDataJSON();
      return route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify({ id: 'deck_test', createdAt: '2026-09-22T11:00:00Z' }) });
    }
    return route.fulfill({ status: 200, contentType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', body: Buffer.from(savedDeck.pptx, 'base64') });
  });
  await page.route('**/api/admin/stats', (route) => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ serviceLocations: { known: 5, unknown: 1, areas: [{ area: 'SW', count: 5 }] } }) }));
  await page.route('**/api/public-stats', (route) => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ joinedOwners: 1477, vehiclesRegistered: 721, modelYearDistribution: [{ label: '2020', count: 100 }] }) }));
  await page.goto(baseURL + '/admin/survey-insights/?id=visual-survey', { waitUntil: 'domcontentloaded' });
  await revealAdminState(page);
  await page.getByText('No saved analyses yet. Run the analysis to create the first one.').waitFor();
  await page.screenshot({ path: path.join(outputDir, 'survey-insights-idle-' + suffix + '.png'), fullPage: true });
  await page.locator('[data-insights-run]').click();
  if (suffix === 'mobile') {
    await page.getByRole('button', { name: 'Resume analysis' }).waitFor();
    assert.match(await page.locator('[data-insights-status]').textContent(), /Completed 0 of \? responses\. Resume analysis retries from response 1 in this tab/);
    await page.getByRole('button', { name: 'Resume analysis' }).click();
  }
  await page.waitForFunction(() => document.querySelector('[data-insights-report]') && !document.querySelector('[data-insights-report]').hidden);
  assert.equal(insightRequests, suffix === 'mobile' ? 4 : 2);
  assert.match(await page.locator('[data-insights-status]').textContent(), /Analysis complete/);
  assert.match(await page.locator('[data-insights-status]').textContent(), /1 unclassified/);
  assert.equal(await page.getByRole('columnheader', { name: 'Unclassified' }).count(), 1);
  assert.equal(await page.locator('[data-quote-section]').count(), 3);
  assert.equal(await page.locator('[data-option-editor]:visible').count(), 0);
  assert.deepEqual(await page.locator('[data-quote-count]').allTextContents(), ['good 3/3', 'bad 3/3', 'ugly 3/3']);
  assert.match(await page.locator('[data-option-preview]').first().textContent(), /Option 1 · Full HV Replacement · positive/);
  assert.equal(await page.getByRole('heading', { name: 'Key phrases by option' }).count(), 1);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), true);
  await page.screenshot({ path: path.join(outputDir, 'survey-insights-review-' + suffix + '.png'), fullPage: true });
  if (suffix === 'desktop') {
    await page.locator('[data-quote-section="good"] [data-option-edit]').click();
    const quoteEditor = page.locator('[data-quote-section="good"]');
    assert.match(await quoteEditor.locator('[data-quote-shown]').textContent(), /3 quotes shown/);
    assert.deepEqual(await quoteEditor.locator('[data-section-option-counts] span').allTextContents(), ['Option 1: 3', 'Option 2: 0', 'Option 3: 0', 'Option 4: 0', 'Option 5: 0']);
    await quoteEditor.locator('[data-option-filter]').selectOption('repair');
    assert.equal(await quoteEditor.locator('[data-quote-card]:visible').count(), 3);
    await quoteEditor.locator('[data-sentiment-filter]').selectOption('negative');
    assert.equal(await quoteEditor.locator('[data-quote-card]:visible').count(), 0);
    assert.match(await quoteEditor.locator('[data-quote-empty]').textContent(), /No quotes match/);
    await quoteEditor.locator('[data-sentiment-filter]').selectOption('all');
    await quoteEditor.locator('[data-quote-search]').fill('GOOD COMMENT');
    assert.equal(await quoteEditor.locator('[data-quote-card]:visible').count(), 3);
    await quoteEditor.locator('[data-quote-regex]').check();
    await quoteEditor.locator('[data-quote-search]').fill('comment [12]');
    assert.equal(await quoteEditor.locator('[data-quote-card]:visible').count(), 2);
    await quoteEditor.locator('[data-quote-search]').fill('[');
    assert.match(await quoteEditor.locator('[data-quote-pattern-error]').textContent(), /Invalid or overly complex/);
    await quoteEditor.locator('[data-quote-search]').fill('');
    await quoteEditor.locator('[data-quote-regex]').uncheck();
    await quoteEditor.locator('[data-option-filter]').selectOption('all');
    await page.screenshot({ path: path.join(outputDir, 'survey-insights-quote-editor-desktop.png'), fullPage: true });
    await page.locator('[data-quote-index="6"]').uncheck();
    assert.match(await page.locator('[data-quote-feedback]').textContent(), /good 2, bad 3, ugly 3/);
    assert.equal(await page.locator('[data-quote-count="good"]').evaluate((el) => el.classList.contains('is-invalid')), true);
    await page.screenshot({ path: path.join(outputDir, 'survey-insights-quote-error-desktop.png'), fullPage: true });
    await page.locator('[data-insights-download]').click();
    assert.match(await page.locator('[data-insights-status]').textContent(), /quote selection is incomplete/);
    await page.locator('[data-quote-index="6"]').check();
    await page.locator('[data-quote-section="good"] [data-option-edit]').click();
    assert.match(await page.locator('[data-option-preview]').first().textContent(), /Option 1 · Full HV Replacement · positive/);
    await page.locator('[data-insights-quote-review]').check();
    const download = page.waitForEvent('download');
    await page.locator('[data-insights-download]').click();
    const file = await download;
    assert.equal(file.suggestedFilename(), 'ipace-owner-survey-deck_test.pptx');
    assert.ok(fs.statSync(await file.path()).size > 10000);
    await page.getByRole('button', { name: 'Edit selection' }).click();
    await page.waitForFunction(() => document.querySelector('[data-insights-status]').textContent.includes('Saved analysis opened'));
    assert.match(await page.locator('[data-insights-status]').textContent(), /Saved analysis opened/);
    assert.deepEqual(await page.locator('[data-quote-count]').allTextContents(), ['good 3/3', 'bad 3/3', 'ugly 3/3']);
    savedReport.quotes = [];
    await page.getByRole('button', { name: 'Open analysis' }).click();
    await page.waitForFunction(() => document.querySelector('[data-insights-status]').textContent.includes('Saved analysis opened'));
    assert.deepEqual(await page.locator('[data-quote-count]').allTextContents(), ['good 0/0', 'bad 0/0', 'ugly 0/0']);
    await page.locator('[data-quote-section="good"] [data-option-edit]').click();
    assert.match(await page.locator('[data-quote-section="good"] [data-quote-empty]').textContent(), /No quote candidates were generated/);
    await page.locator('[data-insights-quote-review]').check();
    const emptyQuoteDownload = page.waitForEvent('download');
    await page.locator('[data-insights-download]').click();
    assert.equal((await emptyQuoteDownload).suggestedFilename(), 'ipace-owner-survey-deck_test.pptx');
  } else {
    await page.locator('[data-quote-section="good"] [data-option-edit]').click();
    await page.screenshot({ path: path.join(outputDir, 'survey-insights-quote-editor-mobile.png'), fullPage: true });
    await page.locator('[data-quote-section="good"] [data-option-edit]').click();
  }
  await page.close();
}

async function checkPress(viewport) {
  const page = await browser.newPage({viewport});
  await checkPublicContentPage('/updates/', 'Updates', viewport, 'rss-updates-' + viewport.width + '.png');
  const records = JSON.parse(fs.readFileSync('functions/firebase-go/press-seed.json', 'utf8')).map(r => ({ ...r, revision: 1 }));
  const articles = records.filter(r => r.published)
    .sort((a,b) => b.date.localeCompare(a.date) || a.publication.localeCompare(b.publication))
    .map(({url,publication,title,date,author,summary,mention}) => ({url,publication,title,date,author,summary,mention}));
  await page.route('**/api/press', route => route.fulfill({json:{articles}}));
  await page.route('**/api/member/features', route => route.fulfill({json:{features:{'owners-stories':true}}}));
  await page.goto(baseURL + '/in-the-press/', {waitUntil:'networkidle'});
  const notice = page.locator('[data-cookie-notice]');
  await expect(notice).toBeVisible();
  const copy = await notice.locator('.cookie-notice__content').boundingBox();
  const actions = await notice.locator('.cookie-notice__actions').boundingBox();
  assert(copy.y + copy.height <= actions.y, 'Cookie explanation must sit above the controls');
  assert(await notice.evaluate(el => el.scrollWidth <= el.clientWidth));
  await notice.screenshot({path: path.join(outputDir, 'cookie-notice-' + viewport.width + '.png')});
  await notice.locator('[data-cookie-decline]').click();
  await expect(notice).toBeHidden();
  await expect(page.locator('.press-card')).toHaveCount(7);
  await expect(page.locator('.press-card .press-meta strong')).toHaveText([
    'Yahoo Autos · The Telegraph', 'EV Powered', 'The Fast Charge',
    'EVXL', 'Motoring Chronicle', 'MotorQuant', 'kfz-betrieb'
  ]);
  await page.screenshot({path:path.join(outputDir, 'press-public-' + viewport.width + '.png'),fullPage:true});
  await page.locator('[data-filter="named"]').click();
  await expect(page.locator('.press-card')).toHaveCount(3);
  await page.locator('[data-search]').fill('Matt Allan');
  await expect(page.locator('.press-card')).toHaveCount(1);
  await expect(page.locator('.press-card')).not.toContainText('Not contacted');
  // A mention two days earlier must stay behind more recent related coverage.
  articles.push({...articles[0], date:'2026-03-28', publication:'Older mention'});
  await page.reload({waitUntil:'load'});
  await expect(page.locator('.press-card .press-meta strong').last()).toHaveText('Older mention');
  let saved;
  await page.route('**/api/admin/press', async route => {
    const req = route.request();
    assert.equal(req.headers().authorization, 'Bearer press-token');
    if (req.method() === 'GET') return route.fulfill({json:{records}});
    const payload = req.postDataJSON();
    if (payload.action === 'analyse') {
      assert.equal(payload.record.notes, undefined);
      return route.fulfill({json:{title:'Drivers discuss range',publication:'Example News',summary:'Drivers discuss the charging limit.',author:'Example Author',mention:'named',date:'2026-12-19',contact:'https://example.org/contact',evidence:'I-PACE Owners Advocacy Group'}});
    }
    assert.equal(payload.extract, undefined);
    saved = payload.record;
    return route.fulfill({json:{...saved, revision:saved.revision+1}});
  });
  await page.goto(baseURL + '/admin/press/', {waitUntil:'load'});
  await revealAdminState(page);
  await page.evaluate(() => {
    window.ipaceGetIdentityToken = async () => 'press-token';
    document.dispatchEvent(new CustomEvent('admin:data'));
  });
  await expect(page.locator('.press-row')).toHaveCount(10);
  await page.screenshot({path:path.join(outputDir, 'press-admin-' + viewport.width + '.png'),fullPage:true});
  await page.locator('[data-filter="draft"]').click();
  await expect(page.locator('.press-row')).toHaveCount(3);
  await page.locator('[data-add]').click();
  const field = key => page.locator('[data-field="' + key + '"]');
  await field('url').fill('https://example.org/article');
  await field('notes').fill('Follow up with the news desk.');
  await page.locator('[data-analyse]').click();
  await expect(field('title')).toHaveValue('Drivers discuss range');
  await expect(field('url')).toHaveJSProperty('readOnly',true);
  await field('status').selectOption('Contacted');
  await page.screenshot({path:path.join(outputDir, 'press-editor-' + viewport.width + '.png'),fullPage:true});
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
  await page.locator('[data-publish]').click();
  await expect(page.locator('[data-count]')).toContainText('Published.');
  assert.equal(saved.status,'Contacted');
  assert.equal(saved.notes,'Follow up with the news desk.');
  await page.locator('.press-row button').first().click();
  await expect(field('url')).toHaveJSProperty('readOnly',true);
  page.once('dialog', d => d.accept());
  await page.locator('[data-private]').click();
  await expect(page.locator('[data-count]')).toContainText('Draft saved.');
  assert.equal(saved.published,false);
  await page.close();
}

async function checkSupport(viewport) {
  const page = await browser.newPage({ viewport });
  const traceId = 'abcdef0123456789abcdef0123456789';
  const message = 'The sign-in link did not arrive. <a href="https://example.org/">Help</a>';
  const ticket = { memberThread:true, area: 'Member', kind: 'Bug', traceId, status: 'Open', version: 1, id: 'a'.repeat(64),
    messages: [{ text: message, author: 'Reporter', at: '2026-12-23T10:00:00Z' }] };
  const key = 'c'.repeat(64);
  const signIn = {...ticket, area:'Sign-in', id:'b'.repeat(64), memberThread:false, replyEmail:'example@example.com'};
  const capture = async (name) => {
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), true);
    await page.screenshot({ path: path.join(outputDir, 'support-' + name + '-' + viewport.width + '.png') });
  };
  await page.route('**/api/auth-diagnostics', r => r.fulfill({ json: {} }));
  await page.route('**/api/send-magic-link', r => r.fulfill({ status: 503, json: { traceId } }));
  await page.route('**/api/support', r => {
    const data = r.request().postDataJSON();
    if (data.action === 'create') {
      assert.equal(r.request().headers().authorization, undefined);
      assert.match(data.authTrace, /^IP-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/);
      assert.deepEqual(data, {
        action: 'create', replyEmail:signIn.replyEmail, kind: 'Bug', message, website: '', area: 'Sign-in', traceId, authTrace: data.authTrace
      });
      return r.fulfill({json:{traceId}});
    }
    assert.equal(r.request().headers().authorization, 'Bearer member-test');
    assert.deepEqual(data, { action: 'read', locator:key });
    return r.fulfill({ json: ticket });
  });
  await page.goto(baseURL + '/member/account/', { waitUntil: 'networkidle' });
  await page.evaluate(() => {
    document.querySelector('.cookie-notice').hidden = true;
    document.querySelector('[data-auth-login-gate]').hidden = false;
    document.querySelector('[data-auth-pending]').hidden = true;
  });
  const form = page.locator('[data-auth-login-gate] [data-magic-link-form]').first();
  await form.locator('input[type=email]').fill('example@example.com');
  await form.locator('button[type=submit]').click();
  await expect(form.locator('[data-error-ref]')).toContainText(traceId);
  await expect(page.locator('[data-auth-login-gate] [data-report-bug]:visible')).toHaveCount(1);
  await form.locator('[data-report-bug]').scrollIntoViewIfNeeded();
  await capture('failure');
  await form.locator('[data-report-bug]').click();
  await page.locator('#support-message').fill(message);
  await capture('report');
  await page.locator('[data-support-create] button').click();
  await expect(page.locator('[data-support-owner]')).toContainText(traceId);
  await expect(page.locator('[data-support-link]')).toBeHidden();
  await page.goto(baseURL + '/support/#' + key, {waitUntil:'load'});
  await expect(page.locator('[data-support-status]')).toContainText('Sign in');
  await expect(page.locator('.support-message')).toHaveCount(0);
  await expect(page.locator('[data-report-bug]:visible')).toHaveCount(0);
  await page.route('**/api/admin/support', r => {
    assert.equal(r.request().headers().authorization, 'Bearer admin-test');
    const data = r.request().postDataJSON();
    if (data.action === 'list') return r.fulfill({ json: { tickets: [ticket, {...signIn, replyEmail:'bad@example.org?bcc=other@example.org'}, signIn], more: false } });
    assert.equal(data.id, ticket.id);
    assert.equal(data.version, ticket.version);
    ticket.version++;
    if (data.action === 'reply') {
      ticket.messages.push({ author: 'Support', at: '2026-12-23T11:00:00Z', text: data.message });
      ticket.status = 'Replied';
    } else { ticket.status = 'Closed'; }
    return r.fulfill({ json: ticket });
  });
  await page.goto(baseURL + '/admin/support/', { waitUntil: 'load' });
  await revealAdminState(page);
  await page.evaluate(() => {
    window.ipaceIdentityUser = {uid:'admin'};
    window.firebase = { auth: () => ({ currentUser: { getIdToken: async () => 'admin-test' } }) };
    document.dispatchEvent(new CustomEvent('admin:data'));
  });
  const cards = page.locator('[data-support-list] details');
  await expect(cards.nth(1).locator('a[href^="mailto:"]')).toHaveCount(0);
  await cards.last().locator('summary').click();
  await expect(cards.last().getByText('Draft email reply')).toHaveAttribute('href','mailto:example@example.com');
  await expect(cards.last().locator('textarea')).toHaveCount(0);
  await cards.last().locator('summary').click();
  await cards.first().locator('summary').click();
  await expect(page.locator('[data-support-list] summary a, .support-message a')).toHaveCount(0);
  await page.locator('[data-support-list] textarea').fill('Please try requesting a fresh link. <b>https://example.org/</b>');
  await capture('admin');
  await page.getByRole('button', { name: 'Send reply' }).click();
  await expect(page.locator('.support-message--reply')).toContainText('<b>https://example.org/</b>');
  await expect(page.locator('.support-message--reply :is(a, b)')).toHaveCount(0);
  await page.getByRole('button', { name: 'Close report' }).click();
  await expect(page.getByRole('button', { name: 'Reopen' })).toBeVisible();
  await page.goto(baseURL + '/support/#' + key, {waitUntil: 'networkidle'});
  await page.evaluate(() => {
    window.ipaceIdentityUser = {uid:'member'};
    window.ipaceGetIdentityToken = async () => 'member-test';
    document.dispatchEvent(new CustomEvent('identity:login'));
  });
  await expect(page.locator('.support-message').first()).toContainText(message);
  await expect(page.locator('.support-message a')).toHaveCount(0);
  await expect(page.locator('.support-message--reply')).toContainText('<b>https://example.org/</b>');
  await expect(page.locator('.support-message--reply :is(a, b)')).toHaveCount(0);
  await expect(page.locator('[data-support-thread] textarea')).toHaveCount(0);
  await capture('reply');
  await page.evaluate(() => document.dispatchEvent(new CustomEvent('identity:logout')));
  await expect(page.locator('.support-message')).toHaveCount(0);

  // The original incident failed before a generation job was reserved.
  await page.route('**/api/admin/instagram-generate', route =>
    route.fulfill({ status: 400, json: { error: 'Invalid request body', traceId } }));
  await page.goto(baseURL + '/admin/instagram-campaigns/', { waitUntil: 'load' });
  await revealAdminState(page);
  await page.evaluate(() => {
    window.ipaceIdentityUser = {uid:'admin'};
    window.firebase = { auth: () => ({ currentUser: { getIdToken: async () => 'admin-test' } }) };
  });
  await page.locator('[data-veo-prompt]').fill('Mock generation only');
  await page.locator('[data-veo-confirm]').fill('GENERATE VIDEO');
  await page.locator('[data-veo-generate-button]').click();
  await expect(page.locator('[data-veo-status] [data-error-ref]')).toContainText(traceId);
  await page.locator('[data-veo-status] [data-report-bug]').click();
  await expect(page.locator('[data-support-details]')).toContainText('Instagram');
  await expect(page.locator('[data-support-details]')).toContainText(traceId);
  await expect(page.locator('#support-message')).toHaveValue('');
  await page.locator('[data-support-close]').click();
  await page.goto(baseURL + '/support/', {waitUntil:'networkidle'});
  await page.unroute('**/api/support');
  await page.route('**/api/support', r => {
    const data = r.request().postDataJSON();
    assert.equal(r.request().headers().authorization, 'Bearer member-test');
    assert.match(data.locator, /^[a-f0-9]{64}$/);
    assert.deepEqual(data, {action:'create', locator:data.locator, kind:'Bug', message:'The range chart is missing.', website:'', area:'Impact calculator', traceId:'', authTrace:data.authTrace});
    return r.fulfill({json:ticket});
  });
  // Exercise the contextual hook independently of the calculator PR; it
  // becomes visible only when this shared support dialog is available.
  await page.evaluate(() => {
    window.ipaceIdentityUser = {uid:'member'};
    window.ipaceGetIdentityToken = async () => 'member-test';
    const region = document.createElement('div');
    region.setAttribute('data-journey-root','');
    const button = document.createElement('button');
    button.textContent = 'Calculator feedback';
    button.setAttribute('data-report-bug','');
    region.append(button);
    document.querySelector('main').prepend(region);
    document.querySelector('.cookie-notice').hidden = true;
  });
  await page.getByRole('button',{name:'Calculator feedback'}).click();
  await expect(page.locator('[data-support-details]')).toContainText('Impact calculator');
  await expect(page.locator('#support-title')).toHaveText('Report a bug');
  await expect(page.locator('#support-kind')).toHaveCount(0);
  await page.locator('#support-message').fill('The range chart is missing.');
  await capture('calculator-bug');
  await page.locator('[data-support-create] button').click();
  await expect(page.locator('[data-support-link]')).toBeVisible();
  await page.close();
}

async function checkMemberProgressArticle() {
  const article = fs.readFileSync(new URL('../src/updates/year-in-review-2026.md', import.meta.url), 'utf8');
  const title = article.match(/^title: "(.+)"$/m)?.[1];
  assert.ok(title, 'Missing year-in-review headline');
  for (const width of [390, 1440]) {
    await checkPublicContentPage('/updates/year-in-review-2026/', title, { width, height: 900 }, 'year-in-review-' + width + '.png');
  }
  await checkPublicContentPage('/updates/member-progress-november-2026/', "Onward, steered by October's survey results and more members helping drive", { width: 1440, height: 1000 }, 'member-progress-update-desktop.png');
  await checkPublicContentPage('/updates/member-progress-november-2026/', "Onward, steered by October's survey results and more members helping drive", { width: 390, height: 844 }, 'member-progress-update-mobile.png');
}

async function assertReadingWidth(paragraph) {
  const {actual, expected} = await paragraph.evaluate(element => {
    const probe = element.cloneNode(false);
    probe.style.cssText = 'width:80ch;max-width:none;position:absolute;visibility:hidden';
    element.after(probe);
    const limit = probe.getBoundingClientRect().width;
    probe.remove();
    const parent = element.closest('.container');
    const style = getComputedStyle(parent);
    const available = parent.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    return {actual:element.getBoundingClientRect().width, expected:Math.min(available, limit)};
  });
  assert.ok(Math.abs(actual - expected) < 1, 'Prose uses up to 80ch within the gutters');
}

async function checkPageSpacing(width) {
  const page = await browser.newPage({viewport: {width, height: 844}});
  for (const route of ['about', 'join']) {
    await page.goto(baseURL + '/' + route + '/?site-mode=full', {waitUntil: 'load'});
    await page.locator('.cookie-notice').evaluateAll(nodes => nodes.forEach(node => { node.hidden = true; }));
    const header = await page.locator('.page-header').boundingBox();
    const first = await page.locator(route === 'about' ? '.prose > h2:first-child' : '.page-header + .section > .container').boundingBox();
    if (route === 'about') {
      await assertReadingWidth(page.locator('.prose > p').first());
    }
    const gap = first.y - header.y - header.height;
    assert.ok(gap >= 16 && gap <= (width <= 390 ? 20 : 32), route + ' opening gap ' + gap);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
    await page.screenshot({path: path.join(outputDir, route + '-spacing-' + width + '.png')});
  }
  await page.goto(baseURL + '/methodology/?site-mode=full', {waitUntil:'load'});
  await assertReadingWidth(page.locator('.prose > p').first());
  const table = page.locator('.prose > table').first();
  assert.equal(await table.evaluate(el => el.offsetWidth === el.parentElement.clientWidth), true);
  await page.goto(baseURL + '/updates/90-percent-charge-limit/', {waitUntil:'load'});
  const article = page.locator('.update-article__body');
  assert.equal(await article.evaluate(el => el.scrollWidth <= el.clientWidth), true);
  if (width >= 1085) {
    const text = await article.locator('p').first().boundingBox();
    const data = await article.locator('table').first().boundingBox();
    assert.ok(data.width > text.width, 'Article tables can use more space than the text');
  }
  await page.locator('.cookie-notice').evaluateAll(nodes => nodes.forEach(node => { node.hidden = true; }));
  await page.screenshot({path:path.join(outputDir, 'article-width-' + width + '.png'), fullPage:true});
  await page.goto(baseURL + '/updates/september-survey-results/', {waitUntil:'load'});
  const chartFillsPanel = await page.locator('.survey-results').first().evaluate(chart => {
    const panel = chart.parentElement;
    const style = getComputedStyle(panel);
    const available = panel.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    return Math.abs(chart.getBoundingClientRect().width - available) < 1;
  });
  assert.ok(chartFillsPanel, 'Survey chart spans the available article panel');
  assert.equal(await article.evaluate(el => el.scrollWidth <= el.clientWidth), true);
  await page.close();
}

async function checkLinkConfirmation(width) {
  const page = await browser.newPage({viewport:{width, height:width === 390 ? 844 : 1000}});
  const events = [];
  let requests = 0;
  await page.route('https://www.gstatic.com/firebasejs/**', route => route.abort());
  await page.route('**/api/auth-diagnostics', route => {
    events.push(route.request().postDataJSON());
    return route.fulfill({json:{ok:true}});
  });
  await page.route('**/api/send-magic-link', route => {
    requests++;
    return route.fulfill({json:{ok:true}});
  });
  await page.addInitScript(blockStorage => {
    if (blockStorage) {
      Object.defineProperty(window, 'localStorage', {get() { throw new Error('Storage blocked'); }});
    }
    window.ipaceFirebaseConfig = {};
    window.firebase = {
      auth:{Auth:{Persistence:{LOCAL:'local'}}},
      initializeApp: () => ({auth: () => ({
        setPersistence: async () => {},
        isSignInWithEmailLink: url => url.includes('oobCode=fixture'),
        onIdTokenChanged: callback => callback(null),
        signInWithEmailLink: async (email, url) => {
          window.confirmedEmail = email;
          if (!url.includes('oobCode=fixture') || email !== 'owner@example.org') throw new Error('Rejected');
        }
      })})
    };
  }, width === 390);
  await page.goto(baseURL + '/member/account/?mode=signIn&oobCode=fixture', {waitUntil:'networkidle'});
  const gate = page.locator('[data-auth-login-gate]');
  await expect(gate.locator('h2')).toHaveText('Finish signing in');
  await expect(gate.locator('.auth-gate__body')).toContainText('email address that received this link');
  const submit = gate.locator('button[type=submit]');
  await expect(submit).toHaveText('Finish signing in');
  const notice = await page.locator('[data-cookie-notice]').boundingBox();
  if (width === 390 && notice) {
    const button = await submit.boundingBox();
    assert.ok(button.y + button.height < notice.y, 'Cookie notice must leave the sign-in button clear');
  }
  await page.screenshot({path:path.join(outputDir, 'signin-confirm-' + width + '.png'), fullPage:true});
  assert.ok(events.some(event => event.outcome === 'email-required'));
  const accepted = width === 390;
  const email = accepted ? 'owner@example.org' : 'other@example.org';
  await gate.locator('input[type=email]').fill(email);
  await submit.click();
  await expect(submit).toHaveText('Email me a sign-in link');
  assert.equal(await page.evaluate(() => window.confirmedEmail), email);
  assert.equal(requests, 0);
  assert.equal(new URL(page.url()).search, '');
  await expect.poll(() => events.some(event => event.outcome === (accepted ? 'completed' : 'failed'))).toBe(true);
  assert.doesNotMatch(JSON.stringify(events), /@|oobCode|fixture/);
  if (!accepted) {
    await submit.click();
    await expect.poll(() => requests).toBe(1);
  }
  await page.close();
}

const shard = process.env.VISUAL_SHARD;
const groups = ['workspace', 'mail', 'admin', 'public'];
const includesGroup = (group) => !shard || shard === group;
try {
  assert.ok(!shard || (groups.includes(shard) && !process.env.VISUAL_FOCUS), 'Invalid visual shard or conflicting focus');
  if ((!process.env.VISUAL_FOCUS && includesGroup('workspace')) || process.env.VISUAL_FOCUS === 'signin') {
    for (const width of [390, 1440]) await checkLinkConfirmation(width);
  }
  if ((!process.env.VISUAL_FOCUS && includesGroup('workspace')) || process.env.VISUAL_FOCUS === 'spacing') {
    for (const width of [390, 1085, 1440]) await checkPageSpacing(width);
    if (process.env.VISUAL_FOCUS === 'spacing') await checkAdminDashboard();
  }
  if ((!process.env.VISUAL_FOCUS && includesGroup('workspace')) || process.env.VISUAL_FOCUS === 'support') {
    await checkSupport({width:1440,height:1000});
    await checkSupport({width:390,height:844});
  }
  if ((!process.env.VISUAL_FOCUS && includesGroup('workspace')) || process.env.VISUAL_FOCUS === 'journeys') {
    await checkJourneyImpact({width:1440, height:1000});
    await checkJourneyImpact({width:390, height:844});
  }
  if ((!process.env.VISUAL_FOCUS && includesGroup('workspace')) || process.env.VISUAL_FOCUS === 'press') {
    await checkPress({width:1440,height:1000});
    await checkPress({width:390,height:844});
  }
  if ((!process.env.VISUAL_FOCUS && includesGroup('workspace')) || process.env.VISUAL_FOCUS === 'early-access') {
    await checkEarlyAccessRollout({width:1440,height:1000});
    await checkEarlyAccessRollout({width:390,height:844});
  }
  if (['signin', 'support', 'press', 'journeys', 'early-access', 'spacing'].includes(process.env.VISUAL_FOCUS)) {
    console.log('Focused checks passed for ' + process.env.VISUAL_FOCUS);
  } else if (process.env.VISUAL_FOCUS === 'historical-updates') {
    for (const width of [390, 1440]) {
      const viewport = {width, height: 900};
      await checkPublicContentPage('/updates/', 'Updates', viewport, 'all-updates-' + width + '.png');
      await checkPublicEvidenceCounters('/evidence-dashboard/', viewport, 'public-evidence-' + width + '.png');
      await checkPublicContentPage('/methodology/', 'Evidence Methodology', viewport, 'methodology-' + width + '.png');
      await checkPublicStoryCards(viewport, 'stories-rss-' + width + '.png');
      await checkPublicEvidenceCounters('/admin/evidence-dashboard/', viewport, 'admin-evidence-' + width + '.png');
    }
  } else if (process.env.VISUAL_FOCUS === 'evidence') {
    await checkAdminDashboard();
    await checkPublicEvidenceCounters('/admin/evidence-dashboard/', {width:1440,height:1000}, 'evidence-dashboard-desktop.png');
    await checkPublicEvidenceCounters('/admin/evidence-dashboard/?site-mode=full', {width:390,height:844}, 'evidence-dashboard-mobile.png');
  } else if (process.env.VISUAL_FOCUS === 'mail') {
    for (const width of [390, 1440]) {
      const viewport = { width, height: width === 390 ? 844 : 1000 };
      await checkMarketingMessages(viewport, 'mail-' + width + '.png', false, false, true);
      await checkPublicContentPage('/contact/', 'Contact', viewport, 'contact-' + width + '.png');
    }
  } else if (process.env.VISUAL_FOCUS === 'account') {
    await checkMemberAccountManagement({width:1440,height:1000},'member-account-management-desktop.png');
    await checkMemberAccountManagement({width:390,height:844},'member-account-management-mobile.png');
  } else if (process.env.VISUAL_FOCUS === 'filings') {
    for (const width of [390,1440]) {
      await checkPublicContentPage('/updates/jlr-hv-filings-around-the-globe/', 'JLR high-voltage battery filings around the globe', { width, height: 900 }, 'filings-' + width + '.png');
    }
  } else if (process.env.VISUAL_FOCUS === 'member-progress') {
    await checkMemberProgressArticle();
    console.log(`Focused member-progress visual checks passed; screenshots written to ${outputDir}`);
  } else if (process.env.VISUAL_FOCUS === 'instagram') {
    await checkInstagramCampaigns({ width: 1440, height: 1100 }, 'admin-instagram-campaigns-desktop.png');
    await checkInstagramCampaigns({ width: 390, height: 844 }, 'admin-instagram-campaigns-mobile.png');
  } else if (process.env.VISUAL_FOCUS === 'homepage') {
    for (const width of [390, 1440]) {
      await checkPublicContentPage('/updates/xmas-wishes-an-open-letter-to-jlr/#battery-recalls',
        'All we want for Christmas is the car we paid for',
        {width, height:width === 390 ? 844 : 1000}, 'christmas-recalls-' + width + '.png');
      for (const mode of ['launch','full']) {
        await checkPublicContentPage('/?site-mode=' + mode, /10%.*range.*fair/i,
          {width, height:width === 390 ? 844 : 1000}, 'home-' + mode + '-' + width + '.png');
      }
    }
  } else if (process.env.VISUAL_FOCUS === 'public-stories') {
    for (const width of [390,1440]) {
      const viewport = {width, height:width === 390 ? 844 : 1000};
      await checkPublicStoryCards(viewport,'stories-' + width + '.png');
      await checkPublicMemberStory(viewport,'story-' + width + '.png');
      await checkMemberStories(viewport,'story-editor-' + width + '.png');
    }
  } else if (process.env.VISUAL_FOCUS === 'member-experiences') {
    await checkJoinCountry({ width: 1440, height: 1000 }, 'launch', 'join-country-launch-desktop.png');
    await checkJoinCountry({ width: 390, height: 844 }, 'launch', 'join-country-launch-mobile.png');
    await checkJoinCountry({ width: 1440, height: 1000 }, 'full', 'join-country-full-desktop.png');
    await checkJoinCountry({ width: 390, height: 844 }, 'full', 'join-country-full-mobile.png');
    await checkPublicStoryCards({ width: 1440, height: 1000 }, 'public-story-cards-desktop.png');
    await checkPublicStoryCards({ width: 390, height: 844 }, 'public-story-cards-mobile.png');
    await checkAdminMemberStories({ width: 1440, height: 1000 }, 'admin-member-stories-desktop.png');
    await checkAdminMemberStories({ width: 390, height: 844 }, 'admin-member-stories-mobile.png');
    await checkMemberStories({ width: 1440, height: 1000 }, 'member-stories-desktop.png');
    await checkMemberStories({ width: 402, height: 874 }, 'member-stories-mobile.png');
    await checkMemberAccountManagement({ width: 402, height: 874 }, 'member-account-experience-callout-mobile.png');
    await checkServiceRecordForm({ width: 402, height: 874 }, 'member-vehicle-experience-actions-mobile.png');
    console.log(`Focused member-experience visual checks passed; screenshots written to ${outputDir}`);
  } else {
    if (includesGroup('mail')) {
      await checkSurveyInsights({ width: 1440, height: 1000 }, 'desktop');
      await checkSurveyInsights({ width: 390, height: 844 }, 'mobile');
      await checkSurveyReminder();
      await checkPostMeetingNextSteps();
      await checkCampaignEmail('TestRenderOctoberResponseEmailFixture', 'OCTOBER_RESPONSE_EMAIL_PREVIEW', 'jlr-response-october-2026-email.jpg', 1120, 'jlr-response-email');
      yearEndHTML = await checkCampaignEmail('TestRenderYearInReviewEmailFixture', 'YEAR_IN_REVIEW_EMAIL_PREVIEW', 'new-year-2027.jpg', 1080, 'year-end-email');
      decemberEmailHTML = await checkCampaignEmail('TestRenderDecemberProgressEmailFixture', 'DECEMBER_PROGRESS_EMAIL_PREVIEW', 'member-progress-motorway-v7.png', 1738, 'december-progress-email');
    }
    if (includesGroup('public')) {
      await checkPublicContentPage('/updates/', 'Updates', { width: 1440, height: 1000 }, 'updates-list-desktop.png');
      await checkPublicContentPage('/updates/', 'Updates', { width: 390, height: 844 }, 'updates-list-mobile.png');
      await checkMemberProgressArticle();
      await checkPublicContentPage('/updates/september-survey-results/', 'Thank you: the final member survey results', { width: 1440, height: 1000 }, 'survey-results-update-desktop.png');
      await checkPublicContentPage('/updates/september-survey-results/', 'Thank you: the final member survey results', { width: 390, height: 844 }, 'survey-results-update-mobile.png');
      await checkPublicContentPage('/updates/after-our-first-jlr-meeting/', 'Our first meeting with JLR: substance must follow', { width: 1440, height: 1000 }, 'post-jlr-meeting-update-desktop.png');
      await checkPublicContentPage('/updates/after-our-first-jlr-meeting/', 'Our first meeting with JLR: substance must follow', { width: 390, height: 844 }, 'post-jlr-meeting-update-mobile.png');
      await checkPublicContentPage('/updates/jlr-response-2-october-2026/', 'JLR has replied: we hoped for more', { width: 1440, height: 1000 }, 'jlr-response-update-desktop.png');
      await checkPublicContentPage('/updates/jlr-response-2-october-2026/', 'JLR has replied: we hoped for more', { width: 390, height: 844 }, 'jlr-response-update-mobile.png');
    }
    if (includesGroup('mail')) {
      await checkMarketingMessages({ width: 1440, height: 1100 }, 'admin-survey-layout-only-desktop.png', true, true);
      await checkMarketingMessages({ width: 390, height: 844 }, 'admin-survey-layout-only-mobile.png', true, true);
      await checkMarketingMessages({ width: 1440, height: 1100 }, 'admin-survey-reminder-desktop.png', true);
      await checkMarketingMessages({ width: 390, height: 844 }, 'admin-survey-reminder-mobile.png', true);
    }
    if (includesGroup('admin')) {
      await checkDesktopAdminHeader();
      await checkMobileAdminDrawer();
      await checkAdminDashboard();
      await checkMemberStories({ width: 1440, height: 1000 }, 'member-stories-desktop.png');
      await checkMemberStories({ width: 402, height: 874 }, 'member-stories-mobile.png');
      await checkAdminMemberStories({ width: 1440, height: 1000 }, 'admin-member-stories-desktop.png');
      await checkAdminMemberStories({ width: 390, height: 844 }, 'admin-member-stories-mobile.png');
      await checkAdminMemberSearch({ width: 1440, height: 1000 }, 'admin-members-desktop.png');
      await checkAdminMemberSearch({ width: 390, height: 844 }, 'admin-members-mobile.png');
      await checkPublicStoryCards({ width: 1440, height: 1000 }, 'public-story-cards-desktop.png');
      await checkPublicStoryCards({ width: 390, height: 844 }, 'public-story-cards-mobile.png');
      await checkPublicMemberStory({ width: 1440, height: 1000 }, 'public-member-story-desktop.png');
      await checkPublicMemberStory({ width: 390, height: 844 }, 'public-member-story-mobile.png');
      await checkServiceExport({ width: 1440, height: 1000 }, 'desktop');
      await checkServiceExport({ width: 390, height: 844 }, 'mobile');
    }
    if (includesGroup('mail')) {
      for (const width of [390, 1440]) {
        await checkMarketingMessages({width, height: width === 390 ? 844 : 1000}, 'mail-' + width + '.png', false, false, true);
      }
      await checkCampaignControls({ width: 1440, height: 1100 }, 'admin-email-campaigns-desktop.png');
      await checkCampaignControls({ width: 390, height: 844 }, 'admin-email-campaigns-mobile.png');
      await checkMarketingMessages({ width: 1440, height: 1100 }, 'admin-marketing-messages-desktop.png');
      await checkMarketingMessages({ width: 390, height: 844 }, 'admin-marketing-messages-mobile.png');
      await checkPostMeetingCampaignAdmin({ width: 1440, height: 1100 }, 'admin-post-meeting-next-steps-desktop.png');
      await checkPostMeetingCampaignAdmin({ width: 390, height: 844 }, 'admin-post-meeting-next-steps-mobile.png');
    }
    if (includesGroup('admin')) {
      await checkInstagramCampaigns({ width: 1440, height: 1100 }, 'admin-instagram-campaigns-desktop.png');
      await checkInstagramCampaigns({ width: 390, height: 844 }, 'admin-instagram-campaigns-mobile.png');
    }
    if (includesGroup('public')) {
      await checkMemberExport({ width: 1440, height: 1000 }, 'member-export-desktop.png');
      await checkMemberExport({ width: 390, height: 844 }, 'member-export-mobile.png');
      await checkMemberAccountManagement({ width: 1440, height: 1000 }, 'member-account-management-desktop.png');
      await checkMemberAccountManagement({ width: 390, height: 844 }, 'member-account-management-mobile.png');
      await checkServiceRecordForm({ width: 1440, height: 1100 }, 'member-service-record-desktop.png');
      await checkServiceRecordForm({ width: 390, height: 844 }, 'member-service-record-mobile.png');
      await checkServiceRecordForm({ width: 360, height: 800 }, 'member-service-record-galaxy-s25.png');
      await checkPublicContentPage('/updates/member-data-export/', 'Export your member and vehicle data', { width: 1440, height: 1000 }, 'member-export-update-desktop.png');
      await checkPublicContentPage('/updates/member-data-export/', 'Export your member and vehicle data', { width: 390, height: 844 }, 'member-export-update-mobile.png');
      for (const width of [390, 1440]) {
        const viewport = {width, height: 900};
        await checkPublicEvidenceCounters('/evidence-dashboard/', viewport, 'public-evidence-' + width + '.png');
        await checkPublicContentPage('/methodology/', 'Evidence Methodology', viewport, 'methodology-' + width + '.png');
        await checkPublicStoryCards(viewport, 'stories-rss-' + width + '.png');
      }
      await checkPublicContentPage('/privacy/', 'Privacy Policy', { width: 1440, height: 1000 }, 'privacy-desktop.png');
      await checkPublicContentPage('/privacy/', 'Privacy Policy', { width: 390, height: 844 }, 'privacy-mobile.png');
      await checkPublicEvidenceCounters('/', { width: 1440, height: 1000 }, 'public-evidence-counters-desktop.png');
      await checkPublicEvidenceCounters('/', { width: 1440, height: 1000 }, 'public-evidence-count-999.png', false, { joinedOwners: 999 }, 'three');
      await checkPublicEvidenceCounters('/', { width: 1440, height: 1000 }, 'public-evidence-count-1000.png', false, { joinedOwners: 1000 }, 'five');
      await checkPublicEvidenceCounters('/', { width: 1440, height: 1000 }, 'public-evidence-count-10000.png', false, { joinedOwners: 10000 }, 'large');
      await checkPublicEvidenceCounters('/', { width: 390, height: 844 }, 'public-evidence-counters-mobile.png');
      await checkPublicEvidenceCounters('/', { width: 1440, height: 1000 }, 'public-evidence-member-cta-desktop.png', true);
      await checkPublicEvidenceCounters('/', { width: 390, height: 844 }, 'public-evidence-member-cta-mobile.png', true);
      await checkPublicEvidenceCounters('/', { width: 320, height: 700 }, 'public-evidence-member-cta-narrow-mobile.png', true);
      await checkPublicEvidenceCounters('/', { width: 412, height: 915 }, 'public-evidence-member-cta-android-15.png', true);
      await checkPublicEvidenceCounters('/', { width: 490, height: 874 }, 'public-evidence-member-cta-firefox-android.png', true);
      await checkPublicEvidenceCounters('/admin/evidence-dashboard/?site-mode=full', { width: 1440, height: 1000 }, 'evidence-dashboard-desktop.png');
      await checkPublicEvidenceCounters('/admin/evidence-dashboard/?site-mode=full', { width: 390, height: 844 }, 'evidence-dashboard-mobile.png');
      await checkPublicEvidenceCounters('/updates/90-percent-charge-limit/?site-mode=full', { width: 390, height: 844 }, 'journey-soh-article-mobile.png');
      await checkPublicEvidenceCounters('/updates/90-percent-charge-limit/?site-mode=full', { width: 804, height: 1000 }, 'journey-soh-article-split-pane.png');
      await checkPublicEvidenceCounters('/updates/90-percent-charge-limit/?site-mode=full', { width: 1440, height: 1000 }, 'journey-soh-article-desktop.png');
    }
  console.log(`Visual checks passed; screenshots written to ${outputDir}`);
  }
} finally {
  await browser.close();
}
