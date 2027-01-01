const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const { resolve } = require('node:path');
const { test } = require('node:test');

const repoRoot = resolve(__dirname, '..');
const scriptPath = resolve(repoRoot, 'scripts/infra-env.sh');

function runConfig(environment, tfvars) {
  return spawnSync(scriptPath, ['config'], {
    cwd: repoRoot,
    encoding: 'utf8',
    env: {
      ...process.env,
      ENV: environment,
      TFVARS: tfvars,
    },
  });
}

test('resolves staging infrastructure configuration without cloud access', function () {
  const result = runConfig('staging', 'staging.tfvars.example');

  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /Environment: staging/);
  assert.match(result.stdout, /Project: ipace-owners-staging/);
  assert.match(result.stdout, /Quota project: ipace-owners-staging/);
  assert.match(result.stdout, /Workspace: staging/);
  assert.match(result.stdout, /staging\.tfvars\.example/);
});

test('resolves production infrastructure configuration without cloud access', function () {
  const result = runConfig('production', 'production.tfvars.example');

  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /Environment: production/);
  assert.match(result.stdout, /Project: ipace-owners-production/);
  assert.match(result.stdout, /Workspace: production/);
});

test('requires an explicit infrastructure environment', function () {
  const result = runConfig('', 'staging.tfvars.example');

  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /ENV must be staging or production/);
});

test('rejects tfvars for a different environment', function () {
  const result = runConfig('production', 'staging.tfvars.example');

  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /does not match environment/);
});

test('maps only selected infra inputs and keeps shell overrides', async () => {
  const { inputs } = await import('../scripts/infra-inputs.mjs');
  const file = {
    FIREBASE_ADMIN_USERS_PRODUCTION: 'dan@kanzi.co.uk, Other@example.org',
    FIREBASE_ADMIN_USERS_STAGING: 'dan@kanzi.co.uk',
    VIN_PEPPER_PRODUCTION: 'prod',
    VIN_PEPPER_STAGING: 'stage',
    RESEND_WEBHOOK_SECRET_PRODUCTION: 'hook',
    PATH: 'ignored',
  };
  const prod = inputs('production', { VIN_PEPPER: 'other' }, file, '');
  assert.deepEqual(JSON.parse(prod.env.TF_VAR_firebase_admin_users), { admin_1: 'other@example.org' });
  assert.equal(prod.env.VIN_PEPPER, 'prod');
  assert.equal(prod.env.RESEND_WEBHOOK_SECRET_PRODUCTION, 'hook');
  assert.equal(prod.env.PATH, undefined);
  const stage = inputs('staging', { VIN_PEPPER_STAGING: 'override' }, file, '');
  assert.equal(stage.env.VIN_PEPPER, 'override');
  assert.equal(stage.env.RESEND_WEBHOOK_SECRET_PRODUCTION, undefined);
  assert.equal(stage.env.TF_VAR_firebase_admin_users, '{}');
  assert.equal(inputs('production', {}, {}, '').env.TF_VAR_firebase_admin_users, undefined);
  assert.throws(() => inputs('production', {}, file, 'firebase_admin_users = {}'), /one Firebase admin source/);
  assert.throws(() => inputs('production', { FIREBASE_ADMIN_USERS_PRODUCTION: '' }, file, ''), /invalid email/);
});
