(function () {
  'use strict';
  var root = document.querySelector('[data-admin-story-editor]');
  if (!root) return;
  var storyID = new URLSearchParams(window.location.search).get('id') || '';
  var state = { data: {}, loading: false };

  function esc(value) { var node = document.createElement('div'); node.textContent = value == null ? '' : String(value); return node.innerHTML.replace(/"/g, '&quot;'); }
  function api(options) {
    var session = state;
    return window.ipaceGetIdentityToken().then(function (token) {
      if (session !== state) throw new Error('Session changed');
      options = options || {};
      options.headers = Object.assign({ Authorization: 'Bearer ' + token }, options.headers || {});
      return fetch('/api/admin/stories' + (options.query || ''), options);
    }).then(function (response) { return response.json().then(function (data) { if (session !== state) throw new Error('Session changed'); if (!response.ok) throw new Error(data.error || 'Request failed'); return data; }); });
  }
  function load(message) {
    if (!storyID) {
      root.innerHTML = '<div class="callout callout--warning"><p>Select an experience from the review list first.</p><a class="btn btn--primary" href="/admin/member-stories/">Experience list</a></div>';
      return;
    }
    root.innerHTML = '<p>Loading experience…</p>';
    var session = state;
    state.loading = true;
    api({ query: '?id=' + encodeURIComponent(storyID) }).then(function (data) {
      var story = (data.stories || [])[0];
      if (!story || story.id !== storyID) throw new Error('Experience unavailable.');
      state.data = data;
      render(story, message);
    }).catch(function (error) {
      if (session !== state) return;
      root.innerHTML = '<div class="callout callout--warning"><p>' + esc(error.message) + '</p><a class="btn btn--secondary" href="/admin/member-stories/">Back to experiences</a></div>';
    }).finally(function () { session.loading = false; });
  }

  function render(story, message) {
    root.innerHTML = '<section class="dashboard-panel admin-story-detail" data-story-detail>' + detail(story) + '</section>';
    if (story.status === 'deleted') {
      root.querySelectorAll('input, textarea').forEach(function (field) { field.readOnly = true; });
    }
    bindDetail(story);
    if (message && story.status !== 'deleted') root.querySelector('[data-status]').textContent = message;
  }
  function mediaMarkdown(item) {
    var isVideo = (item.contentType || '').indexOf('video/') === 0;
    var alt = isVideo ? 'Video' : 'Photo';
    return '![' + alt.replace(/\[|\]/g, '') + '](story-media:' + item.id + ')';
  }
  function mediaAssets(story) {
    var items = (story.media || []).filter(function (item) { return item.url && item.id; });
    if (!items.length) return '';
    return '<section class="admin-story-media-assets" aria-label="Attached media"><h3>Attached media</h3><p class="form-hint">Copy a Markdown reference and paste it into the story source. The reference stays valid; temporary upload URLs do not.</p><div class="admin-story-media-assets__grid">' + items.map(function (item) {
      var preview = (item.contentType || '').indexOf('image/') === 0 ? '<img src="' + esc(item.url) + '" alt="' + esc(item.name) + '" class="story-review-media">' : '<video src="' + esc(item.url) + '" controls class="story-review-media"></video>';
      var markdown = mediaMarkdown(item);
      return '<article class="admin-story-media-asset">' + preview + '<p>' + esc(item.name || 'Uploaded media') + '</p><label>Markdown reference<input readonly value="' + esc(markdown) + '" aria-label="Markdown reference for ' + esc(item.name || 'uploaded media') + '"></label><button class="btn btn--secondary btn--sm" type="button" data-copy-media-markdown>Copy Markdown</button></article>';
    }).join('') + '</div><p data-media-copy-status role="status"></p></section>';
  }
  function detail(story) {
    var analysis = story.analysis || {}, impact = (state.data.impact || {})[story.id] || {};
    var media = mediaAssets(story);
    var platforms = impact.sharePlatforms || {};
    var platformSummary = Object.keys(platforms).sort().map(function (name) { return name + ': ' + Number(platforms[name] || 0); }).join(', ');
    return '<button class="btn btn--secondary btn--sm admin-story-back" type="button" data-back-to-stories>← Back to experiences</button><div class="dashboard-panel__header"><div><h2>' + esc(story.title) + '</h2><p>' + esc(story.contactName || '') + ' · ' + esc(story.contactEmail || '') + '</p></div><span class="badge">' + esc(story.status) + '</span></div><p><strong>Impact:</strong> ' + Number(impact.readers || 0) + ' readers, ' + Number(impact.views || 0) + ' views, ' + Number(impact.engaged || 0) + ' engaged, ' + Number(impact.ctas || 0) + ' CTA clicks, ' + Number(impact.shares || 0) + ' share link clicks.</p>' + (platformSummary ? '<p><strong>Share clicks by platform:</strong> ' + esc(platformSummary) + '</p>' : '') + media + '<label>Published name<input name="displayName" value="' + esc(story.displayName) + '"></label><label>Title<input name="title" value="' + esc(story.title) + '"></label><label>Story (Markdown source)<textarea class="story-markdown-editor" name="bodyMarkdown" rows="14" spellcheck="false">' + esc(story.bodyMarkdown) + '</textarea><span class="form-hint">Edit the Markdown source directly. Uploaded media uses <code>![alt text](story-media:id)</code>.</span></label><button class="btn btn--secondary" type="button" data-preview-story aria-expanded="false">Preview story</button><section class="story-preview" data-story-preview hidden aria-label="Story preview"></section><label>Message to member<textarea name="memberMessage" rows="3">' + esc(story.memberMessage || '') + '</textarea></label><label>Private admin notes<textarea name="adminNotes" rows="4">' + esc(story.adminNotes || '') + '</textarea></label><p><strong>Permissions:</strong> website ' + ((story.consent || {}).website ? 'yes' : 'no') + ', third party ' + ((story.consent || {}).thirdParty ? 'yes' : 'no') + ', copyright ' + ((story.consent || {}).copyright ? 'yes' : 'no') + ', truthful ' + ((story.consent || {}).truthful ? 'yes' : 'no') + '.</p>' + (story.analysis ? '<details open><summary>Editorial analysis · ' + esc(analysis.promptVersion) + '</summary><p><strong>Sentiment:</strong> ' + esc(analysis.sentiment) + '</p><p><strong>Keywords:</strong> ' + esc((analysis.keywords || []).join(', ')) + '</p></details>' : '<p class="form-hint">No editorial analysis yet.</p>') + (story.status === 'deleted' ? '<p class="form-hint">This experience has been deleted.</p>' : '<div class="cluster"><button class="btn btn--primary" data-action="analyse">Run AI analysis</button><button class="btn btn--primary" data-action="save">Save edit</button><button class="btn btn--primary" data-action="request-changes">Request clarification</button><button class="btn btn--primary" data-action="approve">Approve</button><button class="btn btn--primary" data-action="publish">Publish</button><button class="btn btn--danger" data-action="archive">Archive</button><button class="btn btn--danger" type="button" data-delete-story>Delete</button></div><form data-confirm-delete hidden><p>Delete this experience? It will be removed from the website and retained for recovery.</p><label>Type DELETE to confirm <input name="deleteConfirmation" autocomplete="off" required></label><button class="btn btn--danger btn--sm" type="submit">Confirm deletion</button><button class="btn btn--secondary btn--sm" type="button" data-cancel-delete>Cancel</button></form><p data-status role="status"></p>');
  }
  function bindDetail(story) {
    var panel = root.querySelector('[data-story-detail]');
    function editorValues() {
      return ['title', 'displayName', 'bodyMarkdown', 'memberMessage', 'adminNotes'].map(function (name) { return panel.querySelector('[name="' + name + '"]').value; });
    }
    var initialValues = JSON.stringify(editorValues());
    panel.querySelector('[data-back-to-stories]').onclick = function () {
      if (JSON.stringify(editorValues()) !== initialValues && !window.confirm('Discard your unsaved changes and return to experiences?')) return;
      location.assign('/admin/member-stories/');
    };
    var previewButton = panel.querySelector('[data-preview-story]');
    var preview = panel.querySelector('[data-story-preview]');
    previewButton.onclick = function () {
      if (!preview.hidden) { preview.hidden = true; previewButton.setAttribute('aria-expanded', 'false'); previewButton.textContent = 'Preview story'; preview.querySelectorAll('video').forEach(function (video) { video.pause(); }); return; }
      var bodyMarkdown = panel.querySelector('[name=bodyMarkdown]').value;
      preview.innerHTML = '<p class="form-hint">Preview of your current edits · changes are not saved</p><article class="member-story"><p class="eyebrow">Owners’ story</p><h2>' + esc(panel.querySelector('[name=title]').value) + '</h2><p class="lede">By ' + esc(panel.querySelector('[name=displayName]').value) + '</p><div class="story-markdown">' + window.ipaceStoryRenderer.markdown(bodyMarkdown, story.media) + '</div>' + window.ipaceStoryRenderer.mediaGallery(story.media, bodyMarkdown) + '</article>';
      preview.hidden = false; previewButton.setAttribute('aria-expanded', 'true'); previewButton.textContent = 'Close preview';
    };
    panel.querySelectorAll('[data-copy-media-markdown]').forEach(function (button) { button.onclick = function () {
      var input = button.previousElementSibling.querySelector('input');
      var status = panel.querySelector('[data-media-copy-status]');
      function copied() { status.textContent = 'Markdown reference copied.'; button.textContent = 'Copied'; }
      input.select();
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(input.value).then(copied).catch(function () { document.execCommand('copy'); copied(); });
      else { document.execCommand('copy'); copied(); }
    }; });
    var deleteButton = panel.querySelector('[data-delete-story]');
    if (deleteButton) {
      var form = panel.querySelector('[data-confirm-delete]');
      deleteButton.onclick = function () { form.hidden = false; form.querySelector('input').focus(); };
      form.querySelector('[data-cancel-delete]').onclick = function () { form.hidden = true; deleteButton.focus(); };
      form.onsubmit = function (event) {
        event.preventDefault();
        var status = panel.querySelector('[data-status]');
        var confirmation = form.querySelector('input').value;
        if (confirmation !== 'DELETE') { status.textContent = 'Type DELETE to confirm.'; return; }
        var submit = form.querySelector('[type="submit"]');
        submit.disabled = true;
        api({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: story.id, action: 'delete', confirmation: confirmation }) }).then(function () { location.replace('/admin/member-stories/'); }).catch(function (error) { submit.disabled = false; status.textContent = error.message; });
      };
    }
    panel.querySelectorAll('[data-action]').forEach(function (button) { button.onclick = function () { var status = panel.querySelector('[data-status]'); status.textContent = 'Working…'; api({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: story.id, action: button.dataset.action, title: panel.querySelector('[name=title]').value, displayName: panel.querySelector('[name=displayName]').value, bodyMarkdown: panel.querySelector('[name=bodyMarkdown]').value, memberMessage: panel.querySelector('[name=memberMessage]').value, adminNotes: panel.querySelector('[name=adminNotes]').value }) }).then(function () { load('Saved.'); }).catch(function (error) { status.textContent = error.message; }); }; });
  }

  function resetEditor() {
    state = { data: {}, loading: false };
    root.replaceChildren();
  }
  document.addEventListener('identity:logout', resetEditor);
  function start() {
    var uid = window.ipaceIdentityUser && window.ipaceIdentityUser.uid;
    if (uid !== state.uid) resetEditor();
    state.uid = uid;
    if (state.loading || !window.ipaceGetIdentityToken || root.querySelector('[data-story-detail]')) return;
    load();
  }
  document.addEventListener('admin:data', start);
  document.addEventListener('identity:login', start);
  if (window.ipaceIdentityUser) start();
})();
