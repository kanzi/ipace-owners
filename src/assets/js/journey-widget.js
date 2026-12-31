(function () {
  'use strict';

  var engine = window.ipaceJourneys;
  var periods = {before: 'Before the limit', after: 'Already limited', unknown: 'Limit status unknown'};
  function capLabel(g) {
    if (g.capLimit === undefined) return periods[g.period] || periods.unknown;
    return g.capLimit === 100 ? 'No limit (100%)' : g.capLimit ? fmt(g.capLimit) + '% cap' : periods.unknown;
  }
  function fmt(value) {
    return Number(value).toLocaleString('en-GB', {maximumFractionDigits: 1});
  }
  function count(n, word) { return fmt(n) + ' ' + word + (n === 1 ? '' : 's'); }
  function duration(seconds) {
    var minutes = Math.round(seconds / 60);
    return Math.floor(minutes / 60) + 'h ' + minutes % 60 + 'm';
  }
  function breakReport(report, modelYear, minimum) {
    if (!report.assessed && !report.missing) return '';
    var missing = report.missing ? '<p>Import the original files to check stop times for ' +
      count(report.missing,'journey') + '. We don’t save those times.</p>' : '';
    if (!report.assessed) return missing;
    var focus = report.newlyAffected > 0 && report.newlyAffected < report.assessed;
    var labels = ['13 A socket (2.3 kW)', '7 kW AC', '11 kW AC (three-phase)', '50 kW DC', '100–150 kW DC'];
    return '<p>We assume a working charger is available at every stop, including your destination. Starting at 90%, ' + count(report.assessed,'return journey') +
      ' would need a top-up to meet your target. We checked ' + count(report.stops,'break') + ' to see if you could get back with your chosen reserve without stopping for longer.</p>' +
      (minimum ? '<p>We only count stops where you could add at least ' + fmt(minimum) + '% of the battery. Change this in Charging Costs.</p>' : '') +
      (focus ? '<p>The last column shows the ' + fmt(report.newlyAffected) + ' journeys affected by the limit.</p>' : '') +
      '<table class="journey-arrivals"><caption>Journeys covered by charging during breaks</caption>' +
      '<thead><tr><th scope="col">Charger</th><th scope="col">All top-ups</th>' + (focus ? '<th scope="col">New top-ups</th>' : '') + '</tr></thead><tbody>' +
      report.rates.map(function (charger,i) {
        if (charger.kw === 11 && !(Number(modelYear) >= 2021)) return '';
        return '<tr><th scope="row">' + labels[i] + '<br><small>' + fmt(charger.example) + ' kWh in 15 min</small></th><td>' +
          fmt(charger.covered) + ' of ' + fmt(report.assessed) + '</td>' +
          (focus ? '<td>' + fmt(charger.newlyCovered) + ' of ' + fmt(report.newlyAffected) + '</td>' : '') + '</tr>';
      }).join('') + '</tbody></table>' + missing +
      '<p class="journey-note">The 15-minute examples start at 20%. For your stops we use the estimated charge on arrival and stop at 90%. ' +
      'We allow 10% losses. Rapid charging ramps up over two minutes in this model, then slows as the battery fills. ' +
      'Cold weather can slow it further. We can’t tell whether you actually charged.</p>';
  }
  function speedUnit(unit) { return unit === 'mi' ? 'mph' : 'km/h'; }
  function sum(g, key) {
    return g.bands.reduce(function (n, b) { return n + b[key]; }, 0);
  }
  function energy(b) {
    var parts = [];
    if (b.energyCount) parts.push(fmt(b.energyWh / 1000) + ' kWh' + (b.energyCount === b.count ? '' : ' over ' + fmt(b.energyCount) + ' trips'));
    if (b.modelWh) parts.push(fmt(b.modelWh / 1000) + ' kWh estimated');
    return parts.join(' + ') || 'No energy data';
  }
  function groupReport(g, unit) {
    var trips = sum(g, 'count');
    var divisor = unit === 'mi' ? engine.mile : 1;
    var edges = [0].concat(engine.limits.map(function (n) { return fmt(n * engine.mile / divisor); }));
    var totalMetres = sum(g, 'metres');
    var totalSeconds = sum(g, 'seconds');
    var energyTotal = energy({count:trips, energyCount:sum(g, 'energyCount'), energyWh:sum(g, 'energyWh'), modelWh:sum(g, 'modelWh')});
    var speeds = g.slow + g.middle + g.fast;
    var slow = fmt(20 * engine.mile / divisor), fast = fmt(45 * engine.mile / divisor);
    var speedContext = speeds ? '<h5>Recorded average trip speeds</h5><p>' + fmt(g.slow) + ' below ' + slow + ' · ' +
      fmt(g.middle) + ' from ' + slow + ' to under ' + fast + ' · ' + fmt(g.fast) + ' at least ' + fast + ' ' + speedUnit(unit) + '</p>' : '';
    var regenCount = sum(g, 'regenCount');
    var regen = regenCount ? '<p>' + fmt(sum(g, 'regenWh') / 1000) + ' kWh regenerated across ' + fmt(regenCount) + ' trips. Shown separately.</p>' : '';
    var bands = g.bands.map(function (b, i) {
      var label = edges[i] + (i === 4 ? '+' : '–' + edges[i+1]) + ' ' + unit;
      var distance = b.metres / 1000 / divisor;
      return '<li><div class="journey-distribution"><strong>' + label + '</strong><meter aria-label="' + label + '" min="0" max="' + trips + '" value="' + b.count + '"></meter><b>' +
        fmt(b.count) + '</b></div>' + (b.count ? '<p>' + fmt(distance) + ' ' + unit + ' · ' + duration(b.seconds) + ' · ' +
          fmt(distance * 3600 / b.seconds) + ' ' + speedUnit(unit) + ' avg · ' + energy(b) + (b.regenCount ? ' · ' + fmt(b.regenWh / 1000) + ' kWh recovered' : '') + '</p>' : '') + '</li>';
    }).join('');
    return '<section class="journey-group"><h4>' + capLabel(g) + '</h4>' +
      '<div class="journey-numbers"><div><strong>' + fmt(g.extraDays) + ' of ' + fmt(g.days) + '</strong>days needing a top-up only at 90%</div>' +
      '<div><strong>' + fmt(g.extraTrips) + ' of ' + fmt(trips) + '</strong>trips needing a top-up only at 90%</div></div>' +
      '<p>' + count(g.longDays, 'day') + ' and ' + count(g.longTrips, 'trip') + ' would need a top-up even from full to keep this reserve.</p>' +
      (g.capLimit && g.capLimit < 100 ? '<p>The recorded limit describes these trips. The comparison still uses 100% and 90%.</p>' : '') +
      '<h5>Trips by distance</h5><p>' + fmt(totalMetres / 1000 / divisor) + ' ' + unit + ' in ' + duration(totalSeconds) +
      ' · ' + fmt(totalMetres * 3.6 / totalSeconds / divisor) + ' ' + speedUnit(unit) + ' avg · ' + energyTotal + '</p>' + regen +
      '<ul class="journey-bands">' + bands + '</ul>' + speedContext + '</section>';
  }
  function arrivals(full,capped,unit) {
    var factor = unit === 'mi' ? 1 : engine.mile;
    var ten = fmt(10*factor), twenty = fmt(20*factor), forty = fmt(40*factor);
    var labels = [forty + ' or more', twenty + ' to under ' + forty,
      'Over ' + ten + ' to under ' + twenty, '0 to ' + ten, 'Couldn’t finish'];
    return '<table class="journey-arrivals"><caption>Range left without charging (' + unit + ')</caption>' +
      '<thead><tr><th scope="col">Range left</th><th scope="col">Start at 100%</th><th scope="col">Start at 90%</th></tr></thead><tbody>' +
      labels.map(function (label,i) {
        return '<tr><th scope="row">' + label + '</th><td>' + fmt(full.arrivals[i]) + '</td><td>' +
          fmt(capped.arrivals[i]) + '</td></tr>';
      }).join('') + '</tbody></table>';
  }

  function chargeReport(values, noun, aggregate) {
    if (!values || !values[0]) return '';
    noun = noun || 'return journeys';
    return '<div class="journey-range"><h4>10% charge reserve on arrival</h4><p>To keep 10% of your starting charge, ' +
      fmt(values[2]) + ' of ' + fmt(values[0]) + ' ' + noun + ' would need a top-up starting at 90%, compared with ' +
      fmt(values[1]) + ' starting at 100%. That’s ' + fmt(values[2]-values[1]) + ' more.</p></div>' +
      (aggregate ? '<p class="journey-note">Only summaries with a 10% reserve comparison are included.</p>' : '');
  }

  function impactHeadline(total,noun,full,capped,target) {
    var extra = capped - full;
    var headline = extra ? count(extra,'new ' + noun) +
      (extra === 1 ? ' now needs a top-up' : ' now need top-ups') + ' under the 90% cap' :
      'No additional top-ups across ' + count(total,noun);
    return '<div class="journey-impact"><h3>' + headline + '</h3>' +
      '<p>To finish' + (target ? ' with ' + target + ' left' : '') + ', ' + fmt(full) +
      ' would need a top-up from a full charge and ' + fmt(capped) + ' with the 90% cap.</p></div>';
  }

  function homeReport(home,unit,range,reserve) {
    var intro = '<p>We aim to get you home with <b>' + fmt(reserve) + '% charge left</b> to ease range anxiety and leave enough for an essential local trip or two. ' +
      'At your estimated full range, that’s about <b>' + fmt(range * reserve / 100) + ' ' + unit +
      '</b> of estimated range. Actual range varies.</p>';
    if (!home) return intro + '<p>To estimate a direct drive home, we need an export with addresses, energy use and a clear most frequent starting address.</p>';
    function fraction(n,total,word) {
      var pct = 100 * n / total;
      var percent = pct > 0 && pct < 0.1 ? 'under 0.1' : pct < 100 && pct > 99.9 ? 'over 99.9' : fmt(pct);
      return fmt(n) + ' of ' + count(total,word) + ' (' + percent + '%)';
    }
    function destinations(g) {
      if (g.total === 1) return '<p>' + (g.full ? 'The only destination would need a top-up at both 100% and 90%.' :
        g.capped ? 'The only destination would need a top-up at 90% but would be within reach at 100%.' :
          'You could get there and back on one charge at both 100% and 90%.') + '</p>';
      var extra = g.capped - g.full;
      return '<p><strong>With a 90% capacity limit, you’d need to charge on a round trip to ' +
        fraction(g.capped,g.total,'destination') + '.</strong> At 100%, that figure would be ' + fmt(g.full) + '. ' +
        (extra ? 'That means ' + count(extra,'additional destination') + ' under the cap.' : 'The cap makes no difference to this count.') + '</p>';
    }
    function visits(g) {
      return 'You’d need a top-up on ' + fraction(g.capped,g.total,'visit') + ' at 90%, compared with ' + fmt(g.full) + ' at 100%.';
    }
    var threshold = unit === 'mi' ? '50 miles' : '80.47 km (50 miles)';
    var longer = '<h4>Destinations over ' + threshold + ' from home</h4>';
    if (home.long.total) {
      longer += destinations(home.long);
      if (home.visits.total > home.long.total) longer += '<p><strong>Counting repeat visits</strong> · ' + visits(home.visits) + '</p>';
      if (home.frequent && home.long.total > 1) longer += '<p><strong>Your most visited long-distance destination</strong> · ' + visits(home.frequent) + '</p>';
    } else {
      longer += '<p>' + (home.measured ? 'No recorded outward distance exceeded this threshold.' :
        'We need recorded distances to identify longer drives.') + '</p>';
    }
    return longer + '<h4>All destinations</h4>' + destinations(home.all) + intro +
      '<p class="journey-note">We treat your most frequent starting address as home and double the energy used on each direct outward drive. ' +
      'For each destination we use its most demanding drive in that group. For visits we assess each drive separately. ' +
      'Only drives with a recorded distance qualify for the longer group. This estimate stays on your device.</p>';
  }

  function returnReport(values,unit,full,noun) {
    if (!values || !values[0]) return '';
    return '<table class="journey-arrivals journey-reserves"><caption>How many journeys need charging? · ' +
      count(values[0],noun || 'return journey') + '</caption><thead><tr><th scope="col">Arrival reserve</th>' +
      '<th scope="col">At 100%</th><th scope="col">At 90%</th><th scope="col">Additional top-ups</th></tr></thead><tbody>' +
      [40,20,10,0].map(function (miles,i) {
        var label = miles ? fmt(unit === 'mi' ? miles : miles * engine.mile) + ' ' + unit : 'Battery depleted';
        var extra = values[i+1];
        return '<tr><th scope="row">' + label + '</th><td>' + (full ? fmt(full[i]) : '—') +
          '</td><td>' + (full ? fmt(full[i] + extra) : '—') + '</td><td><strong>' + fmt(extra) + '</strong></td></tr>';
      }).join('') + '</tbody></table><p class="journey-note">' +
      (full ? 'The last row shows when you’d run out of charge. Plan to arrive with a reserve. The last column is the difference. A larger reserve can mean more journeys already need a top-up at 100%.' :
        'Older summaries only recorded additional top-ups. The two totals are unavailable.') + '</p>';
  }

  function report(summary) {
    var unit = summary.unit === 'mi' ? 'mi' : 'km';
    var range = summary.range;
    var days = summary.groups.reduce(function (n,g) { return n + g.days; }, 0);
    var affected = summary.groups.reduce(function (n,g) { return n + g.extraDays; }, 0);
    var already = summary.groups.reduce(function (n,g) { return n + g.longDays; }, 0);
    var reserve = summary.dailyReserve;
    return '<div class="journey-range"><h3>On ' + fmt(affected) + ' of ' + count(days,'driving day') +
      ', you’d need a top-up only because of the 90% limit</h3>' +
      '<p>To finish with ' + fmt(reserve) + '% left (about ' + fmt(range * reserve / 100) + ' ' + unit + '), you’d need to charge on ' +
      count(already + affected,'day') + ' starting at 90%, compared with ' + fmt(already) + ' starting at 100%.</p>' +
      '<p>Distance before reaching your reserve</p>' +
      '<p>From 100% <strong>' + fmt(range * (100 - reserve) / 100) + ' ' + unit + '</strong></p>' +
      '<p>From 90% <strong>' + fmt(range * (90 - reserve) / 100) + ' ' + unit + '</strong></p></div>' +
      '<p>We add up trips that started on the same calendar day and assume no charging along the way. Change your daily reserve in Adjust assumptions.</p>' +
      '<p class="journey-note">' + (summary.consumptionTenths ? 'Energy estimates use ' + fmt(summary.consumptionTenths / 10) + ' kWh per 100 ' + unit + '. ' : '') + (summary.speed ? 'Estimate using ' + fmt(summary.speed) + ' ' + speedUnit(unit) + ' for trips without distance. Short and long trips may have very different speeds.' : 'Distances from your export.') +
      ' Energy totals use exported kWh or distance × reported consumption. Regeneration is not deducted again.</p>' +
      summary.groups.map(function (g) { return groupReport(g, unit); }).join('');
  }

  async function request(path, method, body, receipt) {
    var token = await window.ipaceGetIdentityToken();
    if (!token) throw new Error('Sign in again to continue.');
    var headers = { Authorization: 'Bearer ' + token };
    if (receipt) headers['X-Journey-Receipt'] = receipt;
    if (body) headers['Content-Type'] = 'application/json';
    var response = await fetch(path, {method: method, headers: headers, cache: 'no-store', body: body && JSON.stringify(body)});
    if (response.status === 409) throw new Error('Saved journeys changed. Refresh and add your files again.');
    if (!response.ok) throw new Error('Check your connection and sign-in, then try again.');
    return response.json();
  }

  window.ipaceJourneyWidget = function (root, id, battery, modelYear) {
    root.append(document.getElementById('journey-template').content.cloneNode(true));
    function get(selector) { return root.querySelector(selector); }
    // The independent Support release supplies the shared dialog; avoid a dead
    // control while it is absent. Never attach a journey, vehicle ID or preview.
    get('[data-report-bug]').hidden = !document.querySelector('[data-support-dialog]');
    var form = get('.journey-form'), fields = {}, files = get('#journey-files'), status = get('[data-status]');
    form.querySelectorAll('[data-setting]').forEach(function (field) { fields[field.dataset.setting] = field; });
    var saved = get('[data-saved]'), preview = get('[data-preview]'), result = get('[data-result]');
    var endpoint = '/api/member/journeys', path = endpoint + '?vehicleId=' + encodeURIComponent(id);
    var data, summary, options, loaded = false, busy = false;
    var rows = [], batches = [], revision = '', secret, queue = Promise.resolve();
    var drop = get('[data-drop]'), list = get('[data-batches]'), warning = get('[data-import-error]');
    var dateFormat = new Intl.DateTimeFormat('en-GB', {dateStyle:'medium', timeStyle:'short', timeZone:'UTC'});
    var explorer = get('[data-scenarios]');
    var daily = get('#j-daily-reserve'), healthInput = get('#j-health'), basis = get('#j-basis');
    var latest = battery && battery.stateOfHealth != null ? Number(battery.stateOfHealth) : NaN;
    var hasReading = latest >= 0 && latest <= 100, healthTouched = false, healthRequested = false, sliderRecalc = false;
    if (hasReading) {
      healthInput.defaultValue = String(latest);
      var measured = battery.measuredAt ? ' on ' + battery.measuredAt : '';
      get('#j-health-source').textContent = 'Latest reading: ' + fmt(latest) + '%' + measured + '. Adjusting this won’t change your record.';
    } else {
      get('#j-health-source').textContent = 'No SoH reading saved. We’ve assumed 95% for illustration. Adjust this to match your battery.';
    }
    // Request only the public snapshot, without transmitting selected vehicle
    // identifiers, model year, private values, auth credentials or source files.
    // Never replace a real reading, manually changed slider or completed result.
    function loadHealthSuggestion() {
      if (hasReading || healthRequested) return;
      healthRequested = true;
      fetch('/api/public-stats?v=7', {credentials:'omit', referrerPolicy:'no-referrer'})
        .then(function (response) {
          if (!response.ok) throw new Error('Public statistics unavailable');
          return response.json();
        }).then(function (stats) {
          if (!root.isConnected || healthTouched || summary) return;
          var suggestion = engine.sohSuggestion(stats, modelYear);
          if (suggestion.scope === 'illustrative') return;
          var scope = suggestion.scope === 'model-year' ? 'MY' + String(modelYear) : 'all model years';
          healthInput.defaultValue = String(suggestion.value);
          healthInput.value = String(suggestion.value);
          get('#j-health-source').textContent = 'No SoH reading saved. Starting estimate: ' + fmt(suggestion.value) +
            '% (' + suggestion.measure + ' of ' + fmt(suggestion.count) + ' cars, ' + scope +
            '). Voluntary member readings, not a measurement of your battery. Adjust to suit your car.';
          suggest();
          showHealth();
        }).catch(function () { /* Keep the explicit illustrative fallback. */ });
    }
    healthInput.addEventListener('input', function () { healthTouched = true; });
    var adjust = get('[data-adjust]');
    var expand = get('[data-expand-results]');
    var panels = Array.from(preview.querySelectorAll('details:not([data-impact])'));
    function syncExpand() {
      var allOpen = panels.every(function (panel) { return panel.hidden || panel.open; });
      expand.textContent = allOpen ? 'Collapse all sections' : 'Expand all sections';
    }
    function setExpanded(open) {
      panels.forEach(function (panel) { panel.open = open && !panel.hidden; });
      syncExpand();
    }
    panels.forEach(function (panel) { panel.addEventListener('toggle',syncExpand); });
    expand.addEventListener('click', function () {
      setExpanded(panels.some(function (panel) { return !panel.hidden && !panel.open; }));
    });
    root.addEventListener('click', function (event) {
      if (!event.target.closest('[data-adjust-link]')) return;
      event.preventDefault();
      adjust.hidden = false;
      adjust.open = true;
      adjust.querySelector('summary').focus({preventScroll:true});
      adjust.scrollIntoView({block:'start'});
    });
    var averages, edited = {}, source = {};
    function suggest() {
      if (!data || !data.trips.length) return;
      var factor = fields.unit.value === 'mi' ? engine.mile : 1;
      var consumption = Math.round((averages.kwhPerKm || 0.4 / engine.mile) * factor * 1000) / 10;
      if (!edited.speed) {
        fields.speed.value = data.needsSpeed ? Math.round((averages.kmh || 30 * engine.mile) / factor) : '';
        source.speed = averages.kmh ? 'from journeys' : 'assumed';
      }
      if (!edited.consumption) {
        fields.consumption.value = fields.consumption.disabled || edited.range ? '' : consumption;
      }
      if (!edited.range) {
        var rate = +fields.consumption.value || consumption;
        var capacity = +get('#j-capacity').value;
        var health = basis.value === 'new' ? 100 : +healthInput.value;
        var estimate = Math.round(capacity * health / rate);
        if (estimate < 10 || estimate > +fields.range.max) {
          rate = 40 * factor / engine.mile;
          estimate = Math.round(capacity * health / rate);
          source.range = 'illustrative consumption';
        } else {
          source.range = edited.consumption && fields.consumption.value ? 'your consumption' :
            averages.kwhPerKm ? 'journey consumption' : 'illustrative consumption';
        }
        fields.range.value = estimate;
        source.rate = rate;
      }
    }
    function describeAssumptions() {
      var unit = options.unit;
      var rangeSource = edited.range ? source.range :
        source.range + ' of ' + fmt(source.rate) + ' kWh/100 ' + unit;
      var parts = ['Full range ' + fmt(options.range) + ' ' + unit + ' (' + rangeSource + ')',
        fmt(+get('#j-capacity').value) + ' kWh when new',
        fmt(+healthInput.value) + '% battery health (' + (healthTouched ? 'your setting' : hasReading ? 'latest reading' : 'estimate') + ')'];
      if (options.speed) parts.push(fmt(options.speed) + ' ' + speedUnit(unit) + ' for missing distances (' + source.speed + ')');
      if (options.consumption && (edited.range || options.consumption !== source.rate)) parts.push(fmt(options.consumption) + ' kWh/100 ' + unit + ' for missing energy (' +
        (edited.consumption ? source.consumption : averages.kwhPerKm ? 'from journeys' : 'assumed') + ')');
      get('[data-assumptions]').textContent = parts.join(' · ');
    }
    function effectiveRange() {
      return engine.fullRange(+fields.range.value, +healthInput.value, basis.value);
    }
    function showHealth() {
      var health = +healthInput.value;
      healthInput.previousElementSibling.querySelector('output').textContent = fmt(health) + '%';
      var range = effectiveRange();
      var reserveLabel = daily.value + '%' + (range && fields.range.validity.valid ?
        ' (about ' + fmt(range * +daily.value / 100) + ' ' + fields.unit.value + ')' : '');
      daily.previousElementSibling.querySelector('output').textContent = reserveLabel;
      daily.setAttribute('aria-valuetext',reserveLabel);
      get('[data-health-report]').textContent = 'At ' + fmt(health) + '% SoH, a 90% charge gives you ' +
        fmt(health * 0.9) + '% of the original usable capacity.' +
        (range && fields.range.validity.valid ? ' Estimated range: ' + fmt(range) + ' ' + fields.unit.value +
          ' at full charge and ' + fmt(range * 0.9) + ' ' + fields.unit.value + ' at 90%.' : '');
      get('#journey-range-note').textContent = 'Clear for an automatic estimate. ' + (basis.value === 'new' ?
        'We scale your range when new by SoH once, then apply the charge limit.' :
        'Use actual range before the charge cap. Today’s range already reflects battery wear.');
    }
    function compareLimits() {
      clearPayload();
      var capacity = get('#j-capacity'), reserve = get('#j-reserve'), custom = get('#j-custom');
      var home = get('#j-home'), away = get('#j-away'), output = get('[data-energy-report]');
      var energyHeadline = get('[data-energy-headline]'), repeat = get('[data-repeat]');
      var power = get('#j-power'), limit = +get('#j-limit').value;
      var bespoke = reserve.value === 'custom';
      get('[data-custom-reserve]').hidden = !bespoke;
      if (!summary) return;
      var breakdown = get('[data-breakdown]');
      var homePanel = get('[data-home-panel]'), breakPanel = get('[data-break-panel]');
      var arrivalPanel = get('[data-arrival-panel]'), methodPanel = get('[data-method-panel]');
      homePanel.hidden = breakPanel.hidden = arrivalPanel.hidden = methodPanel.hidden = true;
      breakdown.replaceChildren();
      delete summary.returns;
      delete summary.distanceFull;
      delete summary.arrivalCharge10;
      repeat.replaceChildren();
      output.replaceChildren();
      if (!capacity.value || !capacity.validity.valid || (bespoke && !custom.validity.valid)) {
        energyHeadline.textContent = 'Enter a valid battery capacity and a reserve of at least 1 ' + options.unit + ' to compare journeys.';
        get('[data-save]').disabled = true;
        return;
      }
      get('[data-save]').disabled = !loaded || !secret || data.trips.length > 30000;
      var factor = options.unit === 'mi' ? engine.mile : 1;
      var fraction = reserve.value === 'charge10' ? 0.1 : reserve.value === 'charge20' ? 0.2 : 0;
      var km = fraction ? 0 : bespoke ? +custom.value * factor : +reserve.value * engine.mile;
      var label = fraction ? fmt(fraction*100) + '% of your starting charge' : fmt(km / factor) + ' ' + options.unit;
      var topUp = get('#j-minimum'), hint = get('#j-minimum-hint');
      var minimum = topUp.validity.valid ? +topUp.value : 0;
      var model = engine.compareReturns(data,options,+capacity.value,+healthInput.value,km,fraction,minimum);
      var scenarios = model.scenarios, full = scenarios[0], capped = scenarios[1];
      var noun = model.linked ? 'return journey' : 'individual trip';
      var total = model.counts[0];
      if (!total) {
        energyHeadline.textContent = 'No complete distances. Enter an average speed to estimate missing distances.';
        return;
      }
      if (model.linked) { summary.returns = model.counts; summary.distanceFull = model.distanceFull; summary.arrivalCharge10 = model.arrivalCharge10; }
      energyHeadline.innerHTML = impactHeadline(total,noun,full.over,capped.over,fraction || km ? label : '');
      var coverage = model.coverage;
      var other = model.unmatched - coverage.local - coverage.outward;
      var possible = '';
      if (coverage.assessed) {
        var outcome = coverage.extra ?
          'Starting at 90% instead of 100%, you’d need to charge on ' + count(coverage.extra,'additional trip') + '.' :
          coverage.already ? 'You’d need to charge on ' + fmt(coverage.already) + ' of ' + fmt(coverage.assessed) +
            ' trips whether you started at 90% or 100%.' :
            'You could get back without charging on ' + (coverage.assessed === 1 ? 'this trip' : 'all ' + fmt(coverage.assessed) + ' trips') + ', even starting at 90%.';
        possible = '<h4>Trips without a recorded return</h4><p><strong>' + outcome + '</strong></p>' +
          '<p>We couldn’t find the drive back for ' + count(coverage.assessed,'trip') +
          '. We assumed the same energy use each way and allowed for your chosen reserve. These estimates stay out of your recorded returns and group results.</p>';
      }
      var explanation = model.linked ? '<p>We grouped ' + fmt(data.trips.length - model.unmatched) + ' of your ' +
        count(data.trips.length,'trip') + ' into ' + count(total + model.omitted,'return journey') +
        '. Each starts and ends in the area you most often leave from. It can include several stops or an overnight stay.</p>' +
        (model.unmatched ? '<p>We couldn’t confirm a round trip for the remaining ' + count(model.unmatched,'trip') + '.</p><ul>' +
          (coverage.local ? '<li>' + fmt(coverage.local) + ' started and ended within that area.</li>' : '') +
          (coverage.outward ? '<li>' + fmt(coverage.outward) + ' left the area without a matching trip back.</li>' : '') +
          (other ? '<li>' + fmt(other) + ' started elsewhere or lacked location data.</li>' : '') +
          '</ul><p>We still count these trips in daily mileage when we can work out the distance.</p>' : '') : '';
      homePanel.hidden = arrivalPanel.hidden = methodPanel.hidden = false;
      get('[data-home-report]').innerHTML = homeReport(model.home,options.unit,options.range,summary.dailyReserve);
      var stops = topUp.validity.valid ? breakReport(model.breaks, modelYear, minimum) : '';
      get('[data-break-report]').innerHTML = stops || '<p>No matched return journeys need a top-up at your selected reserve.</p>';
      breakPanel.hidden = !model.linked || !topUp.validity.valid;
      syncExpand();
      get('[data-method]').innerHTML = explanation + possible +
        (coverage.outward > coverage.assessed ? '<p>We lacked enough data to estimate the drive back for ' +
          count(coverage.outward - coverage.assessed,'outward trip') + '.</p>' : '') +
        (model.omitted ? '<p>We left out ' + count(model.omitted,'journey') + ' because the distance was missing.</p>' : '') +
        (model.estimated ? '<p>We estimated missing distance or energy use for ' + count(model.estimated,'journey') + '.</p>' : '') +
        '<p>We used ' + fmt(+healthInput.value) + '% battery health for every journey. We assumed you didn’t charge along the way because the trip data doesn’t show charging stops.</p>' +
        (fraction ? '<p>Your reserve is ' + fmt(fraction*100) + '% of the energy you start with.</p>' : '');
      breakdown.innerHTML = (model.linked ? '' : '<p>We couldn’t identify any round trips, so we compared individual trips instead.</p>') +
        returnReport(model.counts,options.unit,model.distanceFull,noun) +
        '<p>Each journey appears once in each column below. The numbers count journeys, not miles.</p>' +
        arrivals(full,capped,options.unit);
      if (!topUp.validity.valid) {
        hint.textContent = 'Enter a whole percentage from 0 to 90.';
        return;
      }
      var priced = home.value && away.value && home.validity.valid && away.validity.valid;
      var selected = scenarios.find(function (s) { return s.limit === limit; });
      function minimumTime(kwh) {
        if (!power.value || !power.validity.valid || !(kwh > 0)) return '';
        var kw = Math.min(100, +power.value);
        var minutes = Math.ceil(kwh * 60 / (kw * 0.9));
        return 'Minimum extra charging time at ' + fmt(kw) + ' kW · ' +
          (minutes >= 60 ? duration(minutes * 60) : count(minutes,'minute'));
      }
      var minimumKwh = model.scenarios[0].budget * minimum / 100;
      var time = minimumTime(minimumKwh);
      hint.textContent = minimum ? 'Add at least ' + fmt(minimumKwh) + ' kWh when a top-up is needed, up to the charge limit. ' +
        (time ? time + '. ' : '') + 'Set to 0 for just enough to get back.' : 'Charge just enough to get back with your reserve.';
      repeat.innerHTML = '<h4>Regular ' + noun + 's at ' + limit + '%</h4>' +
        (selected.groups.length ? selected.groups.map(function (g) {
          var costs = ' About ' + fmt(g.extra) + ' extra kWh away from home.';
          if (away.value && away.validity.valid) costs += ' Extra public charging £' + (g.extra / 0.9 * +away.value).toFixed(2) +
            (priced ? ' (£' + (g.extra / 0.9 * (+away.value - +home.value)).toFixed(2) + ' difference vs home)' : '') + '.';
          if (minimumTime(g.extra)) costs += ' ' + minimumTime(g.extra) + '.';
          return '<p><strong>' + fmt(g.min) + (g.min === g.max ? '' : '–' + fmt(g.max)) + ' ' + options.unit + '</strong> · ' +
            fmt(g.affected + g.already) + ' of ' + count(g.total,'similar ' + noun) + ' below your reserve (' +
            fmt(g.affected) + ' newly affected, ' + fmt(g.already) + ' below it at full charge).' + costs + '</p>';
        }).join('') : '<p>No repeated distance group needs a top-up at this setting.</p>') +
        '<p class="journey-note">We group distances to the nearest 10 ' + options.unit + '. Similar distances may be different routes.</p>';
      output.innerHTML = '<div class="journey-numbers">' + scenarios.map(function (s) {
        var cost = s.added / 0.9 * (+away.value - +home.value);
        return '<div><strong>' + s.limit + '% · ' + fmt(s.budget) + ' kWh</strong>' + count(s.over,noun) + ' needing a top-up' +
          (s.limit === 100 ? '<p>Original battery limit</p>' : '<p>' + fmt(s.extra) + ' newly affected · ' + fmt(s.added) +
            ' extra kWh away from home</p>' + (minimumTime(s.added) ? '<p>' + minimumTime(s.added) + '</p>' : '') + (priced ? '<p>Cost difference vs 100% <b>£' + cost.toFixed(2) + '</b></p>' : '')) + '</div>';
      }).join('') + '</div>';
    }
    preview.addEventListener('input', function (event) {
      if (event.target === get('#j-away')) edited.publicPrice = true;
      if (event.target === get('#j-power') && !edited.publicPrice && event.target.value && event.target.validity.valid) {
        get('#j-away').value = +event.target.value >= 50 ? '0.83' : '0.54';
      }
      if (event.target === get('#j-capacity') && event.target.validity.valid && event.target.value && !edited.range) {
        suggest();
        showHealth();
        calculate(false);
      } else {
        compareLimits();
        if (summary) describeAssumptions();
      }
    });
    var disclosure = get('[data-payload]'), mode = get('#journey-preview-mode');
    var json = get('[data-payload-json]'), description = get('[data-payload-description]');
    var research = get('[data-research]');
    research.addEventListener('change', function () {
      var selected = research.checked && engine.research(data, options, latest);
      get('[data-research-note]').textContent = !research.checked ? '' : selected ?
        count(selected.profiles.length,'group') + ' included. Preview the data below.' : 'No groups of five. Only impact counts will be shared.';
      showPayload();
    });
    function saveBody(privateOnly) {
      if (privateOnly) return {
        vehicleId:id, summary:null, revision:revision,
        rows:engine.project(data, {capLimit:fields.capLimit.value, change:fields.change.value})
      };
      // Keep the shared comparison consistent without sending the personal slider setting.
      var standard = summary.dailyReserve === 10 ? summary : engine.analyse(data,{...options,dailyReserve:10});
      return {
        ...(research.checked ? {research:engine.research(data, options, latest)} : {}),
        dailyReserve:10, estimated:!!summary.speed,
        groups:standard.groups.map(function (g) {
          return {capLimit:g.capLimit, trips:sum(g,'count'), days:g.days,
            extraDays:g.extraDays, longDays:g.longDays, extraTrips:g.extraTrips, longTrips:g.longTrips};
        }),
        returns:summary.returns, distanceFull:summary.distanceFull, arrivalCharge10:summary.arrivalCharge10
      };
    }
    var receiptKey = 'ipace:journey-receipt:' + id;
    var codeButton = get('[data-code]'), withdraw = get('[data-withdraw]');
    function receipt(create) {
      try {
        var code = localStorage.getItem(receiptKey);
        if (code && !/^[a-f0-9]{64}$/.test(code)) throw new Error();
        if (!code && create) {
          code = Array.from(crypto.getRandomValues(new Uint8Array(32)), function (b) {
            return b.toString(16).padStart(2,'0');
          }).join('');
          localStorage.setItem(receiptKey, code);
        }
        withdraw.hidden = !code;
        get('[data-code-note]').textContent = code
          ? 'Keep your code private. Anyone with calculator access and the code can replace or withdraw your counts. We can’t recover it. Withdraw before deleting your car or account.'
          : 'Already shared on another device? Use your code first to avoid counting twice.';
        codeButton.textContent = code ? 'Show private code' : 'Use existing code';
        return code;
      } catch { throw new Error('Enable browser storage to manage your shared results.'); }
    }
    try { receipt(false); } catch (error) { status.textContent = error.message; }
    codeButton.addEventListener('click', function () {
      if (busy) return;
      try {
        var code = receipt(false);
        if (code) { window.prompt('Copy this code and keep it private.',code); return; }
        var input = window.prompt('Paste your private code for this car.');
        if (!input) return;
        if (!/^[a-f0-9]{64}$/.test(input.trim())) throw new Error('Check your code. It should contain 64 letters and numbers.');
        localStorage.setItem(receiptKey,input.trim());
        receipt(false);
        status.textContent = 'Code stored in this browser. Check it before sharing again.';
      } catch (error) { status.textContent = error.message; }
    });
    function clearPayload() {
      disclosure.open = false;
      json.textContent = description.textContent = '';
      mode.value = 'share';
    }
    function showPayload() {
      json.textContent = description.textContent = '';
      if (!disclosure.open || !data || get('[data-save-content]').hidden) return;
      var share = get('[data-save]');
      mode.options[0].disabled = share.hidden || share.disabled || !summary;
      if (mode.options[0].disabled) mode.value = 'private';
      if (get('[data-private-save]').disabled || !fields.change.validity.valid) {
        description.textContent = 'Saving is unavailable. Check your files and settings.';
        return;
      }
      var privateOnly = mode.value === 'private';
      var body = saveBody(privateOnly);
      description.textContent = privateOnly ?
        'Save ' + count(body.rows.length,'trip') + ' for this vehicle. Key identifies a trip and dayKey groups trips on the same day to avoid duplicates. Outing links return legs. Seconds and metres measure time and distance. EnergyWh and regenWh measure energy used and recovered. SpeedTenths records tenths of a km/h. CapLimit is the charge limit in percent, or null if unknown.' :
        (body.research ? 'DJF, MAM, JJA and SON group three months starting in December, March, June and September. Country is where a trip started. CrossBorder means the recorded end country differed. Missing details use unknown. Each sum has a count of readings. SoH is the lower end of a five-point band. ' : 'Counts only. ') + 'CapLimit is the charge limit in percent, or null if unknown. Daily and trip counts always keep a 10% reserve for comparison. Extra means a top-up only at 90%, long means one even at 100%. Estimated flags modelled distances. ArrivalCharge10 counts returns and top-ups at 100% and 90% with a 10% reserve. Returns gives the total and extra top-ups for 40, 20, 10 and 0 miles in reserve. DistanceFull gives top-ups from full for those reserves.';
      json.textContent = JSON.stringify(body,null,2);
      json.scrollTop = json.scrollLeft = 0;
    }
    disclosure.addEventListener('toggle',showPayload);
    mode.addEventListener('change',showPayload);
    function invalidate() {
      clearPayload();
      research.checked = false;
      get('[data-research-note]').textContent = '';
      summary = null;
      preview.hidden = get('[data-save-content]').hidden = true;
      get('[data-clear]').hidden = get('[data-save]').hidden = get('[data-contribution-note]').hidden = true;
      result.textContent = '';
      get('[data-energy-headline]').replaceChildren();
      status.textContent = '';
    }
    function reset() {
      batches = [];
      edited = {};
      source = {};
      adjust.hidden = true;
      get('[data-file-list]').open = false;
      adjust.open = get('[data-storage]').open = false;
      get('[data-calculate]').textContent = 'Analyse';
      warning.textContent = '';
      data = null;
      files.value = '';
      root.querySelectorAll('input:not([type=file]), select').forEach(function (field) {
        if (field.tagName === 'SELECT') field.selectedIndex = 0;
        else field.value = field.defaultValue;
      });
      setExpanded(false);
      get('[data-energy-report]').textContent = '';
      invalidate();
      refresh();
    }
    function settings() {
      var mi = fields.unit.value === 'mi';
      get('[data-reserve-unit]').textContent = fields.unit.value;
      [40,20,10].forEach(function (miles,i) {
        get('#j-reserve').options[i+2].textContent = fmt(mi ? miles : miles * engine.mile) + ' ' + fields.unit.value +
          ' · ' + ['Comfortable','Reduced reserve','Minimum'][i];
      });
      get('[data-units]').textContent = fields.unit.value;
      get('[data-speed-unit]').textContent = speedUnit(fields.unit.value);
      get('[data-energy-unit]').textContent = fields.unit.value;
      fields.consumption.max = mi ? 160 : 100;
      fields.consumption.disabled = get('[data-consumption]').hidden = !(data && data.trips.some(function (t) { return !isFinite(t.energy); }));
      fields.range.max = mi ? 621 : 1000;
      fields.speed.max = mi ? 124 : 200;
      fields.speed.disabled = get('[data-speed]').hidden = !(data && data.needsSpeed);
      suggest();
      showHealth();
      fields.change.disabled = get('[data-change]').hidden = fields.capLimit.value !== 'split';
      fields.change.required = !fields.change.disabled;
    }
    function showSaved(value) {
      saved.innerHTML = value ? '<details open><summary>Older private summary (excluded from group totals) · ' + fmt(value.range * 0.9) + ' ' + (value.unit === 'mi' ? 'mi' : 'km') +
        ' at 90%</summary>' + (value.distanceFull && value.arrivalCharge10 ?
          impactHeadline(value.returns[0],'return journey',value.arrivalCharge10[1],value.arrivalCharge10[2],'10% of your starting charge') :
          chargeReport(value.arrivalCharge10)) + returnReport(value.returns,value.unit,value.distanceFull) + '<p>Analyse your trips again to include a daily reserve.</p>' + '<button type="button" class="btn btn--secondary" data-remove>Remove saved journeys and summary</button></details>' : '';
    }
    function refresh() {
      invalidate();
      data = engine.mergeBatches(rows, batches);
      averages = engine.journeyAverages(data.trips);
      if (!edited.unit) {
        var batchWithUnits = batches.find(function (batch) { return batch.unit; });
        fields.unit.value = batchWithUnits ? batchWithUnits.unit : 'mi';
      }
      get('[data-resume]').hidden = !rows.length || !!batches.length;
      drop.classList.toggle('has-files', !!batches.length);
      drop.querySelector('label').textContent = batches.length || rows.length ? 'Add more files' : 'Drop InControl files here';
      get('[data-file-list]').hidden = !batches.length;
      get('[data-file-list] summary').textContent = 'Review ' + count(batches.length, 'file');
      list.replaceChildren();
      batches.forEach(function (batch, i) {
        var item = document.createElement('li'), info = document.createElement('div');
        var title = document.createElement('strong'), button = document.createElement('button');
        title.textContent = batch.name;
        info.append(title, dateFormat.format(batch.first) + ' – ' + dateFormat.format(batch.last),
          document.createElement('br'), count(batch.trips.length + batch.duplicates, 'journey') + ' · ' +
          fmt(data.overlap[i]) + ' overlapping' + (batch.skipped ? ' · ' + fmt(batch.skipped) + ' skipped' : ''));
        button.type = 'button';
        button.className = 'btn btn--secondary btn--sm';
        button.textContent = 'Remove';
        button.setAttribute('aria-label', 'Remove ' + batch.name);
        button.addEventListener('click', function () {
          if (busy) return;
          batches.splice(i,1);
          refresh();
          files.focus();
        });
        item.append(info,button);
        list.append(item);
      });
      var days = new Set(data.trips.map(function (trip) { return trip.day; })).size;
      var time = data.trips.reduce(function (n,t) { return n + t.seconds; }, 0);
      get('[data-read]').textContent = !days ? '' : count(data.trips.length, 'unique journey') + ' across ' +
        count(days, 'driving day') + ' · ' + duration(time) + ' recorded. ' +
        (rows.length ? fmt(rows.length) + ' saved · ' + fmt(data.trips.length - rows.length) + ' new. ' : '') +
        (data.duplicates ? count(data.duplicates, 'duplicate journey') + ' counted once. ' : '') +
        (data.needsSpeed ? 'We’ll estimate missing distances.' : '');
      get('[data-settings]').hidden = !days;
      get('[data-calculate]').textContent = 'Analyse';
      fields.capLimit.closest('.form-group').hidden = !batches.length;
      if (!batches.length) fields.capLimit.value = 'unknown';
      settings();
      get('[data-private-save]').disabled = get('[data-save]').disabled = !loaded || !secret || data.trips.length > 30000;
      if (data.trips.length <= 30000 && warning.dataset.limit) {
        delete warning.dataset.limit;
        warning.textContent = '';
      }
      if (data.trips.length > 30000) warning.dataset.limit = 'true';
      if (data.trips.length > 30000) warning.textContent = 'You can preview these journeys, but can only save up to 30,000 per car.';
    }
    function restore(response) {
      rows = response.rows || [];
      revision = response.revision || '';
      secret = response.tagKey;
      loaded = true;
      showSaved(response.summary);
      if (rows.length && !response.summary) saved.innerHTML = '<p>Saved privately · ' + count(rows.length, 'journey') + ' for this car.</p><button class="btn btn--secondary btn--sm" data-remove type="button">Delete saved journeys</button>';
      reset();
      if (response.summary) {
        if (rows.length) {
          get('[data-save-content]').hidden = false;
          get('[data-storage]').open = true;
        }
        var value = response.summary;
        edited.unit = true;
        fields.unit.value = value.unit;
        fields.range.value = value.range;
        fields.speed.value = value.speed || '';
        fields.consumption.value = value.consumptionTenths / 10 || '';
        ['range','speed','consumption'].forEach(function (name) {
          if (fields[name].value) { edited[name] = true; source[name] = 'saved setting'; }
        });
        settings();
        if (!rows.length) warning.textContent = 'Your older summary has no individual journeys. Include all earlier exports before replacing it.';
      }
    }
    get('details').addEventListener('toggle', function () {
      if (loaded || busy || !this.open) return;
      loadHealthSuggestion();
      busy = true;
      queue = request(path, 'GET').then(restore).catch(function () {
        warning.textContent = 'Saved results unavailable. You can preview files here. Refresh to retry before saving.';
      }).finally(function () { busy = false; });
    });
    async function addFiles(incoming) {
      if (!incoming.length) return;
      var size = batches.concat(incoming).reduce(function (n, file) { return n + file.size; }, 0);
      if (size > 20000000 || batches.length + incoming.length > 30) {
        warning.textContent = 'Choose up to 30 files totalling 20 MB or less. Save a batch before adding more.';
        return;
      }
      busy = true;
      invalidate();
      get('[data-save-content]').hidden = get('[data-settings]').hidden = true;
      get('[data-read]').textContent = 'Reading on this device…';
      var errors = [];
      var total = batches.reduce(function (n,b) { return n + b.trips.length + b.duplicates + b.skipped; },0);
      for (var file of incoming) {
        try {
          var batch = file.items ? engine.parse([], file.items) : engine.parse([await file.text()]);
          var length = batch.trips.length + batch.duplicates + batch.skipped;
          if (total + length > 100000) throw new Error('Add up to 100,000 rows at once.');
          total += length;
          if (secret) await engine.tagTrips(batch.trips, secret);
          else batch.trips.forEach(function (t) { t.key = t.start + '/' + t.end; t.dayKey = t.day; });
          batch.name = file.name;
          batch.size = file.size;
          batch.first = batch.trips.reduce(function (min,t) { return Math.min(min,t.start); }, Infinity);
          batch.last = batch.trips.reduce(function (max,t) { return Math.max(max,t.end); }, 0);
          batches.push(batch);
        } catch (error) {
          errors.push(file.name + ': ' + (error instanceof DOMException ? 'Could not read the file. Try again.' : error.message));
        }
      }
      warning.textContent = errors.join(' ') + (!secret ? ' Preview only. Refresh before saving.' : '');
      busy = false;
      refresh();
    }
    function setupJLR() {
      var panel = get('[data-jlr]'), vin = get('#jlr-vin'), start = get('[data-jlr-start]');
      var link = get('[data-jlr-link]'), note = get('[data-jlr-note]');
      var channel, timer;
      function reset(message) {
        clearTimeout(timer);
        if (channel) channel.close();
        link.hidden = true;
        get('[data-jlr-cancel]').hidden = true;
        link.removeAttribute('href');
        start.disabled = false;
        start.hidden = get('[data-jlr-check]').hidden = false;
        note.textContent = message;
      }
      function active() {
        return root.isConnected && !root.hidden && !panel.hidden;
      }
      start.addEventListener('click', async function () {
        vin.value = vin.value.trim().toUpperCase();
        if (!vin.reportValidity()) return;
        if (!window.BroadcastChannel) {
          reset('This browser can’t connect to JLR. Try an InControl file instead.');
          return;
        }
        var body = {vehicleId: id, vin: vin.value};
        vin.value = '';
        start.disabled = true;
        note.textContent = 'Checking this vehicle…';
        try {
          var auth = await request(endpoint + '?jlr=start', 'POST', body);
          if (!active()) return;
          channel = new BroadcastChannel('jlr-' + auth.state);
          timer = setTimeout(function () { reset('The connection expired. Start again.'); }, 300000);
          channel.onmessage = async function (event) {
            if (!event.data || event.data.state !== auth.state) return;
            reset('');
            if (!active() || !event.data.code) {
              reset('Authorisation cancelled. No journeys imported.');
              return;
            }
            start.disabled = true;
            note.textContent = 'Fetching journeys…';
            try {
              body.state = auth.state;
              body.code = event.data.code;
              var result = await request(endpoint + '?jlr=preview', 'POST', body);
              if (!active()) return;
              if (!result.items.length) {
                reset('No usable journeys found in the last 30 days.');
                return;
              }
              var batch = {name:'JLR Data Hub', size:JSON.stringify(result.items).length, items:result.items};
              queue = queue.then(function () { return addFiles([batch]); });
              await queue;
              reset(warning.textContent || 'Preview ready. Review your trips before saving or sharing.');
            } catch {
              reset('JLR import failed. Start again or use an InControl file.');
            }
          };
          start.hidden = get('[data-jlr-check]').hidden = true;
          link.href = auth.url;
          link.hidden = false;
          get('[data-jlr-cancel]').hidden = false;
          note.textContent = 'Keep this tab open while you sign in.';
          link.focus();
        } catch {
          reset('Check the VIN matches this vehicle and try again. JLR may be unavailable.');
        }
      });
      get('[data-jlr-cancel]').addEventListener('click', function () { reset('Connection cancelled.'); });
    }
    setupJLR();
    function enqueue(incoming) {
      queue = queue.then(function () { return addFiles(incoming); });
    }
    files.addEventListener('change', function () {
      enqueue(Array.from(files.files));
      files.value = '';
    });
    drop.addEventListener('dragover', function (event) {
      event.preventDefault();
      drop.classList.add('is-dragging');
    });
    drop.addEventListener('dragleave', function () { drop.classList.remove('is-dragging'); });
    drop.addEventListener('drop', function (event) {
      event.preventDefault();
      drop.classList.remove('is-dragging');
      enqueue(Array.from(event.dataTransfer.files));
    });
    form.addEventListener('input', function (event) {
      if (event.target.id === 'jlr-vin') return;
      var name = event.target.dataset.setting;
      if (['range','speed','consumption'].includes(name)) {
        edited.unit = true;
        edited[name] = true;
        source[name] = 'your setting';
      }
      if (event.target === healthInput || event.target === daily) sliderRecalc = !!summary || sliderRecalc;
      else sliderRecalc = false;
      invalidate();
      showHealth();
    });
    form.addEventListener('change', function (event) {
      if ((event.target === healthInput || event.target === daily) && sliderRecalc) {
        sliderRecalc = false;
        calculate(false);
        return;
      }
      if (event.target !== files) invalidate();
      if (event.target === fields.unit) {
        edited.unit = true;
        var multiple = fields.unit.value === 'mi' ? 1 / engine.mile : engine.mile;
        var custom = get('#j-custom');
        if (custom.value) custom.value = Math.round(custom.value * multiple * 100) / 100;
        if (fields.consumption.value) fields.consumption.value = Math.round(fields.consumption.value * 10 / multiple) / 10;
        [fields.range, fields.speed].forEach(function (field) { if (field.value) field.value = Math.round(field.value * multiple); });
      }
      settings();
    });
    form.addEventListener('keydown', function (event) {
      if (event.key === 'Enter' && event.target.type === 'number') get('[data-calculate]').click();
    });
    function calculate(scroll) {
      clearPayload();
      if (!data) return;
      if (!fields.range.value && !fields.range.validity.badInput) edited.range = false;
      suggest();
      showHealth();
      var invalid = Object.values(fields).find(function (input) { return !input.validity.valid; });
      if (invalid) {
        adjust.hidden = false;
        adjust.open = true;
        invalid.reportValidity();
        return;
      }
      try {
        options = {consumption: fields.consumption.disabled ? 0 : +fields.consumption.value, range: effectiveRange(), speed: fields.speed.disabled ? 0 : +fields.speed.value, unit: fields.unit.value,
          dailyReserve:+daily.value, capLimit: fields.capLimit.value, change: fields.change.value};
        if (options.range < 10) throw new Error('Check the range and SoH. The adjusted range must be at least 10 ' + options.unit + '.');
        summary = engine.analyse(data, options);
        var comparable = summary.groups.reduce(function (n,g) { return n + g.days; },0);
        var omitted = new Set(data.trips.map(function (t) { return t.day; })).size - comparable;
        result.innerHTML = comparable ? report(summary) :
          '<div class="journey-range"><h3>Range at 90%: ' + fmt(summary.range * 0.9) + ' ' + summary.unit +
          '</h3><p>We can’t tell which days would need a top-up without distances. You can still save these journeys privately.</p></div>';
        if (omitted) result.querySelector('.journey-range').insertAdjacentHTML('beforeend',
          '<p>' + count(omitted,'day') + ' excluded from range comparisons because distance is missing. Add average speed for an estimate.</p>');
        get('[data-research-option]').hidden = get('[data-save]').hidden = get('[data-contribution-note]').hidden = !comparable;
        explorer.hidden = !comparable && !data.trips.some(function (t) { return isFinite(t.energy); });
        get('[data-reserve-settings]').hidden = explorer.hidden;
        describeAssumptions();
        get('[data-calculate]').textContent = 'Analyse again';
        if (!explorer.hidden) compareLimits();
        else {
          get('[data-energy-headline]').textContent = 'Add an average speed under Adjust Assumptions to estimate missing distances.';
          get('[data-home-panel]').hidden = get('[data-break-panel]').hidden = true;
          get('[data-arrival-panel]').hidden = get('[data-method-panel]').hidden = true;
        }
        get('[data-clear]').hidden = false;
        get('[data-resume]').hidden = true;
        preview.hidden = get('[data-save-content]').hidden = false;
        if (scroll) {
          get('[data-impact]').open = true;
          get('[data-storage]').open = true;
          if (saved.querySelector('details')) saved.querySelector('details').open = false;
          setExpanded(false);
          get('[data-file-list]').open = false;
          adjust.open = false;
          adjust.hidden = false;
          get('[data-energy-headline]').focus({preventScroll:true});
          preview.scrollIntoView({block:'start'});
        }
      } catch (error) { invalidate(); adjust.hidden = false; adjust.open = true; status.textContent = error.message; }
    }
    get('[data-view-saved]').addEventListener('click', function () { calculate(true); });
    get('[data-add-journeys]').addEventListener('click', function () { files.click(); });
    get('[data-calculate]').addEventListener('click', function () { calculate(true); });
    get('[data-clear]').addEventListener('click', function () { reset(); files.focus(); });
    root.addEventListener('click', async function (event) {
      var remove = event.target.closest('[data-remove]');
      var privateSave = event.target.closest('[data-private-save]');
      var withdrawing = event.target.closest('[data-withdraw]');
      if (!withdrawing && !remove && !privateSave && !event.target.closest('[data-save]')) return;
      if (privateSave && !fields.change.validity.valid) {
        adjust.hidden = false;
        adjust.open = true;
        fields.change.reportValidity();
        return;
      }
      if (busy) { status.textContent = 'Please wait for the current request to finish.'; return; }
      if (remove && !window.confirm('Delete all saved journeys and the summary for this car?')) return;
      if (!withdrawing && !remove && ((!privateSave && (!summary || !summary.groups.length)) || !secret || !loaded)) return;
      if (withdrawing && !window.confirm('Withdraw your counts from group totals? Your private journeys will stay saved.')) return;
      busy = true;
      form.inert = true;
      status.textContent = remove ? 'Removing…' : 'Saving…';
      try {
        if (!privateSave && !remove) {
          var code = receipt(!withdrawing);
          if (!code) throw new Error('Enter your private code first.');
          await request(endpoint + '?contribution=1', withdrawing ? 'DELETE' : 'POST', withdrawing ? undefined : saveBody(false), code);
          if (withdrawing) {
            localStorage.removeItem(receiptKey);
            receipt(false);
          }
          clearPayload();
          status.textContent = withdrawing ? 'Any results under this code have been withdrawn.' : 'Results shared. Choose Save Privately too if you want to reopen these journeys later. Keep your private code.';
          return;
        }
        var response = remove ? await request(path, 'DELETE') : await request(endpoint + '?history=1', 'POST', saveBody(true));
        if (remove) response.tagKey = secret;
        restore(response);
        status.textContent = remove ? 'Private journeys deleted.' : 'Journeys saved privately.';
      } catch (error) { status.textContent = error.message; }
      finally { busy = false; form.inert = false; }
    });
  };

  var totals = document.querySelector('[data-journey-totals]');
  if (totals) totals.addEventListener('click', async function () {
    var output = document.querySelector('[data-journey-report]');
    output.textContent = 'Loading…';
    try {
      var response = await request('/api/admin/journeys', 'GET');
      output.innerHTML = ['measured', 'estimated'].map(function (key) {
        var source = response[key];
        if (!source) return '';
        return '<h3>' + (key === 'measured' ? 'Recorded distances' : 'Includes estimated distances') + ' · ' + count(source.contributions,'contribution') +
          '</h3>' + chargeReport(source.arrivalCharge10,'return journeys',true) + returnReport(source.returns,'mi',source.distanceFull) +
          source.groups.map(function (g) {
            return '<h4>' + capLabel(g) + '</h4><p>' + count(g.trips,'trip') + ' across ' + count(g.days,'day') +
              '. With a 10% reserve, top-ups are needed only at 90% on ' + count(g.extraDays,'day') + ' and ' + count(g.extraTrips,'trip') +
              '. Top-ups are needed even from full on ' + count(g.longDays,'day') + ' and ' + count(g.longTrips,'trip') + '.</p>';
          }).join('');
      }).join('') || 'No summaries contributed yet.';
    } catch { output.textContent = 'Group totals unavailable. Check your admin sign-in and try again.'; }
  });
}());
