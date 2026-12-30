const { test } = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { readFileSync } = require('node:fs');

test('skip only known nonvisual inputs, including mixed changes and rename sources', () => {
  const backend = 'functions/firebase-go/broadcasts.go';
  const scope = (...paths) => execFileSync(process.execPath, ['scripts/visual-scope.mjs'], {
    input: paths.join('\0') + '\0', encoding: 'utf8'
  }).trim();
  assert.equal(scope(backend, 'prompts/17-ops.md', 'infra/opentofu/env/main.tf'), 'required=false');
  assert.equal(scope(), 'required=true');
  for (const file of ['src/index.njk', 'functions/firebase-go/email_template_renderer.go',
    'functions/firebase-go/email-templates/a.md', 'scripts/visual-check.mjs', 'unknown', 'src/a\nb']) {
    assert.equal(scope(backend, file), 'required=true');
  }
});

test('staging requires successful shards or an explicit safe skip before deployment', () => {
  const workflow = readFileSync('.github/workflows/gcp-firebase-staging.yml', 'utf8');
  assert.match(workflow, /git diff --no-renames --name-only -z HEAD\^1 HEAD/);
  assert.match(workflow, /shard: \[workspace, mail, admin, public\]/);
  assert.match(workflow, /needs: \[visual-scope, visual-shard\][\s\S]*test "\$SCOPE" = success[\s\S]*true:success\|false:skipped[\s\S]*exit 1/);
  assert.match(workflow, /group: visual-\$\{\{ github.event.pull_request.number \}\}-\$\{\{ matrix.shard \}\}/);
  assert.equal((workflow.match(/group: firebase-staging-deploy\s+cancel-in-progress: false/g) || []).length, 3);
});
