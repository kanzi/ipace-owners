/**
 * member-dashboard.js — One-vehicle-at-a-time member workspace.
 */
(function () {
  'use strict';

  var workspace = document.querySelector('[data-vehicle-workspace]');
  if (!workspace) return;

  var activeVehicleId = '';
  var memberData = null;
  var serviceProviders = [];

  function authHeaders(headers) {
    return window.ipaceAuthHeaders ? window.ipaceAuthHeaders(headers) : headers;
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
    var date = new Date(value + (String(value).length === 10 ? 'T12:00:00' : ''));
    return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString('en-GB');
  }

  function todayString() {
    var date = new Date();
    return date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2, '0') + '-' + String(date.getDate()).padStart(2, '0');
  }

  function notFutureDateAttributes(errorId) {
    return ' data-not-future max="' + todayString() + '" aria-describedby="' + errorId + '"';
  }

  function vehicleName(record) {
    var vehicle = record.vehicle || {};
    return vehicle.registration || ('Vehicle ' + String(record.id || '').slice(-6));
  }

  function sourceLabel(value) {
    return ({
      'dealer-report': 'Dealer report',
      'diagnostic-app': 'Diagnostic app / OBD',
      'service-paperwork': 'Service paperwork',
      'jlr-communication': 'JLR communication',
      'estimate-unsure': 'Estimate / unsure',
    })[value] || String(value || '').replace(/-/g, ' ');
  }

  function eventTypeLabel(value) {
    return ({ service: 'Service', fault: 'Fault', repair: 'Repair', recall: 'Recall', inspection: 'Inspection', 'executive-office-contact': 'Executive Office contact', other: 'Other' })[value] || value;
  }

  function statusLabel(value) {
    return ({ open: 'Open', monitoring: 'Monitoring', resolved: 'Resolved', completed: 'Completed' })[value] || value;
  }

  function supportLabel(value) {
    return ({
      yes: 'Yes',
      no: 'No',
      'not-needed': 'Not needed',
      unsure: 'Unsure',
      partly: 'Partly',
      manufacturer: 'Manufacturer warranty',
      'battery-warranty': '8-year battery warranty',
      'extended-manufacturer': 'Extended manufacturer warranty',
      'third-party': 'Third-party warranty',
      none: 'None',
      'initially-refused': 'Initially refused',
      'partially-accepted': 'Partially accepted',
      'still-disputed': 'Still disputed',
      'resolved-after-escalation': 'Resolved after escalation',
      'up-to-1-week': 'Up to 1 week',
      'up-to-1-month': 'Up to 1 month',
      'up-to-2-months': 'Up to 2 months',
      'up-to-3-months': 'Up to 3 months',
      '4-plus-months': '4 months or more',
    })[value] || value;
  }

  function executiveOfficeOutcomeLabel(value) {
    return ({ happy: 'Happy with outcome', 'partly-happy': 'Partly happy with outcome', 'not-happy': 'Not happy with outcome', 'awaiting-outcome': 'Awaiting outcome' })[value] || value;
  }

  function syncExecutiveOfficeFields(form) {
    var section = form.querySelector('[data-executive-office-fields]');
    var standardFields = form.querySelector('[data-standard-service-fields]');
    var dateLabel = form.querySelector('[data-event-date-label]');
    var titleLabel = form.querySelector('[data-event-title-label]');
    var detailsLabel = form.querySelector('[data-event-details-label]');
    var enabled = form.elements.eventType.value === 'executive-office-contact';
    if (!section) return;
    section.hidden = !enabled;
    section.querySelectorAll('input, select, textarea').forEach(function (field) { field.disabled = !enabled; });
    if (standardFields) {
      standardFields.hidden = enabled;
      standardFields.querySelectorAll('input, select, textarea').forEach(function (field) { field.disabled = enabled; });
    }
    if (titleLabel) titleLabel.textContent = enabled ? 'What did you ask the Executive Office to do?' : 'Summary';
    if (detailsLabel) detailsLabel.textContent = enabled ? 'Anything else to add?' : 'Details';
    if (dateLabel) dateLabel.textContent = enabled ? 'Date sent to the Executive Office' : 'Date';
  }

  function serviceProviderValue(provider) {
    return provider.name + ' — ' + provider.postcode;
  }

  function serviceProviderSearchText(provider) {
    return [provider.name, provider.postcode, provider.town, provider.county]
      .concat(provider.addressLines || [])
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
  }

  function matchingServiceProviders(value) {
    var query = String(value || '').trim().toLowerCase();
    if (!query) return [];
    return serviceProviders.filter(function (provider) {
      return serviceProviderSearchText(provider).indexOf(query) !== -1;
    }).slice(0, 8);
  }

  function providerSuggestionID(provider) {
    return 'service-provider-suggestion-' + provider.id;
  }

  function providerSuggestionMarkup(provider) {
    var details = [provider.postcode, provider.town];
    if (provider.authorisedRepairer) details.push('Authorised Jaguar repairer');
    if (provider.electricVehicleBatteryRepair) details.push('EV battery repair');
    return '<button type="button" id="' + escapeHtml(providerSuggestionID(provider)) + '" class="provider-autocomplete__option" role="option" tabindex="-1" data-service-provider-choice="' + escapeHtml(provider.id) + '" aria-selected="false">' +
      '<strong>' + escapeHtml(provider.name) + '</strong><span>' + escapeHtml(details.filter(Boolean).join(' · ')) + '</span></button>';
  }

  function setActiveServiceProviderSuggestion(form, index) {
    var lookup = form.querySelector('[data-service-provider-lookup]');
    var results = form.querySelector('[data-service-provider-suggestions]');
    var choices = results ? Array.from(results.querySelectorAll('[data-service-provider-choice]')) : [];
    if (!lookup || !choices.length) return -1;
    var activeIndex = Math.max(0, Math.min(index, choices.length - 1));
    choices.forEach(function (choice, choiceIndex) {
      choice.setAttribute('aria-selected', choiceIndex === activeIndex ? 'true' : 'false');
    });
    lookup.setAttribute('aria-activedescendant', choices[activeIndex].id);
    choices[activeIndex].scrollIntoView({ block: 'nearest' });
    return activeIndex;
  }

  function renderServiceProviderSuggestions(form) {
    var lookup = form.querySelector('[data-service-provider-lookup]');
    var results = form.querySelector('[data-service-provider-suggestions]');
    if (!lookup || !results) return;
    var matches = matchingServiceProviders(lookup.value);
    results.innerHTML = matches.map(providerSuggestionMarkup).join('');
    results.hidden = matches.length === 0;
    lookup.setAttribute('aria-expanded', matches.length ? 'true' : 'false');
    lookup.removeAttribute('aria-activedescendant');
  }

  function hideServiceProviderSuggestions(form) {
    var lookup = form.querySelector('[data-service-provider-lookup]');
    var results = form.querySelector('[data-service-provider-suggestions]');
    if (results) {
      results.hidden = true;
      results.innerHTML = '';
    }
    if (lookup) {
      lookup.setAttribute('aria-expanded', 'false');
      lookup.removeAttribute('aria-activedescendant');
    }
  }

  function findServiceProvider(value) {
    var normalized = String(value || '').trim().toLowerCase();
    return serviceProviders.find(function (provider) {
      return serviceProviderValue(provider).toLowerCase() === normalized;
    });
  }

  function findServiceProviderByID(id) {
    return serviceProviders.find(function (provider) { return provider.id === id; });
  }

  function selectServiceProvider(form, provider) {
    var lookup = form.querySelector('[data-service-provider-lookup]');
    if (!lookup || !provider) return;
    lookup.value = serviceProviderValue(provider);
    syncServiceProviderFields(form, true);
    hideServiceProviderSuggestions(form);
    lookup.focus();
  }

  function syncServiceProviderFields(form, updateAuthorised) {
    var lookup = form.querySelector('[data-service-provider-lookup]');
    var provider = findServiceProvider(lookup ? lookup.value : '');
    form.elements.serviceProviderId.value = provider ? provider.id : '';
    form.elements.serviceProviderName.value = provider ? provider.name : String(lookup ? lookup.value : '').trim();
    form.elements.serviceProviderPostcode.value = provider ? provider.postcode : '';
    if (provider && updateAuthorised) {
      form.elements.serviceProviderAuthorised.checked = provider.authorisedRepairer === true;
    }
  }

  function updateResolutionDays(form) {
    var output = form.querySelector('[data-resolution-days]');
    if (!output) return;
    var occurredAt = form.elements.occurredAt.value;
    var finalFixAt = form.elements.finalFixAt.value;
    if (!occurredAt || !finalFixAt || finalFixAt < occurredAt) {
      output.value = 'Calculated automatically when both dates are entered';
      output.textContent = output.value;
      return;
    }
    var start = Date.parse(occurredAt + 'T00:00:00Z');
    var end = Date.parse(finalFixAt + 'T00:00:00Z');
    var days = Math.round((end - start) / 86400000);
    output.value = days + (days === 1 ? ' day' : ' days');
    output.textContent = output.value;
  }

  function readingsFor(vehicleId) {
    return (memberData.batteryReadings || []).filter(function (reading) {
      return reading.vehicleId === vehicleId && reading.battery && reading.battery.stateOfHealth != null;
    }).sort(function (a, b) {
      return String(a.battery.measuredAt || '').localeCompare(String(b.battery.measuredAt || ''));
    });
  }

  function eventsFor(vehicleId) {
    return (memberData.serviceEvents || []).filter(function (item) {
      return item.vehicleId === vehicleId;
    }).sort(function (a, b) {
      return String(b.occurredAt || '').localeCompare(String(a.occurredAt || ''));
    });
  }

  function chartMarkup(readings) {
    if (!readings.length) {
      return '<div class="vehicle-empty-state"><p>No State of Health readings recorded yet.</p></div>';
    }

    var width = 900;
    var height = 280;
    var left = 58;
    var right = 22;
    var top = 22;
    var bottom = 46;
    var values = readings.map(function (reading) { return Number(reading.battery.stateOfHealth); });
    var minimum = Math.max(0, Math.floor((Math.min.apply(null, values) - 5) / 10) * 10);
    var maximum = Math.min(100, Math.ceil((Math.max.apply(null, values) + 5) / 10) * 10);
    if (minimum === maximum) {
      minimum = Math.max(0, minimum - 10);
      maximum = Math.min(100, maximum + 10);
    }
    var plotWidth = width - left - right;
    var plotHeight = height - top - bottom;
    var points = readings.map(function (reading, index) {
      var x = readings.length === 1 ? left + plotWidth / 2 : left + (index / (readings.length - 1)) * plotWidth;
      var y = top + ((maximum - Number(reading.battery.stateOfHealth)) / (maximum - minimum)) * plotHeight;
      return { x: x, y: y, reading: reading };
    });
    var description = readings.map(function (reading) {
      return reading.battery.stateOfHealth + '% on ' + formatDate(reading.battery.measuredAt);
    }).join(', ');
    var grid = '';
    for (var i = 0; i <= 4; i += 1) {
      var y = top + (i / 4) * plotHeight;
      var label = Math.round(maximum - (i / 4) * (maximum - minimum));
      grid += '<line x1="' + left + '" y1="' + y + '" x2="' + (width - right) + '" y2="' + y + '" class="soh-chart__grid" />';
      grid += '<text x="' + (left - 10) + '" y="' + (y + 4) + '" text-anchor="end" class="soh-chart__label">' + label + '%</text>';
    }
    var circles = points.map(function (point) {
      return '<circle cx="' + point.x + '" cy="' + point.y + '" r="5" class="soh-chart__point"><title>' +
        escapeHtml(point.reading.battery.stateOfHealth + '% on ' + formatDate(point.reading.battery.measuredAt)) + '</title></circle>';
    }).join('');
    var dateLabels = '';
    if (points.length) {
      dateLabels += '<text x="' + points[0].x + '" y="' + (height - 14) + '" text-anchor="start" class="soh-chart__label">' + escapeHtml(formatDate(readings[0].battery.measuredAt)) + '</text>';
      if (points.length > 1) {
        dateLabels += '<text x="' + points[points.length - 1].x + '" y="' + (height - 14) + '" text-anchor="end" class="soh-chart__label">' + escapeHtml(formatDate(readings[readings.length - 1].battery.measuredAt)) + '</text>';
      }
    }
    return '<div class="soh-chart"><svg viewBox="0 0 ' + width + ' ' + height + '" role="img" aria-label="State of Health history: ' + escapeHtml(description) + '">' +
      grid + '<polyline points="' + points.map(function (point) { return point.x + ',' + point.y; }).join(' ') + '" class="soh-chart__line" />' + circles + dateLabels + '</svg></div>';
  }

  function readingsMarkup(readings) {
    if (!readings.length) return '';
    return '<div class="reading-table-wrap"><table class="reading-table"><thead><tr><th>Date</th><th>SoH</th><th>Mileage</th><th>Source</th><th><span class="sr-only">Actions</span></th></tr></thead><tbody>' +
      readings.slice().reverse().map(function (reading) {
        var battery = reading.battery || {};
        return '<tr><td>' + escapeHtml(formatDate(battery.measuredAt)) + '</td><td><strong>' + escapeHtml(battery.stateOfHealth) + '%</strong></td><td>' +
          (battery.mileageAtMeasurement == null ? 'Not recorded' : Number(battery.mileageAtMeasurement).toLocaleString() + ' miles') + '</td><td>' + escapeHtml(sourceLabel(battery.source)) + '</td><td><div class="cluster cluster--sm"><button class="btn btn--secondary btn--sm" type="button" data-edit-soh="' + escapeHtml(reading.id) + '">Edit</button><button class="btn btn--secondary btn--sm" type="button" data-delete-record="soh" data-record-id="' + escapeHtml(reading.id) + '">Delete</button></div></td></tr>';
      }).join('') + '</tbody></table></div>';
  }

  function sohFormMarkup(vehicleId) {
    var id = escapeHtml(vehicleId);
    return '<div class="member-form-panel" data-soh-panel hidden><form data-soh-update-form>' +
      '<input type="hidden" name="id"><input type="hidden" name="vehicleId" value="' + id + '"><div class="member-form-grid">' +
      '<div class="form-group"><label for="dashboard-soh">State of Health (%)</label><input id="dashboard-soh" name="soh" type="number" min="0" max="100" step="0.1" required></div>' +
      '<div class="form-group"><label for="dashboard-soh-date">Measurement date</label><input id="dashboard-soh-date" name="sohDate" type="date" required' + notFutureDateAttributes('dashboard-soh-date-error') + '><span class="form-error" id="dashboard-soh-date-error" role="alert" hidden>Measurement date cannot be in the future.</span></div>' +
      '<div class="form-group"><label for="dashboard-soh-mileage">Mileage at measurement</label><input id="dashboard-soh-mileage" name="sohMileage" type="number" min="0" max="500000"></div>' +
      '<div class="form-group"><label for="dashboard-soh-source">Measurement source</label><select id="dashboard-soh-source" name="sohSource" required><option value="">Select source</option><option value="dealer-report">Dealer report</option><option value="diagnostic-app">Diagnostic app / OBD</option><option value="service-paperwork">Service paperwork</option><option value="jlr-communication">JLR communication</option><option value="estimate-unsure">Estimate / unsure</option></select></div>' +
      '</div><div class="cluster"><button class="btn btn--primary" type="submit" data-soh-save>Save reading</button><button class="btn btn--secondary" type="button" data-close-panel="soh">Cancel</button></div>' +
      '<p class="form-hint" data-soh-update-status role="status" aria-live="polite"></p></form></div>';
  }

  function serviceEventFormMarkup(vehicleId) {
    return '<div class="member-form-panel" data-event-panel hidden><form data-service-event-form>' +
      '<input type="hidden" name="id"><input type="hidden" name="vehicleId" value="' + escapeHtml(vehicleId) + '">' +
      '<h3 data-event-form-title>Add Executive Office contact</h3><div class="member-form-grid">' +
      '<div class="form-group"><label for="event-type">Record type</label><select id="event-type" name="eventType" required><option value="executive-office-contact" selected>Executive Office contact</option><option value="fault">Fault</option><option value="service">Service</option><option value="repair">Repair</option><option value="recall">Recall</option><option value="inspection">Inspection</option><option value="other">Other</option></select></div>' +
      '<div class="form-group"><label for="event-date" data-event-date-label>Date</label><input id="event-date" name="occurredAt" type="date" required' + notFutureDateAttributes('event-date-error') + '><span class="form-error" id="event-date-error" role="alert" hidden>Event date cannot be in the future.</span></div>' +
      '<div class="form-group"><label for="event-mileage">Mileage</label><input id="event-mileage" name="mileage" type="number" min="0" max="500000"></div>' +
      '<div class="form-group"><label for="event-status">Status</label><select id="event-status" name="status" required><option value="open">Open</option><option value="monitoring">Monitoring</option><option value="resolved">Resolved</option><option value="completed">Completed</option></select></div>' +
      '<div class="form-group member-form-grid__wide"><label for="event-jlr-case-reference">JLR Client Care case reference <span class="form-hint">(if assigned)</span></label><input id="event-jlr-case-reference" name="jlrCaseReference" type="text" inputmode="numeric" pattern="800[0-9]{7}" maxlength="10" placeholder="8001068526" aria-describedby="event-jlr-case-reference-hint" autocomplete="off"><span id="event-jlr-case-reference-hint" class="form-hint">Currently 10 digits, starting 800.</span></div>' +
      '<div class="member-form-grid__wide member-form-grid" data-executive-office-fields hidden><div class="form-group"><label>Acknowledgement date<input name="executiveOfficeAcknowledgedAt" type="date"></label></div><div class="form-group"><label>Reply date<input name="executiveOfficeRepliedAt" type="date"></label></div><div class="form-group"><label>Are you happy with the outcome?<select name="executiveOfficeSatisfied"><option value="">Select</option><option value="happy">Yes</option><option value="partly-happy">Partly</option><option value="not-happy">No</option><option value="awaiting-outcome">Still awaiting an outcome</option></select></label></div><div class="form-group member-form-grid__wide"><label>Executive Office outcome<textarea name="executiveOfficeOutcome" rows="3" maxlength="2000"></textarea></label></div></div>' +
      '<div class="member-form-grid__wide member-form-grid" data-standard-service-fields><div class="form-group member-form-grid__wide"><label for="event-service-provider">Service provider</label><div class="provider-autocomplete"><input id="event-service-provider" type="text" autocomplete="off" data-service-provider-lookup placeholder="Search by provider name, town or postcode" role="combobox" aria-autocomplete="list" aria-controls="jaguar-service-provider-suggestions" aria-expanded="false"><div id="jaguar-service-provider-suggestions" class="provider-autocomplete__suggestions" data-service-provider-suggestions role="listbox" hidden></div></div>' +
      '<input type="hidden" name="serviceProviderId"><input type="hidden" name="serviceProviderName"><input type="hidden" name="serviceProviderPostcode"><p class="form-hint">Jaguar UK EV service locations are suggested. You can also enter another provider.</p>' +
      '<label class="check-label"><input type="checkbox" name="serviceProviderAuthorised" value="true"> Authorised Jaguar Land Rover service provider</label></div>' +
      '<fieldset class="form-group member-form-grid__wide"><legend>Related campaigns or recalls</legend><div class="campaign-selector" aria-label="Select related campaigns or recalls">' +
      '<label class="check-label"><input type="checkbox" name="campaigns" value="H441"> H441</label>' +
      '<label class="check-label"><input type="checkbox" name="campaigns" value="H448"> H448</label>' +
      '<label class="check-label"><input type="checkbox" name="campaigns" value="H570"> H570</label>' +
      '<label class="check-label"><input type="checkbox" name="campaigns" value="H571"> H571</label>' +
      '<label class="check-label"><input type="checkbox" name="campaigns" value="H572"> H572</label>' +
      '<label class="check-label"><input type="checkbox" name="campaigns" value="other"> Other</label>' +
      '<label class="check-label"><input type="checkbox" name="campaigns" value="unsure"> Unsure</label>' +
      '<label class="check-label"><input type="checkbox" name="campaigns" value="none"> None</label></div></fieldset>' +
      '<div class="form-group"><label for="event-final-fix">Final fix date</label><input id="event-final-fix" name="finalFixAt" type="date"' + notFutureDateAttributes('event-final-fix-error') + '><span class="form-error" id="event-final-fix-error" role="alert" hidden>Final fix date cannot be in the future.</span></div>' +
      '<div class="form-group"><span class="form-label">Days from fault to final fix</span><output class="calculated-field" data-resolution-days>Calculated automatically when both dates are entered</output></div>' +
      '<div class="form-group"><label for="event-courtesy-offered">Courtesy vehicle offered?</label><select id="event-courtesy-offered" name="courtesyVehicleOffered"><option value="">Select</option><option value="yes">Yes</option><option value="no">No</option><option value="not-needed">Not needed</option><option value="unsure">Unsure</option></select></div>' +
      '<div class="form-group"><label for="event-courtesy-provided">Courtesy vehicle provided?</label><select id="event-courtesy-provided" name="courtesyVehicleProvided"><option value="">Select</option><option value="yes">Yes</option><option value="no">No</option><option value="not-needed">Not needed</option><option value="unsure">Unsure</option></select></div>' +
      '<div class="form-group"><label for="event-parts-delay">Parts delay</label><select id="event-parts-delay" name="partsDelay"><option value="">Select delay</option><option value="none">No parts delay</option><option value="up-to-1-week">Up to 1 week</option><option value="up-to-1-month">Up to 1 month</option><option value="up-to-2-months">Up to 2 months</option><option value="up-to-3-months">Up to 3 months</option><option value="4-plus-months">4 months or more</option></select></div>' +
      '<div class="form-group"><label for="event-faulty-miles">Miles driven whilst faulty</label><input id="event-faulty-miles" name="milesDrivenWhilstFaulty" type="number" min="0" max="500000"></div>' +
      '<div class="form-group member-form-grid__wide"><label class="toggle-control"><input type="checkbox" name="goodwillPayment" value="true"><span class="toggle-control__track" aria-hidden="true"></span><span>Goodwill payment received</span></label></div>' +
      '<div class="form-group"><label for="event-warranty-cover">Warranty cover in place</label><select id="event-warranty-cover" name="warrantyCover"><option value="">Select</option><option value="manufacturer">Manufacturer warranty</option><option value="battery-warranty">8-year battery warranty</option><option value="extended-manufacturer">Extended manufacturer warranty</option><option value="third-party">Third-party warranty</option><option value="none">No warranty cover</option><option value="unsure">Unsure</option></select></div>' +
      '<div class="form-group"><label for="event-dispute-status">Responsibility or warranty dispute?</label><select id="event-dispute-status" name="disputeStatus"><option value="">Select</option><option value="none">No dispute</option><option value="initially-refused">Initially refused</option><option value="partially-accepted">Partially accepted only</option><option value="still-disputed">Still disputed</option><option value="resolved-after-escalation">Resolved after escalation</option><option value="unsure">Unsure</option></select></div>' +
      '</div><div class="form-group member-form-grid__wide"><label for="event-title" data-event-title-label>Summary</label><input id="event-title" name="title" type="text" maxlength="160" required></div>' +
      '<div class="form-group member-form-grid__wide"><label for="event-description" data-event-details-label>Details</label><textarea id="event-description" name="description" rows="4" maxlength="4000"></textarea></div>' +
      '</div><div class="cluster"><button class="btn btn--primary" type="submit">Save record</button><button class="btn btn--secondary" type="button" data-close-panel="event">Cancel</button></div>' +
      '<p class="form-hint" data-service-event-status role="status" aria-live="polite"></p></form></div>';
  }

  function serviceEventsMarkup(events) {
    if (!events.length) return '<div class="vehicle-empty-state"><p>No service events or faults recorded yet.</p></div>';
    return '<div class="service-event-list">' + events.map(function (item) {
      var meta = [formatDate(item.occurredAt)];
      if (item.mileage != null) meta.push(Number(item.mileage).toLocaleString() + ' miles');
      if (item.campaigns && item.campaigns.length) meta.push('Campaigns: ' + item.campaigns.join(', '));
      var support = [];
      if (item.serviceProviderName) support.push('Provider: ' + item.serviceProviderName + (item.serviceProviderPostcode ? ' (' + item.serviceProviderPostcode + ')' : '') + (item.serviceProviderAuthorised ? ' · authorised JLR' : ''));
      if (item.finalFixAt) support.push('Final fix: ' + formatDate(item.finalFixAt));
      if (item.daysToFinalFix != null) support.push('Days to final fix: ' + Number(item.daysToFinalFix).toLocaleString());
      if (item.courtesyVehicleOffered) support.push('Courtesy offered: ' + supportLabel(item.courtesyVehicleOffered));
      if (item.courtesyVehicleProvided) support.push('Courtesy provided: ' + supportLabel(item.courtesyVehicleProvided));
      if (item.partsDelay) support.push('Parts delay: ' + supportLabel(item.partsDelay));
      if (item.milesDrivenWhilstFaulty != null) support.push('Miles driven whilst faulty: ' + Number(item.milesDrivenWhilstFaulty).toLocaleString());
      if (item.goodwillPayment) support.push('Goodwill payment received');
      if (item.warrantyCover) support.push('Warranty: ' + supportLabel(item.warrantyCover));
      if (item.disputeStatus) support.push('Dispute: ' + supportLabel(item.disputeStatus));
      if (item.executiveOfficeAcknowledgedAt) support.push('Acknowledged: ' + formatDate(item.executiveOfficeAcknowledgedAt));
      if (item.executiveOfficeRepliedAt) support.push('Reply: ' + formatDate(item.executiveOfficeRepliedAt));
      if (item.executiveOfficeSatisfied) support.push('Outcome: ' + executiveOfficeOutcomeLabel(item.executiveOfficeSatisfied));
      return '<article class="service-event"><div class="service-event__main"><div class="cluster cluster--sm"><span class="badge">' + escapeHtml(eventTypeLabel(item.eventType)) + '</span><span class="badge badge--muted">' + escapeHtml(statusLabel(item.status)) + '</span></div>' +
        '<h3>' + escapeHtml(item.title) + '</h3><p class="service-event__meta">' + escapeHtml(meta.join(' · ')) + '</p>' +
        (support.length ? '<p class="service-event__meta">' + escapeHtml(support.join(' · ')) + '</p>' : '') +
        (item.description ? '<p>' + escapeHtml(item.description) + '</p>' : '') +
        (item.executiveOfficeOutcome ? '<p>' + escapeHtml(item.executiveOfficeOutcome) + '</p>' : '') + '</div>' +
        '<div class="cluster cluster--sm"><button class="btn btn--sm btn--secondary" type="button" data-edit-event="' + escapeHtml(item.id) + '">Edit</button><button class="btn btn--sm btn--secondary" type="button" data-delete-record="event" data-record-id="' + escapeHtml(item.id) + '">Delete</button></div></article>';
    }).join('') + '</div>';
  }

  function isJourneyLink() {
    return window.location.hash === '#journey-impact-calculator';
  }
  var journeyLinkPending = isJourneyLink();
  window.addEventListener('hashchange', function () {
    journeyLinkPending = isJourneyLink();
    if (journeyLinkPending) initialiseJourneyPanel();
  });
  function initialiseJourneyPanel() {
    var panel = workspace.querySelector('[data-journey-root]:not([hidden]) details');
    if (!panel || (panel.dataset.initialised && !journeyLinkPending)) return;
    panel.dataset.initialised = 'true';
    panel.open = true;
    if (!journeyLinkPending) return;
    journeyLinkPending = false;
    panel.querySelector('summary').focus({preventScroll: true});
    panel.scrollIntoView({block: 'center'});
  }
  document.addEventListener('member:features', initialiseJourneyPanel);

  function renderActiveVehicle(record) {
    var target = workspace.querySelector('[data-active-vehicle]');
    var vehicle = record.vehicle || {};
    var previousScanner = target.querySelector('[data-member-feature="car-scanner"]');
    var readings = readingsFor(record.id);
    var events = eventsFor(record.id);
    var meta = [];
    if (vehicle.modelYear) meta.push('Model year ' + vehicle.modelYear);
    if (vehicle.country) meta.push(vehicle.country);
    if (vehicle.mileage != null) meta.push(Number(vehicle.mileage).toLocaleString() + ' miles');
    if (vehicle.ownedSince) meta.push('Owned since ' + formatDate(vehicle.ownedSince));
    if (vehicle.firstRegistrationDate) meta.push('First registered ' + formatDate(vehicle.firstRegistrationDate));
    var details = [];
    if (record.createdAt) details.push('Submitted ' + formatDate(record.createdAt));
    if (record.updatedAt && record.updatedAt !== record.createdAt) details.push('Updated ' + formatDate(record.updatedAt));
    var latest = readings.length ? readings[readings.length - 1].battery : null;
    if (record.battery && record.battery.stateOfHealth != null &&
        (!latest || record.battery.measuredAt > latest.measuredAt)) latest = record.battery;
    if (latest) details.push('Latest SoH ' + latest.stateOfHealth + '%' +
      (latest.measuredAt ? ' · ' + formatDate(latest.measuredAt) : ''));
    details.push(readings.length + (readings.length === 1 ? ' SoH reading' : ' SoH readings'));
    target.innerHTML = '<div data-vehicle-container class="vehicle-workspace-panel" role="tabpanel" tabindex="0" aria-labelledby="vehicle-tab-' + escapeHtml(record.id) + '">' +
      '<header class="vehicle-workspace-header"><div><p class="page-header__eyebrow">Selected vehicle</p><h2>' + escapeHtml(vehicleName(record)) + '</h2><p class="vehicle-workspace-meta">' + escapeHtml(meta.join(' · ')) + '</p>' +
      '<p class="vehicle-workspace-meta">' + escapeHtml(details.join(' · ')) + '</p></div>' +
      '<div class="cluster cluster--sm"><button class="btn btn--secondary btn--sm" type="button" data-toggle-edit-vehicle="' + escapeHtml(record.id) + '">Edit vehicle</button>' +
      '<button class="btn btn--secondary btn--sm" type="button" data-toggle-delete data-delete-id="' + escapeHtml(record.id) +
      '" data-delete-label="' + escapeHtml(vehicleName(record)) + '">Delete vehicle</button></div></header>' +
      '<div data-journey-root data-member-feature="incontrol-journeys" hidden></div>' +
      '<section class="vehicle-data-section" aria-labelledby="soh-history-title"><div class="vehicle-section-header"><div><h2 id="soh-history-title">State of Health history</h2><p>Track battery health readings over time.</p></div><button class="btn btn--primary" type="button" data-open-panel="soh">Add reading</button></div>' +
      sohFormMarkup(record.id) + chartMarkup(readings) + readingsMarkup(readings) + '</section>' +
      '<section class="vehicle-data-section" aria-labelledby="service-events-title"><div class="vehicle-section-header"><div><h2 id="service-events-title">Vehicle history</h2><p>Keep a dated record of servicing, recalls, faults, repairs and JLR contacts.</p></div><div class="cluster cluster--sm"><a class="btn btn--secondary" href="/member/stories/" data-member-feature="owners-stories" hidden>Share your experience</a><button class="btn btn--primary" type="button" data-open-panel="event">Add record</button></div></div>' +
      serviceEventFormMarkup(record.id) + serviceEventsMarkup(events) + '</section></div>';
    target.querySelector('.vehicle-workspace-header').after(document.getElementById('vehicle-management').content.cloneNode(true));
    if (window.ipaceCarScanner) window.ipaceCarScanner(target, readings, record.id, previousScanner);
    if (window.ipaceJourneyWidget) window.ipaceJourneyWidget(target.querySelector('[data-journey-root]'), record.id, latest, vehicle.modelYear);
    if (window.ipaceRefreshMemberFeatures) window.ipaceRefreshMemberFeatures();
    initialiseJourneyPanel();
  }

  function render() {
    var loading = workspace.querySelector('[data-vehicle-workspace-loading]');
    var content = workspace.querySelector('[data-vehicle-workspace-content]');
    var tabs = workspace.querySelector('[data-vehicle-tabs]');
    var target = workspace.querySelector('[data-active-vehicle]');
    var vehicles = memberData.vehicleRecords || [];
    loading.hidden = true;
    content.hidden = false;
    if (!vehicles.length) {
      tabs.innerHTML = '<h2>Your vehicles</h2>';
      target.innerHTML = '<div class="vehicle-empty-state vehicle-empty-state--large"><h2>Add your first vehicle</h2><p>Register the basics to start recording battery health and service history.</p><p data-member-feature="incontrol-journeys" hidden>Add your vehicle to use the H572 Journey Calculator.</p><a class="btn btn--primary" href="/member/submit-vehicle-data/">Add vehicle</a></div>';
      if (window.ipaceRefreshMemberFeatures) window.ipaceRefreshMemberFeatures();
      return;
    }
    if (!vehicles.some(function (vehicle) { return vehicle.id === activeVehicleId; })) activeVehicleId = vehicles[0].id;
    tabs.innerHTML = vehicles.map(function (vehicle) {
      var selected = vehicle.id === activeVehicleId;
      return '<button id="vehicle-tab-' + escapeHtml(vehicle.id) + '" class="vehicle-tab" type="button" role="tab" aria-selected="' + selected + '" tabindex="' + (selected ? '0' : '-1') + '" data-vehicle-tab="' + escapeHtml(vehicle.id) + '">' + escapeHtml(vehicleName(vehicle)) + '</button>';
    }).join('');
    renderActiveVehicle(vehicles.find(function (vehicle) { return vehicle.id === activeVehicleId; }));
  }

  function openPanel(name) {
    workspace.querySelectorAll('[data-soh-panel], [data-event-panel]').forEach(function (panel) { panel.hidden = true; });
    var panel = workspace.querySelector(name === 'soh' ? '[data-soh-panel]' : '[data-event-panel]');
    if (panel) {
      panel.hidden = false;
      var first = panel.querySelector('input:not([type="hidden"]), select, textarea');
      if (first) first.focus();
    }
  }

  function editEvent(id) {
    var item = (memberData.serviceEvents || []).find(function (event) { return event.id === id; });
    if (!item) return;
    var form = workspace.querySelector('[data-service-event-form]');
    form.elements.id.value = item.id;
    form.elements.eventType.value = item.eventType;
    form.elements.occurredAt.value = item.occurredAt;
    form.elements.mileage.value = item.mileage == null ? '' : item.mileage;
    form.querySelectorAll('input[name="campaigns"]').forEach(function (input) {
      input.checked = (item.campaigns || []).indexOf(input.value) !== -1;
    });
    form.elements.serviceProviderId.value = item.serviceProviderId || '';
    form.elements.serviceProviderName.value = item.serviceProviderName || '';
    form.elements.serviceProviderPostcode.value = item.serviceProviderPostcode || '';
    form.elements.serviceProviderAuthorised.checked = item.serviceProviderAuthorised === true;
    form.querySelector('[data-service-provider-lookup]').value = item.serviceProviderName ? item.serviceProviderName + (item.serviceProviderPostcode ? ' — ' + item.serviceProviderPostcode : '') : '';
    form.elements.finalFixAt.value = item.finalFixAt || '';
    updateResolutionDays(form);
    form.elements.courtesyVehicleOffered.value = item.courtesyVehicleOffered || '';
    form.elements.courtesyVehicleProvided.value = item.courtesyVehicleProvided || '';
    form.elements.partsDelay.value = item.partsDelay || '';
    form.elements.goodwillPayment.checked = item.goodwillPayment === true;
    form.elements.milesDrivenWhilstFaulty.value = item.milesDrivenWhilstFaulty == null ? '' : item.milesDrivenWhilstFaulty;
    form.elements.warrantyCover.value = item.warrantyCover || '';
    form.elements.disputeStatus.value = item.disputeStatus || '';
    form.elements.executiveOfficeAcknowledgedAt.value = item.executiveOfficeAcknowledgedAt || '';
    form.elements.executiveOfficeRepliedAt.value = item.executiveOfficeRepliedAt || '';
    form.elements.executiveOfficeOutcome.value = item.executiveOfficeOutcome || '';
    form.elements.executiveOfficeSatisfied.value = item.executiveOfficeSatisfied || '';
    form.elements.jlrCaseReference.value = item.jlrCaseReference || '';
    syncExecutiveOfficeFields(form);
    form.elements.title.value = item.title;
    form.elements.description.value = item.description || '';
    form.elements.status.value = item.status;
    form.querySelector('[data-event-form-title]').textContent = item.eventType === 'executive-office-contact' ? 'Edit Executive Office contact' : 'Edit service event or fault';
    openPanel('event');
  }

  function editSOH(id) {
    var item = (memberData.batteryReadings || []).find(function (reading) { return reading.id === id; });
    if (!item) return;
    var form = workspace.querySelector('[data-soh-update-form]');
    var battery = item.battery || {};
    form.elements.id.value = item.id;
    form.elements.vehicleId.value = item.vehicleId;
    form.elements.soh.value = battery.stateOfHealth == null ? '' : battery.stateOfHealth;
    form.elements.sohDate.value = battery.measuredAt || '';
    form.elements.sohMileage.value = battery.mileageAtMeasurement == null ? '' : battery.mileageAtMeasurement;
    form.elements.sohSource.value = battery.source || '';
    form.querySelector('[data-soh-save]').textContent = 'Save reading';
    openPanel('soh');
  }

  function deleteRecord(kind, id) {
    var confirmation = window.prompt('This is a soft delete. Type DELETE to confirm.');
    if (confirmation !== 'DELETE') return;
    var endpoint = kind === 'soh' ? '/api/delete-soh' : '/api/delete-service-event';
    Promise.resolve(window.ipaceGetIdentityToken ? window.ipaceGetIdentityToken() : '').then(function (token) {
      return fetch(endpoint, {
        method: 'POST',
        headers: authHeaders({
          'Content-Type': 'application/json',
          Authorization: 'Bearer ' + token
        }),
        body: JSON.stringify({ id: id, confirmation: confirmation })
      });
    }).then(function (response) {
      return response.json().catch(function () { return {}; }).then(function (data) {
        if (!response.ok || !data.ok) throw new Error(data.error || 'Could not delete record');
      });
    }).then(function () { return window.ipaceRefreshMemberData(); }).catch(function (error) { window.alert(error.message || 'Could not delete record.'); });
  }

  function dateIsFuture(value) {
    return !!value && value > todayString();
  }

  function validateNotFutureDates(form) {
    var valid = true;
    form.querySelectorAll('input[type="date"][data-not-future]').forEach(function (input) {
      var error = input.parentNode.querySelector('[role="alert"]');
      var future = dateIsFuture(input.value);
      input.setAttribute('aria-invalid', future ? 'true' : 'false');
      if (error) error.hidden = !future;
      if (future && valid) {
        input.focus();
        valid = false;
      }
    });
    return valid;
  }

  workspace.addEventListener('click', function (event) {
    var tab = event.target.closest('[data-vehicle-tab]');
    var open = event.target.closest('[data-open-panel]');
    var close = event.target.closest('[data-close-panel]');
    var edit = event.target.closest('[data-edit-event]');
    var editSOHButton = event.target.closest('[data-edit-soh]');
    var remove = event.target.closest('[data-delete-record]');
    if (tab) {
      activeVehicleId = tab.dataset.vehicleTab;
      render();
      Array.from(workspace.querySelectorAll('[data-vehicle-tab]')).find(function (item) {
        return item.dataset.vehicleTab === activeVehicleId;
      }).focus();
    } else if (open) {
      if (open.dataset.openPanel === 'event') {
        var form = workspace.querySelector('[data-service-event-form]');
        form.reset();
        form.elements.vehicleId.value = activeVehicleId;
        updateResolutionDays(form);
        hideServiceProviderSuggestions(form);
        form.querySelector('[data-event-form-title]').textContent = 'Add Executive Office contact';
        syncExecutiveOfficeFields(form);
      } else if (open.dataset.openPanel === 'soh') {
        var sohForm = workspace.querySelector('[data-soh-update-form]');
        sohForm.reset();
        sohForm.elements.id.value = '';
        sohForm.elements.vehicleId.value = activeVehicleId;
        sohForm.querySelector('[data-soh-save]').textContent = 'Save reading';
      }
      openPanel(open.dataset.openPanel);
    } else if (close) {
      var panel = workspace.querySelector(close.dataset.closePanel === 'soh' ? '[data-soh-panel]' : '[data-event-panel]');
      if (panel) {
        hideServiceProviderSuggestions(panel);
        panel.hidden = true;
      }
    } else if (edit) {
      editEvent(edit.dataset.editEvent);
    } else if (editSOHButton) {
      editSOH(editSOHButton.dataset.editSoh);
    } else if (remove) {
      deleteRecord(remove.dataset.deleteRecord, remove.dataset.recordId);
    }
  });

  workspace.addEventListener('keydown', function (event) {
    var tab = event.target.closest('[data-vehicle-tab]');
    if (!tab || (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight')) return;
    var tabs = Array.from(workspace.querySelectorAll('[data-vehicle-tab]'));
    var offset = event.key === 'ArrowRight' ? 1 : -1;
    var next = tabs[(tabs.indexOf(tab) + offset + tabs.length) % tabs.length];
    event.preventDefault();
    next.click();
  });

  workspace.addEventListener('change', function (event) {
    var form = event.target.closest('[data-service-event-form]');
    if (!form) return;
    if (event.target.matches('[data-service-provider-lookup]')) {
      syncServiceProviderFields(form, true);
    }
    if (event.target.name === 'eventType') syncExecutiveOfficeFields(form);
    if (event.target.name === 'occurredAt' || event.target.name === 'finalFixAt') {
      updateResolutionDays(form);
    }
  });

  workspace.addEventListener('input', function (event) {
    var form = event.target.closest('[data-service-event-form]');
    if (form && event.target.matches('[data-service-provider-lookup]')) {
      renderServiceProviderSuggestions(form);
    }
  });

  workspace.addEventListener('click', function (event) {
    var choice = event.target.closest('[data-service-provider-choice]');
    if (!choice) return;
    var form = choice.closest('[data-service-event-form]');
    var provider = findServiceProviderByID(choice.dataset.serviceProviderChoice);
    if (!form || !provider) return;
    selectServiceProvider(form, provider);
  });

  workspace.addEventListener('pointerdown', function (event) {
    var choice = event.target.closest('[data-service-provider-choice]');
    if (!choice) return;
    var form = choice.closest('[data-service-event-form]');
    var provider = findServiceProviderByID(choice.dataset.serviceProviderChoice);
    if (!form || !provider) return;
    event.preventDefault();
    selectServiceProvider(form, provider);
  });

  workspace.addEventListener('focusout', function (event) {
    if (!event.target.matches('[data-service-provider-lookup]')) return;
    var form = event.target.closest('[data-service-event-form]');
    window.setTimeout(function () {
      var active = document.activeElement;
      if (form && !(active && (active.matches('[data-service-provider-lookup]') || active.matches('[data-service-provider-choice]')))) hideServiceProviderSuggestions(form);
    }, 0);
  });

  workspace.addEventListener('keydown', function (event) {
    if (!event.target.matches('[data-service-provider-lookup]')) return;
    var form = event.target.closest('[data-service-event-form]');
    if (!form) return;
    var choices = Array.from(form.querySelectorAll('[data-service-provider-choice]'));
    if (event.key === 'Escape') {
      hideServiceProviderSuggestions(form);
      return;
    }
    if (!choices.length || (event.key !== 'ArrowDown' && event.key !== 'ArrowUp' && event.key !== 'Enter')) return;
    if (event.key === 'Enter') {
      var activeChoice = choices.find(function (choice) { return choice.getAttribute('aria-selected') === 'true'; });
      if (!activeChoice) return;
      event.preventDefault();
      selectServiceProvider(form, findServiceProviderByID(activeChoice.dataset.serviceProviderChoice));
      return;
    }
    event.preventDefault();
    var currentIndex = choices.findIndex(function (choice) { return choice.getAttribute('aria-selected') === 'true'; });
    setActiveServiceProviderSuggestion(form, currentIndex + (event.key === 'ArrowDown' ? 1 : -1));
  });

  workspace.addEventListener('submit', function (event) {
    var form = event.target.closest('[data-service-event-form]');
    if (!form) return;
    event.preventDefault();
    var status = form.querySelector('[data-service-event-status]');
    var button = form.querySelector('button[type="submit"]');
    var payload = {};
    syncServiceProviderFields(form, false);
    new FormData(form).forEach(function (value, key) {
      if (key === 'campaigns') {
        if (!payload[key]) payload[key] = [];
        payload[key].push(value);
      } else {
        payload[key] = value;
      }
    });
    payload.serviceProviderAuthorised = form.elements.serviceProviderAuthorised.checked;
    payload.goodwillPayment = form.elements.goodwillPayment.checked;
    if (!validateNotFutureDates(form)) {
      if (status) status.textContent = 'Check the highlighted date before saving.';
      return;
    }
    button.disabled = true;
    status.textContent = 'Saving record...';
    Promise.resolve(window.ipaceGetIdentityToken ? window.ipaceGetIdentityToken() : '').then(function (token) {
      return fetch('/api/upsert-service-event', {
        method: 'POST',
        headers: authHeaders({
          'Content-Type': 'application/json',
          Authorization: 'Bearer ' + token
        }),
        body: JSON.stringify(payload),
      });
    }).then(function (response) {
      return response.json().catch(function () { return {}; }).then(function (data) {
        if (!response.ok || !data.ok) throw new Error(data.error || 'Could not save record');
      });
    }).then(function () {
      status.textContent = 'Record saved. Refreshing history...';
      return window.ipaceRefreshMemberData();
    }).catch(function (error) {
      status.textContent = error.message || 'Could not save the record.';
    }).finally(function () {
      button.disabled = false;
    });
  });

  document.addEventListener('member:data', function (event) {
    if (!event.detail || !event.detail.container.contains(workspace)) return;
    memberData = event.detail.data;
    render();
  });

  // A fast member response can arrive before this deferred script runs.
  // Reuse the verified snapshot that member-auth sets before dispatching.
  var authContainer = workspace.closest('[data-auth-container]');
  if (authContainer && authContainer.dataset.memberData) {
    memberData = JSON.parse(authContainer.dataset.memberData);
    render();
  }

  fetch('/assets/data/jaguar-uk-service-providers.json', { headers: { Accept: 'application/json' } })
    .then(function (response) {
      if (!response.ok) throw new Error('Could not load service providers');
      return response.json();
    })
    .then(function (data) {
      serviceProviders = Array.isArray(data.providers) ? data.providers : [];
      workspace.dataset.serviceProvidersReady = 'true';
      workspace.querySelectorAll('[data-service-event-form]').forEach(function (form) {
        if (form.querySelector('[data-service-provider-lookup]').value) {
          renderServiceProviderSuggestions(form);
        }
      });
    })
    .catch(function () {
      serviceProviders = [];
      workspace.dataset.serviceProvidersReady = 'failed';
    });
})();
