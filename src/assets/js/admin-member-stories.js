(function () {
  'use strict';
  var root = document.querySelector('[data-admin-stories]');
  if (!root) return;
  var state = { page: 1, pageSize: 20, selected: new Set(), data: {}, stories: [] };
  function esc(v) { var d = document.createElement('div'); d.textContent = v == null ? '' : String(v); return d.innerHTML.replace(/"/g, '&quot;'); }
  function api(options) {
    var session = state;
    return window.ipaceGetIdentityToken().then(function (token) {
      if (session !== state) throw new Error('Session changed');
      options = options || {};
      options.headers = Object.assign({ Authorization: 'Bearer ' + token }, options.headers || {});
      return fetch('/api/admin/stories' + (options.query || ''), options);
    }).then(function (response) { return response.json().then(function (data) { if (session !== state) throw new Error('Session changed'); if (!response.ok) throw new Error(data.error || 'Request failed'); return data; }); });
  }
  // Keep search text out of URLs and restore only the current admin's tab.
  var listKey = 'admin-story-results';
  var requestNumber = 0;
  function resetList() {
    requestNumber++;
    state = { page: 1, pageSize: 20, selected: new Set(), data: {}, stories: [] };
    root.replaceChildren();
    try { sessionStorage.removeItem(listKey); } catch { /* Storage is optional. */ }
  }
  document.addEventListener('identity:logout', resetList);
  function list() {
    var uid = window.ipaceIdentityUser && window.ipaceIdentityUser.uid;
    if (state.uid && state.uid !== uid) resetList();
    state.uid = uid;
    var request = ++requestNumber;
    var filters = { q: '', status: '', sort: 'updatedAt', direction: 'desc' };
    if (root.querySelector('[name=q]')) {
      Object.keys(filters).forEach(function (name) { filters[name] = root.querySelector('[name=' + name + ']').value; });
    } else if (uid) {
      try {
        var saved = JSON.parse(sessionStorage.getItem(listKey));
        if (saved && saved.uid === uid) {
          Object.keys(filters).forEach(function (name) { filters[name] = saved.filters[name]; });
          if (Number.isSafeInteger(saved.page) && saved.page > 0) state.page = saved.page;
        }
      } catch { /* Fall back to the default list. */ }
    }
    var page = state.page;
    var p = new URLSearchParams(Object.assign({page: page, pageSize: state.pageSize}, filters));
    api({ query: '?' + p }).then(function (data) {
      if (request !== requestNumber) return;
      if (uid) {
        try { sessionStorage.setItem(listKey, JSON.stringify({uid: uid, filters: filters, page: page})); } catch { /* Storage is optional. */ }
      }
      state.filters = filters;
      state.data = data;
      state.stories = data.stories || [];
      render();
    }).catch(function (error) { if (request === requestNumber) root.textContent = error.message; });
  }
  function displayDate(value) { var date = new Date(value); return value && !isNaN(date.getTime()) ? date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : ''; }
  function row(story) {
    var media = (story.media || []).find(function (item) { return item.url; });
    var preview = media ? ((media.contentType || '').indexOf('image/') === 0 ? '<img src="' + esc(media.url) + '" alt="" loading="lazy">' : '<video src="' + esc(media.url) + '" muted preload="metadata"></video>') : '<span aria-hidden="true">▤</span>';
    var editorURL = '/admin/member-stories/edit/?id=' + encodeURIComponent(story.id);
    return '<tr><td><input type="checkbox" data-select="' + esc(story.id) + '" ' + (state.selected.has(story.id) ? 'checked' : '') + ' aria-label="Select ' + esc(story.title) + '"></td><td><div class="admin-story-row"><a class="admin-story-row__preview" href="' + editorURL + '" aria-label="Edit ' + esc(story.title || 'untitled story') + '">' + preview + '</a><div><a class="admin-story-row__title" href="' + editorURL + '">' + esc(story.title || '(untitled)') + '</a><p>' + esc((story.bodyMarkdown || '').slice(0, 220)) + '</p><a class="btn btn--secondary btn--sm" href="' + editorURL + '">Open editorial page</a></div></div></td><td>' + esc(story.displayName || story.contactName || '') + '</td><td><span class="badge">' + esc(story.status) + '</span></td><td>' + esc(displayDate(story.updatedAt) || '') + '</td></tr>';
  }
  function render() {
    var data = state.data || {}, total = data.total || 0;
    root.innerHTML = '<div data-story-list-view><div class="admin-story-toolbar"><div class="admin-story-filters"><label>Search <input name="q" type="search" placeholder="Title, name or email"></label><label>Status <select name="status"><option value="">All statuses</option><option>draft</option><option>submitted</option><option>editing</option><option>needs-member-clarification</option><option>approved</option><option>published</option><option>archived</option><option>deleted</option></select></label><label>Sort <select name="sort"><option value="updatedAt">Recently updated</option><option value="title">Title</option><option value="displayName">Published name</option><option value="status">Status</option></select></label><label>Sort direction <select name="direction"><option value="desc">Descending</option><option value="asc">Ascending</option></select></label><button class="btn btn--secondary" data-refresh>Apply filters</button></div><div class="cluster admin-story-bulk-actions"><span data-selected-count>0 selected</span><button class="btn btn--secondary btn--sm" data-bulk-action="approve" disabled>Approve selected</button><button class="btn btn--primary btn--sm" data-bulk-action="publish" disabled>Publish selected</button><button class="btn btn--danger btn--sm" data-bulk-action="archive" disabled>Archive selected</button><button class="btn btn--danger btn--sm" data-show-bulk-delete disabled>Delete selected</button></div><form class="admin-story-bulk-delete" data-confirm-bulk-delete hidden><p>Delete the selected experiences? They will be removed from the website and retained for recovery.</p><label>Type DELETE to delete selected experiences <input name="bulkDeleteConfirmation" autocomplete="off" required></label><button class="btn btn--danger btn--sm" type="submit">Confirm selected deletion</button><button class="btn btn--secondary btn--sm" type="button" data-cancel-bulk-delete>Cancel</button><p data-bulk-delete-status role="status"></p></form></div><div class="admin-story-workspace"><section><div class="data-table-container"><table class="data-table"><thead><tr><th><input type="checkbox" data-select-all aria-label="Select visible stories"></th><th>Story</th><th>Member</th><th>Status</th><th>Updated</th></tr></thead><tbody>' + (state.stories.map(row).join('') || '<tr><td colspan="5">No experiences match these filters.</td></tr>') + '</tbody></table></div><div class="cluster admin-story-pagination"><button class="btn btn--secondary" data-page="previous" ' + (data.hasPrevious ? '' : 'disabled') + '>Previous</button><span>Page ' + (data.page || 1) + ' of ' + Math.max(1, Math.ceil(total / (data.pageSize || 20))) + ' · ' + total + ' stories</span><button class="btn btn--secondary" data-page="next" ' + (data.hasNext ? '' : 'disabled') + '>Next</button></div></section></div></div>';
    ['q', 'status', 'sort', 'direction'].forEach(function (name) { if (state.filters) root.querySelector('[name="' + name + '"]').value = state.filters[name]; });
    bind(); updateSelection();
  }
  function bind() {
    root.querySelector('[data-refresh]').onclick = function () { state.page = 1; list(); };
    root.querySelectorAll('[data-select]').forEach(function (item) { item.onchange = function () { item.checked ? state.selected.add(item.dataset.select) : state.selected.delete(item.dataset.select); updateSelection(); }; });
    root.querySelector('[data-select-all]').onchange = function (event) { root.querySelectorAll('[data-select]').forEach(function (item) { item.checked = event.target.checked; event.target.checked ? state.selected.add(item.dataset.select) : state.selected.delete(item.dataset.select); }); updateSelection(); };
    root.querySelectorAll('[data-page]').forEach(function (item) { item.onclick = function () { state.page += item.dataset.page === 'next' ? 1 : -1; list(); }; });
    var bulkDeleteButton = root.querySelector('[data-show-bulk-delete]');
    var bulkDeleteForm = root.querySelector('[data-confirm-bulk-delete]');
    bulkDeleteButton.onclick = function () { bulkDeleteForm.hidden = false; bulkDeleteForm.querySelector('input').focus(); };
    bulkDeleteForm.querySelector('[data-cancel-bulk-delete]').onclick = function () { bulkDeleteForm.hidden = true; bulkDeleteButton.focus(); };
    bulkDeleteForm.onsubmit = function (event) {
      event.preventDefault();
      var confirmation = bulkDeleteForm.querySelector('input').value;
      var status = bulkDeleteForm.querySelector('[data-bulk-delete-status]');
      if (confirmation !== 'DELETE') { status.textContent = 'Type DELETE to confirm.'; return; }
      var submit = bulkDeleteForm.querySelector('[type="submit"]');
      submit.disabled = true;
      api({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'delete', ids: Array.from(state.selected), confirmation: confirmation }) }).then(function (result) { if (result.failed && result.failed.length) alert('delete could not be applied to ' + result.failed.length + ' selected stories.'); state.selected.clear(); list(); }).catch(function (error) { submit.disabled = false; status.textContent = error.message; });
    };
    root.querySelectorAll('[data-bulk-action]').forEach(function (button) { button.onclick = function () { var action = button.dataset.bulkAction; button.disabled = true; api({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: action, ids: Array.from(state.selected) }) }).then(function (result) { if (result.failed && result.failed.length) alert(action + ' could not be applied to ' + result.failed.length + ' selected stories. Check their status, consent and required fields.'); list(); }).catch(function (error) { alert(error.message); updateSelection(); }); }; });
  }
  function updateSelection() { var count = root.querySelector('[data-selected-count]'); if (count) count.textContent = state.selected.size + ' selected'; root.querySelectorAll('[data-bulk-action], [data-show-bulk-delete]').forEach(function (button) { button.disabled = !state.selected.size; }); }
  document.addEventListener('admin:data', list); document.addEventListener('identity:login', list); setTimeout(list, 0);
})();
