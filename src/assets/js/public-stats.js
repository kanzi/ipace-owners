(function () {
  'use strict';

  var roots = document.querySelectorAll('[data-public-stats]');
  var evidence = document.querySelector('[data-admin-evidence]');
  if (evidence) {
    document.addEventListener('admin:data', function (event) {
      if (event.detail && event.detail.container === evidence) render(evidence, event.detail.data);
    });
  }
  if (!roots.length) return;

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function displayValue(value, format, data) {
    if (value == null) return 'Not collected';
    if (format === 'percent') return Number(value).toFixed(1) + '%';
    if (format === 'percent-precise') return Number(value).toLocaleString('en-GB', { maximumFractionDigits: 2 }) + '%';
    if (format === 'mode') {
      if (!Array.isArray(value)) return 'Not collected';
      if (!value.length) return data && data.vehiclesWithSoh ? 'No repeated value' : 'Not collected';
      return value.map(function (mode) { return displayValue(mode, 'percent-precise'); }).join(', ');
    }
    if (format === 'change') {
      var number = Number(value);
      return (number > 0 ? '+' : '') + number.toFixed(1) + ' pts';
    }
    return Number(value).toLocaleString('en-GB');
  }

  function renderDistribution(container, buckets) {
    if (!container) return;
    if (!buckets || !buckets.some(function (bucket) { return bucket.count > 0; })) {
      container.textContent = container.closest('.public-evidence') ? 'No groups meet the publication threshold yet.' : 'No data collected yet.';
      return;
    }
    var max = Math.max.apply(null, buckets.map(function (bucket) { return bucket.count; }));
    container.innerHTML = buckets.map(function (bucket) {
      var width = max > 0 ? (bucket.count / max) * 100 : 0;
      return '<div class="bar-chart__row">' +
        '<span class="bar-chart__label">' + escapeHtml(bucket.label) + '</span>' +
        '<div class="bar-chart__track"><div class="bar-chart__fill" style="width:' + width.toFixed(1) + '%"></div></div>' +
        '<span class="bar-chart__value">' + Number(bucket.count).toLocaleString('en-GB') + '</span>' +
        '</div>';
    }).join('');
  }

  function renderCohorts(container, rows) {
    if (!container) return;
    if (!Array.isArray(rows)) {
      container.textContent = 'Statistics not available yet.';
      return;
    }
    if (!rows.length) {
      container.textContent = 'No groups with at least 10 eligible cars yet.';
      return;
    }
    container.innerHTML = '<div class="table-wrapper"><table class="data-table"><thead><tr>' +
      '<th scope="col">Group</th><th scope="col">Cars</th><th scope="col">Mean SoH</th>' +
      '<th scope="col">Median SoH</th><th scope="col">Approx. median age (years)</th></tr></thead><tbody>' +
      rows.map(function (row) {
        return '<tr><th scope="row">' + escapeHtml(row.label) + '</th><td>' + escapeHtml(displayValue(row.count)) +
          '</td><td>' + escapeHtml(displayValue(row.averageReportedSoh, 'percent')) +
          '</td><td>' + escapeHtml(displayValue(row.medianReportedSoh, 'percent-precise')) +
          '</td><td>' + escapeHtml(displayValue(row.approxMedianAgeYears)) + '</td></tr>';
      }).join('') + '</tbody></table></div>';
  }

  function render(root, data) {
    root.querySelectorAll('[data-public-stat]').forEach(function (element) {
      var key = element.getAttribute('data-public-stat');
      var value = data[key];
      element.textContent = displayValue(value, element.getAttribute('data-public-stat-format'), data);
      if (root.hasAttribute('data-public-stats-retain-fallback')) {
        var group = element.closest('.launch-member-count-group');
        var date = group && group.querySelector('.launch-member-count__date');
        if (date) date.textContent = 'Latest published total';
      }
      if (element.classList.contains('launch-member-count__value') && Number.isFinite(Number(value))) {
        var count = Math.max(0, Math.round(Number(value)));
        var displayedCharacters = count.toLocaleString('en-GB').length;
        var countSize = displayedCharacters >= 6 ? 'large' : displayedCharacters >= 5 ? 'five' : displayedCharacters >= 4 ? 'four' : displayedCharacters >= 3 ? 'three' : 'standard';
        element.setAttribute('data-count-size', countSize);
      }
    });
    root.querySelectorAll('[data-public-generated-at]').forEach(function (element) {
      var generated = new Date(data.generatedAt);
      element.textContent = Number.isNaN(generated.getTime())
        ? 'Update time unavailable'
        : 'Updated ' + generated.toLocaleString('en-GB');
    });
    renderDistribution(root.querySelector('[data-public-distribution="soh"]'), data.sohDistribution);
    renderDistribution(root.querySelector('[data-public-distribution="model-year"]'), data.modelYearDistribution);
    renderDistribution(root.querySelector('[data-public-distribution="service-types"]'), data.serviceTypes);
    renderDistribution(root.querySelector('[data-public-distribution="fault-fix"]'), data.faultFixTimes);
    root.querySelectorAll('[data-public-cohorts]').forEach(function (container) {
      renderCohorts(container, data[container.getAttribute('data-public-cohorts')]);
    });
  }

  fetch('/api/public-stats?v=8')
    .then(function (response) {
      if (!response.ok) throw new Error('Public statistics returned ' + response.status);
      return response.json();
    })
    .then(function (data) {
      roots.forEach(function (root) { render(root, data); });
    })
    .catch(function (error) {
      console.warn('[public-stats] Could not load aggregate data.', error);
      roots.forEach(function (root) {
        root.querySelectorAll('[data-public-stat]').forEach(function (element) {
          if (!root.hasAttribute('data-public-stats-retain-fallback')) element.textContent = 'Unavailable';
        });
        root.querySelectorAll('[data-public-distribution]').forEach(function (element) {
          element.innerHTML = '<p class="text-muted">Statistics are temporarily unavailable.</p>';
        });
        root.querySelectorAll('[data-public-cohorts]').forEach(function (container) {
          container.textContent = 'Statistics are temporarily unavailable.';
        });
        var status = root.querySelector('[data-public-stats-status]');
        if (status) status.textContent = 'Live statistics are temporarily unavailable.';
      });
    });
})();
