'use strict';

var assert = require('node:assert/strict');
var fs = require('node:fs');
var path = require('node:path');
var test = require('node:test');

var repoRoot = path.join(__dirname, '..');

function read(relativePath) {
  return fs.readFileSync(path.join(repoRoot, relativePath), 'utf8');
}

test('security workflow runs SAST and dependency vulnerability checks', function () {
  var workflow = read('.github/workflows/security.yml');

  assert.match(workflow, /cron: "23 5 \* \* 1"/);
  assert.match(workflow, /actions\/dependency-review-action@[a-f0-9]{40} # v5\.[0-9]+\.[0-9]+/);
  assert.match(workflow, /fail-on-severity: moderate/);
  assert.match(workflow, /run: make audit-node/);
  assert.match(workflow, /run: make audit-go/);
  assert.match(workflow, /language: actions[\s\S]*language: javascript-typescript[\s\S]*language: go/);
  assert.match(workflow, /github\/codeql-action\/init@[a-f0-9]{40} # v4/);
  assert.match(workflow, /queries: security-extended/);
});

test('Makefile exposes reproducible Node and Go vulnerability audits', function () {
  var makefile = read('Makefile');
  var goVersion = read('functions/firebase-go/go.mod').match(/^go ([0-9.]+)$/m);

  assert.match(makefile, /GOVULNCHECK_VERSION \?= v1\.11\.0/);
  assert.ok(goVersion);
  assert.ok(makefile.includes('GOAUDIT_TOOLCHAIN ?= go' + goVersion[1]));
  assert.match(makefile, /audit: audit-node audit-go/);
  assert.match(makefile, /node scripts\/audit-node\.mjs/);
  assert.match(makefile, /GOTOOLCHAIN=\$\(GOAUDIT_TOOLCHAIN\) go run/);
  assert.match(makefile, /govulncheck@\$\(GOVULNCHECK_VERSION\)/);
});

test('content security policy permits only local browser media previews via blob URLs', function () {
  var firebase = JSON.parse(read('firebase.json'));
  var globalHeaders = firebase.hosting.headers.find(function (entry) { return entry.source === '**'; }).headers;
  var policy = globalHeaders.find(function (header) { return header.key === 'Content-Security-Policy'; }).value;

  assert.match(policy, /img-src 'self' blob: data: https:/);
  assert.match(policy, /media-src 'self' blob: https:/);
  assert.doesNotMatch(policy, /default-src[^;]*blob:/);
});

test('preview deployment runs a blocking passive OWASP ZAP scan in parallel with live authentication', function () {
  var workflow = read('.github/workflows/gcp-firebase-staging.yml');

  assert.match(workflow, /zap-preview:\n {4}needs: deploy-preview\n {4}if: needs\.deploy-preview\.result == 'success'/);
  assert.match(workflow, /zap-preview:[\s\S]*actions\/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7/);
  assert.match(workflow, /playwright-member-auth:\n {4}needs: deploy-preview\n {4}if: needs\.deploy-preview\.result == 'success'/);
  assert.match(workflow, /zaproxy\/action-baseline@de8ad967d3548d44ef623df22cf95c3b0baf8b25 # v0\.15\.0/);
  assert.match(workflow, /docker_name: ghcr\.io\/zaproxy\/zaproxy:2\.17\.1/);
  assert.match(workflow, /rules_file_name: \.zap\/rules\.tsv/);
  assert.match(workflow, /fail_action: true/);
  assert.match(workflow, /allow_issue_writing: false/);

  var rules = read('.zap/rules.tsv');
  assert.match(rules, /^10015\tIGNORE\tHosting cache rules are defined in firebase\.json/m);
  assert.match(rules, /^10109\tIGNORE\tThe site uses JavaScript progressively/m);
  assert.match(rules, /^90004\tIGNORE\t/m);
});

test('external pull requests validate without receiving staging deployment permissions', function () {
  var workflow = read('.github/workflows/gcp-firebase-staging.yml');
  var validateIndex = workflow.indexOf('  validate-source:');
  var visualIndex = workflow.indexOf('  visual-check:');
  var deployIndex = workflow.indexOf('  deploy-preview:');

  assert.ok(validateIndex >= 0 && visualIndex > validateIndex && deployIndex > visualIndex);
  assert.match(workflow, /permissions:\n[ ]{2}contents: read\n\njobs:/);
  const trusted = 'github.event.pull_request.head.repo.full_name == github.repository && github.event.pull_request.user.id == 630761';
  assert.ok(workflow.includes(`  deploy-preview:\n    needs: [validate-source, visual-check]\n    if: "!cancelled() && needs.validate-source.result == 'success' && needs.visual-check.result == 'success' && ${trusted}"\n`));
  assert.ok(workflow.includes("  cleanup-merged-preview:\n    if: github.event.action == 'closed' && github.event.pull_request.merged == true && " + trusted + '\n'));
  for (const environment of ['staging', 'production']) {
    assert.match(read('infra/opentofu/env/' + environment + '.tfvars.example'), /^github_owner\s*= "kanzi"$/m);
  }
  assert.match(workflow, /deploy-preview:[\s\S]*concurrency:\n[ ]{6}group: firebase-staging-deploy/);
  assert.match(workflow, /deploy-preview:[\s\S]*permissions:\n[ ]{6}contents: read\n[ ]{6}id-token: write\n[ ]{6}pull-requests: write/);
  assert.match(workflow, /validate-source:[\s\S]*name: Build site without deployment credentials\n[ ]{8}run: make build/);
  assert.match(workflow, /visual-shard:[\s\S]*name: Check rendered desktop and mobile states\n[ ]{8}run: make test-visual/);
});

test('OpenTofu setup uses an immutable action revision', function () {
  var staging = read('.github/workflows/gcp-firebase-staging.yml');
  var production = read('.github/workflows/gcp-firebase-production.yml');
  var pinned = /opentofu\/setup-opentofu@a1320f892987e89d278cc92dc5adc984fb93aca4 # v2/g;

  assert.equal((staging.match(pinned) || []).length, 2);
  assert.equal((production.match(pinned) || []).length, 1);
  assert.doesNotMatch(staging + production, /opentofu\/setup-opentofu@v2/);
});

test('passwordless login fallback never places email addresses in page URLs', function () {
  var gate = read('src/_includes/partials/auth-login-gate.njk');

  assert.match(gate, /<form[^>]+method="POST"[^>]+action="\/api\/send-magic-link"/);
});

test('Dependabot groups compatible updates on a weekly schedule', function () {
  var dependabot = read('.github/dependabot.yml');

  assert.equal((dependabot.match(/interval: weekly/g) || []).length, 4);
  assert.match(dependabot, /npm-minor-and-patch/);
  assert.match(dependabot, /go-minor-and-patch/);
  assert.match(dependabot, /github-actions:[\s\S]*patterns:/);
  assert.match(dependabot, /opentofu-minor-and-patch/);
});

test('workflow actions are pinned and PR checks avoid privileged triggers', () => {
  const dir = '.github/workflows/';
  for (const file of fs.readdirSync(path.join(repoRoot, dir)).filter(name => /\.ya?ml$/.test(name))) {
    const workflow = read(dir + file);
    assert.doesNotMatch(workflow, /\bpull_request_target\b|permissions:\s*write-all\b/, file);
    for (const [, action] of workflow.matchAll(/^\s*(?:-\s*)?uses:\s*["']?([^\s"']+)/gm)) {
      assert.match(action, /^(?:\.\/|[^@]+@[a-f0-9]{40}$)/, file);
    }
  }
});

test('Go race detection runs on schedule and manual dispatch', () => {
  assert.match(read('.github/workflows/security.yml'), /go-race:\s+if: github.event_name == 'schedule' \|\| github.event_name == 'workflow_dispatch'[\s\S]*run: make test-go-race/);
  assert.match(read('Makefile'), /test-go-race:[^\n]*\n\tcd functions\/firebase-go && go test -race -count=1 \.\/\.\.\./);
});

test('the local security target cannot select the live authentication project or inherit a remote URL', () => {
  const target = read('Makefile').split('test-security-local:')[1].split('FUZZ_TIME ?=')[0];
  assert.match(target, /E2E_BASE_URL= FIREBASE_WEB_API_KEY= LOCAL_POLICY_TEST=1 .*public-responsive\.spec\.ts/);
  assert.doesNotMatch(target, /test-e2e-auth|test-e2e-member-story|make smoke/);
  assert.match(target, /test-go-race[\s\S]*test-go-fuzz/);
  assert.match(read('.github/workflows/security.yml'), /run: make test-go-fuzz/);
});
