const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { resolve } = require('node:path');
const { test } = require('node:test');

const repoRoot = resolve(__dirname, '..');

function read(path) {
  return readFileSync(resolve(repoRoot, path), 'utf8');
}

test('runtime declarations use the supported Node and Go production lines', function () {
  const packageJson = JSON.parse(read('package.json'));
  const makefile = read('Makefile');
  const goMod = read('functions/firebase-go/go.mod');

  assert.equal(read('.nvmrc').trim(), '26');
  assert.equal(packageJson.engines.node, '>=26 <27');
  assert.match(packageJson.devDependencies['firebase-tools'], /^\^16\./);
  assert.match(makefile, /check-node:.*active Node\.js major matches \.nvmrc/);
  for (const target of ['install', 'ci-install', 'dev', 'build', 'clean', 'audit-node', 'test-node', 'smoke']) {
    assert.match(makefile, new RegExp(`^${target}: check-node`, 'm'));
  }
  assert.doesNotMatch(makefile, /go123/);
  assert.match(makefile, /--runtime=go127/);
  const goVersion = goMod.match(/^go (1\.27\.(\d+))$/m);
  assert.ok(goVersion, 'go.mod must pin a Go 1.27 patch release');
  assert.ok(Number(goVersion[2]) >= 5, 'Use at least the reviewed Go 1.27.5 patch');
  assert.ok(makefile.includes(`GOAUDIT_TOOLCHAIN ?= go${goVersion[1]}`));
});

test('Firebase browser bundles load a matched app and auth compat release', function () {
  const scripts = [...read('src/_includes/layouts/base.njk').matchAll(/firebasejs\/(13\.\d+\.\d+)\/firebase-(app|auth)-compat\.js/g)];
  assert.deepEqual(scripts.map((match) => match[2]), ['app', 'auth']);
  assert.equal(scripts[0][1], scripts[1][1]);
});

test('deployment uses a single Go API Function entrypoint', function () {
  const firebase = read('firebase.json');
  const makefile = read('Makefile');
  const main = read('functions/firebase-go/main.go');

  assert.match(makefile, /FUNCTION_ENTRYPOINTS \?= Api/);
  assert.match(firebase, /"source": "\/api\/\*\*"/);
  assert.match(firebase, /"functionId": "Api"/);
  assert.doesNotMatch(firebase, /"functionId": "SendMagicLink"/);
  assert.doesNotMatch(firebase, /"functionId": "SubmitJoin"/);
  assert.match(main, /functions\.HTTP\("Api", Api\)/);
  assert.match(main, /case "\/api\/send-magic-link":/);
  assert.match(main, /case "\/api\/public-stats":/);
});


test('OpenTofu uses the current provider major and committed exact selections', function () {
  const rootVersions = read('infra/opentofu/env/versions.tf');
  const moduleVersions = read('infra/opentofu/modules/ipace-owners/versions.tf');
  const moduleMain = read('infra/opentofu/modules/ipace-owners/main.tf');
  const lockfile = read('infra/opentofu/env/.terraform.lock.hcl');

  for (const versions of [rootVersions, moduleVersions]) {
    assert.match(versions, /required_version = ">= 1\.13\.0, < 2\.0\.0"/);
    assert.equal((versions.match(/version = "~> 8\.0"/g) || []).length, 2);
  }
  assert.match(lockfile, /provider "registry\.opentofu\.org\/hashicorp\/google"/);
  assert.match(lockfile, /version\s+= "8\.\d+\.\d+"/);
  assert.match(moduleMain, /phone_number \{\s+enabled\s+= false\s+test_phone_numbers = \{\}/);
});

test('Dependabot checks every maintained dependency ecosystem weekly', function () {
  const dependabot = read('.github/dependabot.yml');

  for (const ecosystem of ['npm', 'gomod', 'github-actions', 'terraform']) {
    assert.match(dependabot, new RegExp(`package-ecosystem: ${ecosystem}`));
  }
  assert.equal((dependabot.match(/interval: weekly/g) || []).length, 4);
});
