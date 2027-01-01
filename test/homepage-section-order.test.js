const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const assert = require('node:assert/strict');

const homepage = fs.readFileSync(path.join(__dirname, '..', 'src', 'index.njk'), 'utf8');

function launchHomepage() {
  const launchEnd = homepage.indexOf('<div data-site-mode-only="full">');
  return homepage.slice(0, launchEnd);
}

function visibleText(source) {
  return source
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/\s+/g, ' ')
    .trim();
}

function assertText(source, pattern) {
  assert.match(visibleText(source), pattern);
}

test('launch homepage leads with recruitment and constructive resolution', function () {
  const launch = launchHomepage();

  const intro = homepage.match(/{% set h572Introduction %}([\s\S]+?){% endset %}/)?.[1];
  assert.ok(intro, 'the homepage should have a shared H572 introduction');
  assert.match(homepage, /^heroHeadline: .*10%.*range.*forever.*fair/im);
  for (const mode of ['launch', 'full']) {
    const section = homepage.split('data-site-mode-only="' + mode + '"')[1].split('</section>')[0];
    assert.match(section, /<h1[^>]*>\s*{{ heroHeadline }}\s*<\/h1>/);
    assert.ok(section.includes('{{ newYearHero | safe }}'));
    assert.ok(section.includes('{{ h572Introduction | safe }}'));
  }
  assert.ok(homepage.includes('/images/new-year-2027.jpg'));
  const animation = homepage.indexOf('media="(prefers-reduced-motion: no-preference)" type="image/webp" srcset="/images/new-year-2027.webp"');
  assert.ok(animation >= 0 && animation < homepage.indexOf('srcset="{{ sources }}"'));
  assertText(intro, /H572.*latest.*H441, H484, H570 and H571.*thermal runaway.*lithium-ion/i);
  assertText(intro, /H572.*90%.*permanent.*2019–2021.*10% less range under the same driving conditions/i);
  assertText(intro, /five simple questions.*open answers/i);
  assert.ok(intro.includes('href="/updates/xmas-wishes-an-open-letter-to-jlr/"'));
  assertText(launch, /independent international group.*I-PACE owners.*battery faults.*repair delays.*warranty disputes/i);
  assertText(launch, /legal counsel within the group to help test the process and options/);
  assertText(launch, /does not enrol you in legal action/);
  assertText(launch, /Free to join. Name and email only/);
  assert.equal((launch.match(/href="\/join\/"/g) || []).length, 2);
  assert.doesNotMatch(visibleText(launch), /State of Health|Submit Vehicle Data/);
});

test('both homepage modes explain H572 and give buyers practical checks', function () {
  const launchWhy = fs.readFileSync(path.join(__dirname, '../src/_includes/partials/h572.njk'), 'utf8');
  assert.equal(homepage.split('include "partials/h572.njk"').length, 3);
  assert.ok(launchHomepage().includes('include "partials/h572.njk"'));
  assertText(launchWhy, /November 2026 US.*excludes.*battery packs.*outside the at-risk range/i);
  assertText(launchWhy, /affected owners elsewhere.*equivalent solution/i);
  assert.ok(launchWhy.includes('href="https://static.nhtsa.gov/odi/rcl/2026/RCLRPT-26V067-4840.pdf#page=2"'));
  assert.ok(launchWhy.includes('href="/updates/xmas-wishes-an-open-letter-to-jlr/#battery-recalls"'));
  assertText(launchWhy, /temporary limit under H570 and H571.*permanent under H572/i);
  assert.doesNotMatch(homepage + launchWhy, /H264|H280|H295|H448|H525/);
  assertText(launchWhy, /Model years 2019–2021/);
  assertText(launchWhy, /Model year 2022 onwards/);
  assertText(launchWhy, /150,000 miles.*90% to 80%.*300,000 miles/);
  assertText(launchWhy, /Buying a used I-PACE.*VIN/);
  assert.ok(launchWhy.includes('href="https://www.gov.uk/check-vehicle-recall"'));
  assert.ok(launchWhy.includes('href="https://static.nhtsa.gov/odi/rcl/2026/RCLRPT-26V067-4840.pdf#page=5"'));
  assert.match(launchWhy, /href="\/in-the-press\/"/);
  assert.match(launchWhy, /class="text-muted why-now__intro"/);
  assert.match(launchWhy, /class="two-column launch-why-grid"/);
  assert.equal((launchWhy.match(/class="why-item"/g) || []).length, 4);
  assert.match(launchWhy, /class="callout callout--info launch-registration-callout"/);
  assertText(launchWhy, /90% state of health .*81% of the original capacity/);
  assertText(launchWhy, /A fair deal for early owners/);
  assertText(launchWhy, /InControl app will show 100%/);
  assertText(launchWhy, /offer replacement packs to every affected 2019–2021 I-PACE owner/);
  assertText(launchWhy, /eight years or 100,000 miles.*expires/);
  assertText(launchWhy, /JLR should pay for the tests.*defective module.*Who pays for the repair is a separate question/);
});

test('homepage orders Why now, features, and participation actions', function () {
  const whyNow = homepage.indexOf('<!-- Why now? -->');
  const features = homepage.indexOf('<!-- Feature cards -->');
  const participation = homepage.indexOf('<!-- Participation and next steps -->');

  assert.ok(whyNow > homepage.indexOf('<!-- Hero -->'));
  assert.ok(features > whyNow);
  assert.ok(participation > features);
  assert.match(homepage.slice(whyNow, features), /class="text-muted why-now__intro"/);
  assert.match(homepage.slice(whyNow, features), /class="two-column"/);
  assert.match(homepage.slice(participation), /This is not a legal action/);
  assert.match(homepage.slice(participation), /Get started/);
  assertText(homepage, /H572.*Permanent charge limit.*Interim limits under H570 and H571/);
  assert.ok(
    homepage.indexOf('Get started', participation) <
      homepage.indexOf('This is not a legal action', participation)
  );
});


test('launch homepage promotes the I-PACE Owners Instagram account without displacing joining', function () {
  assert.ok(homepage.includes('href="https://www.instagram.com/ipaceowners/"'));
  assert.match(homepage, /Follow @ipaceowners/);
});
