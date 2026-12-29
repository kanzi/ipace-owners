import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { parseEnv } from 'node:util';
import { parseAdminUsers } from './reconcile-firebase-admins.mjs';

const secrets = ['VIN_PEPPER', 'RESEND_API_KEY', 'IDEAL_POSTCODES_API_KEY', 'INSTAGRAM_ACCESS_TOKEN'];

export function inputs(environment, shell, file, tfvars) {
  if (!['staging', 'production'].includes(environment)) throw new Error('Invalid infrastructure environment');
  const suffix = '_' + environment.toUpperCase();
  const env = { ...shell };
  const configured = [];
  for (const name of [...secrets, 'RESEND_WEBHOOK_SECRET']) {
    const key = name + suffix;
    const target = name === 'RESEND_WEBHOOK_SECRET' ? key : name;
    const value = shell[key] ?? file[key] ?? shell[target];
    if (value !== undefined) env[target] = value;
    if (value) configured.push(name);
  }

  const key = 'FIREBASE_ADMIN_USERS' + suffix;
  const list = shell[key] ?? file[key];
  let admins = 'OpenTofu configuration';
  if (list !== undefined) {
    if (shell.TF_VAR_firebase_admin_users !== undefined || /^\s*firebase_admin_users\s*=/m.test(tfvars)) {
      throw new Error('Choose one Firebase admin source. Remove the duplicate tfvars, TF_VAR or ' + key + ' setting.');
    }
    const entries = list.split(',').map((email, i) => ['admin_' + i, email]);
    const users = parseAdminUsers(JSON.stringify(Object.fromEntries(entries)));
    // The shared module always adds this account under its own label.
    const additional = Object.entries(users).filter(([, email]) => email !== 'dan@kanzi.co.uk');
    env.TF_VAR_firebase_admin_users = JSON.stringify(Object.fromEntries(additional));
    admins = key + ' (' + additional.length + ' additional)';
  }
  return { env, admins, configured };
}

function main() {
  const [, , action, dir, path] = process.argv;
  if (!['config', 'plan', 'apply'].includes(action)) throw new Error('Invalid infrastructure action');
  let file = {};
  try {
    file = parseEnv(readFileSync(new URL('../.env', import.meta.url), 'utf8'));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  const { env, admins, configured } = inputs(process.env.ENV, process.env, file, readFileSync(path, 'utf8'));
  console.log('Firebase admins:', admins);
  console.log('Secret inputs:', configured.join(', ') || 'none');
  if (action === 'config') return;
  const result = spawnSync('tofu', ['-chdir=' + dir, action, '-var-file=' + path], { env, stdio: 'inherit' });
  if (result.error) throw result.error;
  process.exitCode = result.status ?? 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
