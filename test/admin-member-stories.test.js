'use strict';
var assert = require('node:assert/strict');
var fs = require('node:fs');
var path = require('node:path');
var test = require('node:test');
var root = path.join(__dirname, '..');

test('member story admin workspace is paged, filterable and supports bulk archive', function () {
  var js = fs.readFileSync(path.join(root, 'src/assets/js/admin-member-stories.js'), 'utf8');
  var go = fs.readFileSync(path.join(root, 'functions/firebase-go/member_stories.go'), 'utf8');
  assert.match(js, /pageSize/);
  assert.match(js, /data-select-all/);
  assert.match(js, /action: action, ids/);
  assert.match(js, /data-story-detail/);
  assert.match(js, /Approve selected/);
  assert.match(js, /Publish selected/);
  assert.match(js, /Archive selected/);
  assert.match(js, /Delete selected/);
  assert.match(js, /data-confirm-bulk-delete/);
  assert.match(js, /Type DELETE to delete selected experiences/);
  assert.doesNotMatch(js, /data-bulk-action" aria-label/);
  assert.match(js, /Share clicks by platform/);
  assert.match(js, /Story \(Markdown source\)/);
  assert.match(js, /story-markdown-editor/);
  assert.match(js, /Markdown reference/);
  assert.match(js, /Copy Markdown/);
  assert.match(js, /story-media:/);
  assert.match(js, /Sentiment:/);
  assert.match(go, /hasNext/);
  assert.match(go, /query.Get\("status"\)/);
  assert.match(go, /input.Action == "archive" \|\| input.Action == "approve" \|\| input.Action == "publish" \|\| input.Action == "delete"/);
  assert.match(go, /input.Action == "delete" && input.Confirmation != deleteConfirmation/);
});

test('public story sharing provides platform actions and records platform click context', function () {
  var js = fs.readFileSync(path.join(root, 'src/assets/js/public-member-stories.js'), 'utf8');
  var go = fs.readFileSync(path.join(root, 'functions/firebase-go/member_stories.go'), 'utf8');
  for (var platform of ['facebook', 'x', 'whatsapp', 'linkedin', 'instagram', 'tiktok', 'copy']) {
    assert.match(js, new RegExp(platform, 'i'));
  }
  assert.match(js, /navigator\.share/);
  assert.match(js, /platform: platform \|\| ''/);
  assert.doesNotMatch(js, /Owners’ story/);
  assert.match(js, /Read this story/);
  assert.match(js, /An I-PACE owner story/);
  assert.match(go, /SharePlatforms map\[string\]int/);
  assert.match(go, /validStorySharePlatform\(input\.Platform\)/);
});

test('members see published state and can open their published story', function () {
  var js = fs.readFileSync(path.join(root, 'src/assets/js/member-stories.js'), 'utf8');
  assert.match(js, /statusLabel\(story\.status\)/);
  assert.match(js, /story\.status === 'published'/);
  assert.match(js, /View published experience/);
});
