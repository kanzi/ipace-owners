(function () {
  'use strict';
  var root = document.querySelector('[data-admin-feature-testers]');
  if (!root) return;
  var status = root.querySelector('[data-feature-testers-status]');
  var results = root.querySelector('[data-feature-testers-results]');
  var load = root.querySelector('[data-load-feature-testers]');
  var approveAll = root.querySelector('[data-approve-all-feature-testers]');
  var members = [];
  function request(url, options) { return window.ipaceGetIdentityToken().then(function (token) { options = options || {}; options.headers = Object.assign({}, options.headers || {}, { Authorization: 'Bearer ' + token }); return fetch(url, options).then(function (response) { return response.json().then(function (body) { if (!response.ok) throw new Error(body.error || 'Request failed'); return body; }); }); }); }
  function pending() { return members.filter(function (member) { return member.previewApproved === false; }); }
  function render() {
    results.replaceChildren();
    members.forEach(function (member) {
      var card = document.createElement('article'); card.className = 'card';
      var heading = document.createElement('h3'); heading.textContent = member.name || 'Unnamed member'; card.append(heading);
      [member.email, member.country || '', member.previewApproved === true ? 'Approved' : member.previewApproved === false ? (member.approvalError || 'Awaiting approval') : 'Account status unavailable — check sign-in'].filter(Boolean).forEach(function (value) { var p = document.createElement('p'); p.textContent = value; card.append(p); });
      if (member.previewApproved === false) {
        var button = document.createElement('button'); button.type = 'button'; button.className = 'btn btn--primary btn--sm'; button.textContent = 'Approve feature preview';
        button.addEventListener('click', function () { apply([member]); }); card.append(button);
      }
      results.append(card);
    });
    approveAll.hidden = pending().length === 0;
    approveAll.textContent = 'Approve all ' + pending().length + ' pending testers';
    status.textContent = members.length + ' opted in; ' + members.filter(function (m) { return m.previewApproved === true; }).length + ' approved; ' + pending().length + ' pending; ' + members.filter(function (m) { return m.previewApproved == null; }).length + ' account status unavailable.';
  }
  async function loadMembers() {
    load.disabled = true; approveAll.hidden = true; results.replaceChildren(); members = []; status.textContent = 'Loading all opted-in members…';
    try {
      var offset = 0; var total = null; var seen = new Set();
      while (true) {
        var page = await request('/api/admin/members?preference=tester&offset=' + offset);
        if (total !== null && total !== page.total) throw new Error('The tester list changed; reload it before approving.');
        total = page.total;
        var rows = page.results || [];
        rows.forEach(function (member) { var key = member.identityUserId || member.email; if (member.betaTester && key && !seen.has(key)) { seen.add(key); members.push(member); } });
        if (!page.hasMore) break;
        if (!rows.length) throw new Error('Incomplete tester list; reload before approving.');
        offset += rows.length;
      }
      if (members.length !== total) throw new Error('Incomplete or duplicate tester list; reload before approving.');
      render();
    } catch (error) { members = []; results.replaceChildren(); status.textContent = error.message; }
    finally { load.disabled = false; }
  }
  async function apply(list) {
    load.disabled = true; approveAll.disabled = true; results.querySelectorAll('button').forEach(function (b) { b.disabled = true; });
    var completed = 0, failed = 0;
    for (var member of list) {
      try {
        await request('/api/admin/feature-testers', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ uid: member.identityUserId || '', email: member.email, approved: true }) });
        member.previewApproved = true; member.approvalError = ''; completed++;
      } catch (error) { member.approvalError = 'Held for review: ' + error.message; failed++; }
      status.textContent = 'Approving: ' + completed + ' successful, ' + failed + ' held for review, ' + (list.length - completed - failed) + ' remaining.';
    }
    load.disabled = false; approveAll.disabled = false; render();
    status.textContent += ' This pass: ' + completed + ' approved, ' + failed + ' held for review. Members may need to sign out and back in.';
  }
  load.addEventListener('click', loadMembers);
  approveAll.addEventListener('click', function () { apply(pending()); });
}());
