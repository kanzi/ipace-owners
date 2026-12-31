(function () {
  'use strict';

  var root = document.querySelector('[data-marketing-message]');
  if (!root) return;

  var report = document.querySelector('[data-mail-report]');
  var refresh = report.querySelector('button');
  var output = report.querySelector('[data-mail-output]');
  var notice = report.querySelector('[role=status]');
  var filter = report.querySelector('input');
  var problems = [];
  function line(parent, tag, text) {
    var element = document.createElement(tag);
    element.textContent = text;
    parent.appendChild(element);
    return element;
  }
  function renderProblems() {
    var list = report.querySelector('ul');
    list.replaceChildren();
    var query = filter.value.trim().toLowerCase();
    var matches = problems.filter(function (item) {
      return [item.Address, item.Category, item.Reason].join(' ').toLowerCase().includes(query);
    });
    matches.slice(0, 50).forEach(function (item) {
      var row = line(list, 'li', '');
      line(row, 'strong', item.Address);
      line(row, 'p', item.Reason + ' · ' + item.Category + ' · ' + new Date(item.At).toLocaleString('en-GB'));
    });
    report.querySelector('[data-mail-count]').textContent = matches.length > 50 ?
      'Showing the latest 50 of ' + matches.length + ' matching issues. Refine your search to narrow the list.' :
      matches.length + ' matching delivery issues';
  }
  filter.addEventListener('input', renderProblems);
  refresh.addEventListener('click', function () {
    refresh.disabled = true;
    notice.textContent = 'Checking delivery reports…';
    output.hidden = true;
    request('/api/admin/mail-report').then(function (data) {
      var runs = report.querySelector('[data-mail-runs]');
      runs.replaceChildren();
      Object.values(data.broadcasts).forEach(function (item) {
        var section = line(runs, 'article', '');
        line(section, 'h4', item.Name);
        if (!item.Messages) {
          line(section, 'p', 'No recent events received for this broadcast.');
          return;
        }
        line(section, 'p', item.Messages + ' messages tracked · ' + item.Delivered + ' delivered · ' +
          item.Opened + ' opened · ' + item.Clicked + ' clicked');
        line(section, 'p', item.Bounced + ' bounced · ' + item.Complaints + ' complaints · ' +
          item.Suppressed + ' suppressed · ' + item.Failed + ' failed · ' + item.Delayed + ' delayed');
      });
      if (!runs.children.length) line(runs, 'p', 'No broadcasts recorded.');
      problems = data.issues;
      renderProblems();
      notice.textContent = data.configured ? 'Events received in the last 30 days. A message can count in several categories.' :
        'Live delivery reporting is not configured. Only previously recorded events are shown.';
      output.hidden = false;
    }).catch(function () {
      notice.textContent = 'Could not load delivery reports. Please try again.';
    }).finally(function () { refresh.disabled = false; });
  });

  var form = root.querySelector('[data-marketing-message-form]');
  var sendForm = root.querySelector('[data-marketing-message-send]');
  var templateSelect = root.querySelector('[data-marketing-message-template]');
  var templateID = root.querySelector('[data-marketing-message-template-id]');
  var campaignID = root.querySelector('[data-marketing-message-campaign-id]');
  var name = root.querySelector('[data-marketing-message-name]');
  var subject = root.querySelector('[data-marketing-message-subject]');
  var markdown = root.querySelector('[data-marketing-message-markdown]');
  var confirm = root.querySelector('[data-marketing-message-confirm]');
  var status = root.querySelector('[data-marketing-message-status]');
  var preview = root.querySelector('[data-marketing-message-preview-panel]');
  var feedback = root.querySelector('[data-mail-feedback]');
  var missing = root.querySelector('[data-mail-missing]');
  function clearReview() {
    missing.replaceChildren();
    missing.hidden = true;
    feedback.replaceChildren();
  }
  var sendButton = root.querySelector('[data-marketing-message-send-button]');
  var testButton = root.querySelector('[data-mail-test]');
  var deliveries = root.querySelector('[data-marketing-message-deliveries]');
  var deliverySummary = root.querySelector('[data-marketing-message-delivery-summary]');
  var deliveryList = root.querySelector('[data-marketing-message-delivery-list]');
  var current;
  var templates;
  var loadingTemplate = false;
  var sending = false;

  function isSurveyReminder(id) {
    return id === 'survey-reminder-september-2026' || id === 'survey-closing-reminder-september-2026';
  }

  function isVerifiedMembersTemplate(id) {
    return id === 'post-meeting-next-steps' || id === 'jlr-response-october-2026' || id === 'what-next-october-2026';
  }

  function isEarlyAccessTemplate(id) { return id === 'impact-early-access-boxing-day'; }

  function isLockedPreparedCampaign(id) {
    return isSurveyReminder(id) || isVerifiedMembersTemplate(id) || isEarlyAccessTemplate(id);
  }

  function newCampaignID() {
    if (window.crypto && window.crypto.randomUUID) return 'marketing_' + window.crypto.randomUUID().replace(/-/g, '');
    return 'marketing_' + Date.now() + '_' + Math.random().toString(36).slice(2);
  }

  campaignID.value = newCampaignID();

  function authHeaders(base) {
    return window.ipaceAuthHeaders ? window.ipaceAuthHeaders(base) : base;
  }

  function request(path, body) {
    var user = window.firebase && window.firebase.auth().currentUser;
    if (!user) return Promise.reject(new Error('Sign in as an administrator first.'));
    return user.getIdToken().then(function (token) {
      return fetch(path, {
        method: 'POST',
        headers: authHeaders({'Authorization': 'Bearer ' + token, 'Content-Type': 'application/json'}),
        body: JSON.stringify(body || {})
      });
    }).then(function (response) {
      return response.json().then(function (data) {
        if (!response.ok) {
          var error = new Error(data.error || 'Request failed.');
          error.status = response.status;
          error.data = data;
          error.traceId = data.traceId || response.headers.get('X-Trace-Id');
          throw error;
        }
        return data;
      });
    });
  }

  var newYearHero = false;

  function payload() {
    return {
      campaignId: campaignID.value,
      templateId: templateID.value,
      name: name.value,
      subject: subject.value,
      markdown: markdown.value,
      newYearHero: newYearHero,
      expectedEligible: current ? current.eligible : 0,
      previewDigest: current && current.previewDigest || '',
      partialDigest: current && current.partialDigest || '',
      importId: current && current.importId || '',
      confirmation: confirm.value
    };
  }

  function loadDeliveries() {
    if (!campaignID.value) return;
    request('/api/admin/marketing-message-deliveries', {
      campaignId: campaignID.value,
      templateId: templateID.value,
      name: name.value,
      subject: subject.value,
      markdown: markdown.value
    }).then(function (data) {
      var items = data.deliveries || [];
      var sent = items.filter(function (item) { return item.status === 'sent'; }).length;
      var held = items.length - sent;
      deliveries.hidden = false;
      deliverySummary.textContent = 'Campaign history: ' + sent + ' recipient(s) sent. Sent recipients appear first, followed by ' + held + ' held for review. Dates are the original delivery times, not the time you opened this page.';
      while (deliveryList.firstChild) deliveryList.removeChild(deliveryList.firstChild);
      items.forEach(function (item) {
        var entry = document.createElement('li');
        entry.textContent = (item.maskedRecipient || 'Unknown recipient') + ' — ' + deliveryStatusLabel(item) + (item.resendId ? ' (' + item.resendId + ')' : '');
        deliveryList.appendChild(entry);
      });
    }).catch(function (error) {
      status.textContent = error.message;
    });
  }

  function deliveryStatusLabel(item) {
    if (item.status === 'sent') return 'sent on ' + deliveryTimestamp(item.sentAt);
    if (item.status === 'failed') return 'delivery problem — held for review';
    if (item.status === 'attempting') return 'delivery status uncertain — held for review';
    return 'held for review';
  }

  function deliveryTimestamp(value) {
    var timestamp = new Date(value);
    if (isNaN(timestamp.getTime())) return 'an earlier date';
    return timestamp.toLocaleString('en-GB', {dateStyle: 'medium', timeStyle: 'short'});
  }

  function invalidate() {
    clearReview();
    current = null;
    campaignID.value = newCampaignID();
    confirm.value = '';
    preview.hidden = true;
    sendForm.hidden = true;
    deliveries.hidden = true;
  }

  document.addEventListener('identity:logout', invalidate);

  function editedMessage() {
    if (!loadingTemplate && templateID.value) {
      templateID.value = '';
      templateSelect.value = '';
    }
    invalidate();
  }

  function loadTemplates() {
    if (templates) return Promise.resolve(templates);
    return request('/api/admin/marketing-message-templates').then(function (data) {
      templates = data.templates || [];
      return templates;
    });
  }

  function applyTemplate(id) {
    newYearHero = false;
    if (!id) {
      [name, subject, markdown].forEach(function (field) { field.readOnly = false; });
      templateID.value = '';
      invalidate();
      return;
    }
    status.textContent = 'Loading prepared campaign…';
    loadTemplates().then(function (items) {
      var selected = items.filter(function (item) { return item.id === id; })[0];
      if (!selected) throw new Error('That prepared campaign is unavailable.');
      loadingTemplate = true;
      templateID.value = selected.id;
      newYearHero = selected.id === 'year-in-review-2026';
      [name, subject, markdown].forEach(function (field) { field.readOnly = isLockedPreparedCampaign(selected.id); });
      name.value = selected.name;
      subject.value = selected.subject;
      markdown.value = selected.markdown;
      loadingTemplate = false;
      invalidate();
      status.textContent = selected.description + ' Review the copy, then preview the consented audience.';
    }).catch(function (error) {
      loadingTemplate = false;
      templateSelect.value = '';
      templateID.value = '';
      [name, subject, markdown].forEach(function (field) { field.readOnly = false; field.value = ''; });
      invalidate();
      status.textContent = error.message;
    });
  }

  [name, subject, markdown].forEach(function (field) {
    field.addEventListener('input', editedMessage);
  });
  templateSelect.addEventListener('change', function () { applyTemplate(templateSelect.value); });

  form.addEventListener('submit', function (event) {
    event.preventDefault();
    status.textContent = 'Calculating the current consented audience…';
    request('/api/admin/marketing-message-preview', payload()).then(function (data) {
      clearReview();
      current = data;
      campaignID.value = data.campaignId || campaignID.value;
      preview.hidden = false;
      sendForm.hidden = !!data.previewOnly;
      confirm.value = '';
      root.querySelector('[data-marketing-message-audience]').textContent = data.previewOnly ? 'Layout preview only — audience unavailable; sending disabled.' : data.eligible + (isSurveyReminder(templateID.value) ? ' members have not yet answered and are eligible for this reminder.' : isEarlyAccessTemplate(templateID.value) ? ' opted-in, access-enabled, verified and communication-consented testers are eligible.' : isVerifiedMembersTemplate(templateID.value) ? ' verified members who have signed in at least once are currently eligible for this update.' : ' registered members are currently eligible for group communications.');
      root.querySelector('[data-marketing-message-subject-preview]').textContent = data.subject;
      // Review this deployment's assets before they exist on the production host.
      // Delivered email HTML continues to use the server's absolute HTTPS URLs.
      // Start a fresh sandbox when switching campaigns so a previously hidden frame
      // cannot retain the old document's rendering state.
      var previousFrame = root.querySelector('[data-marketing-message-html]');
      var frame = previousFrame.cloneNode(false);
      // A sandboxed frame can miss the parent page's reduced-motion preference.
      var previewHTML = data.html;
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        previewHTML = previewHTML.replace('<source media="(prefers-reduced-motion: no-preference)"', '<source media="not all"');
      }
      frame.srcdoc = previewHTML.replace(/https:\/\/ipace-owners\.org\/images\//g, window.location.origin + '/images/');
      previousFrame.replaceWith(frame);
      root.querySelector('[data-marketing-message-text]').textContent = data.text;
      var testOnly = data.testOnly || !data.eligible;
      var hint = root.querySelector('[data-marketing-message-confirm-hint]');
      var action = root.querySelector('[data-mail-action]');
      var description = root.querySelector('[data-mail-description]');
      confirm.closest('.form-group').hidden = sendButton.hidden = !!testOnly;
      testButton.hidden = !data.previewDigest;
      hint.textContent = '';
      description.textContent = 'Each recipient gets a personal unsubscribe link.';
      if (testOnly) {
        action.textContent = 'Test this email';
        description.textContent = data.notice || 'No eligible recipients.';
        sendForm.hidden = !data.previewDigest || !!data.previewOnly;
      } else if (data.previewDigest) {
        action.textContent = 'Prepare the recipient list';
        sendButton.textContent = 'Prepare list';
        hint.textContent = 'Type “' + data.confirmation + '” to sync email addresses. No email will be sent.';
      } else {
        action.textContent = 'Continue this existing campaign';
        sendButton.textContent = 'Send next batch';
        hint.textContent = 'Type “' + data.confirmation + '” to send up to 100 emails.';
      }
      status.textContent = testOnly && !sendForm.hidden ? '' : data.notice;
    }).catch(function (error) {
      status.textContent = error.message;
    });
  });

  testButton.addEventListener('click', function () {
    if (!current || !current.previewDigest || sending) return;
    sending = true;
    testButton.disabled = true;
    sendButton.disabled = true;
    feedback.replaceChildren();
    var body = payload();
    body.confirmation = 'TEST';
    request('/api/admin/marketing-message-send', body).then(function () {
      status.textContent = feedback.textContent = 'Test sent to your account only. The test unsubscribe link opens the privacy page.';
    }).catch(function (error) {
      status.textContent = error.message;
      window.ipaceErrorPanel(feedback, error.message, error.traceId);
    }).finally(function () {
      sending = false;
      testButton.disabled = false;
      sendButton.disabled = false;
    });
  });

  sendForm.addEventListener('submit', function (event) {
    event.preventDefault();
    if (!current || current.previewOnly || current.testOnly || !current.eligible || sending) return;
    if (current.previewDigest && confirm.value !== current.confirmation) {
      feedback.textContent = 'Type the confirmation exactly as shown.';
      return;
    }
    sending = true;
    sendButton.disabled = true;
    feedback.textContent = current.previewDigest ? 'Checking the list with Resend…' : 'Sending the next batch of up to 100 consented members…';
    var submitted = current;
    request('/api/admin/marketing-message-send', payload()).then(function (data) {
      if (current !== submitted) return;
      feedback.replaceChildren();
      if (data.partialDigest) {
        current.partialDigest = data.partialDigest;
        current.confirmation = data.confirmation;
        confirm.value = '';
        var summary = 'Only ' + data.mailCount + ' members can be mailed. ' + data.missing.length + ' failed to import. No email has been sent.';
        root.querySelector('[data-mail-action]').textContent = 'Review the smaller recipient list';
        root.querySelector('[data-mail-description]').textContent = summary + ' These eligible addresses are missing from Resend.';
        missing.replaceChildren();
        data.missing.forEach(function (address) { line(missing, 'li', address); });
        missing.hidden = false;
        root.querySelector('[data-marketing-message-confirm-hint]').textContent = 'Type “' + data.confirmation + '” to send only to the verified list.';
        sendButton.textContent = 'Send to ' + data.mailCount + ' members';
        status.textContent = summary;
        root.querySelector('[data-marketing-message-audience]').textContent = summary;
        confirm.focus({ preventScroll: true });
        sendForm.scrollIntoView({ block: 'center' });
        return;
      }
      if (data.prepared) {
        current.importId = data.importId;
        current.confirmation = data.confirmation;
        confirm.value = '';
        root.querySelector('[data-mail-action]').textContent = 'Send to the whole list';
        root.querySelector('[data-marketing-message-confirm-hint]').textContent = 'Type “' + data.confirmation + '” to send to all eligible members once the import finishes.';
        sendButton.textContent = 'Send broadcast';
        confirm.focus();
        status.textContent = feedback.textContent = 'Resend is importing addresses. No email has been sent.';
        return;
      }
      if (data.broadcastId) {
        clearReview();
        sendForm.hidden = true;
        root.querySelector('[data-marketing-message-audience]').textContent = 'Submitted to Resend. Check delivery statistics in Broadcasts.';
        status.textContent = 'Broadcast ID ' + data.broadcastId;
        return;
      }
      current.eligible = data.eligible;
      campaignID.value = data.campaignId;
      confirm.value = '';
      status.textContent = 'Batch complete: ' + data.batchSent + ' new email(s) sent' + (data.batchFailed ? ', and ' + data.batchFailed + ' held for review' : '') + '. ' + data.remaining + ' recipient(s) remain.';
      root.querySelector('[data-marketing-message-audience]').textContent = 'Campaign progress: ' + data.sent + ' already sent, ' + data.failed + ' held for review, and ' + data.remaining + ' remaining out of ' + data.eligible + ' consented members.';
      loadDeliveries();
      if (data.remaining === 0) {
        sendForm.hidden = true;
      }
    }).catch(function (error) {
      if (error.status === 409 && error.data && typeof error.data.eligible === 'number') {
        current.eligible = error.data.eligible;
        confirm.value = '';
        root.querySelector('[data-marketing-message-audience]').textContent = error.data.eligible + (isSurveyReminder(templateID.value) ? ' members have not yet answered and are eligible for this reminder.' : isEarlyAccessTemplate(templateID.value) ? ' opted-in, access-enabled, verified and communication-consented testers are eligible.' : isVerifiedMembersTemplate(templateID.value) ? ' verified members who have signed in at least once are currently eligible for this update.' : ' registered members are currently eligible for group communications.');
        root.querySelector('[data-marketing-message-confirm-hint]').textContent = 'The audience changed. Type “' + error.data.confirmation + '” to confirm the updated count.';
      }
      if (error.message.indexOf('earlier provider failure without a recipient ledger entry') !== -1) {
        loadDeliveries();
      }
      status.textContent = error.message;
      window.ipaceErrorPanel(feedback, error.message, error.traceId);
    }).finally(function () {
      sending = false;
      sendButton.disabled = false;
    });
  });
}());
