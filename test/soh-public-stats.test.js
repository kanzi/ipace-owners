const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const assert = require('node:assert/strict');

const root = path.join(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');

test('member UI appends authenticated SoH readings to owned vehicles', function () {
  const memberAuth = read('src/assets/js/member-auth.js');
  const memberDashboard = read('src/assets/js/member-dashboard.js');
  const firebase = read('firebase.json');

  assert.match(memberDashboard, /data-soh-update-form/);
  assert.match(memberDashboard, /name="vehicleId"/);
  assert.match(memberDashboard, /State of Health history/);
  assert.match(memberAuth, /fetchWithIdentity\('\/api\/submit-soh'/);
  assert.match(firebase, /"source": "\/api\/\*\*"/);
  assert.match(firebase, /"functionId": "Api"/);
  assert.doesNotMatch(firebase, /"functionId": "SubmitSOH"/);
});

test('homepage and evidence dashboard load real public aggregate statistics', function () {
  const home = read('src/index.njk');
  const dashboard = read('src/admin/evidence-dashboard.njk');
  const wreath = read('src/_includes/partials/racing-wreath.njk');
  const stats = read('src/assets/js/public-stats.js');
  const css = read('src/assets/css/site.css');

  assert.match(home, /racingWreath\("owners-joined-wreath", "joinedOwners", "Owners joined", "17th July 2026", "2026-07-17"\)/);
  assert.match(home, /racingWreath\("cars-registered-wreath", "vehiclesRegistered"/);
  assert.match(home, /racingWreath\("soh-readings-wreath", "sohReadings"/);
  assert.match(home, /racingWreath\("service-records-wreath", "serviceEventsLogged"/);
  assert.match(wreath, /launch-member-count__date/);
  assert.match(wreath, /data-public-stat="\{\{ statKey \}\}"/);
  assert.match(wreath, /Since <time datetime="\{\{ datetime \}\}">\{\{ note \}\}<\/time>/);
  assert.match(wreath, /launch-member-count__leaf" fill="#e9bd52" stroke="#9d7925"/);
  assert.match(wreath, /launch-member-count__stem" fill="#e9bd52" stroke="#9d7925"/);
  assert.match(wreath, /style="position:relative; display:grid; flex:0 0 auto; --wreath-size:/);
  assert.match(wreath, /style="position:absolute; inset:0; width:100%; height:100%;/);
  assert.match(home, /launch-evidence-wreaths" style="display:grid; grid-template-columns:repeat\(3, minmax\(0, 1fr\)\)/);
  assert.match(home, /"6\.2rem"\) \}\}/);
  assert.match(css, /width: min\(var\(--wreath-size, 6\.2rem\), 100%\)/);
  assert.doesNotMatch(wreath, /font-size:\{\{ valueSize/);
  assert.match(css, /\.launch-member-count__value\[data-count-size="four"\]\s*\{[\s\S]*font-size: 1\.5rem;/);
  assert.match(css, /\.launch-member-count\s*\{[\s\S]*height: var\(--wreath-size, 8\.25rem\);/);
  assert.match(dashboard, /data-public-stat="averageReportedSoh"/);
  assert.match(dashboard, /data-public-stat="medianReportedSoh"/);
  assert.match(dashboard, /data-public-stat="modalReportedSoh"/);
  assert.match(dashboard, /data-public-cohorts="sohByModelYearAndMileage"/);
  const articleSummary = read('src/_includes/partials/live-soh-summary.njk');
  assert.match(articleSummary, /data-public-stat="vehiclesWithSoh"/);
  assert.match(articleSummary, /data-public-stat="medianReportedSoh"/);
  assert.match(articleSummary, /data-public-stat="modalReportedSoh"/);
  assert.match(dashboard, /data-public-stat="serviceEventsLogged"/);
  assert.match(dashboard, /data-public-distribution="soh"/);
  assert.doesNotMatch(dashboard, /Illustrative data|Sample data|Placeholder data/);
  assert.match(stats, /fetch\('\/api\/public-stats\?v=8'\)/);
  assert.match(stats, /displayedCharacters = count\.toLocaleString\('en-GB'\)\.length/);
  assert.match(stats, /displayedCharacters >= 6 \? 'large' : displayedCharacters >= 5 \? 'five' : displayedCharacters >= 4 \? 'four'/);

  assert.match(css, /data-count-size="three"[^}]*font-size: 1\.75rem/s);
  assert.match(css, /data-count-size="four"[^}]*font-size: 1\.5rem/s);
  assert.match(css, /data-count-size="five"[^}]*font-size: 1\.5rem/s);
  assert.match(css, /data-count-size="large"[^}]*font-size: 1\.25rem/s);
  assert.match(css, /\.launch-evidence-wreaths[^}]*grid-template-columns: repeat\(3, minmax\(0, 1fr\)\)/s);
});

test('evidence dashboard is only linked from Admin and requires verification in either site mode', () => {
  const dashboard = read('src/admin/evidence-dashboard.njk');
  assert.match(dashboard, /noindex: true/);
  assert.match(dashboard, /eleventyExcludeFromCollections: true/);
  assert.match(dashboard, /data-admin-container data-admin-evidence/);
  assert.match(dashboard, /data-admin-content hidden/);
  assert.doesNotMatch(dashboard, /fullModeOnly|data-public-stats/);
  assert.match(read('src/admin/index.njk'), /href="\/admin\/evidence-dashboard\/"/);
  for (const file of ['src/index.njk', 'src/_data/navigation.json', 'src/member/submit-vehicle-data.njk', 'src/methodology.md', 'src/_includes/partials/live-soh-summary.njk']) {
    assert.doesNotMatch(read(file), /\/admin\/evidence-dashboard\//);
  }
});
