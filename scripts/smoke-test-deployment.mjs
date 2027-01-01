import { checkHostingPolicy } from './hosting-policy.mjs';
import { checkAuthLinkRedirect } from './auth-link-redirect-smoke.mjs';

const rawBaseUrl = process.env.SMOKE_BASE_URL;

if (!rawBaseUrl) {
  throw new Error('SMOKE_BASE_URL is required');
}

const baseUrl = new URL(rawBaseUrl);
baseUrl.pathname = '/';
baseUrl.search = '';
baseUrl.hash = '';

function isAllowedSmokeHost(hostname) {
  return (
    hostname === 'localhost' ||
    hostname === '127.0.0.1' ||
    hostname === 'ipace-owners.org' ||
    hostname === 'www.ipace-owners.org' ||
    hostname.endsWith('.ipace-owners.org') ||
    hostname.endsWith('.web.app') ||
    hostname.endsWith('.firebaseapp.com')
  );
}

if (!isAllowedSmokeHost(baseUrl.hostname)) {
  throw new Error(`Refusing to smoke test unsupported host: ${baseUrl.hostname}`);
}

function url(path) {
  return new URL(path, baseUrl).toString();
}

async function fetchText(path) {
  const target = url(path);
  const res = await fetch(target, { redirect: 'follow' });
  if (!res.ok) {
    throw new Error(`${path} returned ${res.status} from ${target}`);
  }
  if (baseUrl.protocol === 'https:' && ['/', '/member/account/', '/admin/marketing-messages/'].includes(path)) {
    checkHostingPolicy(path, res.headers);
  }
  return res.text();
}

function excerpt(value) {
  return value
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim()
    .slice(0, 500);
}

function assertIncludes(value, expected, label) {
  if (!value.includes(expected)) {
    throw new Error(`${label} did not include ${expected}`);
  }
}

function assertIncludesAny(value, expectedValues, label) {
  if (!expectedValues.some((expected) => value.includes(expected))) {
    throw new Error(`${label} did not include any of ${expectedValues.join(', ')}. Fetched ${baseUrl.toString()} and saw: ${excerpt(value)}`);
  }
}

function assertNotIncludes(value, unexpected, label) {
  if (value.includes(unexpected)) {
    throw new Error(`${label} unexpectedly included ${unexpected}`);
  }
}

async function main() {
  console.log(`Running smoke tests for ${baseUrl.toString()}`);

  await checkAuthLinkRedirect(baseUrl);

  const home = await fetchText('/');
  assertIncludesAny(home, ['i-Pace Owners', 'I-PACE Owners', 'Owners working together'], 'home page');

  const account = await fetchText('/member/account/');
  assertIncludes(account, 'data-magic-link-form', 'account page');
  assertNotIncludes(account, 'data-identity-open', 'account page');

  const admin = await fetchText('/admin/marketing-messages/');
  assertIncludes(admin, 'data-admin-content hidden', 'signed-out admin page');

  const vehicle = await fetchText('/member/submit-vehicle-data/');
  assertIncludes(vehicle, 'data-magic-link-form', 'vehicle page');

  const publicStories = await fetchText('/member-stories/');
  assertIncludes(publicStories, 'data-public-stories', 'member experiences page');

  const storyPath = '/member-stories/smoke-story-slug-Av9rBPh9/';
  const storyPage = await fetchText(storyPath);
  assertIncludes(storyPage, 'data-public-stories', `published story route ${storyPath}`);

  for (const html of [publicStories, storyPage]) {
    assertIncludes(html, 'property="og:title" content="Owners’ stories', 'story social title');
    assertIncludes(html, 'name="twitter:title" content="Owners’ stories', 'story card title');
    assertNotIncludes(html, 'Page Not Found', 'public story HTML');
  }

  const identityJs = await fetchText('/assets/js/identity.js');
  assertIncludes(identityJs, '/api/send-magic-link', 'identity.js');
  assertNotIncludes(identityJs, 'identity.open(', 'identity.js');

  const magicLinkPreflight = await fetch(url('/api/send-magic-link'), {
    method: 'OPTIONS',
  });
  if (magicLinkPreflight.status !== 204) {
    throw new Error(`send-magic-link preflight returned ${magicLinkPreflight.status}, expected 204`);
  }

  const vehicleUnauthenticated = await fetch(url('/api/submit-vehicle-basics'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ registration: 'SMOKE TEST' }),
  });
  if (vehicleUnauthenticated.status !== 401) {
    throw new Error(`submit-vehicle-basics unauthenticated returned ${vehicleUnauthenticated.status}, expected 401`);
  }

  const sohUnauthenticated = await fetch(url('/api/submit-soh'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ vehicleId: 'smoke', soh: '90', sohDate: '2026-06-22', sohSource: 'diagnostic-app' }),
  });
  if (sohUnauthenticated.status !== 401) {
    throw new Error(`submit-soh unauthenticated returned ${sohUnauthenticated.status}, expected 401`);
  }

  const eventUnauthenticated = await fetch(url('/api/upsert-service-event'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ vehicleId: 'smoke', eventType: 'fault', occurredAt: '2026-06-22', title: 'Smoke test', status: 'open' }),
  });
  if (eventUnauthenticated.status !== 401) {
    throw new Error(`upsert-service-event unauthenticated returned ${eventUnauthenticated.status}, expected 401`);
  }

  const publicStats = await fetch(url('/api/public-stats?v=8'));
  if (!publicStats.ok) {
    throw new Error(`public-stats returned ${publicStats.status}, expected 200`);
  }
  const publicStatsData = await publicStats.json();
  if (publicStatsData.schemaVersion !== 8) {
    throw new Error(`public-stats returned schema ${publicStatsData.schemaVersion}, expected 8`);
  }
  if (!Number.isFinite(publicStatsData.joinedOwners)) {
    throw new Error('public-stats did not return a numeric joinedOwners aggregate');
  }

  for (const key of ['serviceTypes', 'faultFixTimes', 'modelYearDistribution', 'modalReportedSoh', 'sohByMileage', 'sohByModelYear', 'sohByModelYearAndMileage']) {
    if (!Array.isArray(publicStatsData[key])) throw new Error(`public-stats missing ${key} array`);
  }
  if (publicStatsData.sohDistribution?.length !== 0 || publicStatsData.sohByMileage.length || publicStatsData.sohByModelYearAndMileage.length) {
    throw new Error('Public statistics exposed restricted evidence breakdowns');
  }
  if (publicStatsData.vehiclesWithSoh > 0 && !Number.isFinite(publicStatsData.medianReportedSoh)) {
    throw new Error('public-stats did not return the median for eligible readings');
  }

  console.log(`Smoke tests passed for ${baseUrl.toString()}`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
