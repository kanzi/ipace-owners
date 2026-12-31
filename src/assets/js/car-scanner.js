(function () {
  'use strict';

  function add(parent, tag, text) {
    var el = document.createElement(tag);
    el.textContent = text;
    parent.appendChild(el);
    return el;
  }

  window.ipaceCarScanner = function (target, readings, vehicleId, previous) {
    var panel = document.getElementById('scanner-template').content.firstElementChild.cloneNode(true);
    target.querySelector('[aria-labelledby="soh-history-title"]').before(panel);
    panel.vehicleId = vehicleId;
    var input = panel.querySelector('input');
    var clear = panel.querySelector('button');
    var status = panel.querySelector('[role="status"]');
    var results = panel.querySelector('[data-scanner-results]');
    var worker, timer;

    function stop() {
      if (worker) worker.terminate();
      worker = null;
      clearTimeout(timer);
    }

    function reset() {
      stop();
      panel.preview = null;
      input.value = '';
      results.replaceChildren();
      clear.hidden = true;
      status.textContent = '';
    }

    function render(data) {
      panel.preview = data;
      var scans = data.rows.filter(function (row) { return row.values; });
      var health = scans.filter(function (row) { return row.values.soh; });
      var days = data.rows.length - scans.length;
      function counted(n, label) { return n + ' ' + label + (n === 1 ? '' : 's'); }
      status.textContent = counted(scans.length, 'scan') + ' · ' + counted(health.length, 'SoH reading') +
        (days ? ' · ' + counted(days, 'day') + ' with full-charge data' : '') +
        (data.skipped ? ' · ' + counted(data.skipped, 'file') + ' skipped' : '');
      if (health.length) {
        var current = health[0].values.soh;
        var change = Math.round((current - health[health.length - 1].values.soh) * 100) / 100;
        add(results, 'h3', 'Latest capacity SoH · ' + current + '%');
        if (health.length > 1) add(results, 'p', (change > 0 ? '+' : '') + change + ' percentage points since ' + health[health.length - 1].stamp.slice(0, 10) + '.');
      }
      add(results, 'p', 'Dates show when codes were read. Archived codes may be older. Repeated entries within a scan and incomplete tests without a failure are excluded. ' +
        (days ? 'A full-charge percentage describes charge level, separate from battery health.' : ''));
      var list = add(results, 'ol', '');
      list.className = 'scanner-timeline';
      list.tabIndex = 0;
      list.setAttribute('aria-label', 'Scans and full-charge readings');
      data.rows.forEach(function (row) {
        var li = add(list, 'li', '');
        var date = row.stamp.slice(0, 10);
        add(li, 'strong', row.stamp.replace('T', ' '));
        if (row.full) {
          add(li, 'p', 'JLR reported full at ' + row.full.join('%, ') + '%.');
          return;
        }
        var v = row.values;
        if (row.partial) add(li, 'p', 'Recording ends mid-sample. Check the readings before saving.');
        if (v.soh) {
          var text = 'Capacity SoH ' + v.soh + '%';
          if (v.min && v.max) text += ' · Min ' + v.min + '% · Max ' + v.max + '%';
          if (v.km) text += ' · ' + Math.round(v.km / 1.609344).toLocaleString('en-GB') + ' miles';
          add(li, 'p', text);
          var saved = readings.some(function (item) {
            return item.battery.measuredAt === date && Number(item.battery.stateOfHealth) === v.soh;
          });
          if (saved) add(li, 'span', 'Matching reading already saved');
          else {
            var review = add(li, 'button', 'Review reading');
            review.type = 'button';
            review.className = 'btn btn--secondary btn--sm';
            review.setAttribute('aria-label', 'Review reading for ' + row.stamp.replace('T',' '));
            review.onclick = function () {
              if (!panel.isConnected || panel.hidden) return;
              if (!target.querySelector('[data-soh-panel]').hidden && !window.confirm('Replace the open form with this scan?')) return;
              target.querySelector('[data-open-panel="soh"]').click();
              var fields = target.querySelector('[data-soh-update-form]').elements;
              fields.soh.value = v.soh;
              fields.sohDate.value = date;
              fields.sohSource.value = 'diagnostic-app';
              fields.sohMileage.value = v.km ? Math.round(v.km / 1.609344) : '';
            };
          }
        }
        var other = [], battery = [];
        row.codes.forEach(function (item) {
          var line = item.code + ' · ' + item.ecu + ' · ' + item.status;
          if (/^Battery (Energy|Charger) Control Module$/.test(item.ecu)) {
            battery.push(line);
            add(li, 'p', line);
          }
          else other.push(line);
        });
        if (battery.length && battery.join('\n').length < 3900) {
          var reviewCodes = add(li, 'button', 'Review battery codes');
          reviewCodes.type = 'button';
          reviewCodes.className = 'btn btn--secondary btn--sm';
          reviewCodes.onclick = function () {
            if (!panel.isConnected || panel.hidden) return;
            if (!target.querySelector('[data-event-panel]').hidden && !window.confirm('Replace the open form with this scan?')) return;
            target.querySelector('[data-open-panel="event"]').click();
            var form = target.querySelector('[data-service-event-form]');
            var fields = form.elements;
            fields.id.value = '';
            fields.eventType.value = 'inspection';
            fields.eventType.dispatchEvent(new Event('change', {bubbles:true}));
            fields.occurredAt.value = date;
            fields.mileage.value = v.km ? Math.round(v.km / 1.609344) : '';
            fields.title.value = 'Car Scanner battery diagnostics';
            fields.description.value = 'Scan date only. Faults may predate the scan.\n' + battery.join('\n');
            fields.status.value = 'completed';
            form.querySelector('[data-event-form-title]').textContent = 'Review battery scan';
          };
        }
        if (other.length) {
          var detail = add(li, 'details', '');
          add(detail, 'summary', 'Other diagnostic entries (' + other.length + ')');
          other.forEach(function (line) { add(detail, 'p', line); });
        }
      });
    }

    if (previous) {
      previous.stopScanner();
      if (previous.vehicleId === vehicleId && previous.preview) {
        panel.open = previous.open;
        clear.hidden = false;
        render(previous.preview);
      }
    }
    panel.stopScanner = stop;
    clear.onclick = function () { reset(); input.focus(); };
    input.onchange = function () {
      var files = Array.from(input.files);
      reset();
      if (!files.length || panel.hidden) return;
      clear.hidden = false;
      status.textContent = 'Reading files on this device…';
      function fail() {
        stop();
        status.textContent = 'Could not read the selection. Try a smaller native Car Scanner v2 I-PACE export with its original dates and filenames.';
      }
      try {
        worker = new Worker('/assets/js/scanner-worker.js');
        timer = setTimeout(fail, 30000);
        worker.onerror = fail;
        worker.onmessage = function (event) {
          stop();
          if (!event.data) return fail();
          if (panel.isConnected && !panel.hidden) render(event.data);
        };
        worker.postMessage(files);
      } catch { fail(); }
    };
  };
})();
