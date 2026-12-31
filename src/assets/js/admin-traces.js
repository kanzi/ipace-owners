(function () {
  'use strict';

  var content = document.querySelector('[data-admin-content]');
  if (!content) return;
  var panel = document.createElement('div');
  panel.className = 'admin-traces stack';
  content.prepend(panel);
  var failure;
  var latest;

  function showTrace(row, label, trace) {
    var text = document.createElement('span');
    text.textContent = label;
    var copy = document.createElement('button');
    copy.type = 'button';
    copy.className = 'btn btn--secondary btn--sm';
    copy.textContent = 'Copy ID';
    copy.onclick = function () {
      window.ipaceCopyReference(copy, trace);
    };
    var report = document.createElement('button');
    report.type = 'button';
    report.className = 'btn btn--secondary btn--sm';
    report.textContent = 'Report a bug';
    report.dataset.reportBug = '';
    report.dataset.trace = trace;
    row.className = 'cluster';
    row.replaceChildren(text, copy, report);
    if (!row.parentNode) panel.append(row);
  }

  document.addEventListener('identity:logout', function () { panel.replaceChildren(); });

  // Observe response metadata only. Never read or log request bodies, tokens or query strings.
  var fetchRequest = window.fetch;
  window.fetch = function () {
    var pending = fetchRequest.apply(window, arguments);
    pending.then(function (response) {
      if (!response.url) return;
      var url = new URL(response.url);
      if (url.origin !== location.origin || !url.pathname.startsWith('/api/admin/')) return;
      var trace = response.headers.get('X-Trace-Id');
      if (!/^[a-f0-9]{32}$/i.test(trace) || /^0+$/.test(trace)) return;
      var action = url.pathname.split('/')[3];
      if (!/^[a-z-]+$/.test(action)) action = 'admin';
      var label = action + ' · HTTP ' + response.status + ' · OTel trace ID ' + trace;
      if (!response.ok) {
        failure = failure || document.createElement('div');
        showTrace(failure, 'Last error · ' + label, trace);
      } else {
        latest = latest || document.createElement('div');
        showTrace(latest, 'Last success · ' + label, trace);
      }
    }).catch(function () { /* No response metadata for a network failure. */ });
    return pending;
  };
}());
