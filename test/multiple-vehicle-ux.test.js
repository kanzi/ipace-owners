'use strict';

var assert = require('node:assert/strict');
var fs = require('node:fs');
var path = require('node:path');
var test = require('node:test');

var repoRoot = path.join(__dirname, '..');

test('account retains exports and the dashboard manages the selected car', function () {
  var account = fs.readFileSync(path.join(repoRoot, 'src/member/account.njk'), 'utf8');
  var dashboard = fs.readFileSync(path.join(repoRoot, 'src/member/dashboard.njk'), 'utf8');
  var memberAuth = fs.readFileSync(path.join(repoRoot, 'src/assets/js/member-auth.js'), 'utf8');

  var workspace = fs.readFileSync(path.join(repoRoot, 'src/assets/js/member-dashboard.js'), 'utf8');
  assert.doesNotMatch(account, /Your vehicles|data-vehicle-container|Add another vehicle/);
  assert.match(account, /Export your data/);
  assert.match(dashboard, /memberBreadcrumb: My I-PACE Data/);
  assert.match(workspace, /data-toggle-edit-vehicle/);
  assert.match(workspace, /data-toggle-delete/);
  assert.match(account, /href="\/member\/dashboard\/"[\s\S]*Vehicles/);
  assert.match(account, /account-layout__wide/);
  assert.match(dashboard, /data-vehicle-edit-form method="post" action="\/api\/submit-vehicle-basics"/);
  assert.match(dashboard, /data-delete-form method="post" action="\/api\/delete-vehicle"/);
  assert.match(dashboard, /data-vehicle-edit-panel hidden/);
  assert.match(dashboard, /data-delete-panel hidden/);
  assert.match(dashboard, /Save vehicle changes/);
  assert.match(dashboard, /\/api\/delete-vehicle/);
  assert.match(memberAuth, /Type <strong>DELETE<\/strong> to confirm/);
  assert.match(memberAuth, /data-toggle-preferences>Edit preferences/);
  assert.match(memberAuth, /data-preferences-form hidden/);
  assert.match(memberAuth, /data-close-preferences/);
  assert.match(dashboard, /Your vehicles/);
  assert.match(dashboard, /Add vehicle/);
  assert.match(workspace, /Add your first vehicle/);
});

test('vehicle basics form invites adding each I-PACE separately', function () {
  var vehicleForm = fs.readFileSync(path.join(repoRoot, 'src/member/submit-vehicle-data.njk'), 'utf8');
  var identity = fs.readFileSync(path.join(repoRoot, 'src/assets/js/identity.js'), 'utf8');
  var multistep = fs.readFileSync(path.join(repoRoot, 'src/assets/js/multistep-form.js'), 'utf8');
  var css = fs.readFileSync(path.join(repoRoot, 'src/assets/css/site.css'), 'utf8');

  assert.match(vehicleForm, /If you own, owned, or help with more than one I-PACE/);
  assert.match(vehicleForm, /Add one vehicle at a time/);
  assert.match(vehicleForm, /Add another vehicle/);
  assert.match(vehicleForm, /Vehicle data starts here/);
  assert.ok(
    vehicleForm.indexOf('name="vehicle-basics"') < vehicleForm.indexOf('Vehicle data starts here'),
    'Vehicle informational callout should appear below the form'
  );
  assert.match(vehicleForm, /use My I-PACE Data to add further SoH readings/);
  assert.doesNotMatch(vehicleForm, /It does not yet collect recall, repair, loan car, payment/);
  assert.match(vehicleForm, /data-require-one="vin registration"/);
  assert.match(vehicleForm, /Provide either the VIN or registration before continuing/);
  assert.match(vehicleForm, /data-vin-identifier/);
  assert.match(vehicleForm, /data-vin-optional-with="registration"/);
  assert.match(vehicleForm, /data-uk-registration/);
  assert.match(vehicleForm, /data-country-field="country"/);
  assert.match(vehicleForm, /data-not-future/);
  assert.match(vehicleForm, /Owned since cannot be in the future/);
  assert.match(vehicleForm, /First registration date cannot be in the future/);
  assert.match(vehicleForm, /State of Health measurement date cannot be in the future/);
  assert.match(vehicleForm, /data-database-result-icon/);
  assert.match(vehicleForm, /data-database-error-message/);
  assert.match(vehicleForm, /data-database-success-actions hidden/);
  assert.match(vehicleForm, /data-database-error-actions hidden/);
  assert.match(multistep, /function validateRequiredGroups/);
  assert.match(multistep, /function validateVINIdentifiers/);
  assert.match(multistep, /function validateNotFutureDates/);
  assert.match(multistep, /function updateUKRegistrationWarnings/);
  assert.match(multistep, /function updateVINWarnings/);
  assert.match(multistep, /data-require-one/);
  assert.match(identity, /setResultIcon/);
  assert.match(identity, /setDatabaseErrorMessage/);
  assert.match(identity, /showDatabaseError\(result, err && err\.message/);
  assert.doesNotMatch(css, /grid-template-columns:\s*minmax\(0,\s*1fr\)\s*minmax\(18rem,\s*23rem\)/);
  assert.doesNotMatch(css, /position:\s*sticky;\s*\n\s*top:\s*calc\(4\.5rem \+ var\(--space-6\)\)/);
  assert.match(css, /\.vehicle-editor/);
});
