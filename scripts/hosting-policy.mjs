// Validate the same policy on configuration fixtures and ordinary Hosting responses.
// Never include response bodies, URLs with queries, or header values in errors.
export function checkHostingPolicy(path, headers) {
  const requirePolicy = (ok, name) => {
    if (!ok) throw new Error('Missing or unexpected ' + name + ' on ' + path);
  };
  const get = key => (headers.get(key) || '').trim().toLowerCase();
  requirePolicy(get('x-content-type-options') === 'nosniff', 'X-Content-Type-Options');
  requirePolicy(['sameorigin', 'deny'].includes(get('x-frame-options')), 'X-Frame-Options');
  requirePolicy(['strict-origin-when-cross-origin', 'no-referrer'].includes(get('referrer-policy')), 'Referrer-Policy');
  const permissions = get('permissions-policy').split(',').map(value => value.trim());
  for (const feature of ['camera', 'microphone', 'geolocation']) {
    requirePolicy(permissions.includes(feature + '=()'), 'Permissions-Policy for ' + feature);
  }

  const directives = (headers.get('content-security-policy') || '').split(';').map(rule => rule.trim().split(/\s+/));
  for (const name of ['default-src', 'script-src', 'frame-src']) {
    const matches = directives.filter(([key]) => key === name);
    const allowed = name === 'script-src' ? ["'self'", 'https://www.gstatic.com', "'unsafe-inline'"] : ["'self'"];
    const sources = matches[0]?.slice(1) || [];
    requirePolicy(matches.length === 1 && sources.includes("'self'") && sources.every(src => allowed.includes(src)), 'CSP ' + name);
  }
  if (/^\/(member|admin|auth)\//.test(path)) {
    requirePolicy(get('cache-control').split(',').some(value => value.trim() === 'no-store'), 'private cache policy');
  }
}
