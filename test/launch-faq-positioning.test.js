'use strict';

var assert = require('node:assert/strict');
var fs = require('node:fs');
var path = require('node:path');
var test = require('node:test');

var repoRoot = path.join(__dirname, '..');
var faq = fs.readFileSync(path.join(repoRoot, 'src', 'faq.njk'), 'utf8');
var about = fs.readFileSync(path.join(repoRoot, 'src', 'about.md'), 'utf8');

test('launch FAQ sets UK-led scope and keeps legal participation deliberate', function () {
  assert.match(faq, /What issues is the group focused on first/);
  assert.match(faq, /traction battery faults, recall and customer notice work/);
  assert.match(faq, /Can non-UK owners register interest/);
  assert.match(faq, /For launch, we only ask for your name, email address/);
  assert.match(faq, /At launch we are only asking owners to register/);
  assert.match(faq, /this is a UK-led initiative/);
  assert.match(faq, /Do you have legal counsel/);
  assert.match(faq, /legal counsel within the group to help test the process/);
  assert.match(faq, /does not mean the group is currently running litigation/);
  assert.match(faq, /future legal\s+proposal would be explained separately/);
  assert.match(faq, /Can members still pursue their own complaint or claim/);
  assert.match(faq, /keep the collective\s+approach aligned/);
  assert.doesNotMatch(faq, /collect data from across the global I-PACE fleet/);
});

test('about page describes aligned advocacy rather than an open forum', function () {
  assert.match(about, /traction battery faults, recall and customer notice work/);
  assert.match(about, /UK-led because UK owners\s+share the same market context/);
  assert.match(about, /legal counsel within the group to help test the process/);
  assert.match(about, /does not\s+mean the group is currently running a legal claim/);
  assert.match(about, /For launch, we are asking owners only to register/);
  assert.doesNotMatch(about, /Submit Vehicle Data/);
  assert.match(about, /not building an open comment board/);
  assert.match(about, /recording overseas interest separately/);
});

test('UK company details are consistent across the public pages', function () {
  const terms = fs.readFileSync(path.join(repoRoot, 'src', 'terms.md'), 'utf8');
  const privacy = fs.readFileSync(path.join(repoRoot, 'src', 'privacy.md'), 'utf8');
  for (const page of [about, terms]) {
    assert.ok(page.includes('[I-PACE Owners Advocacy Group Limited](https://find-and-update.company-information.service.gov.uk/company/17637439)'));
    assert.match(page, /limited by guarantee,? with no share capital/);
    assert.match(page, /not-for-profit basis/);
  }
  assert.match(about, /15 December 2026/);
  assert.match(terms, /We speak for owners as a group, guided by responses to surveys and shared evidence/);
  assert.match(terms, /does not authorise us to act as your legal representative/);
  assert.match(terms, /start proceedings\s+or incur costs on your behalf/);
  assert.doesNotMatch([about, terms, faq, privacy].join(' '), /informal|not (?:formally |currently )?incorporated/i);
});
