(function () {
  'use strict';

  var dialog = document.querySelector('[data-support-dialog]');
  if (!dialog) return;
  var create = dialog.querySelector('[data-support-create]');
  var sent = dialog.querySelector('[data-support-sent]');
  var feedback = dialog.querySelector('[data-support-feedback]');
  var link = dialog.querySelector('[data-support-link]');
  var tracePattern = /^[0-9a-f]{32}$/i;
  var details;

  function areaFor(target) {
    if (target.closest('[data-journey-root]')) return 'Impact calculator';
    if (target.closest('[data-auth-pending], [data-auth-login-gate], [data-magic-link-form]')) return 'Sign-in';
    if (location.pathname.startsWith('/admin/instagram-campaigns/')) return 'Instagram';
    if (location.pathname.startsWith('/admin/')) return 'Admin';
    return location.pathname.startsWith('/member/') ? 'Member' : 'Website';
  }

  async function copy(button, value) {
    try {
      await navigator.clipboard.writeText(value);
      button.textContent = 'Copied';
    } catch {
      window.prompt('Copy this value', value);
    }
  }

  // Render only the caller's public message. Never collect the page, exception or form.
  window.ipaceErrorPanel = function (target, message, traceId) {
    if (!target) return;
    var panel = document.getElementById('error-panel').content.cloneNode(true);
    var trace = tracePattern.test(traceId) ? traceId : '';
    var ref = trace || (areaFor(target) === 'Sign-in' ? window.ipaceAuthTraceCode : '');
    panel.querySelector('[data-error-message]').textContent = message;
    panel.querySelector('[data-error-ref]').textContent = ref ? 'Reference ' + ref : '';
    panel.querySelector('[data-report-bug]').dataset.trace = trace;
    var button = panel.querySelector('[data-copy-ref]');
    button.hidden = !ref;
    button.onclick = function () { copy(button, ref); };
    target.replaceChildren(panel);
  };

  async function request(body, admin) {
    var headers = { 'Content-Type': 'application/json' };
    if (admin) {
      var user = window.firebase && window.firebase.auth().currentUser;
      if (!user) throw new Error('Sign in again.');
      headers.Authorization = 'Bearer ' + await user.getIdToken();
    }
    var response = await fetch(admin ? '/api/admin/support' : '/api/support', {
      method: 'POST', headers: headers, body: JSON.stringify(body), cache: 'no-store', referrerPolicy: 'no-referrer'
    });
    var data = await response.json();
    if (!response.ok) throw new Error((data.error || 'Please try again.') + (data.traceId ? ' Reference ' + data.traceId : ''));
    return data;
  }

  document.addEventListener('click', function (event) {
    var trigger = event.target.closest('[data-report-bug]');
    if (!trigger) return;
    var trace = trigger.dataset.trace || '';
    details = { area: areaFor(trigger), traceId: trace, authTrace: /^IP-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/.test(window.ipaceAuthTraceCode) ? window.ipaceAuthTraceCode : '' };
    dialog.querySelector('[data-support-details]').textContent = 'Included · ' +
      [details.area, trace, details.authTrace].filter(Boolean).join(' · ');
    feedback.textContent = '';
    create.hidden = false;
    create.elements.kind.value = trigger.dataset.supportKind === 'Feature request' ? 'Feature request' : 'Bug';
    sent.hidden = true;
    dialog.querySelector('[data-copy-link]').textContent = 'Copy link';
    dialog.showModal();
  });
  dialog.querySelector('[data-support-close]').onclick = function () { dialog.close(); };
  dialog.querySelector('[data-copy-link]').onclick = function () { copy(this, link.href); };
  dialog.addEventListener('cancel', function (event) {
    if (create.querySelector('button').disabled) event.preventDefault();
  });
  create.onsubmit = async function (event) {
    event.preventDefault();
    var button = create.querySelector('button');
    var close = dialog.querySelector('[data-support-close]');
    button.disabled = close.disabled = true;
    feedback.textContent = 'Sending…';
    try {
      var key = Array.from(window.crypto.getRandomValues(new Uint8Array(32)), function (b) {
        return b.toString(16).padStart(2, '0');
      }).join('');
      await request(Object.assign({ action: 'create', key: key, kind: create.elements.kind.value, message: create.elements.message.value,
        website: create.elements.website.value }, details));
      link.href = '/support/#' + key;
      create.reset();
      create.hidden = true;
      sent.hidden = false;
      feedback.textContent = '';
      dialog.querySelector('[data-copy-link]').focus();
    } catch (err) { feedback.textContent = err.message; }
    finally { button.disabled = close.disabled = false; }
  };

  var inbox = document.querySelector('[data-support-inbox]');
  var root = inbox || document.querySelector('[data-support-thread]');
  if (!root) return;
  var list = root.querySelector('[data-support-list]');
  var status = root.querySelector('[data-support-status]');
  var refresh = root.querySelector('[data-support-refresh]');
  var more = root.querySelector('[data-support-more]');
  var key = location.hash.slice(1);
  var cursor = '';
  var run = 0;

  function append(parent, tag, text, classes) {
    var node = document.createElement(tag);
    node.textContent = text;
    node.className = classes || '';
    parent.appendChild(node);
    return node;
  }

  function render(ticket) {
    var card = document.createElement('details');
    card.className = 'dashboard-panel stack';
    card.open = !inbox;
    append(card, 'summary', ticket.status + ' · ' + (ticket.kind === 'Feature request' ? 'Feature request' : 'Bug') + ' · ' + ticket.area + ' · ' + ticket.messages[0].text.slice(0, 72));
    if (inbox) {
      var refs = append(card, 'div', '', 'support-ref');
      refs.textContent = [ticket.authTrace, ticket.traceId].filter(Boolean).join(' · ');
      if (tracePattern.test(ticket.traceId) && window.ipaceFirebaseConfig) {
        var traceLink = append(refs, 'a', ' Open trace');
        traceLink.href = 'https://console.cloud.google.com/traces/list?tid=' + ticket.traceId +
          '&project=' + encodeURIComponent(window.ipaceFirebaseConfig.projectId);
        traceLink.target = '_blank';
        traceLink.rel = 'noopener noreferrer';
      }
    }
    ticket.messages.forEach(function (item) {
      var msg = append(card, 'div', '', 'support-message' + (item.author === 'Support' ? ' support-message--reply' : ''));
      append(msg, 'strong', item.author + ' · ' + new Date(item.at).toLocaleString('en-GB'));
      append(msg, 'p', item.text);
    });
    var form = append(card, 'form', '', 'stack stack--sm');
    var closed = ticket.status === 'Closed';
    var field;
    if (!closed) {
      var label = append(form, 'label', 'Reply');
      field = append(label, 'textarea', '');
      field.rows = 3;
      field.maxLength = 1000;
      field.required = true;
    }
    var buttons = append(form, 'div', '', 'cluster');
    if (!closed) append(buttons, 'button', 'Send reply', 'btn btn--primary').type = 'submit';
    if (inbox) {
      var toggle = append(buttons, 'button', closed ? 'Reopen' : 'Close report', 'btn btn--secondary');
      toggle.type = 'button';
      toggle.onclick = function () { change(closed ? 'reopen' : 'close'); };
    }
    var notice = append(form, 'p', '');
    notice.setAttribute('role', 'status');
    form.onsubmit = function (event) { event.preventDefault(); change('reply'); };
    async function change(action) {
      var body = { action: action, version: ticket.version };
      if (inbox) body.id = ticket.id;
      else body.key = key;
      if (action === 'reply') body.message = field.value;
      buttons.querySelectorAll('button').forEach(function (b) { b.disabled = true; });
      try {
        var next = render(await request(body, inbox));
        next.open = true;
        card.replaceWith(next);
        next.querySelector('summary').focus();
      } catch (err) {
        notice.textContent = err.message;
        buttons.querySelectorAll('button').forEach(function (b) { b.disabled = false; });
      }
    }
    return card;
  }

  async function load(older) {
    var current = ++run;
    status.textContent = 'Loading…';
    refresh.disabled = true;
    if (more) more.disabled = true;
    try {
      var data = await request(inbox ? { action: 'list', id: older ? cursor : '' } : { action: 'read', key: key }, inbox);
      if (current !== run) return;
      if (!older) list.replaceChildren();
      var tickets = inbox ? data.tickets : [data];
      tickets.forEach(function (ticket) { list.appendChild(render(ticket)); cursor = ticket.id; });
      status.textContent = list.children.length ? '' : 'No reports yet.';
      if (more) more.hidden = !data.more;
    } catch (err) { if (current === run) status.textContent = err.message; }
    finally { refresh.disabled = false; if (more) more.disabled = false; }
  }
  refresh.onclick = function () { load(false); };
  if (inbox) {
    more.onclick = function () { load(true); };
    document.addEventListener('admin:data', function () { load(false); });
    document.addEventListener('identity:logout', function () { run++; list.replaceChildren(); });
  } else {
    window.addEventListener('hashchange', function () { location.reload(); });
    if (/^[0-9a-f]{64}$/.test(key)) {
      refresh.hidden = false;
      load(false);
    }
  }
})();
