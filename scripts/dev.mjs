/**
 * Runs the API, the dashboard and the mobile app together in one terminal and opens both apps in
 * the browser. `npm run dev` runs the setup first. Ctrl+C stops all three.
 */
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));

function start(name, color, folder, command) {
  const child = spawn(command, { cwd: `${root}/${folder}`, shell: true, stdio: ['ignore', 'pipe', 'pipe'] });
  const label = `\x1b[${color}m${name.padEnd(9)}\x1b[0m `;
  for (const stream of [child.stdout, child.stderr]) {
    createInterface({ input: stream }).on('line', (line) => console.log(label + line));
  }
  child.on('exit', (code) => console.log(`${label}stopped (code ${code})`));
}

async function apiIsUp() {
  for (let attempt = 0; attempt < 60; attempt++) {
    const answer = await fetch('http://127.0.0.1:4000/health').catch(() => null);
    if (answer?.ok) return true;
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  return false;
}

start('api', 36, 'backend', 'npm run dev');
if (!(await apiIsUp())) console.log('The API did not answer within 30 seconds. See its messages above.');
start('dashboard', 34, 'dashboard', 'npm run dev -- --open');
start('mobile', 33, 'mobile', 'npm run web');

console.log('\nDashboard   http://localhost:5173   admin@cleanplan.test');
console.log('Mobile app  http://localhost:8081   staff@cleanplan.test');
console.log('Password    CleanPlan-2026\n');
