import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import net from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { addDays, todayLocal } from '../shared/date.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SERVICES = {
  kandang: ['services/kandang/server.js', '/kandang'],
  laporan: ['services/laporan/server.js', '/laporan'],
  notifikasi: ['services/notifikasi/server.js', '/notifikasi'],
  gateway: ['gateway/server.js', '/'],
};

const processes = new Map();
let dataDir;
let env;
let urls;

function freePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function start(name) {
  const [file, health] = SERVICES[name];
  const child = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', file], { cwd: ROOT, env, stdio: ['ignore', 'ignore', 'pipe'] });
  let stderr = '';
  child.stderr.on('data', (chunk) => { stderr += chunk; });
  processes.set(name, child);
  const deadline = Date.now() + 10_000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) throw new Error(`${name} berhenti: ${stderr}`);
    try {
      if ((await fetch(urls[name] + health)).ok) return;
    } catch {
      await sleep(50);
    }
  }
  throw new Error(`${name} tidak siap`);
}

async function stop(name) {
  const child = processes.get(name);
  processes.delete(name);
  if (!child || child.exitCode !== null) return;
  const exited = once(child, 'exit');
  child.kill();
  await exited;
}

async function call(path, body, method = body === undefined ? 'GET' : 'POST') {
  const response = await fetch(urls.gateway + path, body === undefined ? { method } : {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const contentType = response.headers.get('content-type') ?? '';
  return { status: response.status, data: contentType.includes('json') ? await response.json() : await response.text() };
}

before(async () => {
  dataDir = mkdtempSync(join(tmpdir(), 'lapor-ayam-'));
  const ports = {};
  for (const name of Object.keys(SERVICES)) ports[name] = await freePort();
  urls = Object.fromEntries(Object.entries(ports).map(([name, port]) => [name, `http://127.0.0.1:${port}`]));
  env = {
    ...process.env,
    DATA_DIR: dataDir,
    KANDANG_PORT: String(ports.kandang),
    LAPORAN_PORT: String(ports.laporan),
    NOTIFIKASI_PORT: String(ports.notifikasi),
    GATEWAY_PORT: String(ports.gateway),
    KANDANG_URL: urls.kandang,
    LAPORAN_URL: urls.laporan,
    NOTIFIKASI_URL: urls.notifikasi,
  };
  for (const name of Object.keys(SERVICES)) await start(name);
});

after(async () => {
  for (const name of [...processes.keys()]) await stop(name);
  rmSync(dataDir, { recursive: true, force: true });
});

const hariIni = todayLocal();
let kandangId;

const laporanDasar = (tanggal, tambahan = {}) => ({
  kandangId,
  tanggal,
  pakanSak: 3.5,
  ayamMati: 2,
  penyuntikan: null,
  jadwalPenyuntikanBerikutnya: null,
  vitamin: null,
  bobotRataGram: null,
  sekamKarung: 2,
  catatan: '',
  ...tambahan,
});

test('mitra (pemelihara) melapor harian dan perusahaan dapat memantau', async () => {
  const halaman = await call('/');
  assert.equal(halaman.status, 200);
  assert.match(halaman.data, /Lapor Ayam Mitra/);

  assert.equal((await call('/api/kandang', { nama: 'X', pemelihara: 'Budi', perusahaan: 'PT A', tanggalChickIn: hariIni, populasiAwal: 0 })).status, 400);
  const kandang = await call('/api/kandang', {
    nama: 'Kandang A1', pemelihara: 'Budi', perusahaan: 'PT Sentosa Unggas', lokasi: 'Bogor',
    tanggalChickIn: addDays(hariIni, -5), populasiAwal: 1000,
  });
  assert.equal(kandang.status, 201);
  kandangId = kandang.data.kandang.id;
  const namaKembar = await call('/api/kandang', {
    nama: 'kandang a1', pemelihara: 'Sari', perusahaan: 'PT Lain', tanggalChickIn: hariIni, populasiAwal: 500,
  });
  assert.equal(namaKembar.status, 409);

  const kemarin = addDays(hariIni, -1);
  const bobotBukanHariTimbang = await call('/api/laporan', laporanDasar(kemarin, { bobotRataGram: 150 }));
  assert.equal(bobotBukanHariTimbang.status, 400);
  assert.match(bobotBukanHariTimbang.data.error, /setiap 5 hari/);

  const laporanKemarin = await call('/api/laporan', laporanDasar(kemarin, { vitamin: { nama: 'Vita Chick', dosis: '1 g/L' } }));
  assert.equal(laporanKemarin.status, 201);
  assert.equal(laporanKemarin.data.laporan.umurHari, 4);
  assert.deepEqual(laporanKemarin.data.gagalKirim, []);

  const tanpaBobot = await call('/api/laporan', laporanDasar(hariIni));
  assert.equal(tanpaBobot.status, 400);
  assert.match(tanpaBobot.data.error, /wajib/);

  const jadwal = addDays(hariIni, 7);
  const laporanHariIni = await call('/api/laporan', laporanDasar(hariIni, {
    ayamMati: 15, bobotRataGram: 180, penyuntikan: { nama: 'ND-IB' }, jadwalPenyuntikanBerikutnya: jadwal, pakanSak: 4,
  }));
  assert.equal(laporanHariIni.status, 201);

  assert.equal((await call('/api/laporan', laporanDasar(hariIni, { bobotRataGram: 180 }))).status, 409);
  assert.equal((await call('/api/laporan', laporanDasar(addDays(hariIni, 1)))).status, 400);
  assert.equal((await call('/api/laporan', laporanDasar(addDays(hariIni, -2), { ayamMati: 5000 }))).status, 400);
  assert.equal((await call('/api/laporan', laporanDasar(addDays(hariIni, -2), { pakanSak: 1.25 }))).status, 400);

  const monitoring = await call('/api/monitoring');
  assert.equal(monitoring.status, 200);
  const ringkasan = monitoring.data.kandang.find((item) => item.id === kandangId);
  assert.equal(ringkasan.totalMati, 17);
  assert.equal(ringkasan.populasiSaatIni, 983);
  assert.equal(ringkasan.totalPakanSak, 7.5);
  assert.equal(ringkasan.totalSekamKarung, 4);
  assert.equal(ringkasan.sudahLaporHariIni, true);
  assert.deepEqual(ringkasan.riwayatBobot, [{ tanggal: hariIni, umurHari: 5, gram: 180 }]);
  assert.equal(ringkasan.jadwalPenyuntikanBerikutnya, jadwal);
  assert.equal(ringkasan.peringatanBahaya, 1);

  const notifikasi = await call(`/api/notifikasi?kandangId=${kandangId}`);
  const pesan = notifikasi.data.notifikasi.map((item) => `${item.tingkat}:${item.pesan}`);
  assert.ok(pesan.some((item) => item.startsWith('bahaya:Kematian tinggi: 15 ekor')));
  assert.ok(pesan.some((item) => item.includes('Penyuntikan ND-IB')));

  await stop('laporan');
  await start('laporan');
  assert.equal((await call(`/api/laporan?kandangId=${kandangId}`)).data.laporan.length, 2);
});

test('kandang yang salah dibuat dapat dihapus beserta laporan dan notifikasinya', async () => {
  const salah = await call('/api/kandang', {
    nama: 'Kandang Salah', pemelihara: 'Budi', perusahaan: 'PT Sentosa Unggas', tanggalChickIn: addDays(hariIni, -5), populasiAwal: 100,
  });
  const id = salah.data.kandang.id;
  assert.equal((await call('/api/laporan', { ...laporanDasar(hariIni, { ayamMati: 10, bobotRataGram: 170 }), kandangId: id })).status, 201);
  assert.ok((await call(`/api/notifikasi?kandangId=${id}`)).data.notifikasi.length > 0);

  const hapus = await call(`/api/kandang/${id}`, undefined, 'DELETE');
  assert.equal(hapus.status, 200);
  assert.equal(hapus.data.kandang.nama, 'Kandang Salah');
  assert.equal(hapus.data.laporanDihapus, 1);
  assert.ok(hapus.data.notifikasiDihapus > 0);

  assert.equal((await call(`/api/laporan?kandangId=${id}`)).data.laporan.length, 0);
  assert.equal((await call(`/api/notifikasi?kandangId=${id}`)).data.notifikasi.length, 0);
  const monitoring = await call('/api/monitoring');
  assert.deepEqual(monitoring.data.kandang.map((item) => item.id), [kandangId]);
  assert.equal((await call(`/api/kandang/${id}`, undefined, 'DELETE')).status, 404);
  // Nama kandang yang sudah dihapus boleh dipakai lagi.
  const ulang = await call('/api/kandang', {
    nama: 'kandang salah', pemelihara: 'Budi', perusahaan: 'PT Sentosa Unggas', tanggalChickIn: hariIni, populasiAwal: 100,
  });
  assert.equal(ulang.status, 201);
  assert.equal((await call(`/api/kandang/${ulang.data.kandang.id}`, undefined, 'DELETE')).status, 200);
});

test('laporan tetap tersimpan ketika layanan notifikasi mati', async () => {
  await stop('notifikasi');
  const hasil = await call('/api/laporan', laporanDasar(addDays(hariIni, -2)));
  assert.equal(hasil.status, 201);
  assert.equal(hasil.data.gagalKirim.length, 1);
  assert.match(hasil.data.gagalKirim[0], /notifikasi/);

  const monitoring = await call('/api/monitoring');
  assert.equal(monitoring.status, 200);
  assert.ok(monitoring.data.notifikasiError);
  assert.equal(monitoring.data.kandang[0].jumlahLaporan, 3);
  assert.equal((await call('/api/notifikasi')).status, 503);

  // Penghapusan dibatalkan utuh bila salah satu layanan mati, sehingga tidak ada data yatim.
  assert.equal((await call(`/api/kandang/${kandangId}`, undefined, 'DELETE')).status, 503);
  assert.equal((await call(`/api/laporan?kandangId=${kandangId}`)).data.laporan.length, 3);
});

test('laporan ditolak ketika layanan kandang mati', async () => {
  await stop('kandang');
  const hasil = await call('/api/laporan', laporanDasar(addDays(hariIni, -3)));
  assert.equal(hasil.status, 503);
  assert.equal((await call('/api/monitoring')).status, 503);
});
