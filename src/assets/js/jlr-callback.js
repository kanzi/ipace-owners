(function () {
  'use strict';
  var params = new URLSearchParams(location.search);
  history.replaceState(null, '', location.pathname);
  var state = params.get('state');
  if (!state || !window.BroadcastChannel) return;
  var channel = new BroadcastChannel('jlr-' + state);
  channel.postMessage({state: state, code: params.has('error') ? null : params.get('code')});
  channel.close();
  window.close();
})();
