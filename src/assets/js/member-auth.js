/**
 * member-auth.js — Server-side authentication verification.
 *
 * Replaces client-side auth gating with server-verified data loading.
 *
 * Usage in templates:
 *
 *   <!-- Member-gated page -->
 *   <div data-auth-container>
 *     <div class="auth-gate" data-auth-login-gate>
 *       <!-- Login/signup prompt — shown by default when not authenticated -->
 *     </div>
 *     <div class="auth-content" data-auth-content hidden>
 *       <!-- Content only revealed after server confirms auth -->
 *       <div data-member-data hidden></div>
 *     </div>
 *   </div>
 *
 *   <!-- Admin-gated page -->
 *   <div data-admin-container>
 *     <div class="auth-gate" data-auth-login-gate>
 *       <!-- Login prompt -->
 *     </div>
 *     <div class="auth-content" data-admin-content hidden>
 *       <div data-admin-data hidden></div>
 *     </div>
 *   </div>
 *
 * This script:
 * 1. Finds [data-auth-container] or [data-admin-container].
 * 2. Fetches the appropriate Firebase/GCP API (member-data, the minimal
 *    admin-authorize gate, or admin-data only for the review queue).
 * 3. On 200: hides the gate, shows content, and populates data.
 * 4. On 401/403: keeps the gate visible (login required).
 */

(function () {
  'use strict';

  // ── Member auth ──────────────────────────────────────────────────────────────
  var authRunId = 0;
  var adminRunId = 0;
  var memberVerification = null;
  var memberVerificationQueued = false;
  var adminVerification = null;
  var adminVerificationQueued = false;

  function authTraceHeaders() {
    return window.ipaceAuthTraceHeaders ? window.ipaceAuthTraceHeaders() : {};
  }

  function reportAuthDiagnostic(stage, outcome) {
    if (window.ipaceReportAuthDiagnostic) window.ipaceReportAuthDiagnostic(stage, outcome);
  }

  function signInSupportMessage(message) {
    if (window.ipaceErrorPanel || !window.ipaceAuthTraceCode) return message;
    return message + ' If you contact us, please quote sign-in code ' + window.ipaceAuthTraceCode + ' and the approximate time.';
  }

  function setPendingState(container, title, body, retry) {
    var pending = container.querySelector('[data-auth-pending]');
    if (!pending) return;
    var titleEl = pending.querySelector('[data-auth-pending-title]');
    var bodyEl = pending.querySelector('[data-auth-pending-body]');
    var retryButton = pending.querySelector('[data-auth-retry]');
    if (titleEl) titleEl.textContent = title;
    if (bodyEl && retry && window.ipaceErrorPanel) window.ipaceErrorPanel(bodyEl, body, container.dataset.errorTrace);
    else if (bodyEl) bodyEl.textContent = body;
    if (!retry) delete container.dataset.errorTrace;
    if (retryButton) retryButton.hidden = !retry;
    pending.hidden = false;
  }

  function showMemberGate(container) {
    var gate = container.querySelector('[data-auth-login-gate]');
    var content = container.querySelector('[data-auth-content]');
    var pending = container.querySelector('[data-auth-pending]');
    if (pending) pending.hidden = true;
    if (gate) gate.hidden = false;
    if (content) content.hidden = true;
  }

  function hideMemberGate(container) {
    var gate = container.querySelector('[data-auth-login-gate]');
    var content = container.querySelector('[data-auth-content]');
    var pending = container.querySelector('[data-auth-pending]');
    if (pending) pending.hidden = true;
    if (gate) gate.hidden = true;
    if (content) content.hidden = false;
  }

  function showMemberError(container, message) {
    var gate = container.querySelector('[data-auth-login-gate]');
    var content = container.querySelector('[data-auth-content]');
    if (gate) gate.hidden = true;
    if (content) content.hidden = true;
    setPendingState(container, 'We could not confirm your sign-in', signInSupportMessage(message || 'Check your connection and try again.'), true);
  }

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatDate(value) {
    if (!value) return '';
    var date = new Date(value);
    if (Number.isNaN(date.getTime())) return '';
    return date.toLocaleDateString('en-GB');
  }

  function formatRelationship(value) {
    var labels = {
      'current-owner-one': 'Current owner of one I-PACE',
      'current-owner-multiple': 'Current owner of more than one I-PACE',
      'former-owner': 'Former owner',
      'prospective-buyer': 'Prospective buyer',
      'helping-owner': 'Helping an owner',
      'trade-specialist': 'Trade / specialist',
      other: 'Other',
      'current-owner': 'Current owner',
      prospective: 'Prospective buyer',
      trade: 'Trade / specialist',
    };
    return labels[value] || String(value || '').replace(/-/g, ' ');
  }

  function getIdentityToken(forceRefresh) {
    if (window.ipaceGetIdentityToken) return window.ipaceGetIdentityToken(!!forceRefresh);
    return Promise.resolve('');
  }

  function fetchWithIdentity(url, options, forceRefresh) {
    return getIdentityToken(forceRefresh).then(function (token) {
      options = options || {};
      options.headers = options.headers || {};
      Object.assign(options.headers, authTraceHeaders());
      if (token) {
        options.headers.Authorization = 'Bearer ' + token;
      }
      return fetch(url, options);
    });
  }

  function todayString() {
    var date = new Date();
    return date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2, '0') + '-' + String(date.getDate()).padStart(2, '0');
  }

  function validateNotFutureDates(form) {
    var valid = true;
    form.querySelectorAll('input[type="date"][data-not-future]').forEach(function (input) {
      var error = input.parentNode.querySelector('[role="alert"]');
      var future = !!input.value && input.value > todayString();
      input.setAttribute('aria-invalid', future ? 'true' : 'false');
      if (error) error.hidden = !future;
      if (future && valid) {
        input.focus();
        valid = false;
      }
    });
    return valid;
  }

  function populateVehicleRecords(container, records, readings) {
    var vehicleList = container.querySelector('[data-vehicle-list]');
    if (!vehicleList) return;

    if (!records || records.length === 0) {
      vehicleList.innerHTML =
        '<p class="empty-state" style="color:var(--color-text-muted);">No vehicle data submitted yet. ' +
        '<a href="/member/submit-vehicle-data/">Add your first vehicle</a>.</p>';
      return;
    }

    var html = '<div class="account-vehicle-grid">';
    records.forEach(function (rec) {
      var veh = rec.vehicle || {};
      var bat = rec.battery || {};
      var vehicleReadings = (readings || []).filter(function (reading) {
        return reading.vehicleId === rec.id;
      });
      var latestReading = vehicleReadings.length ? vehicleReadings[vehicleReadings.length - 1].battery || {} : null;
      var latestSOH = latestReading && latestReading.stateOfHealth != null ? latestReading.stateOfHealth : bat.stateOfHealth;
      var latestDate = latestReading && latestReading.measuredAt ? latestReading.measuredAt : bat.measuredAt;

      html += '<article class="account-vehicle-card">';
      html += '<div class="account-vehicle-card__main"><h3>';
      if (veh.registration) html += escapeHtml(veh.registration);
      else html += 'Vehicle ' + escapeHtml(rec.id.slice(-6));
      html += '</h3>';

      var details = [];
      if (veh.country) details.push('Country: ' + escapeHtml(veh.country));
      if (veh.modelYear) details.push('Model year: ' + escapeHtml(veh.modelYear));
      if (veh.mileage != null) details.push('Mileage: ' + Number(veh.mileage).toLocaleString());
      if (veh.ownedSince) details.push('Owned since: ' + escapeHtml(veh.ownedSince));

      if (details.length > 0) {
        html += '<p class="account-vehicle-card__meta">' + details.join(' &middot; ') + '</p>';
      } else {
        html += '<p class="account-vehicle-card__meta">Vehicle details are ready to expand.</p>';
      }

      html += '<div class="account-vehicle-card__footer">';
      html += '<span>Submitted ' + escapeHtml(formatDate(rec.createdAt)) + '</span>';
      if (rec.updatedAt !== rec.createdAt) {
        html += '<span>Updated ' + escapeHtml(formatDate(rec.updatedAt)) + '</span>';
      }
      html += '</div>';
      html += '</div>';

      html += '<div class="account-vehicle-card__stats">';
      if (latestSOH != null) {
        html += '<p class="account-vehicle-card__stat"><strong>' + escapeHtml(latestSOH) + '%</strong><span>Latest SoH</span></p>';
        if (latestDate) html += '<p class="account-vehicle-card__hint">Measured ' + escapeHtml(formatDate(latestDate)) + '</p>';
      } else {
        html += '<p class="account-vehicle-card__stat"><strong>—</strong><span>No SoH yet</span></p>';
      }
      html += '<p class="account-vehicle-card__hint">' + vehicleReadings.length + ' SoH ' + (vehicleReadings.length === 1 ? 'reading' : 'readings') + '</p>';
      html += '<a class="btn btn--secondary btn--sm" href="/member/dashboard/">Manage history</a>';
      html += '</div>';
      html += '<div class="cluster account-vehicle-card__actions"><button class="btn btn--secondary btn--sm" type="button" data-toggle-edit-vehicle="' + escapeHtml(rec.id) + '">Edit vehicle</button><button class="btn btn--secondary btn--sm" type="button" data-toggle-delete data-delete-id="' + escapeHtml(rec.id) + '" data-delete-label="' + escapeHtml(veh.registration || 'this vehicle') + '">Delete vehicle</button></div>';
      html += '</article>';
    });
    html += '</div>';
    html += '<section class="member-form-panel account-vehicle-editor" data-vehicle-edit-panel hidden aria-labelledby="vehicle-editor-title"><h3 id="vehicle-editor-title">Edit vehicle</h3><p class="form-hint">Update the vehicle details we use in your private record and, where you allow it, anonymised totals.</p><form data-vehicle-edit-form><input type="hidden" name="id"><div class="member-form-grid"><div class="form-group"><label for="vehicle-edit-registration">Registration / plate</label><input id="vehicle-edit-registration" name="registration" autocomplete="off"></div><div class="form-group"><label for="vehicle-edit-country">Country</label><select id="vehicle-edit-country" name="country"><option value="">Select country</option><option value="GB">United Kingdom</option><option value="IE">Ireland</option><option value="DE">Germany</option><option value="FR">France</option><option value="NL">Netherlands</option><option value="NO">Norway</option><option value="SE">Sweden</option><option value="DK">Denmark</option><option value="AT">Austria</option><option value="CH">Switzerland</option><option value="BE">Belgium</option><option value="ES">Spain</option><option value="IT">Italy</option><option value="GR">Greece</option><option value="PT">Portugal</option><option value="US">United States</option><option value="CA">Canada</option><option value="AU">Australia</option><option value="NZ">New Zealand</option><option value="other">Other</option></select></div><div class="form-group"><label for="vehicle-edit-model-year">Model year</label><select id="vehicle-edit-model-year" name="modelYear"><option value="">Select year</option><option>2018</option><option>2019</option><option>2020</option><option>2021</option><option>2022</option><option>2023</option><option>2024</option></select></div><div class="form-group"><label for="vehicle-edit-mileage">Current mileage</label><input id="vehicle-edit-mileage" name="mileage" type="number" min="0" max="500000"></div><div class="form-group"><label for="vehicle-edit-owned-since">Owned since</label><input id="vehicle-edit-owned-since" name="ownedSince" type="date" data-not-future></div><div class="form-group"><label for="vehicle-edit-first-registration">First registration date</label><input id="vehicle-edit-first-registration" name="firstReg" type="date" data-not-future></div></div><div class="cluster"><button class="btn btn--primary" type="submit">Save vehicle changes</button><button class="btn btn--secondary" type="button" data-close-edit-vehicle>Cancel</button></div><p class="form-hint" data-form-status role="status" aria-live="polite"></p></form></section>';
    html += '<section class="member-form-panel account-vehicle-editor" data-delete-panel hidden aria-labelledby="vehicle-delete-title"><h3 id="vehicle-delete-title">Delete vehicle</h3><form data-delete-form data-delete-url="/api/delete-vehicle"><p data-delete-copy></p><input type="hidden" name="id"><div class="cluster"><div class="form-group"><label for="vehicle-delete-confirmation">Confirmation</label><input id="vehicle-delete-confirmation" name="confirmation" autocomplete="off"></div><button class="btn btn--secondary" type="submit">Confirm deletion</button><button class="btn btn--secondary" type="button" data-close-delete>Cancel</button></div><p class="form-hint" data-form-status role="status" aria-live="polite"></p></form></section>';
    vehicleList.innerHTML = html;
   }

  function populateJoinInfo(container, records) {
    var joinEl = container.querySelector('[data-join-info]');
    if (!joinEl || !records || records.length === 0) return;

    var rec = records[0];
    var contact = rec.contact || {};
    var membership = rec.membership || {};

    var html = '<div class="join-info" style="font-size:var(--text-sm);">';
    if (contact.name) html += '<p><strong>Name:</strong> ' + escapeHtml(contact.name) + '</p>';
    if (contact.country) html += '<p><strong>Country:</strong> ' + escapeHtml(contact.country) + '</p>';
    if (membership.relationship) html += '<p><strong>Relationship:</strong> ' + escapeHtml(formatRelationship(membership.relationship)) + '</p>';
    if (rec.createdAt) html += '<p><strong>Joined:</strong> ' + escapeHtml(formatDate(rec.createdAt)) + '</p>';
    html += '</div>';
    joinEl.innerHTML = html;
   }

  function preferenceRow(label, enabled, enabledLabel, disabledLabel) {
    var statusClass = enabled ? 'preference-list__status preference-list__status--on' : 'preference-list__status';
    var statusText = enabled ? enabledLabel : disabledLabel;
    return '<div class="preference-list__row">' +
      '<dt>' + escapeHtml(label) + '</dt>' +
      '<dd><span class="' + statusClass + '">' + escapeHtml(statusText) + '</span></dd>' +
      '</div>';
  }

  var memberCountries = [
    ['GB', 'United Kingdom'], ['IE', 'Ireland'], ['DE', 'Germany'], ['FR', 'France'],
    ['NL', 'Netherlands'], ['NO', 'Norway'], ['SE', 'Sweden'], ['DK', 'Denmark'],
    ['AT', 'Austria'], ['CH', 'Switzerland'], ['BE', 'Belgium'], ['ES', 'Spain'],
    ['IT', 'Italy'], ['GR', 'Greece'], ['PT', 'Portugal'], ['US', 'United States'],
    ['CA', 'Canada'], ['AU', 'Australia'], ['NZ', 'New Zealand'], ['other', 'Other']
  ];

  function memberCountryName(code) {
    for (var index = 0; index < memberCountries.length; index += 1) {
      if (memberCountries[index][0] === code) return memberCountries[index][1];
    }
    return code || 'Not set';
  }

  function memberCountryOptions(selectedCountry) {
    return '<option value="">Select a country</option>' + memberCountries.map(function (country) {
      return '<option value="' + escapeHtml(country[0]) + '"' + (country[0] === selectedCountry ? ' selected' : '') + '>' + escapeHtml(country[1]) + '</option>';
    }).join('');
  }

  function populatePreferences(container, records) {
    var preferencesEl = container.querySelector('[data-preferences-container]');
    if (!preferencesEl) return;

    if (!records || records.length === 0) {
      preferencesEl.innerHTML =
        '<p class="form-hint">No membership preferences have been recorded yet. Join the group to set contact and data-use preferences.</p>';
      return;
    }

    var rec = records[0];
    var consents = rec.consents || {};
    var membership = rec.membership || {};
    var skills = membership.skills || [];

    var html = '<dl class="preference-list">';
    html += '<div class="preference-list__row"><dt>Country / region</dt><dd data-member-country>' + escapeHtml(memberCountryName((rec.contact || {}).country)) + '</dd></div>';
    html += '<div class="preference-list__row"><dt>Display name</dt><dd data-member-display-name>' + escapeHtml(membership.displayName || window.ipaceMemberDefaultDisplayName || 'Not set') + '</dd></div>';
    html += preferenceRow('Group contact', consents.contact, 'Enabled', 'Not enabled');
    html += preferenceRow('Anonymised aggregate analysis', consents.anonymisedAnalysis, 'Allowed', 'Not allowed');
    html += preferenceRow('Participation acknowledgement', consents.notLegalClaim, 'Confirmed', 'Not recorded');
    if (membership.relationship) {
      html += '<div class="preference-list__row"><dt>Relationship</dt><dd>' + escapeHtml(formatRelationship(membership.relationship)) + '</dd></div>';
    }
    if (skills.length > 0) {
      html += '<div class="preference-list__row"><dt>Volunteering interests</dt><dd>' + skills.map(escapeHtml).join(', ') + '</dd></div>';
    }
    html += preferenceRow('Willing to help', membership.willingToHelp, 'Yes', 'Not currently');
    html += preferenceRow('Press story available', membership.pressStory, 'Yes, subject to discussion', 'Not currently');
    html += preferenceRow('Feature testing', membership.betaTester, 'Early-access tester', 'Not enrolled');
    if (membership.expertise) {
      html += '<div class="preference-list__row"><dt>Expertise</dt><dd>' + escapeHtml(membership.expertise) + '</dd></div>';
    }
    if (rec.createdAt) {
      html += '<div class="preference-list__row"><dt>Recorded</dt><dd>' + escapeHtml(formatDate(rec.createdAt)) + '</dd></div>';
    }
    html += '</dl>';
    html += '<div class="cluster" style="margin-top:var(--space-4)"><button class="btn btn--secondary btn--sm" type="button" data-toggle-preferences>Edit preferences</button></div>';
    html += '<form class="member-form-panel" data-preferences-form hidden><fieldset><legend>Update preferences</legend><label for="member-country">Country / region <span aria-hidden="true">*</span></label><select id="member-country" name="country" required autocomplete="country">' + memberCountryOptions((rec.contact || {}).country) + '</select><label for="member-display-name">Display name</label><input id="member-display-name" name="displayName" type="text" maxlength="80" value="' + escapeHtml(membership.displayName || window.ipaceMemberDefaultDisplayName || '') + '" placeholder="For example: Alex"><p class="form-hint">Shown with member experiences. It does not need to be unique. If left blank, we use the first name from your saved legal name.</p><label class="check-label"><input name="contact" type="checkbox"' + (consents.contact ? ' checked' : '') + '> Receive group contact</label><label class="check-label"><input name="anonymisedAnalysis" type="checkbox"' + (consents.anonymisedAnalysis ? ' checked' : '') + '> Allow my anonymised vehicle and evidence data in aggregate statistics</label><label class="check-label"><input name="willingToHelp" type="checkbox"' + (membership.willingToHelp ? ' checked' : '') + '> I would like to help the group</label><label class="check-label"><input name="pressStory" type="checkbox"' + (membership.pressStory ? ' checked' : '') + '> I have a story I would be happy to discuss with the press</label><label class="check-label"><input name="betaTester" type="checkbox"' + (membership.betaTester ? ' checked' : '') + '> I want to try new member features before wider release</label><p class="form-hint">We may invite you to test a feature, but this does not guarantee early access.</p><label for="member-expertise">Relevant expertise or experience</label><textarea id="member-expertise" name="expertise" maxlength="500" rows="3" placeholder="For example: solicitor, EV mechanic, battery engineer, journalist, or community organiser">' + escapeHtml(membership.expertise || '') + '</textarea><p class="form-hint">This records interest only. We would discuss your story with you before sharing anything.</p></fieldset><div class="cluster"><button class="btn btn--primary btn--sm" type="submit">Save changes</button><button class="btn btn--secondary btn--sm" type="button" data-close-preferences>Cancel</button></div><p class="form-hint" data-form-status role="status" aria-live="polite"></p></form>';
    preferencesEl.innerHTML = html;
   }

  function requestJSON(url, payload) {
    return fetchWithIdentity(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }).then(function (response) {
      return response.json().catch(function () { return {}; }).then(function (data) {
        if (!response.ok || !data.ok) throw new Error(data.error || 'Could not save your changes');
        return data;
      });
    });
  }

  function waitForIdentity() {
    if (window.ipaceIdentityReadyPromise) return window.ipaceIdentityReadyPromise;
    return Promise.resolve(window.ipaceIdentityUser);
  }

  function memberDataRequest(forceRefresh) {
    return getIdentityToken(forceRefresh).then(function (token) {
      if (!token) return { noToken: true };
      var headers = authTraceHeaders();
      headers.Authorization = 'Bearer ' + token;
      return fetch('/api/member-data', { headers: headers });
    });
  }

  function renderMemberData(container, data) {
    hideMemberGate(container);
    var vehicleContainer = container.querySelector('[data-vehicle-container]');
    if (vehicleContainer && data.vehicleRecords) populateVehicleRecords(vehicleContainer, data.vehicleRecords, data.batteryReadings || []);
    var joinContainer = container.querySelector('[data-join-container]');
    if (joinContainer && data.joinRecords) populateJoinInfo(joinContainer, data.joinRecords);
    populatePreferences(container, data.joinRecords || []);
    container.dataset.memberData = JSON.stringify(data);
    document.dispatchEvent(new CustomEvent('member:data', { detail: { container: container, data: data } }));
  }

  function verifyMemberContainer(container, identity) {
    if (!identity || !identity.uid) {
      showMemberGate(container);
      return Promise.resolve();
    }
    var expectedUID = identity.uid;
    var tokenRetried = false;
    setPendingState(container, 'Checking sign-in...', 'One moment while we confirm your member session.', false);
    return memberDataRequest(false).then(function (res) {
      if (res.noToken) throw new Error('TOKEN_UNAVAILABLE');
      if (res.status === 401 && window.ipaceIdentityUser && window.ipaceIdentityUser.uid === expectedUID) {
        tokenRetried = true;
        reportAuthDiagnostic('member-verification', 'token-refresh-retry');
        return memberDataRequest(true);
      }
      return res;
    }).then(function (res) {
      if (res.noToken) throw new Error('TOKEN_UNAVAILABLE');
      if (!window.ipaceIdentityUser || window.ipaceIdentityUser.uid !== expectedUID) return;
      if (res.headers) container.dataset.errorTrace = res.headers.get('X-Trace-Id') || '';
      if (res.status === 401 || res.status === 403) {
        reportAuthDiagnostic('member-verification', res.status === 401 && tokenRetried ? 'unauthorized-after-refresh' : 'access-rejected');
        showMemberError(container, 'Your browser still has a sign-in session, but we could not verify it with the member service. Please try again.');
        return;
      }
      if (!res.ok) throw new Error('SERVER_' + res.status);
      return res.json().then(function (data) { renderMemberData(container, data); });
    }).catch(function (err) {
      if (!window.ipaceIdentityUser || window.ipaceIdentityUser.uid !== expectedUID) return;
      console.warn('[member-auth] Failed to verify auth:', err);
      reportAuthDiagnostic('member-verification', err && err.message === 'TOKEN_UNAVAILABLE' ? 'token-unavailable' : 'failed');
      showMemberError(container, err && err.message === 'TOKEN_UNAVAILABLE' ? 'Your sign-in is still being restored. Please try again.' : 'We could not reach the member service. Check your connection and try again.');
    });
  }

  function verifyMemberAuth() {
    if (memberVerification) {
      memberVerificationQueued = true;
      return memberVerification;
    }
    var runId = ++authRunId;
    memberVerification = waitForIdentity().then(function () {
      var identity = window.ipaceIdentityUser;
      if (runId !== authRunId) return;
      return Promise.all(Array.prototype.map.call(document.querySelectorAll('[data-auth-container]'), function (container) { return verifyMemberContainer(container, identity); }));
    }).finally(function () {
      memberVerification = null;
      if (memberVerificationQueued) {
        memberVerificationQueued = false;
        verifyMemberAuth();
      }
    });
    return memberVerification;
  }

  window.ipaceRefreshMemberData = verifyMemberAuth;

   // ── Admin auth ───────────────────────────────────────────────────────────────

  function showAdminGate(container) {
    var gate = container.querySelector('[data-auth-login-gate]');
    var adminOnlyGate = container.querySelector('[data-admin-only-gate]');
    var content = container.querySelector('[data-admin-content]');
    var pending = container.querySelector('[data-auth-pending]');

    if (pending) pending.hidden = true;
    if (gate) gate.hidden = false;
    if (adminOnlyGate) adminOnlyGate.hidden = true;
    if (content) content.hidden = true;
   }

  function hideAdminGate(container) {
    var gate = container.querySelector('[data-auth-login-gate]');
    var adminOnlyGate = container.querySelector('[data-admin-only-gate]');
    var content = container.querySelector('[data-admin-content]');
    var pending = container.querySelector('[data-auth-pending]');

    if (pending) pending.hidden = true;
    if (gate) gate.hidden = true;
    if (adminOnlyGate) adminOnlyGate.hidden = true;
    if (content) content.hidden = false;
   }

  function showAdminOnlyGate(container) {
    var gate = container.querySelector('[data-auth-login-gate]');
    var adminOnlyGate = container.querySelector('[data-admin-only-gate]');
    var content = container.querySelector('[data-admin-content]');
    var pending = container.querySelector('[data-auth-pending]');
    if (pending) pending.hidden = true;
    if (gate) gate.hidden = true;
    if (adminOnlyGate) adminOnlyGate.hidden = false;
    if (content) content.hidden = true;
  }

  function showAdminError(container, message) {
    var gate = container.querySelector('[data-auth-login-gate]');
    var adminOnlyGate = container.querySelector('[data-admin-only-gate]');
    var content = container.querySelector('[data-admin-content]');
    if (gate) gate.hidden = true;
    if (adminOnlyGate) adminOnlyGate.hidden = true;
    if (content) content.hidden = true;
    setPendingState(container, 'We could not confirm your sign-in', signInSupportMessage(message || 'Check your connection and try again.'), true);
  }

  function populateAdminStats(container, data) {
    var statsEl = container.querySelector('[data-admin-stats]');
    if (!statsEl) return;

    var totalJoin = (data.joinRecords || []).length;
    var totalVehicle = (data.vehicleRecords || []).length;

    statsEl.innerHTML =
      '<div class="stat-card" style="display:inline-block; padding:var(--space-4); margin-right:var(--space-4); text-align:center;">' +
        '<strong style="font-size:var(--text-2xl);">' + totalJoin + '</strong>' +
        '<p style="margin:0; font-size:var(--text-sm); color:var(--color-text-muted);">Join submissions</p>' +
       '</div>' +
      '<div class="stat-card" style="display:inline-block; padding:var(--space-4); text-align:center;">' +
        '<strong style="font-size:var(--text-2xl);">' + totalVehicle + '</strong>' +
        '<p style="margin:0; font-size:var(--text-sm); color:var(--color-text-muted);">Vehicle records</p>' +
       '</div>';
   }

  function populateAdminJoinTable(container, records) {
    var tableEl = container.querySelector('[data-admin-join-table]');
    if (!tableEl) return;

    if (!records || records.length === 0) {
      tableEl.innerHTML = '<p class="empty-state" style="color:var(--color-text-muted);">No join submissions yet.</p>';
      return;
     }

    var html = '<table style="width:100%; border-collapse:collapse; font-size:var(--text-sm);">';
    html += '<thead><tr style="border-bottom:2px solid var(--color-border); text-align:left;">';
    html += '<th style="padding:var(--space-2);">Name</th>';
    html += '<th style="padding:var(--space-2);">Email</th>';
    html += '<th style="padding:var(--space-2);">Country</th>';
    html += '<th style="padding:var(--space-2);">Relationship</th>';
    html += '<th style="padding:var(--space-2);">Status</th>';
    html += '<th style="padding:var(--space-2);">Submitted</th>';
    html += '</tr></thead><tbody>';

    records.forEach(function (rec) {
      var contact = rec.contact || {};
      var membership = rec.membership || {};
      var review = rec.review || {};
      html += '<tr style="border-bottom:1px solid var(--color-border);">';
      html += '<td style="padding:var(--space-2);">' + escapeHtml(contact.name || '—') + '</td>';
      html += '<td style="padding:var(--space-2);">' + escapeHtml(contact.email || '—') + '</td>';
      html += '<td style="padding:var(--space-2);">' + escapeHtml(contact.country || '—') + '</td>';
      html += '<td style="padding:var(--space-2);">' + escapeHtml(membership.relationship ? formatRelationship(membership.relationship) : '—') + '</td>';
      html += '<td style="padding:var(--space-2);"><span class="badge">' + escapeHtml(review.status || 'new') + '</span></td>';
      html += '<td style="padding:var(--space-2);">' + escapeHtml(formatDate(rec.createdAt)) + '</td>';
      html += '</tr>';
     });

    html += '</tbody></table>';
    tableEl.innerHTML = html;
   }

  function populateAdminVehicleTable(container, records) {
    var tableEl = container.querySelector('[data-admin-vehicle-table]');
    if (!tableEl) return;

    if (!records || records.length === 0) {
      tableEl.innerHTML = '<p class="empty-state" style="color:var(--color-text-muted);">No vehicle records yet.</p>';
      return;
     }

    var html = '<table style="width:100%; border-collapse:collapse; font-size:var(--text-sm);">';
    html += '<thead><tr style="border-bottom:2px solid var(--color-border); text-align:left;">';
    html += '<th style="padding:var(--space-2);">Registration</th>';
    html += '<th style="padding:var(--space-2);">Country</th>';
    html += '<th style="padding:var(--space-2);">Model Year</th>';
    html += '<th style="padding:var(--space-2);">Mileage</th>';
    html += '<th style="padding:var(--space-2);">SoH</th>';
    html += '<th style="padding:var(--space-2);">Status</th>';
    html += '<th style="padding:var(--space-2);">Submitted</th>';
    html += '</tr></thead><tbody>';

    records.forEach(function (rec) {
      var veh = rec.vehicle || {};
      var bat = rec.battery || {};
      var review = rec.review || {};
      html += '<tr style="border-bottom:1px solid var(--color-border);">';
      html += '<td style="padding:var(--space-2);">' + escapeHtml(veh.registration || '—') + '</td>';
      html += '<td style="padding:var(--space-2);">' + escapeHtml(veh.country || '—') + '</td>';
      html += '<td style="padding:var(--space-2);">' + escapeHtml(veh.modelYear || '—') + '</td>';
      html += '<td style="padding:var(--space-2);">' + (veh.mileage != null ? Number(veh.mileage).toLocaleString() : '—') + '</td>';
      html += '<td style="padding:var(--space-2);">' + (bat.stateOfHealth != null ? bat.stateOfHealth + '%' : '—') + '</td>';
      html += '<td style="padding:var(--space-2);"><span class="badge">' + escapeHtml(review.status || 'new') + '</span></td>';
      html += '<td style="padding:var(--space-2);">' + escapeHtml(formatDate(rec.createdAt)) + '</td>';
      html += '</tr>';
     });

    html += '</tbody></table>';
    tableEl.innerHTML = html;
   }

  function normalisedSearchText(value) {
    return String(value == null ? '' : value).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  }

  function populateMemberSearch(container, data, query) {
    var resultsEl = container.querySelector('[data-member-search-results]');
    if (!resultsEl) return;
    var needle = normalisedSearchText(query);
    if (!needle) { resultsEl.hidden = true; resultsEl.innerHTML = ''; return; }
    var joins = data.joinRecords || [];
    var vehicles = data.vehicleRecords || [];
    var byMember = {};
    vehicles.forEach(function (record) {
      var key = record.identityUserId || record.userEmailHash || '';
      if (!byMember[key]) byMember[key] = [];
      byMember[key].push(record.vehicle || {});
    });
    var matches = joins.filter(function (record) {
      var contact = record.contact || {};
      var membership = record.membership || {};
      var key = record.identityUserId || record.userEmailHash || '';
      var vehicleText = (byMember[key] || []).map(function (vehicle) { return [vehicle.registration, vehicle.modelYear, vehicle.country].join(' '); }).join(' ');
      var text = [contact.name, contact.email, contact.country, membership.relationship, (membership.skills || []).join(' '), membership.willingToHelp ? 'willing to help' : '', membership.pressStory ? 'press story' : '', membership.expertise, vehicleText].join(' ');
      return normalisedSearchText(text).indexOf(needle) !== -1;
    });
    resultsEl.hidden = false;
    if (!matches.length) { resultsEl.innerHTML = '<p class="form-hint">No matching member records.</p>'; return; }
    var html = '<div class="table-wrapper"><table class="data-table"><thead><tr><th>Name</th><th>Email</th><th>Vehicles</th><th>Help / expertise</th></tr></thead><tbody>';
    matches.forEach(function (record) {
      var contact = record.contact || {};
      var membership = record.membership || {};
      var key = record.identityUserId || record.userEmailHash || '';
      var regs = (byMember[key] || []).map(function (vehicle) { return vehicle.registration || vehicle.modelYear || ''; }).filter(Boolean).join(', ');
      var help = membership.willingToHelp ? 'Willing to help' : '—';
      if (membership.pressStory) help += ' · Press story';
      if (membership.expertise) help += membership.willingToHelp ? ' · ' + membership.expertise : membership.expertise;
      html += '<tr><td>' + escapeHtml(contact.name || '—') + '</td><td>' + escapeHtml(contact.email || '—') + '</td><td>' + escapeHtml(regs || '—') + '</td><td>' + escapeHtml(help) + '</td></tr>';
    });
    resultsEl.innerHTML = html + '</tbody></table></div>';
  }

  function adminDataRequest(forceRefresh) {
    return getIdentityToken(forceRefresh).then(function (token) {
      if (!token) return { noToken: true };
      var headers = authTraceHeaders();
      headers.Authorization = 'Bearer ' + token;
      return fetch('/api/admin-data', { headers: headers });
    });
  }

  function adminAuthorizationRequest(forceRefresh) {
    return getIdentityToken(forceRefresh).then(function (token) {
      if (!token) return { noToken: true };
      var headers = authTraceHeaders();
      headers.Authorization = 'Bearer ' + token;
      return fetch('/api/admin/authorize', { headers: headers });
    });
  }

  function adminVerificationRequest(container, forceRefresh) {
    if (container.hasAttribute('data-admin-data-required')) {
      return adminDataRequest(forceRefresh);
    }
    return adminAuthorizationRequest(forceRefresh);
  }

  function renderAdminData(container, data) {
    hideAdminGate(container);
    var statsContainer = container.querySelector('[data-stats-container]');
    if (statsContainer) populateAdminStats(statsContainer, data);
    var joinTableContainer = container.querySelector('[data-join-table-container]');
    if (joinTableContainer && data.joinRecords) populateAdminJoinTable(joinTableContainer, data.joinRecords);
    var vehicleTableContainer = container.querySelector('[data-vehicle-table-container]');
    if (vehicleTableContainer && data.vehicleRecords) populateAdminVehicleTable(vehicleTableContainer, data.vehicleRecords);
    container.dataset.adminData = JSON.stringify(data);
    var search = container.querySelector('[data-member-search]');
    if (search) {
      search.addEventListener('input', function () { populateMemberSearch(container, data, search.value); });
      populateMemberSearch(container, data, search.value);
    }
    document.dispatchEvent(new CustomEvent('admin:data', { detail: { container: container, data: data } }));
  }

  function verifyAdminContainer(container, identity) {
    if (!identity || !identity.uid) {
      showAdminGate(container);
      return Promise.resolve();
    }
    var expectedUID = identity.uid;
    var tokenRetried = false;
    setPendingState(container, 'Checking sign-in...', 'One moment while we confirm your administrator session.', false);
    return adminVerificationRequest(container, false).then(function (res) {
      if (res.noToken) throw new Error('TOKEN_UNAVAILABLE');
      if (res.status === 401 && window.ipaceIdentityUser && window.ipaceIdentityUser.uid === expectedUID) {
        tokenRetried = true;
        reportAuthDiagnostic('admin-verification', 'token-refresh-retry');
        return adminVerificationRequest(container, true);
      }
      return res;
    }).then(function (res) {
      if (res.noToken) throw new Error('TOKEN_UNAVAILABLE');
      if (!window.ipaceIdentityUser || window.ipaceIdentityUser.uid !== expectedUID) return;
      if (res.headers) container.dataset.errorTrace = res.headers.get('X-Trace-Id') || '';
      if (res.status === 401) {
        reportAuthDiagnostic('admin-verification', tokenRetried ? 'unauthorized-after-refresh' : 'access-rejected');
        return showAdminError(container, 'Your browser still has a sign-in session, but we could not verify it with the administrator service. Please try again.');
      }
      if (res.status === 403) {
        reportAuthDiagnostic('admin-verification', 'access-restricted');
        return showAdminOnlyGate(container);
      }
      if (!res.ok) throw new Error('SERVER_' + res.status);
      return res.json().then(function (data) { renderAdminData(container, data); });
    }).catch(function (err) {
      if (!window.ipaceIdentityUser || window.ipaceIdentityUser.uid !== expectedUID) return;
      console.warn('[member-auth] Failed to verify admin auth:', err);
      reportAuthDiagnostic('admin-verification', err && err.message === 'TOKEN_UNAVAILABLE' ? 'token-unavailable' : 'failed');
      showAdminError(container, err && err.message === 'TOKEN_UNAVAILABLE' ? 'Your sign-in is still being restored. Please try again.' : 'We could not reach the administrator service. Check your connection and try again.');
    });
  }

  function verifyAdminAuth() {
    if (adminVerification) {
      adminVerificationQueued = true;
      return adminVerification;
    }
    var runId = ++adminRunId;
    adminVerification = waitForIdentity().then(function () {
      var identity = window.ipaceIdentityUser;
      if (runId !== adminRunId) return;
      return Promise.all(Array.prototype.map.call(document.querySelectorAll('[data-admin-container]'), function (container) { return verifyAdminContainer(container, identity); }));
    }).finally(function () {
      adminVerification = null;
      if (adminVerificationQueued) {
        adminVerificationQueued = false;
        verifyAdminAuth();
      }
    });
    return adminVerification;
  }

   // ── Init on DOM ready ────────────────────────────────────────────────────────

  function init() {
    if (document.querySelectorAll('[data-auth-container]').length > 0) {
      verifyMemberAuth();
     }
    if (document.querySelectorAll('[data-admin-container]').length > 0) {
      waitForIdentity().then(function () { verifyAdminAuth(); });
     }
   }

  var initScheduled = false;
  function initSoon() {
    if (initScheduled) return;
    initScheduled = true;
    Promise.resolve().then(function () { initScheduled = false; init(); });
  }

  document.addEventListener('submit', function (event) {
    var form = event.target.closest('[data-soh-update-form]');
    if (!form) return;
    event.preventDefault();
    var status = form.querySelector('[data-soh-update-status]');
    var button = form.querySelector('button[type="submit"]');
    var payload = {};
    new FormData(form).forEach(function (value, key) { payload[key] = value; });
    if (!validateNotFutureDates(form)) {
      if (status) status.textContent = 'Check the highlighted date before saving.';
      return;
    }
    if (button) button.disabled = true;
    if (status) status.textContent = 'Saving reading...';

    fetchWithIdentity('/api/submit-soh', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }).then(function (response) {
      return response.json().catch(function () { return {}; }).then(function (data) {
        if (!response.ok || !data.ok) throw new Error(data.error || 'Could not save reading');
        return data;
      });
    }).then(function () {
      if (status) status.textContent = 'Reading saved. Refreshing history...';
      verifyMemberAuth();
    }).catch(function (error) {
      console.warn('[member-auth] SoH update failed:', error);
      if (status) status.textContent = error.message || 'Could not save the reading.';
    }).finally(function () {
      if (button) button.disabled = false;
    });
  });

  document.addEventListener('click', function (event) {
    var edit = event.target.closest('[data-toggle-edit-vehicle]');
    var remove = event.target.closest('[data-toggle-delete]');
    var closeEdit = event.target.closest('[data-close-edit-vehicle]');
    var closeDelete = event.target.closest('[data-close-delete]');
    var preferences = event.target.closest('[data-toggle-preferences]');
    var closePreferences = event.target.closest('[data-close-preferences]');
    if (edit) {
      var vehicleContainer = edit.closest('[data-vehicle-container]');
      var authContainer = edit.closest('[data-auth-container]');
      var memberData = authContainer && authContainer.dataset.memberData ? JSON.parse(authContainer.dataset.memberData) : {};
      var record = (memberData.vehicleRecords || []).filter(function (item) { return item.id === edit.dataset.toggleEditVehicle; })[0];
      var editor = vehicleContainer && vehicleContainer.querySelector('[data-vehicle-edit-panel]');
      if (record && editor) {
        var vehicle = record.vehicle || {};
        var form = editor.querySelector('[data-vehicle-edit-form]');
        form.elements.id.value = record.id;
        form.elements.registration.value = vehicle.registration || '';
        form.elements.country.value = vehicle.country || '';
        form.elements.modelYear.value = vehicle.modelYear || '';
        form.elements.mileage.value = vehicle.mileage == null ? '' : vehicle.mileage;
        form.elements.ownedSince.value = vehicle.ownedSince || '';
        form.elements.firstReg.value = vehicle.firstRegistrationDate || '';
        editor.hidden = false;
        var deletePanel = vehicleContainer.querySelector('[data-delete-panel]');
        if (deletePanel) deletePanel.hidden = true;
        editor.scrollIntoView({ behavior: 'smooth', block: 'start' });
        form.elements.registration.focus();
      }
    } else if (remove) {
      var list = remove.closest('[data-vehicle-container]');
      var deleteConfirmationPanel = list && list.querySelector('[data-delete-panel]');
      if (deleteConfirmationPanel) {
        var deleteForm = deleteConfirmationPanel.querySelector('[data-delete-form]');
        deleteForm.elements.id.value = remove.dataset.deleteId;
        deleteForm.elements.confirmation.value = '';
        deleteConfirmationPanel.querySelector('[data-delete-copy]').innerHTML = '<strong>Delete ' + escapeHtml(remove.dataset.deleteLabel) + '?</strong> This is a soft delete: it is removed from your account and anonymised totals, but retained securely for recovery. Type <strong>DELETE</strong> to confirm.';
        deleteConfirmationPanel.hidden = false;
        var vehicleEditor = list.querySelector('[data-vehicle-edit-panel]');
        if (vehicleEditor) vehicleEditor.hidden = true;
        deleteConfirmationPanel.scrollIntoView({ behavior: 'smooth', block: 'start' });
        deleteForm.elements.confirmation.focus();
      }
    } else if (closeEdit) {
      closeEdit.closest('[data-vehicle-edit-panel]').hidden = true;
    } else if (closeDelete) {
      closeDelete.closest('[data-delete-panel]').hidden = true;
    } else if (preferences) {
      var preferenceForm = preferences.closest('[data-preferences-container]').querySelector('[data-preferences-form]');
      if (preferenceForm) {
        preferenceForm.hidden = false;
        preferenceForm.elements.displayName.focus();
      }
    } else if (closePreferences) {
      closePreferences.closest('[data-preferences-form]').hidden = true;
    }
  });

  document.addEventListener('submit', function (event) {
    var form = event.target.closest('[data-preferences-form], [data-vehicle-edit-form], [data-delete-form]');
    if (!form) return;
    event.preventDefault();
    var status = form.querySelector('[data-form-status]');
    var button = form.querySelector('button[type="submit"]');
    var url = form.matches('[data-preferences-form]') ? '/api/update-member-preferences' : form.matches('[data-vehicle-edit-form]') ? '/api/submit-vehicle-basics' : form.dataset.deleteUrl;
    var payload = {};
    if (form.matches('[data-preferences-form]')) {
      payload.country = form.elements.country.value;
      payload.contact = form.elements.contact.checked;
      payload.anonymisedAnalysis = form.elements.anonymisedAnalysis.checked;
      payload.displayName = form.elements.displayName.value;
      payload.willingToHelp = form.elements.willingToHelp.checked;
      payload.expertise = form.elements.expertise.value;
      payload.pressStory = form.elements.pressStory.checked;
      payload.betaTester = form.elements.betaTester.checked;
    } else {
      new FormData(form).forEach(function (value, key) { payload[key] = value; });
    }
    if (!validateNotFutureDates(form)) {
      if (status) status.textContent = 'Check the highlighted date before saving.';
      return;
    }
    button.disabled = true;
    if (status) status.textContent = 'Saving changes...';
    requestJSON(url, payload).then(function () {
      if (status) status.textContent = 'Saved. Refreshing your account...';
      return verifyMemberAuth();
    }).catch(function (error) {
      if (status) status.textContent = error.message || 'Could not save your changes.';
    }).finally(function () { button.disabled = false; });
  });

  document.addEventListener('member:profile', function (event) {
    window.ipaceMemberDefaultDisplayName = event.detail && event.detail.defaultDisplayName || '';
    document.querySelectorAll('[data-preferences-form] [name="displayName"]').forEach(function (input) {
      if (!input.value) input.value = window.ipaceMemberDefaultDisplayName;
    });
    document.querySelectorAll('[data-member-display-name]').forEach(function (value) {
      if (value.textContent === 'Not set' && window.ipaceMemberDefaultDisplayName) value.textContent = window.ipaceMemberDefaultDisplayName;
    });
  });

  function initWhenIdentityReady() { initSoon(); }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initWhenIdentityReady);
   } else {
    initWhenIdentityReady();
   }

  document.addEventListener('identity:ready', initSoon);
  document.addEventListener('identity:login', initSoon);
  document.addEventListener('identity:logout', initSoon);
  document.addEventListener('click', function (event) {
    var retry = event.target.closest('[data-auth-retry]');
    if (!retry) return;
    var container = retry.closest('[data-auth-container]');
    if (container) verifyMemberAuth();
    var adminContainer = retry.closest('[data-admin-container]');
    if (adminContainer) verifyAdminAuth();
  });

})();
