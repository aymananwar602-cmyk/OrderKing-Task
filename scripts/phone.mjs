// Starts the mobile app for Expo Go against the live API. mobile/.env stays as it is for local work.
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';

const root = new URL('..', import.meta.url);
const { build } = JSON.parse(readFileSync(new URL('mobile/eas.json', root), 'utf8'));

console.log(`API: ${build.preview.env.EXPO_PUBLIC_API_URL}`);
const app = spawn('npx expo start --clear', {
  cwd: new URL('mobile/', root),
  env: { ...process.env, ...build.preview.env },
  shell: true,
  stdio: 'inherit',
});
app.on('exit', (code) => process.exit(code ?? 0));
