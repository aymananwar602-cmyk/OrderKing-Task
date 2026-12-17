/**
 * Gets all three projects ready to run. Safe to repeat: it skips what is already done and never
 * deletes data. Run it with `npm run setup`, or through "Start everything" in VS Code.
 */
import { execSync } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { createConnection } from 'node:net';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';

const root = fileURLToPath(new URL('..', import.meta.url));
const run = (command, folder) => {
  try {
    execSync(command, { cwd: `${root}/${folder}`, stdio: 'inherit' });
  } catch {
    process.exit(1); // the command has already said what went wrong
  }
};
/** Runs a check quietly. A check that hangs is reported, not taken for a "no". */
const works = (command, folder = '.') => {
  try {
    execSync(command, { cwd: `${root}/${folder}`, stdio: 'ignore', timeout: 60_000 });
    return true;
  } catch (error) {
    if (error.code === 'ETIMEDOUT') stop('Docker does not respond. Restart Docker Desktop, wait until it is ready, then try again.');
    return false;
  }
};
const step = (text) => console.log(`\n=== ${text}`);

function stop(text) {
  console.error(`\nSETUP STOPPED: ${text}\n`);
  process.exit(1);
}

const isPortOpen = (port) =>
  new Promise((resolve) => {
    const socket = createConnection({ port, host: '127.0.0.1', timeout: 1500 });
    const finish = (open) => {
      socket.destroy();
      resolve(open);
    };
    socket.once('connect', () => finish(true)).once('error', () => finish(false)).once('timeout', () => finish(false));
  });

if (Number(process.versions.node.split('.')[0]) < 22) {
  stop(`Node.js 22 or newer is needed. This is ${process.version}.`);
}

for (const folder of ['backend', 'dashboard', 'mobile']) {
  const installed = `${root}/${folder}/node_modules/.package-lock.json`;
  const isCurrent =
    existsSync(installed) && statSync(installed).mtimeMs >= statSync(`${root}/${folder}/package-lock.json`).mtimeMs;
  if (isCurrent) continue;
  step(`Installing ${folder}`);
  run('npm install --no-fund --no-audit', folder);
}

const envFile = `${root}/backend/.env`;
const hostedFile = `${root}/backend/supabase/hosted.json`;
const readEnv = () => (existsSync(envFile) ? parseEnv(readFileSync(envFile, 'utf8')) : {});

/** Only the secret key may list users, so this tells it apart from a wrong or public key. */
async function isSecretKey(url, key) {
  const response = await fetch(`${url}/auth/v1/admin/users?per_page=1`, {
    headers: { apikey: key, authorization: `Bearer ${key}` },
  }).catch(() => stop(`Cannot reach ${url}. Check your internet connection and try again.`));
  return response.ok;
}

/** Waits until a working secret key is saved in backend/.env, so nobody has to start again. */
async function waitForSecretKey(url) {
  let key = readEnv().SUPABASE_SERVICE_ROLE_KEY;
  if (key && (await isSecretKey(url, key))) return;

  works('code -r backend/.env'); // opens the file when this runs inside VS Code
  console.log(`
One thing only you can do: add the Supabase secret key.

  1. Copy it: https://supabase.com/dashboard/project/${new URL(url).hostname.split('.')[0]}/settings/api-keys
     under "Secret keys", it starts with sb_secret_
  2. Open the file   backend/.env   (not .env.example)
  3. Paste it right after   SUPABASE_SERVICE_ROLE_KEY=
  4. Save with Ctrl+S

Waiting for the key. This goes on by itself once the file is saved.`);

  let rejected = key;
  for (;;) {
    await new Promise((resolve) => setTimeout(resolve, 1000));
    key = readEnv().SUPABASE_SERVICE_ROLE_KEY;
    if (!key || key === rejected) continue;
    if (await isSecretKey(url, key)) return console.log('\nThe key works.');
    rejected = key;
    console.log('\nSupabase does not accept this key. Use the one that starts with sb_secret_ and save again.');
  }
}

// `npm run setup -- --local` skips the hosted project and uses Docker.
if (!existsSync(envFile) && existsSync(hostedFile) && !process.argv.includes('--local')) {
  const { url, publishableKey } = JSON.parse(readFileSync(hostedFile, 'utf8'));
  step(`Connecting to ${url}`);
  run(`npm run --silent setup:env -- ${url} ${publishableKey}`, 'backend');
}

async function startLocal() {
  step('Starting Supabase');
  if (!works('docker info')) stop('Docker is not running. Start Docker Desktop, wait until it is ready, then try again.');
  if (works('npx supabase status', 'backend')) {
    console.log('Already running.');
  } else {
    if (await isPortOpen(44321)) {
      stop('Port 44321 is in use by another program. Close it, or change the ports in backend/supabase/config.jsonc.');
    }
    console.log('The first start downloads several images and can take a while.');
    run('npm run db:start', 'backend');
  }

  step('Connecting the projects');
  run('npm run setup:env', 'backend');

  step('Test data');
  run('npm run seed -- --if-empty', 'backend');

  console.log('\nReady. Dashboard http://localhost:5173, API http://localhost:4000/docs\n');
}

// With a hosted Supabase there is nothing to start, and nothing here may change its data.
// No process.exit() here: on Windows, Node crashes when it is forced to exit right after a fetch.
const { SUPABASE_URL = '' } = readEnv();
if (SUPABASE_URL.endsWith('.supabase.co')) {
  await waitForSecretKey(SUPABASE_URL);
  console.log(`\nUsing the hosted Supabase project at ${SUPABASE_URL}. Docker is not needed.\n`);
} else {
  await startLocal();
}
