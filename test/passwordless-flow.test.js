'use strict';

var assert = require('node:assert/strict');
var fs = require('node:fs');
var path = require('node:path');
var test = require('node:test');

var repoRoot = path.join(__dirname, '..');

function read(relativePath) {
  return fs.readFileSync(path.join(repoRoot, relativePath), 'utf8');
}

test('site UI uses Firebase passwordless magic-link forms', function () {
  var files = [
    'src/member/account.njk',
    'src/member/dashboard.njk',
    'src/member/submit-vehicle-data.njk',
    'src/admin/member-stories.njk',
    'src/assets/js/identity.js',
  ];

  files.forEach(function (file) {
    var source = read(file);
    assert.doesNotMatch(source, /data-identity-open/, file);
    assert.doesNotMatch(source, /identity\.open\(/, file);
  });

  var loginGate = read('src/_includes/partials/auth-login-gate.njk');
  assert.match(loginGate, /macro authLoginGate/);
  assert.match(loginGate, /data-magic-link-form/);
  assert.match(read('src/member/account.njk'), /authLoginGate\("account-magic-email"/);
  assert.match(read('src/member/dashboard.njk'), /authLoginGate\("dashboard-magic-email"/);
  assert.match(read('src/member/submit-vehicle-data.njk'), /authLoginGate\("vehicle-magic-email"/);
  assert.match(read('src/admin/member-stories.njk'), /authLoginGate\("story-admin-email"/);
  assert.match(read('src/assets/js/identity.js'), /\/api\/send-magic-link/);
  assert.match(read('src/assets/js/identity.js'), /\/api\/auth-diagnostics/);
  assert.match(read('src/assets/js/identity.js'), /X-Ipace-Auth-Trace/);
  assert.match(read('src/assets/js/identity.js'), /authTrace/);
  assert.match(read('src/assets/js/identity.js'), /ipaceAuthHeaders/);
  assert.match(read('src/assets/js/identity.js'), /If this email address is registered/);
  assert.doesNotMatch(read('src/assets/js/identity.js'), /Check your email for a secure sign-in link/);
});

test('authenticated feature clients carry the opaque support trace header', function () {
  [
    'src/assets/js/member-auth.js',
    'src/assets/js/member-dashboard.js',
    'src/assets/js/member-export.js',
    'src/assets/js/surveys.js',
    'src/assets/js/admin-stats.js',
    'src/assets/js/admin-campaign-summary.js',
    'src/assets/js/email-campaigns.js',
    'src/assets/js/instagram-campaigns.js'
  ].forEach(function (file) {
    assert.match(read(file), /ipaceAuthHeaders|authTraceHeaders/, file + ' should propagate support tracing');
  });
});

test('email-link support codes are removed from the browser address after storage', function () {
  var identity = read('src/assets/js/identity.js');

  assert.match(identity, /url\.searchParams\.delete\(['"]authTrace['"]\)/);
  assert.match(identity, /window\.history\.replaceState/);
});

test('Join completion does not offer vehicle submission until signed in', function () {
  var join = read('src/join.njk') + read('src/_includes/partials/join-result.njk');
  var css = read('src/assets/css/site.css');

  assert.match(join, /data-registration-link-sent/);
  assert.match(join, /Once signed in, you can add your vehicles and their data/);
  assert.doesNotMatch(join, /Add your first vehicle/);
  assert.doesNotMatch(join, /href="\/account\/" class="btn/);
  assert.doesNotMatch(join, /href="\/member\/submit-vehicle-data\/" class="btn/);
  assert.match(css, /\[hidden\]\s*\{\s*display:\s*none !important;/);
});

test('Join completion separates saved state from magic-link delivery', function () {
  var join = read('src/join.njk') + read('src/_includes/partials/join-result.njk');

  assert.match(join, /Your membership details have been saved/);
  assert.match(join, /data-database-success hidden/);
  assert.match(join, /data-registration-link-sent hidden/);
  assert.match(join, /We’ve sent an email to/);
  assert.match(join, /to verify your email address/);
  assert.match(join, /Delivery can sometimes be delayed or filtered/);
  assert.match(join, /Your join details were saved, but we couldn't send your sign-in link/);
  assert.doesNotMatch(join, /We're sending a sign-in link/);
});

test('Join completion uses a compact result card and removes pre-submit guidance', function () {
  var result = read('src/_includes/partials/join-result.njk');
  var css = read('src/assets/css/site.css');

  assert.match(result, /class="submit-result join-result"/);
  assert.match(result, /class="join-result__next-step"/);
  assert.doesNotMatch(result, /✅|📧/);
  assert.match(css, /\.join-result\s*\{[\s\S]*width: min\(100%, 44rem\)/);
  assert.match(css, /\.join-result strong\s*\{\s*display: inline;/);
  assert.match(css, /\.form-workspace\.is-submitted \.form-workspace__aside\s*\{\s*display: none;/);
});

test('member data fetches include Identity bearer tokens', function () {
  var memberAuth = read('src/assets/js/member-auth.js');

  assert.match(memberAuth, /function fetchWithIdentity/);
  assert.match(memberAuth, /headers\.Authorization = 'Bearer ' \+ token/);
  assert.match(memberAuth, /function memberDataRequest/);
  assert.match(memberAuth, /fetch\('\/api\/member-data'/);
  assert.match(memberAuth, /memberDataRequest\(true\)/);
  assert.match(memberAuth, /function adminDataRequest/);
  assert.match(memberAuth, /fetch\('\/api\/admin-data'/);
  assert.match(memberAuth, /function adminAuthorizationRequest/);
  assert.match(memberAuth, /fetch\('\/api\/admin\/authorize'/);
  assert.match(memberAuth, /function adminVerificationRequest/);
  assert.match(memberAuth, /data-admin-data-required/);
  assert.match(memberAuth, /adminVerificationRequest\(container, true\)/);
  assert.match(read('src/admin/member-stories.njk'), /data-admin-container/);
  assert.match(read('src/assets/js/identity.js'), /identity:ready/);
  assert.match(memberAuth, /addEventListener\('identity:ready'/);
  assert.doesNotMatch(read('src/assets/js/identity.js'), /window\.location\.reload/);
});

test('account preferences render from saved member data', function () {
  var account = read('src/member/account.njk');
  var memberAuth = read('src/assets/js/member-auth.js');
  var css = read('src/assets/css/site.css');

  assert.match(account, /data-preferences-container/);
  assert.doesNotMatch(account, /Notification and data use preferences will be manageable here in a future release/);
  assert.match(memberAuth, /function populatePreferences/);
  assert.match(memberAuth, /Group contact/);
  assert.match(memberAuth, /Anonymised aggregate analysis/);
  assert.match(memberAuth, /Participation acknowledgement/);
  assert.match(memberAuth, /Display name/);
  assert.match(memberAuth, /name="displayName"/);
  assert.match(memberAuth, /Feature testing/);
  assert.match(memberAuth, /name="betaTester"/);
  assert.match(memberAuth, /payload\.betaTester = form\.elements\.betaTester\.checked/);
  assert.match(memberAuth, /does not need to be unique/);
  assert.match(memberAuth, /data-preferences-form/);
  assert.match(memberAuth, /name="country" required autocomplete="country"/);
  assert.match(memberAuth, /payload\.country = form\.elements\.country\.value/);
  assert.match(memberAuth, /data-member-country/);
  assert.match(memberAuth, /\/api\/update-member-preferences/);
  assert.match(css, /\.preference-list/);
});

test('account contact details are summarised until the member chooses to edit them', function () {
  var account = read('src/member/account.njk');
  var profile = read('src/assets/js/member-profile.js');

  assert.match(account, /data-member-profile-summary/);
  assert.match(account, /data-edit-member-profile/);
  assert.match(account, /data-member-profile-editor hidden/);
  assert.match(account, /data-close-member-profile/);
  assert.match(profile, /function renderSummary/);
  assert.match(profile, /profile\.name, profile\.postalCode, profile\.country/);
  assert.match(profile, /function showEditor/);
});

test('protected pages do not show login gates before auth verification completes', function () {
  var loginGate = read('src/_includes/partials/auth-login-gate.njk');

  [
    'src/member/dashboard.njk',
    'src/member/account.njk',
    'src/member/submit-vehicle-data.njk',
    'src/admin/member-stories.njk',
  ].forEach(function (file) {
    var source = read(file);
    assert.match(source, /import authLoginGate/, file);
    assert.match(source, /authLoginGate\(/, file);
  });

  assert.match(loginGate, /data-auth-pending/);
  assert.match(loginGate, /data-auth-login-gate hidden/);
  assert.match(loginGate, /data-auth-retry hidden/);

  var memberAuth = read('src/assets/js/member-auth.js');
  var identity = read('src/assets/js/identity.js');

  assert.match(identity, /window\.ipaceIdentityReadyPromise = identityReadyPromise/);
  assert.match(identity, /window\.ipaceIdentityReady = true/);
  assert.match(identity, /auth\.onIdTokenChanged/);
  assert.match(memberAuth, /document\.addEventListener\('identity:ready', initSoon\)/);
  assert.match(memberAuth, /function waitForIdentity/);
  assert.match(memberAuth, /window\.ipaceIdentityReadyPromise/);
  assert.match(memberAuth, /function showMemberError/);
  assert.match(memberAuth, /function showAdminError/);
  assert.match(memberAuth, /function signInSupportMessage/);
  assert.match(memberAuth, /unauthorized-after-refresh/);
  assert.doesNotMatch(memberAuth, /res\.status === 401\) return showAdminGate/);
  assert.match(memberAuth, /function verifyAdminAuth/);
  assert.match(memberAuth, /data-auth-retry/);
  assert.doesNotMatch(memberAuth, /1500/);
  assert.match(memberAuth, /document\.addEventListener\('identity:logout', initSoon\)/);
  assert.match(memberAuth, /var authRunId = 0/);
  assert.match(memberAuth, /if \(runId !== authRunId\) return/);
  assert.match(identity, /clearAuthQuery/);
  assert.match(identity, /mode=signIn\|oobCode=\|apiKey=/);
  assert.match(identity, /pendingEmailLinkUrl/);
  assert.match(identity, /completePendingEmailLink/);
  assert.match(identity, /showEmailConfirmation\(true\)/);
  assert.match(identity, /'email-link-completion', 'email-required'/);
  assert.match(identity, /auth\.signInWithEmailLink\(email, pendingEmailLinkUrl\)/);
  assert.match(identity, /pendingEmailLinkUrl = '';/);
  assert.match(identity, /Request a new sign-in link using the email address that received it/);
  assert.doesNotMatch(identity, /window\.location\.href = window\.location\.href\.lastIndexOf/);
  assert.doesNotMatch(identity, /window\.prompt/);
});

test('homepage vehicle CTAs switch between guest and signed-in states', function () {
  var home = read('src/index.njk');

  assert.match(home, /data-requires-guest[\s\S]*Join to Submit Vehicle Data/);
  assert.match(home, /href="\/member\/submit-vehicle-data\/"[\s\S]*data-requires-auth/);
  assert.match(home, /launch-hero__evidence"[^>]+data-requires-auth style="display:none"/);
  assert.doesNotMatch(home, /launch-hero__evidence-cta" data-requires-auth/);
  assert.match(home, /Every record strengthens the picture/);
  assert.match(home, /href="\/member\/dashboard\/">Add Your Vehicle Data/);
});

test('multi-step forms do not scroll on every step unless explicitly opted in', function () {
  var multistep = read('src/assets/js/multistep-form.js');

  assert.match(multistep, /data-scroll-on-step-change/);
  assert.doesNotMatch(read('src/join.njk'), /data-scroll-on-step-change/);
  assert.doesNotMatch(read('src/member/submit-vehicle-data.njk'), /data-scroll-on-step-change/);
});

test('admins can approve opted-in feature testers through a separate role queue', function () {
  var main = read('functions/firebase-go/main.go');
  var handler = read('functions/firebase-go/admin_feature_testers.go');
  var page = read('src/admin/feature-testers.njk');
  var script = read('src/assets/js/admin-feature-testers.js');
  var dashboard = read('src/admin/index.njk');
  var statistics = read('src/admin/stats.njk');

  assert.match(main, /\/api\/admin\/feature-testers/);
  assert.match(handler, /requireAdmin/);
  assert.match(handler, /SetCustomUserClaims/);
  assert.match(handler, /member-experiences-preview/);
  assert.match(page, /Members who opted in to feature testing/);
  assert.match(script, /\/api\/admin\/members\?preference=tester&offset=/);
  assert.match(handler, /featureTesterCurrentlyOptedIn/);
  assert.match(script, /Approve all/);
  assert.match(script, /Approve feature preview/);
  assert.match(dashboard, /Manage members/);
  assert.match(dashboard, /href="\/admin\/stats\/">View statistics/);
  assert.doesNotMatch(dashboard, /admin-dashboard-planned/);
  assert.match(statistics, /partials\/admin-statistics\.njk/);
  assert.match(statistics, /data-admin-container/);
});
