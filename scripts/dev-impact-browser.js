/* global window, document */
(function () {
  'use strict';
  const vehicle = {id: 'example', vehicle: {registration: 'EXAMPLE', modelYear: '2021', country: 'GB', mileage: 42000}};
  const key = 'local-impact-summary';
  window.ipaceIdentityUser = {uid: 'local-member'};
  window.ipaceGetIdentityToken = async () => 'local-only';
  window.firebase = {auth: () => ({currentUser: {getIdToken: window.ipaceGetIdentityToken}})};
  document.querySelectorAll('[data-requires-guest], #identity-login-btn, #identity-mobile-header-login-btn, #identity-mobile-login-btn').forEach(el => { el.style.display = 'none'; });
  document.querySelectorAll('[data-requires-auth]').forEach(el => { el.style.display = ''; });

  const notice = document.createElement('aside');
  notice.className = 'container callout';
  notice.innerHTML = '<div><strong>Local preview · EXAMPLE</strong><p>No sign-in or uploads. Saved journeys stay in this tab.</p>' +
    '<a href="/member/account/">Account</a> · <a href="/member/dashboard/#journey-impact-calculator">Calculator</a> · ' +
    '<a href="/sample.csv" download>Download sample CSV</a> and select Analyse.</div>';
  const template = document.getElementById('journey-template');
  if (template) {
    template.content.querySelector('.journey-note').after(notice);
    template.content.querySelector('[data-save]').textContent = 'Simulate sharing';
    template.content.querySelector('[data-contribution-note]').textContent =
      'Local preview only. Sharing keeps counts in this tab. Save Privately keeps individual journeys here too.';
  } else {
    notice.textContent = 'Local preview · Account changes and downloads are unavailable.';
    document.querySelector('main').prepend(notice);
  }

  const fetchAsset = window.fetch.bind(window);
  window.fetch = async (url, options = {}) => {
    if (url === '/assets/data/jaguar-uk-service-providers.json') return fetchAsset(url);
    const method = options.method || 'GET';
    const path = String(url).split('?')[0];
    if (method === 'GET') {
      if (path === '/api/member-data') return Response.json({
        joinRecords: [{membership: {relationship: 'current-owner-one', betaTester: true}, consents: {anonymisedAnalysis: true}}],
        vehicleRecords: [vehicle], batteryReadings: [], serviceEvents: []
      });
      if (path === '/api/public-stats') return Response.json({schemaVersion:7,vehiclesWithSoh:300,averageReportedSoh:88.5,sohByModelYear:[{label:'2021',count:60,medianReportedSoh:91.2,averageReportedSoh:89.5}]});
      if (path === '/api/member/features') return Response.json({features: {'incontrol-journeys': true}});
      if (path === '/api/member/notifications') return Response.json({dismissed: []});
      if (path === '/api/member/surveys') return Response.json({surveys: []});
    }
    if (String(url) === '/api/member/journeys?contribution=1') {
      if (method === 'POST') sessionStorage.setItem('local-impact-counts', options.body);
      if (method === 'DELETE') sessionStorage.removeItem('local-impact-counts');
      return Response.json({ok:true});
    }
    if (path === '/api/member/journeys') {
      if (method === 'POST') sessionStorage.setItem(key, options.body);
      if (method === 'DELETE') sessionStorage.removeItem(key);
      const saved = JSON.parse(sessionStorage.getItem(key));
      return Response.json({tagKey: 'local-example-only', summary: saved?.summary, rows: saved?.rows});
    }
    return Response.json({error: 'Unavailable in local preview'}, {status: 404});
  };
})();
