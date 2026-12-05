import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SERVICES = [
  ['Kandang', 'services/kandang/server.js'],
  ['Laporan', 'services/laporan/server.js'],
  ['Notifikasi', 'services/notifikasi/server.js'],
  ['Gateway', 'gateway/server.js'],
];

let stopping = false;

function stopAll(code) {
  if (stopping) return;
  stopping = true;
  process.exitCode = code;
  for (const child of children) {
    if (child.exitCode === null) child.kill();
  }
}

const children = SERVICES.map(([name, file]) => {
  const child = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', file], { cwd: ROOT, stdio: 'inherit' });
  child.on('exit', (code, signal) => {
    if (stopping) return;
    console.error(`Layanan ${name} berhenti (${code ?? signal}). Menghentikan layanan lain...`);
    stopAll(code || 1);
  });
  return child;
});

process.on('SIGINT', () => stopAll(0));
process.on('SIGTERM', () => stopAll(0));
console.log(`Buka http://127.0.0.1:${process.env.GATEWAY_PORT ?? 3000} di browser. Tekan Ctrl+C untuk berhenti.`);
