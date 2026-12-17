/**
 * Writes the .env files of all three projects. Existing files are kept; add --force to overwrite them.
 *
 *   npm run setup:env                                     uses the running local Supabase
 *   npm run setup:env -- <project URL> <publishable key>  uses a hosted project; its secret key is left for you to add
 */
import { execSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { networkInterfaces } from 'node:os';
import { parseEnv } from 'node:util';

const ROOT = new URL('../../', import.meta.url);
const force = process.argv.includes('--force');

function readStatus(): Record<string, string | undefined> {
  try {
    const output = execSync('npx supabase status -o env', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] });
    return parseEnv(output);
  } catch {
    console.error('Could not read the local Supabase status. Start it with `npm run db:start` and try again.');
    process.exit(1);
  }
}

/** The address a phone on the same Wi-Fi can reach, skipping virtual adapters. */
function lanAddress(): string {
  const candidates = Object.entries(networkInterfaces())
    .filter(([name]) => !/virtual|vethernet|wsl|docker|vmware|vbox|hyper-v|loopback|tailscale|^br-/i.test(name))
    .flatMap(([, addresses]) => addresses ?? [])
    .filter((entry) => entry.family === 'IPv4' && !entry.internal)
    .map((entry) => entry.address);
  return candidates.find((ip) => ip.startsWith('192.168.') && !ip.startsWith('192.168.56.')) ?? candidates[0] ?? 'localhost';
}

function writeEnv(project: string, values: Record<string, string>) {
  const target = new URL(`${project}/.env`, ROOT);
  if (existsSync(target) && !force) {
    console.log(`${project}/.env already exists, left as it is`);
    return;
  }
  let content = readFileSync(new URL(`${project}/.env.example`, ROOT), 'utf8');
  for (const [key, value] of Object.entries(values)) {
    content = content.replace(new RegExp(`^${key}=.*$`, 'm'), () => `${key}=${value}`);
  }
  writeFileSync(target, content);
  console.log(`${project}/.env written`);
}

function readLocalProject() {
  const status = readStatus();
  const url = status.API_URL ?? 'http://127.0.0.1:44321';
  const anonKey = status.PUBLISHABLE_KEY ?? status.ANON_KEY;
  const serviceKey = status.SECRET_KEY ?? status.SERVICE_ROLE_KEY;
  if (!anonKey || !serviceKey) {
    console.error('The Supabase status did not include API keys. Copy them by hand, see .env.example.');
    process.exit(1);
  }
  return { url, anonKey, serviceKey };
}

const [hostedUrl, hostedKey] = process.argv.slice(2).filter((argument) => !argument.startsWith('--'));
const isHosted = Boolean(hostedUrl && hostedKey);
const { url, anonKey, serviceKey } =
  hostedUrl && hostedKey
    ? { url: hostedUrl.replace(/\/$/, ''), anonKey: hostedKey, serviceKey: '' }
    : readLocalProject();

const lan = lanAddress();
writeEnv('backend', {
  SUPABASE_URL: url,
  SUPABASE_ANON_KEY: anonKey,
  SUPABASE_SERVICE_ROLE_KEY: serviceKey,
  SUPABASE_PUBLIC_URL: isHosted ? '' : `http://${lan}:${new URL(url).port || 44321}`,
});
writeEnv('dashboard', { VITE_SUPABASE_URL: url, VITE_SUPABASE_ANON_KEY: anonKey });
writeEnv('mobile', { EXPO_PUBLIC_API_URL: `http://${lan}:4000` });
console.log(`\nPhones will reach the API at http://${lan}:4000`);
