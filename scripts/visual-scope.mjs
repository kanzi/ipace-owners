// Only skip files known not to feed Eleventy, browser fixtures or rendered Go emails.
// An empty or unrecognised diff always gets the full suite.
import { readFileSync } from 'node:fs';

const paths = readFileSync(0, 'utf8').split('\0').filter(Boolean);
const nonVisual = [
  /^(?:README\.md|prompts\/[^/]+\.md)$/,
  /^infra\/opentofu\//,
  /^functions\/firebase-go\/(?:broadcasts|broadcast_segments|clients|resend_optout|delivery_events|email_delivery_feedback|journey_records|journey_contributions|admin_member_search)(?:_test)?\.go$/,
  /^functions\/firebase-go\/cmd\//,
];
const required = !paths.length || paths.some(file => !nonVisual.some(rule => rule.test(file)));
console.log('required=' + required);
