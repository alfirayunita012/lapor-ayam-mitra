import { addDays, daysBetween, todayLocal } from '/shared/date.js';
import { BATAS_MORTALITAS_HARIAN_PERSEN, INTERVAL_TIMBANG_HARI, hariTimbang, hariTimbangBerikutnya } from '/shared/rules.js';

const $ = (id) => document.getElementById(id);
const angka = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 2 });
const REFRESH_MS = 20_000;
const LANGKAH_TERAKHIR = 5;
const GERAK = !matchMedia('(prefers-reduced-motion: reduce)').matches;

const state = {
  monitoring: null,
  laporan: new Map(),
  notifikasi: new Map(),
  rute: null,
  // wizard laporan
  kandangId: '',
  langkah: 1,
  langkahTujuan: null,
  konteks: { kandang: null, laporan: [], umur: null, pesan: '' },
  previewLalu: new Map(),
  permintaanForm: 0,
  // monitoring
  perusahaan: '',
  cari: '',
  status: 'semua',
  dipilih: null,
  tabDetail: 'bobot',
  animasiGrafik: false,
  animasiKartu: true,
  bukaSetelahRute: null,
  refreshTimer: null,
  kpiLalu: new Map(),
};

const MATERI = [
  ['P1', 'SOLID', 'Setiap kelas memiliki satu tanggung jawab (Repository, Service, Builder). LaporanService menerima dependensinya lewat constructor (Dependency Inversion), sehingga mudah diganti dan diuji.'],
  ['P2', 'Creational Pattern', 'KandangFactory membuat objek kandang yang valid. LaporanBuilder menyusun laporan harian langkah demi langkah sekaligus memvalidasi setiap bagiannya.'],
  ['P3', 'Structural Pattern', 'HttpNotifikasiAdapter dan KandangClient (Adapter) membungkus komunikasi HTTP. MonitoringFacade menyatukan tiga layanan menjadi satu ringkasan untuk perusahaan.'],
  ['P4', 'Behavioral Pattern', 'LaporanPublisher (Observer) mengabarkan laporan baru ke pelanggan. Aturan notifikasi (mortalitas, vaksin, timbang) memakai Strategy.'],
  ['P5', 'Atribut Kualitas', 'Validasi berlapis, transaksi database, timeout antarlayanan, degradasi bertahap saat notifikasi mati, CSP, dan tampilan responsif.'],
  ['P6', 'Layered & Client-Server', 'Browser (client) berkomunikasi dengan gateway (server). Tiap layanan berlapis: server → service → domain → repository.'],
  ['P7', 'SOA & Microservices', 'Layanan kandang, laporan, dan notifikasi berjalan terpisah dengan database SQLite masing-masing, diakses melalui API Gateway.'],
  ['UTS', 'Website Lapor Ayam', 'Semua materi digabung menjadi satu sistem pelaporan harian dari mitra pemelihara ayam kepada perusahaan yang menitipkan ayam.'],
];

const FASE = [
  { maks: 7, nama: 'Pre-starter', ikon: '🐣', skala: 0.85 },
  { maks: 21, nama: 'Starter', ikon: '🐥', skala: 1 },
  { maks: Infinity, nama: 'Finisher', ikon: '🐔', skala: 1.15 },
];

// ---------- Utilitas DOM (semua teks dimasukkan sebagai textContent agar aman dari XSS) ----------
function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === null || value === undefined || value === false) continue;
    if (key === 'class') node.className = value;
    else if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
    else node.setAttribute(key, value === true ? '' : value);
  }
  node.append(...children.flat().filter((child) => child !== null && child !== undefined && child !== false));
  return node;
}

function svg(tag, attrs = {}, ...children) {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  node.append(...children);
  return node;
}

function formatTanggal(tanggal, opsi = { day: 'numeric', month: 'short', year: 'numeric' }) {
  if (!tanggal) return '-';
  const [tahun, bulan, hari] = tanggal.split('-').map(Number);
  return new Date(tahun, bulan - 1, hari).toLocaleDateString('id-ID', opsi);
}

function formatJadwal(tanggal) {
  if (!tanggal) return '-';
  return tanggal < todayLocal() ? `${formatTanggal(tanggal)} (terlewat)` : formatTanggal(tanggal);
}

const nilaiAngka = (input) => (input.value.trim() === '' ? null : Number(input.value));
const jumlah = (list, fn) => list.reduce((total, item) => total + fn(item), 0);

function hitungNaik(node, target, format = (v) => angka.format(Math.round(v)), awal = 0) {
  if (!GERAK || awal === target) {
    node.textContent = format(target);
    return;
  }
  const mulai = performance.now();
  const durasi = 900;
  const langkah = (waktu) => {
    const p = Math.min(1, (waktu - mulai) / durasi);
    node.textContent = format(awal + (target - awal) * (1 - (1 - p) ** 3));
    if (p < 1) requestAnimationFrame(langkah);
    else node.textContent = format(target);
  };
  requestAnimationFrame(langkah);
}

let toastTimer;
// Jenis "berhasil" sengaja tidak memakai nama "sukses" agar tidak terkena gaya overlay .sukses.
function toast(pesan, jenis = 'berhasil') {
  const box = $('toast');
  box.textContent = pesan;
  box.className = `toast ${jenis}`;
  box.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { box.hidden = true; }, 4500);
}

function banner(pesan) {
  $('banner').textContent = pesan ?? '';
  $('banner').hidden = !pesan;
}

function kosong(ikon, judul, teks, aksi) {
  return el('div', { class: 'kosong' }, el('span', { class: 'big-emoji' }, ikon), el('strong', {}, judul), teks, aksi ?? null);
}

// ---------- Akses API (client) ----------
async function api(path, body, method = body === undefined ? 'GET' : 'POST') {
  const opsi = body === undefined
    ? { method }
    : { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) };
  let response;
  try {
    response = await fetch(path, opsi);
  } catch {
    throw new Error('Server tidak dapat dihubungi. Pastikan sistem sudah dijalankan dengan "npm start".');
  }
  let data = {};
  try { data = await response.json(); } catch { /* respons bukan JSON */ }
  if (!response.ok) throw Object.assign(new Error(data.error || `Permintaan gagal (HTTP ${response.status})`), { status: response.status });
  return data;
}

async function muatMonitoring() {
  try {
    state.monitoring = await api('/api/monitoring');
    banner(state.monitoring.notifikasiError ? `Peringatan untuk perusahaan belum tersedia: ${state.monitoring.notifikasiError}` : '');
  } catch (error) {
    banner(error.message);
    throw error;
  }
}

async function muatLaporan(kandangId, paksa = false) {
  if (!paksa && state.laporan.has(kandangId)) return state.laporan.get(kandangId);
  const { laporan } = await api(`/api/laporan?kandangId=${encodeURIComponent(kandangId)}`);
  state.laporan.set(kandangId, laporan);
  return laporan;
}

async function muatNotifikasi(kandangId, paksa = false) {
  if (!paksa && state.notifikasi.has(kandangId)) return state.notifikasi.get(kandangId);
  const { notifikasi } = await api(`/api/notifikasi?kandangId=${encodeURIComponent(kandangId)}`);
  state.notifikasi.set(kandangId, notifikasi);
  return notifikasi;
}

const daftarKandang = () => state.monitoring?.kandang ?? [];
const cariKandang = (id) => daftarKandang().find((kandang) => kandang.id === id);

// ---------- Router (hash) ----------
function ruteDariHash() {
  const hash = location.hash.replace(/^#\/?/, '');
  if (hash === 'pemelihara' || hash === 'mitra') return 'lapor';
  if (hash === 'perusahaan') return 'monitoring';
  return ['lapor', 'monitoring', 'kandang'].includes(hash) ? hash : 'beranda';
}

async function tampilkanRute() {
  const rute = ruteDariHash();
  const berganti = rute !== state.rute;
  state.rute = rute;
  for (const page of document.querySelectorAll('.page')) page.hidden = page.id !== `page-${rute}`;
  for (const link of document.querySelectorAll('[data-route]')) link.classList.toggle('active', link.dataset.route === rute);
  $('nav-links').classList.remove('open');
  $('nav-toggle').setAttribute('aria-expanded', 'false');
  clearInterval(state.refreshTimer);
  if (rute !== 'monitoring') tutupDrawer();
  if (berganti) window.scrollTo({ top: 0 });
  amatiReveal();

  if (rute === 'monitoring') {
    state.animasiKartu = true;
    renderMonitoring();
    // Render ulang setelah data segar juga dianimasikan agar animasi masuk tidak terpotong.
    state.animasiKartu = true;
    await segarkanMonitoring();
    mulaiRefresh();
    if (state.bukaSetelahRute) {
      const id = state.bukaSetelahRute;
      state.bukaSetelahRute = null;
      bukaDrawer(id);
    }
    return;
  }

  renderRute();
  try {
    await muatMonitoring();
  } catch {
    // Pesan kesalahan sudah tampil di banner.
  }
  if (state.rute === rute) renderRute();
}

function renderRute() {
  if (state.rute === 'beranda') renderBeranda();
  if (state.rute === 'kandang') renderHalamanKandang();
  if (state.rute === 'lapor') {
    renderPilihKandang();
    perbaruiKonteksForm().then(() => {
      if (state.langkahTujuan && state.monitoring) {
        const tujuan = state.langkahTujuan;
        state.langkahTujuan = null;
        // Kartu fitur membuka bagian yang dipilih; langkah 2–4 tetap divalidasi saat Lanjut/Kirim.
        if (masalahLangkah(1)) keLangkah(tujuan, { diam: true });
        else tampilkanLangkah(tujuan);
      }
    });
  }
}

const pengamat = 'IntersectionObserver' in window
  ? new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entry.target.classList.add('in');
      pengamat.unobserve(entry.target);
    }
  }, { threshold: 0.12 })
  : null;

function amatiReveal() {
  for (const node of document.querySelectorAll('.reveal:not(.in)')) {
    const saudara = [...node.parentElement.children].filter((child) => child.classList.contains('reveal'));
    node.style.transitionDelay = `${Math.min(saudara.indexOf(node), 6) * 70}ms`;
    if (pengamat) pengamat.observe(node);
    else node.classList.add('in');
  }
}

// ---------- Beranda ----------
function renderBeranda() {
  const list = daftarKandang();
  const hidup = jumlah(list, (k) => k.populasiSaatIni);
  const lapor = list.filter((k) => k.sudahLaporHariIni).length;
  const bahaya = jumlah(list, (k) => k.peringatanBahaya ?? 0);

  const live = $('hero-live');
  if (!state.monitoring) {
    live.replaceChildren(el('li', {}, '⏳ Memuat data kandang...'));
  } else if (!list.length) {
    live.replaceChildren(el('li', {}, '🐣 Belum ada kandang.'), el('li', {}, el('a', { href: '#/kandang', class: 'link' }, el('b', {}, 'Daftarkan kandang pertama →'))));
  } else {
    live.replaceChildren(
      el('li', {}, '✔ ', el('b', {}, `${lapor}/${list.length}`), ' kandang sudah lapor hari ini'),
      el('li', {}, '🐔 ', el('b', {}, angka.format(hidup)), ' ayam hidup'),
      el('li', {}, bahaya ? '🚨 ' : '✅ ', bahaya ? el('b', {}, `${bahaya} peringatan bahaya`) : 'Tidak ada peringatan bahaya'),
    );
  }

  const nilai = { kandang: list.length, hidup, lapor, bahaya };
  for (const node of document.querySelectorAll('[data-count]')) {
    const target = nilai[node.dataset.count];
    const awal = Number(node.dataset.nilai ?? 0);
    node.dataset.nilai = target;
    hitungNaik(node, target, undefined, awal);
  }
}

function renderSimulasi() {
  const umur = Number($('sim-range').value);
  const fase = FASE.find((item) => umur <= item.maks);
  $('sim-umur').textContent = umur;
  $('sim-tag').replaceChildren('Fase', el('br'), el('strong', {}, fase.nama));
  const ayam = $('sim-chick');
  ayam.textContent = fase.ikon;
  ayam.style.transform = `scale(${fase.skala + umur / 60})`;

  const timbang = hariTimbang(umur);
  const berikut = hariTimbangBerikutnya(umur);
  const hasil = $('sim-result');
  hasil.classList.toggle('timbang', timbang);
  hasil.replaceChildren(
    el('span', {}, timbang ? `Umur ${umur} hari` : 'Penimbangan berikutnya'),
    el('strong', {}, timbang ? '⚖️ Hari timbang!' : `Umur ${berikut} hari · ${berikut - umur} hari lagi`),
  );

  const max = Number($('sim-range').max);
  $('sim-dots').replaceChildren(...Array.from({ length: max + 1 }, (_, hari) => el('i', {
    class: [hari < umur ? 'lewat' : '', hariTimbang(hari) ? 'timbang' : '', hari === umur ? 'now' : ''].join(' ').trim() || null,
    title: `Umur ${hari}${hariTimbang(hari) ? ' · timbang' : ''}`,
  })));
}

function renderMateri() {
  $('materi-grid').replaceChildren(...MATERI.map(([no, judul, isi]) => el('button', {
    type: 'button',
    class: 'materi reveal',
    'aria-expanded': 'false',
    onclick: (event) => {
      const kartu = event.currentTarget;
      const buka = !kartu.classList.contains('open');
      kartu.classList.toggle('open', buka);
      kartu.setAttribute('aria-expanded', String(buka));
    },
  }, el('span', { class: 'm-plus', 'aria-hidden': 'true' }, '+'), el('span', { class: 'm-no' }, no), el('h4', {}, judul), el('p', {}, isi))));
}

// ---------- Wizard laporan harian ----------
function renderPilihKandang() {
  const box = $('pilih-kandang');
  const list = daftarKandang();
  if (!state.monitoring) {
    box.replaceChildren(kosong('⏳', 'Memuat data kandang...', ''));
    return;
  }
  if (!list.length) {
    state.kandangId = '';
    box.replaceChildren(kosong('🐣', 'Belum ada kandang', 'Daftarkan kandang terlebih dahulu sebelum mengisi laporan.',
      el('a', { class: 'btn primary', href: '#/kandang' }, '➕ Tambah kandang')));
    return;
  }
  if (!list.some((k) => k.id === state.kandangId)) state.kandangId = (list.find((k) => !k.sudahLaporHariIni) ?? list[0]).id;
  box.replaceChildren(...list.map((k) => el('button', {
    type: 'button',
    role: 'radio',
    class: 'opsi-kandang',
    'data-id': k.id,
    'aria-checked': String(k.id === state.kandangId),
    onclick: () => pilihKandangLapor(k.id),
  },
  el('strong', {}, k.nama),
  el('small', {}, `👨‍🌾 ${k.pemelihara} · 🏢 ${k.perusahaan}`),
  el('small', {}, `🐣 Umur ${k.umurHari} hari · ${angka.format(k.populasiSaatIni)} ekor`),
  k.sudahLaporHariIni ? el('span', { class: 'badge ok' }, '✔ Sudah lapor hari ini') : el('span', { class: 'badge warn' }, '⏳ Belum lapor hari ini'))));
}

function pilihKandangLapor(id) {
  state.kandangId = id;
  for (const opsi of $('pilih-kandang').querySelectorAll('.opsi-kandang')) {
    opsi.setAttribute('aria-checked', String(opsi.dataset.id === id));
  }
  perbaruiKonteksForm();
}

async function perbaruiKonteksForm() {
  const nomor = ++state.permintaanForm;
  const kandang = cariKandang(state.kandangId);
  const inputTanggal = $('lap-tanggal');
  const hariIni = todayLocal();
  inputTanggal.max = hariIni;

  if (!kandang) {
    state.konteks = { kandang: null, laporan: [], umur: null, pesan: state.monitoring ? 'Tambahkan kandang terlebih dahulu.' : '' };
    $('umur-badge').textContent = 'Umur -';
    $('tanggal-info').textContent = state.konteks.pesan;
    aturBobot();
    renderPreview();
    renderRiwayatSingkat([]);
    perbaruiTombol();
    return;
  }

  inputTanggal.min = kandang.tanggalChickIn;
  let laporan = [];
  try {
    laporan = await muatLaporan(kandang.id);
  } catch (error) {
    banner(error.message);
  }
  if (nomor !== state.permintaanForm) return;

  const tanggal = inputTanggal.value;
  let pesan = '';
  if (!tanggal) pesan = 'Pilih tanggal laporan.';
  else if (tanggal < kandang.tanggalChickIn) pesan = `Tanggal sebelum chick-in (${formatTanggal(kandang.tanggalChickIn)}).`;
  else if (tanggal > hariIni) pesan = 'Tanggal laporan tidak boleh di masa depan.';
  const umur = pesan ? null : daysBetween(kandang.tanggalChickIn, tanggal);
  if (!pesan && laporan.some((item) => item.tanggal === tanggal)) pesan = `Laporan tanggal ${formatTanggal(tanggal)} sudah dikirim. Pilih tanggal lain.`;

  state.konteks = { kandang, laporan, umur, pesan };
  const info = $('tanggal-info');
  info.textContent = pesan || `✅ Umur ayam ${umur} hari · chick-in ${formatTanggal(kandang.tanggalChickIn)} · populasi awal ${angka.format(kandang.populasiAwal)} ekor.`;
  info.classList.toggle('warn', Boolean(pesan));
  for (const chip of document.querySelectorAll('[data-tanggal]')) {
    chip.classList.toggle('active', tanggal === addDays(hariIni, Number(chip.dataset.tanggal)));
  }

  $('umur-badge').textContent = umur === null ? 'Umur -' : `🐣 Umur ${umur} hari`;
  $('lap-suntik-jadwal').min = umur === null ? '' : addDays(tanggal, 1);
  aturBobot();
  renderPreview();
  renderRiwayatSingkat(laporan);
  perbaruiTombol();
}

function aturBobot() {
  const { kandang, umur } = state.konteks;
  const input = $('lap-bobot');
  const wajib = umur !== null && hariTimbang(umur);
  input.disabled = !wajib;
  if (!wajib) input.value = '';
  $('bobot-box').classList.toggle('aktif', wajib);
  $('bobot-field').hidden = !wajib;

  const ring = $('bobot-ring');
  const teks = $('bobot-ring-text');
  if (umur === null || !kandang) {
    ring.setAttribute('stroke-dasharray', '0 100');
    teks.replaceChildren('⚖️');
    $('bobot-judul').textContent = 'Bobot ayam';
    $('bobot-info').textContent = 'Pilih kandang dan tanggal yang valid untuk melihat jadwal penimbangan.';
    return;
  }
  if (wajib) {
    ring.setAttribute('stroke-dasharray', '100 100');
    teks.replaceChildren('⚖️', el('small', {}, 'TIMBANG'));
    $('bobot-judul').textContent = `Hari ke-${umur}: waktunya menimbang!`;
    $('bobot-info').textContent = 'Timbang beberapa ekor sampel, lalu isi bobot rata-ratanya dalam gram.';
    return;
  }
  const berikut = hariTimbangBerikutnya(umur);
  const sisa = berikut - umur;
  ring.setAttribute('stroke-dasharray', `${((INTERVAL_TIMBANG_HARI - sisa) / INTERVAL_TIMBANG_HARI) * 100} 100`);
  teks.replaceChildren(String(sisa), el('small', {}, 'hari lagi'));
  $('bobot-judul').textContent = '🔒 Hari ini tidak perlu menimbang';
  $('bobot-info').textContent = `Bobot hanya dicatat setiap ${INTERVAL_TIMBANG_HARI} hari. Penimbangan berikutnya: umur ${berikut} hari (${formatTanggal(addDays(kandang.tanggalChickIn, berikut))}).`;
}

function nilaiForm() {
  return {
    pakan: nilaiAngka($('lap-pakan')),
    mati: nilaiAngka($('lap-mati')),
    sekam: nilaiAngka($('lap-sekam')),
    bobot: nilaiAngka($('lap-bobot')),
    suntik: $('lap-suntik-ada').checked ? $('lap-suntik-nama').value.trim() : '',
    jadwal: $('lap-suntik-jadwal').value,
    vitamin: $('lap-vit-ada').checked ? $('lap-vit-nama').value.trim() : '',
    dosis: $('lap-vit-dosis').value.trim(),
    catatan: $('lap-catatan').value.trim(),
  };
}

function renderPreview() {
  const kandang = state.konteks.kandang;
  const box = $('preview');
  const peringatan = $('preview-warning');
  if (!kandang) {
    box.replaceChildren(el('p', { class: 'muted' }, 'Pilih kandang untuk melihat ringkasan.'));
    peringatan.hidden = true;
    renderGauge(0, 0);
    return;
  }
  const v = nilaiForm();
  const mati = v.mati ?? 0;
  const pakan = v.pakan ?? 0;
  const sekam = v.sekam ?? 0;
  const populasi = kandang.populasiSaatIni;
  const setelah = populasi - mati;
  const persen = populasi > 0 ? (mati / populasi) * 100 : 0;
  const tinggi = persen >= BATAS_MORTALITAS_HARIAN_PERSEN;
  const umur = state.konteks.umur;
  const wajibTimbang = umur !== null && hariTimbang(umur);

  const baris = [
    ['Kematian hari ini', `${angka.format(mati)} ekor · ${angka.format(persen)}%`, tinggi],
    ['Pakan hari ini', `${angka.format(pakan)} sak`],
    ['Total pakan periode', `${angka.format(kandang.totalPakanSak + pakan)} sak`],
    ['Sekam hari ini', `${angka.format(sekam)} karung`],
    ['Total sekam periode', `${angka.format(kandang.totalSekamKarung + sekam)} karung`],
    ['Penyuntikan', v.suntik || '-'],
    ['Vitamin', v.vitamin || '-'],
    ['Bobot', umur === null ? '-' : wajibTimbang ? (v.bobot ? `${angka.format(v.bobot)} g` : 'wajib diisi') : `timbang umur ${hariTimbangBerikutnya(umur)}`, wajibTimbang && !v.bobot],
  ];
  const lalu = state.previewLalu;
  state.previewLalu = new Map(baris.map(([label, nilai]) => [label, nilai]));

  box.replaceChildren(
    el('div', { class: 'live-kandang' }, `🏠 ${kandang.nama}`),
    el('div', { class: 'live-sub' }, `👨‍🌾 ${kandang.pemelihara} · 🏢 ${kandang.perusahaan}`),
    el('div', { class: `live-pop${setelah < 0 ? ' bad' : ''}` },
      el('strong', {}, angka.format(setelah)),
      el('small', {}, `ekor hidup setelah laporan${mati ? ` (dari ${angka.format(populasi)})` : ''}`)),
    ...baris.map(([label, nilai, buruk]) => el('div', { class: 'live-row' },
      el('span', {}, label),
      el('b', { class: [buruk ? 'bad' : '', lalu.has(label) && lalu.get(label) !== nilai ? 'flash' : ''].join(' ').trim() || null }, nilai))),
  );

  if (setelah < 0) peringatan.textContent = 'Jumlah ayam mati melebihi populasi yang tersisa.';
  else if (tinggi) peringatan.textContent = `⚠️ Kematian ≥ ${angka.format(BATAS_MORTALITAS_HARIAN_PERSEN)}% populasi. Perusahaan akan menerima peringatan bahaya.`;
  peringatan.hidden = !(setelah < 0 || tinggi);
  renderGauge(persen, populasi);
}

function renderGauge(persen, populasi) {
  const skala = BATAS_MORTALITAS_HARIAN_PERSEN * 2;
  const isi = $('gauge-fill');
  isi.style.width = `${Math.min(100, (persen / skala) * 100)}%`;
  const tinggi = persen >= BATAS_MORTALITAS_HARIAN_PERSEN;
  isi.classList.toggle('bahaya', tinggi);
  $('gauge-batas').textContent = `batas ${angka.format(BATAS_MORTALITAS_HARIAN_PERSEN)}%`;
  $('gauge-max').textContent = `${angka.format(skala)}%+`;
  $('mati-info').textContent = populasi
    ? `${angka.format(persen)}% dari ${angka.format(populasi)} ekor hidup${tinggi ? ' — perusahaan akan menerima peringatan bahaya 🚨' : ''}`
    : '';
  $('mati-info').classList.toggle('warn', tinggi);
}

function renderRiwayatSingkat(laporan) {
  const list = $('riwayat-singkat');
  if (!laporan.length) {
    list.replaceChildren(el('li', {}, state.konteks.kandang ? 'Belum ada laporan untuk kandang ini.' : 'Belum ada data.'));
    return;
  }
  list.replaceChildren(...laporan.slice(0, 5).map((item) => {
    const tinggi = item.populasiSebelum > 0 && (item.ayamMati / item.populasiSebelum) * 100 >= BATAS_MORTALITAS_HARIAN_PERSEN;
    return el('li', { class: tinggi ? 'bahaya' : null },
      el('strong', {}, `${formatTanggal(item.tanggal)} · umur ${item.umurHari}`),
      `🌾 ${angka.format(item.pakanSak)} sak · 🪦 ${item.ayamMati} ekor · 🪵 ${item.sekamKarung} krg`
        + (item.bobotRataGram ? ` · ⚖️ ${angka.format(item.bobotRataGram)} g` : ''));
  }));
}

function masalahLangkah(nomor) {
  const { kandang, pesan } = state.konteks;
  const v = nilaiForm();
  if (nomor === 1) {
    if (!kandang) return [null, state.monitoring ? 'Pilih atau tambahkan kandang terlebih dahulu.' : 'Data kandang belum termuat.'];
    if (pesan) return ['lap-tanggal', pesan];
  }
  if (nomor === 2) {
    if (v.pakan === null) return ['lap-pakan', 'Isi jumlah pakan hari ini (sak). Isi 0 bila tidak ada.'];
    if (v.pakan < 0 || !Number.isInteger(v.pakan * 2)) return ['lap-pakan', 'Pakan harus kelipatan 0,5 sak.'];
    if (v.mati === null) return ['lap-mati', 'Isi jumlah ayam mati. Isi 0 bila tidak ada.'];
    if (v.mati < 0 || !Number.isInteger(v.mati)) return ['lap-mati', 'Jumlah ayam mati harus bilangan bulat ≥ 0.'];
    if (v.mati > kandang.populasiSaatIni) return ['lap-mati', `Jumlah ayam mati melebihi populasi tersisa (${angka.format(kandang.populasiSaatIni)} ekor).`];
  }
  if (nomor === 3) {
    if ($('lap-suntik-ada').checked && !v.suntik) return ['lap-suntik-nama', 'Isi nama vaksin / obat suntik.'];
    if ($('lap-vit-ada').checked && !v.vitamin) return ['lap-vit-nama', 'Isi nama vitamin.'];
    if (v.jadwal && v.jadwal <= $('lap-tanggal').value) return ['lap-suntik-jadwal', 'Jadwal penyuntikan berikutnya harus setelah tanggal laporan.'];
  }
  if (nomor === 4) {
    if (!$('lap-bobot').disabled && (v.bobot === null || v.bobot < 1 || !Number.isInteger(v.bobot))) {
      return ['lap-bobot', 'Hari ini hari penimbangan: isi bobot rata-rata (gram, bilangan bulat).'];
    }
    if (v.sekam === null) return ['lap-sekam', 'Isi jumlah sekam terpakai. Isi 0 bila tidak ada.'];
    if (v.sekam < 0 || !Number.isInteger(v.sekam)) return ['lap-sekam', 'Sekam harus bilangan bulat ≥ 0.'];
  }
  return null;
}

function keLangkah(tujuan, { diam = false } = {}) {
  const nomor = Math.max(1, Math.min(LANGKAH_TERAKHIR, tujuan));
  for (let i = 1; i < nomor; i += 1) {
    const masalah = masalahLangkah(i);
    if (!masalah) continue;
    tampilkanLangkah(i);
    if (!diam) {
      $('form-error').textContent = masalah[1];
      if (masalah[0]) $(masalah[0]).focus();
    }
    return false;
  }
  tampilkanLangkah(nomor);
  return true;
}

function tampilkanLangkah(nomor) {
  const berubah = nomor !== state.langkah;
  $('form-laporan').dataset.arah = nomor < state.langkah ? 'mundur' : 'maju';
  state.langkah = nomor;
  for (const panel of document.querySelectorAll('[data-panel]')) panel.hidden = Number(panel.dataset.panel) !== nomor;
  for (const tombol of document.querySelectorAll('#steps [data-langkah]')) {
    const i = Number(tombol.dataset.langkah);
    tombol.parentElement.classList.toggle('active', i === nomor);
    tombol.parentElement.classList.toggle('done', i < nomor);
    tombol.setAttribute('aria-current', i === nomor ? 'step' : 'false');
  }
  $('form-error').textContent = '';
  if (nomor === LANGKAH_TERAKHIR) renderReceipt();
  perbaruiTombol();
  if (berubah) {
    const form = $('form-laporan');
    if (form.getBoundingClientRect().top < 100) form.scrollIntoView({ behavior: GERAK ? 'smooth' : 'auto', block: 'start' });
  }
}

function perbaruiTombol() {
  const terakhir = state.langkah === LANGKAH_TERAKHIR;
  $('btn-kembali').disabled = state.langkah === 1;
  $('btn-lanjut').hidden = terakhir;
  $('btn-kirim').hidden = !terakhir;
  $('btn-kirim').disabled = Boolean(masalahLangkah(1));
}

function renderReceipt() {
  const { kandang, umur } = state.konteks;
  if (!kandang) {
    $('receipt').replaceChildren(el('p', { class: 'muted' }, 'Pilih kandang terlebih dahulu.'));
    return;
  }
  const v = nilaiForm();
  const populasi = kandang.populasiSaatIni;
  const persen = populasi > 0 ? ((v.mati ?? 0) / populasi) * 100 : 0;
  const baris = [
    ['🌾 Pakan', `${angka.format(v.pakan ?? 0)} sak`],
    ['🪦 Ayam mati', `${angka.format(v.mati ?? 0)} ekor (${angka.format(persen)}%)`, persen >= BATAS_MORTALITAS_HARIAN_PERSEN ? 'bad' : ''],
    ['💉 Penyuntikan', v.suntik || 'Tidak ada'],
    ['🗓️ Suntik berikutnya', v.jadwal ? formatTanggal(v.jadwal) : '-'],
    ['💊 Vitamin', v.vitamin ? `${v.vitamin}${v.dosis ? ` (${v.dosis})` : ''}` : 'Tidak ada'],
    ['⚖️ Bobot rata-rata', $('lap-bobot').disabled ? 'Bukan hari timbang' : `${angka.format(v.bobot ?? 0)} gram`, $('lap-bobot').disabled ? '' : 'sorot'],
    ['🪵 Sekam', `${angka.format(v.sekam ?? 0)} karung`],
    ['📝 Catatan', v.catatan || '-'],
  ];
  $('receipt').replaceChildren(
    el('div', { class: 'receipt-head' },
      el('div', {}, el('strong', {}, `🏠 ${kandang.nama}`), el('span', { class: 'muted' }, `${kandang.pemelihara} → ${kandang.perusahaan}`)),
      el('div', {}, el('strong', {}, formatTanggal($('lap-tanggal').value, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })),
        el('span', { class: 'muted' }, `Umur ${umur ?? '-'} hari`))),
    ...baris.map(([label, nilai, kelas]) => el('div', { class: `receipt-row ${kelas ?? ''}` }, el('span', {}, label), el('b', {}, nilai))),
  );
}

function isiDefaultLaporan() {
  $('lap-pakan').value = '';
  $('lap-pakan-range').value = '0';
  $('lap-mati').value = '0';
  $('lap-sekam').value = '0';
  $('lap-bobot').value = '';
  $('lap-suntik-ada').checked = false;
  $('lap-suntik-nama').value = '';
  $('lap-suntik-jadwal').value = '';
  $('lap-vit-ada').checked = false;
  $('lap-vit-nama').value = '';
  $('lap-vit-dosis').value = '';
  $('lap-catatan').value = '';
  $('catatan-counter').textContent = '0/300';
  $('form-error').textContent = '';
  state.previewLalu = new Map();
  aturToggle();
  tandaiChipIsi();
}

// ---------- Draf laporan: isian yang belum dikirim disimpan di browser (localStorage) ----------
const KUNCI_DRAF = 'lapor-ayam:draf-laporan';
const ISIAN_DRAF = ['lap-tanggal', 'lap-pakan', 'lap-mati', 'lap-sekam', 'lap-bobot', 'lap-suntik-nama', 'lap-suntik-jadwal', 'lap-vit-nama', 'lap-vit-dosis', 'lap-catatan'];
const CENTANG_DRAF = ['lap-suntik-ada', 'lap-vit-ada'];

function simpanDraf() {
  const draf = { kandangId: state.kandangId, langkah: state.langkah, nilai: {} };
  for (const id of ISIAN_DRAF) draf.nilai[id] = $(id).value;
  for (const id of CENTANG_DRAF) draf.nilai[id] = $(id).checked;
  try {
    localStorage.setItem(KUNCI_DRAF, JSON.stringify(draf));
  } catch {
    // Penyimpanan browser penuh atau diblokir (mode privat): form tetap bisa dipakai tanpa draf.
  }
}

function hapusDraf() {
  try {
    localStorage.removeItem(KUNCI_DRAF);
  } catch {
    // Abaikan: tidak ada draf yang bisa dihapus.
  }
}

function drafBerisi(nilai) {
  return ['lap-pakan', 'lap-bobot', 'lap-suntik-nama', 'lap-vit-nama', 'lap-catatan'].some((id) => String(nilai[id] ?? '').trim())
    || ['lap-mati', 'lap-sekam'].some((id) => Number(nilai[id]) > 0)
    || CENTANG_DRAF.some((id) => nilai[id] === true);
}

function pulihkanDraf() {
  let draf;
  try {
    draf = JSON.parse(localStorage.getItem(KUNCI_DRAF));
  } catch {
    return;
  }
  if (!draf?.nilai || !drafBerisi(draf.nilai)) return;
  for (const id of ISIAN_DRAF) if (typeof draf.nilai[id] === 'string') $(id).value = draf.nilai[id];
  for (const id of CENTANG_DRAF) $(id).checked = draf.nilai[id] === true;
  if (draf.nilai['lap-tanggal'] > todayLocal()) $('lap-tanggal').value = todayLocal();
  $('lap-pakan-range').value = String(Math.min(Number($('lap-pakan').value) || 0, 60));
  $('catatan-counter').textContent = `${$('lap-catatan').value.length}/300`;
  if (typeof draf.kandangId === 'string') state.kandangId = draf.kandangId;
  const langkah = Number(draf.langkah);
  if (langkah > 1 && langkah <= LANGKAH_TERAKHIR) state.langkahTujuan = langkah;
  aturToggle();
  tandaiChipIsi();
  toast('📝 Draf laporan yang belum dikirim dipulihkan.');
}

function aturToggle() {
  const suntik = $('lap-suntik-ada').checked;
  const vitamin = $('lap-vit-ada').checked;
  $('suntik-detail').hidden = !suntik;
  $('card-suntik').classList.toggle('on', suntik);
  $('vitamin-detail').hidden = !vitamin;
  $('card-vitamin').classList.toggle('on', vitamin);
}

function tandaiChipIsi() {
  for (const grup of document.querySelectorAll('.quick[data-isi]')) {
    const nilai = $(grup.dataset.isi).value.trim();
    for (const chip of grup.querySelectorAll('.chip')) chip.classList.toggle('active', chip.textContent === nilai);
  }
}

async function kirimLaporan(event) {
  event.preventDefault();
  if (state.langkah < LANGKAH_TERAKHIR) {
    keLangkah(state.langkah + 1);
    return;
  }
  if (!keLangkah(LANGKAH_TERAKHIR)) return;

  const kandang = state.konteks.kandang;
  const v = nilaiForm();
  const payload = {
    kandangId: kandang.id,
    tanggal: $('lap-tanggal').value,
    pakanSak: v.pakan,
    ayamMati: v.mati,
    penyuntikan: $('lap-suntik-ada').checked ? { nama: v.suntik } : null,
    jadwalPenyuntikanBerikutnya: v.jadwal || null,
    vitamin: $('lap-vit-ada').checked ? { nama: v.vitamin, dosis: v.dosis } : null,
    bobotRataGram: $('lap-bobot').disabled ? null : v.bobot,
    sekamKarung: v.sekam,
    catatan: $('lap-catatan').value,
  };

  const tombol = $('btn-kirim');
  tombol.disabled = true;
  tombol.textContent = '⏳ Mengirim...';
  try {
    const hasil = await api('/api/laporan', payload);
    state.laporan.delete(kandang.id);
    state.notifikasi.delete(kandang.id);
    isiDefaultLaporan();
    tampilkanSukses(kandang, hasil.laporan);
    if (hasil.gagalKirim.length) {
      toast('Laporan tersimpan, tetapi peringatan ke perusahaan gagal dikirim.', 'gagal');
      banner(`Laporan tersimpan, tetapi notifikasi gagal: ${hasil.gagalKirim.join('; ')}`);
    }
    await muatMonitoring().catch(() => {});
    // Pilih otomatis kandang berikutnya yang belum melapor hari ini.
    state.kandangId = '';
    renderPilihKandang();
    tampilkanLangkah(1);
    hapusDraf();
  } catch (err) {
    $('form-error').textContent = err.message;
  } finally {
    tombol.textContent = '🚀 Kirim ke Perusahaan';
    await perbaruiKonteksForm();
  }
}

function tampilkanSukses(kandang, laporan) {
  $('sukses-teks').textContent = `Laporan ${kandang.nama} tanggal ${formatTanggal(laporan.tanggal)} (umur ${laporan.umurHari} hari) sudah diterima ${kandang.perusahaan}.`;
  const warna = ['#7fbbe6', '#f0a6b4', '#de7687', '#4a8bbf', '#c79a7e', '#ffffff'];
  const confetti = $('confetti');
  confetti.replaceChildren(...(GERAK ? Array.from({ length: 70 }, (_, i) => {
    const potong = el('i');
    potong.style.left = `${Math.random() * 100}%`;
    potong.style.background = warna[i % warna.length];
    potong.style.animationDuration = `${2 + Math.random() * 2}s`;
    potong.style.animationDelay = `${Math.random() * 0.5}s`;
    potong.style.transform = `rotate(${Math.random() * 360}deg)`;
    return potong;
  }) : []));
  $('sukses').hidden = false;
  $('sukses').querySelector('button').focus();
}

function tutupSukses() {
  $('sukses').hidden = true;
  $('confetti').replaceChildren();
}

// ---------- Monitoring perusahaan ----------
function kandangTersaring() {
  return daftarKandang().filter((k) => (!state.perusahaan || k.perusahaan === state.perusahaan)
    && (!state.cari || `${k.nama} ${k.pemelihara} ${k.lokasi} ${k.perusahaan}`.toLowerCase().includes(state.cari))
    && (state.status === 'semua'
      || (state.status === 'belum' && !k.sudahLaporHariIni)
      || (state.status === 'bahaya' && k.peringatanBahaya > 0)));
}

function renderChipPerusahaan() {
  const perusahaan = [...new Set(daftarKandang().map((k) => k.perusahaan))].sort((a, b) => a.localeCompare(b, 'id'));
  if (!perusahaan.includes(state.perusahaan)) state.perusahaan = '';
  $('chip-perusahaan').replaceChildren(...['', ...perusahaan].map((nama) => el('button', {
    type: 'button',
    class: `chip${state.perusahaan === nama ? ' active' : ''}`,
    onclick: () => { state.perusahaan = nama; renderMonitoring(); },
  }, nama ? `🏢 ${nama}` : 'Semua perusahaan')));
}

function kpi(ikon, label, nilai, keterangan, kelas) {
  const strong = el('strong');
  if (typeof nilai === 'object') {
    const awal = state.kpiLalu.get(label) ?? 0;
    state.kpiLalu.set(label, nilai.angka);
    hitungNaik(strong, nilai.angka, nilai.format, awal);
  } else {
    strong.textContent = nilai;
  }
  return el('div', { class: `kpi ${kelas ?? ''}` },
    el('span', { class: 'k-icon', 'aria-hidden': 'true' }, ikon),
    el('div', {}, el('span', {}, label), strong, keterangan ? el('small', {}, keterangan) : null));
}

function renderMonitoring() {
  if (!state.monitoring) {
    $('kpi-monitoring').replaceChildren();
    $('daftar-kandang').replaceChildren(kosong('⏳', 'Memuat data...', ''));
    return;
  }
  renderChipPerusahaan();
  for (const chip of $('chip-status').querySelectorAll('[data-status]')) chip.classList.toggle('active', chip.dataset.status === state.status);

  const list = kandangTersaring();
  const awal = jumlah(list, (k) => k.populasiAwal);
  const mati = jumlah(list, (k) => k.totalMati);
  const lapor = list.filter((k) => k.sudahLaporHariIni).length;
  const bahayaTersedia = list.every((k) => k.peringatanBahaya !== null);
  const bahaya = jumlah(list, (k) => k.peringatanBahaya ?? 0);
  const persen = (v) => `${angka.format(Math.round(v * 100) / 100)}%`;

  $('kpi-monitoring').classList.toggle('anim', state.animasiKartu);
  $('kpi-monitoring').replaceChildren(
    kpi('🏠', 'Kandang dipantau', { angka: list.length }),
    kpi('📝', 'Sudah lapor hari ini', `${lapor}/${list.length}`, formatTanggal(state.monitoring.tanggal), lapor < list.length ? 'warn' : ''),
    kpi('🐔', 'Populasi hidup', { angka: awal - mati }, `dari ${angka.format(awal)} ekor awal`),
    kpi('📉', 'Mortalitas kumulatif', awal ? { angka: (mati / awal) * 100, format: persen } : '-', `${angka.format(mati)} ekor mati`, awal && (mati / awal) * 100 >= 5 ? 'bad' : ''),
    kpi('🚨', 'Peringatan bahaya', bahayaTersedia ? { angka: bahaya } : '?', bahayaTersedia ? 'kematian tinggi' : 'layanan notifikasi tidak tersedia', bahaya ? 'bad' : ''),
  );

  const grid = $('daftar-kandang');
  if (!list.length) {
    grid.replaceChildren(daftarKandang().length
      ? kosong('🔍', 'Tidak ada kandang yang cocok', 'Ubah filter perusahaan, status, atau kata kunci pencarian.')
      : kosong('🐣', 'Belum ada kandang', 'Daftarkan kandang mitra terlebih dahulu.', el('a', { class: 'btn primary', href: '#/kandang' }, '➕ Tambah kandang')));
  } else {
    grid.replaceChildren(...list.map((k, i) => kartuKandang(k, { indeks: i })));
  }
  if (list.length) state.animasiKartu = false;
}

function cincin(persen, kelas, label) {
  const p = Math.max(0, Math.min(100, persen));
  return el('div', { class: `ring ${kelas}` },
    svg('svg', { viewBox: '0 0 64 64', 'aria-hidden': 'true' },
      svg('circle', { class: 'ring-bg', cx: 32, cy: 32, r: 27, pathLength: 100 }),
      svg('circle', { class: 'ring-fg', cx: 32, cy: 32, r: 27, pathLength: 100, 'stroke-dasharray': `${p} 100` })),
    el('span', {}, `${angka.format(Math.round(p * 10) / 10)}%`, el('small', {}, label)));
}

function kartuKandang(k, { indeks = 0, pratinjau = false } = {}) {
  const kelas = k.mortalitasPersen >= 5 ? 'bad' : k.mortalitasPersen >= 3 ? 'warn' : '';
  const bobot = k.riwayatBobot.at(-1);
  const suntikTerlewat = k.jadwalPenyuntikanBerikutnya && k.jadwalPenyuntikanBerikutnya < todayLocal();
  const buka = () => bukaDrawer(k.id);
  const kartu = el('article', {
    class: `k-card${k.peringatanBahaya ? ' bahaya' : ''}${state.animasiKartu || pratinjau ? ' anim' : ''}`,
    tabindex: pratinjau ? null : '0',
    role: pratinjau ? null : 'button',
    'aria-label': pratinjau ? null : `Lihat detail ${k.nama}`,
    onclick: pratinjau ? null : buka,
    onkeydown: pratinjau ? null : (event) => {
      if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); buka(); }
    },
  },
  el('div', { class: 'k-top' },
    cincin(100 - k.mortalitasPersen, kelas, 'hidup'),
    el('div', {},
      el('h3', {}, k.nama),
      el('p', {}, `👨‍🌾 ${k.pemelihara}${k.lokasi ? ` · 📍 ${k.lokasi}` : ''}`),
      el('p', {}, `🏢 ${k.perusahaan}`))),
  el('div', { class: 'k-status' },
    k.sudahLaporHariIni ? el('span', { class: 'badge ok' }, '✔ Sudah lapor') : el('span', { class: 'badge warn' }, '⏳ Belum lapor'),
    k.peringatanBahaya ? el('span', { class: 'badge bad' }, `🚨 ${k.peringatanBahaya} bahaya`) : null,
    hariTimbang(k.umurHari) ? el('span', { class: 'badge warn' }, '⚖️ Hari timbang') : null,
    suntikTerlewat ? el('span', { class: 'badge bad' }, '💉 Suntik terlewat') : null),
  el('dl', { class: 'k-metrics' },
    metrik('Umur', `${k.umurHari} hari`),
    metrik('Populasi', angka.format(k.populasiSaatIni)),
    metrik('Mortalitas', `${angka.format(k.mortalitasPersen)}%`, kelas === 'bad'),
    metrik('Pakan', `${angka.format(k.totalPakanSak)} sak`),
    metrik('Sekam', `${angka.format(k.totalSekamKarung)} krg`),
    metrik('Bobot', bobot ? `${angka.format(bobot.gram)} g` : '-')),
  el('div', { class: 'k-foot' },
    el('span', {}, `💉 Suntik berikutnya: ${formatJadwal(k.jadwalPenyuntikanBerikutnya)}`),
    pratinjau ? null : el('span', { class: 'lihat' }, 'Detail →')));
  if (state.animasiKartu) kartu.style.animationDelay = `${Math.min(indeks, 8) * 60}ms`;
  return kartu;
}

function metrik(label, nilai, buruk) {
  return el('div', {}, el('dt', {}, label), el('dd', { class: buruk ? 'bad' : null }, nilai));
}

function bukaDrawer(id) {
  state.dipilih = id;
  state.tabDetail = 'bobot';
  state.animasiGrafik = true;
  $('drawer').hidden = false;
  document.body.style.overflow = 'hidden';
  $('drawer-isi').replaceChildren(el('div', { class: 'drawer-body' }, kosong('⏳', 'Memuat detail...', '')));
  renderDetail(true).then(() => $('drawer-isi').querySelector('.tutup')?.focus());
}

function tutupDrawer() {
  if ($('drawer').hidden) return;
  state.dipilih = null;
  $('drawer').hidden = true;
  document.body.style.overflow = '';
}

async function renderDetail(paksa = false) {
  const kandang = cariKandang(state.dipilih);
  if (!kandang) {
    tutupDrawer();
    return;
  }
  const [laporanHasil, notifHasil] = await Promise.allSettled([muatLaporan(kandang.id, paksa), muatNotifikasi(kandang.id, paksa)]);
  if (state.dipilih !== kandang.id) return;
  const laporan = laporanHasil.status === 'fulfilled' ? laporanHasil.value : null;
  const notifikasi = notifHasil.status === 'fulfilled' ? notifHasil.value : null;

  const tabs = [
    ['bobot', '📈 Grafik bobot'],
    ['notifikasi', `🔔 Notifikasi${notifikasi ? ` (${notifikasi.length})` : ''}`],
    ['riwayat', `🗓️ Riwayat${laporan ? ` (${laporan.length})` : ''}`],
  ];
  let panel;
  if (state.tabDetail === 'bobot') {
    panel = el('div', { class: 'chart-card' }, el('h3', {}, `⚖️ Bobot rata-rata per ${INTERVAL_TIMBANG_HARI} hari`), grafikBobot(kandang.riwayatBobot));
  } else if (state.tabDetail === 'notifikasi') {
    panel = daftarNotifikasi(notifikasi, notifHasil.reason);
  } else {
    panel = tabelLaporan(laporan, laporanHasil.reason);
  }

  $('drawer-isi').replaceChildren(
    el('div', { class: 'drawer-head' },
      el('div', { class: 'row' },
        el('div', {},
          el('h2', { id: 'drawer-judul' }, `🏠 ${kandang.nama}`),
          el('p', {}, `👨‍🌾 ${kandang.pemelihara} · 🏢 ${kandang.perusahaan}${kandang.lokasi ? ` · 📍 ${kandang.lokasi}` : ''}`)),
        el('div', { class: 'tombol-kepala' },
          el('button', { type: 'button', class: 'hapus-drawer', title: 'Hapus kandang', 'aria-label': `Hapus ${kandang.nama}`, onclick: () => bukaHapus(kandang.id) }, '🗑️'),
          el('button', { type: 'button', class: 'tutup', 'aria-label': 'Tutup detail', onclick: tutupDrawer }, '✕'))),
      el('div', { class: 'tabs', role: 'tablist' }, ...tabs.map(([id, label]) => el('button', {
        type: 'button',
        role: 'tab',
        class: state.tabDetail === id ? 'active' : null,
        'aria-selected': String(state.tabDetail === id),
        onclick: () => {
          if (state.tabDetail === id) return;
          state.tabDetail = id;
          state.animasiGrafik = id === 'bobot';
          renderDetail();
        },
      }, label)))),
    el('div', { class: 'drawer-body' },
      el('div', { class: 'kpi-grid' },
        kpi('🐣', 'Chick-in', formatTanggal(kandang.tanggalChickIn), `umur ${kandang.umurHari} hari`),
        kpi('🐔', 'Populasi hidup', angka.format(kandang.populasiSaatIni), `awal ${angka.format(kandang.populasiAwal)} ekor`),
        kpi('🪦', 'Total mati', angka.format(kandang.totalMati), `${angka.format(kandang.mortalitasPersen)}% kumulatif`, kandang.mortalitasPersen >= 5 ? 'bad' : ''),
        kpi('🌾', 'Total pakan', `${angka.format(kandang.totalPakanSak)} sak`),
        kpi('🪵', 'Total sekam', `${angka.format(kandang.totalSekamKarung)} karung`),
        kpi('💉', 'Suntik berikutnya', formatJadwal(kandang.jadwalPenyuntikanBerikutnya), null,
          kandang.jadwalPenyuntikanBerikutnya && kandang.jadwalPenyuntikanBerikutnya < todayLocal() ? 'warn' : '')),
      el('div', { class: 'tab-panel', role: 'tabpanel' }, panel)),
  );
  state.animasiGrafik = false;
}

function daftarNotifikasi(notifikasi, error) {
  if (!notifikasi) return el('p', { class: 'warning' }, error?.message ?? 'Notifikasi tidak tersedia.');
  if (!notifikasi.length) return kosong('🔕', 'Belum ada notifikasi', 'Notifikasi muncul saat ada kematian tinggi, penyuntikan, atau penimbangan.');
  return el('ul', { class: 'notif-list' }, ...notifikasi.map((n, i) => {
    const item = el('li', { class: n.tingkat },
      el('span', { class: 'n-icon', 'aria-hidden': 'true' }, n.tingkat === 'bahaya' ? '🚨' : 'ℹ️'),
      el('div', {}, el('time', { datetime: n.tanggal }, formatTanggal(n.tanggal)), n.pesan));
    item.style.animationDelay = `${Math.min(i, 10) * 40}ms`;
    return item;
  }));
}

function tabelLaporan(laporan, error) {
  if (!laporan) return el('p', { class: 'warning' }, error?.message ?? 'Laporan tidak tersedia.');
  if (!laporan.length) return kosong('📭', 'Belum ada laporan', 'Mitra belum mengirim laporan untuk kandang ini.');
  const kolom = ['Tanggal', 'Umur', 'Pakan (sak)', 'Mati (ekor)', 'Penyuntikan', 'Vitamin', 'Bobot (g)', 'Sekam (karung)', 'Catatan'];
  const angkaKolom = new Set([1, 2, 3, 6, 7]);
  return el('div', { class: 'table-wrap' }, el('table', {},
    el('thead', {}, el('tr', {}, ...kolom.map((nama, i) => el('th', { class: angkaKolom.has(i) ? 'num' : null }, nama)))),
    el('tbody', {}, ...laporan.map((item) => {
      const tinggi = item.populasiSebelum > 0 && (item.ayamMati / item.populasiSebelum) * 100 >= BATAS_MORTALITAS_HARIAN_PERSEN;
      return el('tr', { class: tinggi ? 'bad' : null },
        el('td', {}, formatTanggal(item.tanggal)),
        el('td', { class: 'num' }, item.umurHari),
        el('td', { class: 'num' }, angka.format(item.pakanSak)),
        el('td', { class: 'num' }, item.ayamMati),
        el('td', {}, item.penyuntikan ? item.penyuntikan.nama : '-',
          item.jadwalPenyuntikanBerikutnya ? el('div', { class: 'muted' }, `berikutnya ${formatTanggal(item.jadwalPenyuntikanBerikutnya)}`) : null),
        el('td', {}, item.vitamin ? `${item.vitamin.nama}${item.vitamin.dosis ? ` (${item.vitamin.dosis})` : ''}` : '-'),
        el('td', { class: `num${item.bobotRataGram ? ' weigh' : ''}` }, item.bobotRataGram ? angka.format(item.bobotRataGram) : '—'),
        el('td', { class: 'num' }, item.sekamKarung),
        el('td', {}, item.catatan || '-'),
      );
    })),
  ));
}

function grafikBobot(titik) {
  if (!titik.length) {
    return kosong('⚖️', 'Belum ada data bobot', `Bobot dicatat pada umur ${INTERVAL_TIMBANG_HARI}, ${INTERVAL_TIMBANG_HARI * 2}, ${INTERVAL_TIMBANG_HARI * 3} hari, dan seterusnya.`);
  }
  const W = 560;
  const H = 260;
  const P = { kiri: 52, kanan: 20, atas: 28, bawah: 38 };
  const maxX = Math.max(...titik.map((t) => t.umurHari)) + INTERVAL_TIMBANG_HARI;
  const maxY = Math.ceil((Math.max(...titik.map((t) => t.gram)) * 1.2) / 100) * 100;
  const x = (umur) => P.kiri + (umur / maxX) * (W - P.kiri - P.kanan);
  const y = (gram) => H - P.bawah - (gram / maxY) * (H - P.atas - P.bawah);
  const teks = (atribut, isi) => {
    const node = svg('text', atribut);
    node.textContent = isi;
    return node;
  };

  const grid = [];
  for (let i = 0; i <= 4; i += 1) {
    const nilai = (maxY / 4) * i;
    grid.push(svg('line', { class: 'grid', x1: P.kiri, x2: W - P.kanan, y1: y(nilai), y2: y(nilai) }));
    grid.push(teks({ x: P.kiri - 8, y: y(nilai) + 4, 'text-anchor': 'end' }, angka.format(nilai)));
  }
  for (let umur = 0; umur <= maxX; umur += INTERVAL_TIMBANG_HARI) {
    grid.push(teks({ x: x(umur), y: H - P.bawah + 18, 'text-anchor': 'middle' }, umur));
  }

  const garis = titik.map((t) => `${x(t.umurHari)},${y(t.gram)}`).join(' ');
  const area = `${x(titik[0].umurHari)},${y(0)} ${garis} ${x(titik.at(-1).umurHari)},${y(0)}`;
  const titikSvg = titik.flatMap((t) => {
    const judul = svg('title');
    judul.textContent = `Umur ${t.umurHari} hari (${formatTanggal(t.tanggal)}): ${angka.format(t.gram)} g`;
    return [
      svg('circle', { class: 'dot', cx: x(t.umurHari), cy: y(t.gram), r: 6 }, judul),
      teks({ class: 'value', x: x(t.umurHari), y: y(t.gram) - 12, 'text-anchor': 'middle' }, `${angka.format(t.gram)} g`),
    ];
  });

  return svg('svg', { class: `chart${state.animasiGrafik ? ' anim' : ''}`, viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': 'Grafik bobot rata-rata ayam per umur' },
    svg('defs', {}, svg('linearGradient', { id: 'grad-area', x1: 0, x2: 0, y1: 0, y2: 1 },
      svg('stop', { offset: '0%', 'stop-color': '#7fbbe6', 'stop-opacity': '0.35' }),
      svg('stop', { offset: '100%', 'stop-color': '#7fbbe6', 'stop-opacity': '0' }))),
    ...grid,
    svg('line', { class: 'axis', x1: P.kiri, x2: W - P.kanan, y1: y(0), y2: y(0) }),
    svg('line', { class: 'axis', x1: P.kiri, x2: P.kiri, y1: P.atas, y2: y(0) }),
    svg('polygon', { class: 'area', points: area }),
    svg('polyline', { class: 'line', points: garis, pathLength: 1 }),
    ...titikSvg,
    teks({ x: (W + P.kiri) / 2, y: H - 4, 'text-anchor': 'middle' }, 'Umur (hari)'),
    teks({ x: 12, y: P.atas - 10 }, 'gram'),
  );
}

async function segarkanMonitoring() {
  const tombol = $('btn-refresh');
  tombol.classList.add('loading');
  try {
    await muatMonitoring();
    state.laporan.clear();
    state.notifikasi.clear();
    $('terakhir-diperbarui').textContent = `Diperbarui ${new Date().toLocaleTimeString('id-ID')}`;
  } catch {
    $('terakhir-diperbarui').textContent = 'Gagal memperbarui';
  } finally {
    tombol.classList.remove('loading');
  }
  const bar = $('refresh-bar');
  bar.classList.remove('jalan');
  void bar.offsetWidth;
  bar.classList.add('jalan');
  if (state.rute !== 'monitoring') return;
  renderMonitoring();
  if (state.dipilih) await renderDetail(true);
}

function mulaiRefresh() {
  clearInterval(state.refreshTimer);
  state.refreshTimer = setInterval(segarkanMonitoring, REFRESH_MS);
}

// ---------- Halaman kandang ----------
function renderHalamanKandang() {
  const list = daftarKandang();
  $('daftar-perusahaan').replaceChildren(...[...new Set(list.map((k) => k.perusahaan))].map((nama) => el('option', { value: nama })));
  renderPratinjauKandang();
  const box = $('list-kandang');
  if (!state.monitoring) {
    box.replaceChildren(kosong('⏳', 'Memuat data...', ''));
    return;
  }
  if (!list.length) {
    box.replaceChildren(kosong('🐣', 'Belum ada kandang', 'Isi form di atas untuk mendaftarkan kandang pertama.'));
    return;
  }
  box.replaceChildren(...list.map((k, i) => {
    const kartu = el('div', { class: 'mini', 'data-id': k.id },
      el('strong', {}, `🏠 ${k.nama}`),
      el('p', {}, `👨‍🌾 ${k.pemelihara} · 🏢 ${k.perusahaan}`),
      el('p', {}, `Chick-in ${formatTanggal(k.tanggalChickIn)} · umur ${k.umurHari} hari · ${angka.format(k.populasiSaatIni)} ekor`),
      el('div', { class: 'aksi' },
        el('button', { type: 'button', class: 'btn primary sm', onclick: () => { state.kandangId = k.id; location.hash = '#/lapor'; } }, '📝 Lapor'),
        el('button', { type: 'button', class: 'btn outline sm', onclick: () => { state.bukaSetelahRute = k.id; location.hash = '#/monitoring'; } }, '📊 Pantau'),
        el('button', { type: 'button', class: 'btn hapus-kecil sm', title: 'Hapus kandang', 'aria-label': `Hapus ${k.nama}`, onclick: () => bukaHapus(k.id) },
          el('span', { class: 'tong', 'aria-hidden': 'true' }, '🗑️'), 'Hapus')));
    kartu.style.animationDelay = `${Math.min(i, 8) * 50}ms`;
    return kartu;
  }));
}

function renderPratinjauKandang() {
  const chickIn = $('kan-chickin').value;
  const populasi = nilaiAngka($('kan-populasi')) ?? 0;
  const umur = chickIn && chickIn <= todayLocal() ? daysBetween(chickIn, todayLocal()) : 0;
  $('preview-kandang').replaceChildren(kartuKandang({
    id: 'pratinjau',
    nama: $('kan-nama').value.trim() || 'Nama kandang',
    pemelihara: $('kan-pemelihara').value.trim() || 'Mitra (pemelihara)',
    perusahaan: $('kan-perusahaan').value.trim() || 'Perusahaan',
    lokasi: $('kan-lokasi').value.trim(),
    umurHari: umur,
    populasiAwal: populasi,
    populasiSaatIni: populasi,
    mortalitasPersen: 0,
    totalPakanSak: 0,
    totalSekamKarung: 0,
    riwayatBobot: [],
    sudahLaporHariIni: false,
    peringatanBahaya: 0,
    jadwalPenyuntikanBerikutnya: null,
  }, { pratinjau: true }));
}

async function simpanKandang(event) {
  event.preventDefault();
  const error = $('kandang-error');
  error.textContent = '';
  const payload = {
    nama: $('kan-nama').value,
    pemelihara: $('kan-pemelihara').value,
    perusahaan: $('kan-perusahaan').value,
    lokasi: $('kan-lokasi').value,
    tanggalChickIn: $('kan-chickin').value,
    populasiAwal: nilaiAngka($('kan-populasi')),
  };
  const tombol = $('btn-kandang');
  tombol.disabled = true;
  try {
    const { kandang } = await api('/api/kandang', payload);
    toast(`🐔 ${kandang.nama} berhasil ditambahkan.`);
    $('form-kandang').reset();
    $('kan-chickin').value = todayLocal();
    state.kandangId = kandang.id;
    await muatMonitoring().catch(() => {});
    renderHalamanKandang();
  } catch (err) {
    error.textContent = err.message;
  } finally {
    tombol.disabled = false;
  }
}

// ---------- Hapus kandang (cascade: laporan & notifikasi kandang ikut terhapus) ----------
let kandangDihapus = null;
let fokusSebelumHapus = null;

function bukaHapus(id) {
  const kandang = cariKandang(id);
  if (!kandang) return;
  kandangDihapus = kandang;
  fokusSebelumHapus = document.activeElement;
  const adaLaporan = kandang.jumlahLaporan > 0;
  $('hapus-judul').textContent = `Hapus ${kandang.nama}?`;
  $('hapus-teks').textContent = adaLaporan
    ? 'Tindakan ini permanen. Data berikut ikut terhapus dari database:'
    : 'Kandang ini belum punya laporan, jadi aman dihapus bila salah dibuat.';
  $('hapus-rincian').replaceChildren(...(adaLaporan ? [
    el('li', {}, `🏠 Data kandang (👨‍🌾 ${kandang.pemelihara} · 🏢 ${kandang.perusahaan})`),
    el('li', {}, `📝 ${angka.format(kandang.jumlahLaporan)} laporan harian`),
    el('li', {}, '🔔 Semua notifikasi kandang ini untuk perusahaan'),
  ] : []));
  $('hapus-ketik-wrap').hidden = !adaLaporan;
  $('hapus-nama').textContent = kandang.nama;
  $('hapus-ketik').value = '';
  $('hapus-error').textContent = '';
  $('hapus').hidden = false;
  (adaLaporan ? $('hapus-ketik') : $('btn-hapus')).focus();
}

function tutupHapus() {
  if ($('hapus').hidden) return;
  $('hapus').hidden = true;
  kandangDihapus = null;
  if (fokusSebelumHapus?.isConnected) fokusSebelumHapus.focus();
}

function gemetar(node) {
  node.classList.remove('gemetar');
  void node.offsetWidth;
  node.classList.add('gemetar');
}

async function konfirmasiHapus(event) {
  event.preventDefault();
  const kandang = kandangDihapus;
  if (!kandang) return;
  const sama = (a) => a.trim().toLocaleLowerCase('id-ID') === kandang.nama.toLocaleLowerCase('id-ID');
  if (kandang.jumlahLaporan > 0 && !sama($('hapus-ketik').value)) {
    $('hapus-error').textContent = 'Nama kandang belum sesuai.';
    gemetar($('form-hapus'));
    $('hapus-ketik').focus();
    return;
  }
  const tombol = $('btn-hapus');
  tombol.disabled = true;
  tombol.textContent = '⏳ Menghapus...';
  try {
    const hasil = await api(`/api/kandang/${encodeURIComponent(kandang.id)}`, undefined, 'DELETE');
    tutupHapus();
    await lepasKandang(kandang.id);
    toast(`🗑️ ${kandang.nama} dihapus${hasil.laporanDihapus ? ` beserta ${angka.format(hasil.laporanDihapus)} laporan` : ''}.`);
  } catch (err) {
    if (err.status === 404) {
      tutupHapus();
      await lepasKandang(kandang.id);
      toast(`${kandang.nama} sudah dihapus sebelumnya.`);
    } else {
      $('hapus-error').textContent = err.message;
      gemetar($('form-hapus'));
    }
  } finally {
    tombol.disabled = false;
    tombol.textContent = '🗑️ Ya, hapus';
  }
}

async function lepasKandang(id) {
  state.laporan.delete(id);
  state.notifikasi.delete(id);
  if (state.bukaSetelahRute === id) state.bukaSetelahRute = null;
  if (state.dipilih === id) tutupDrawer();
  let draf = null;
  try { draf = JSON.parse(localStorage.getItem(KUNCI_DRAF)); } catch { /* tanpa draf */ }
  if (state.kandangId === id || draf?.kandangId === id) {
    state.kandangId = '';
    isiDefaultLaporan();
    hapusDraf();
  }
  const kartu = [...document.querySelectorAll('.mini[data-id]')].find((node) => node.dataset.id === id);
  if (kartu && GERAK) {
    kartu.classList.add('terhapus');
    await new Promise((selesai) => setTimeout(selesai, 450));
  }
  await muatMonitoring().catch(() => {});
  if (state.rute === 'monitoring') renderMonitoring();
  else renderRute();
}

// ---------- Event ----------
function ubahAngka(input, nilaiBaru) {
  if (input.disabled) return;
  input.value = String(Math.max(Number(input.min || 0), Math.round(nilaiBaru * 10) / 10));
  input.classList.remove('bump');
  void input.offsetWidth;
  input.classList.add('bump');
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

function pasangEvent() {
  window.addEventListener('hashchange', tampilkanRute);
  $('nav-toggle').addEventListener('click', () => {
    const buka = $('nav-links').classList.toggle('open');
    $('nav-toggle').setAttribute('aria-expanded', String(buka));
  });

  document.addEventListener('click', (event) => {
    const tombolAngka = event.target.closest('[data-target]');
    if (tombolAngka) {
      const input = $(tombolAngka.dataset.target);
      if ('set' in tombolAngka.dataset) ubahAngka(input, Number(tombolAngka.dataset.set));
      else ubahAngka(input, (nilaiAngka(input) ?? 0) + Number(tombolAngka.dataset.step ?? tombolAngka.dataset.tambah));
      return;
    }
    const fitur = event.target.closest('[data-go-langkah]');
    if (fitur) {
      state.langkahTujuan = Number(fitur.dataset.goLangkah);
      location.hash = '#/lapor';
      return;
    }
    const chipIsi = event.target.closest('.quick[data-isi] .chip');
    if (chipIsi) {
      const input = $(chipIsi.parentElement.dataset.isi);
      input.value = chipIsi.textContent;
      input.dispatchEvent(new Event('input', { bubbles: true }));
      return;
    }
    if (event.target.closest('[data-tutup-sukses]')) tutupSukses();
    if (event.target.closest('[data-tutup-drawer]')) tutupDrawer();
    if (event.target.closest('[data-batal-hapus]') || event.target === $('hapus')) tutupHapus();
  });

  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    if (!$('hapus').hidden) tutupHapus();
    else if (!$('sukses').hidden) tutupSukses();
    else tutupDrawer();
  });
  $('form-hapus').addEventListener('submit', konfirmasiHapus);
  $('hapus-ketik').addEventListener('input', () => { $('hapus-error').textContent = ''; });

  // Beranda
  $('sim-range').addEventListener('input', renderSimulasi);

  // Wizard
  for (const tombol of document.querySelectorAll('#steps [data-langkah]')) {
    tombol.addEventListener('click', () => keLangkah(Number(tombol.dataset.langkah)));
  }
  $('btn-lanjut').addEventListener('click', () => keLangkah(state.langkah + 1));
  $('btn-kembali').addEventListener('click', () => tampilkanLangkah(Math.max(1, state.langkah - 1)));
  $('btn-kosongkan').addEventListener('click', () => {
    isiDefaultLaporan();
    hapusDraf();
    renderPreview();
    if (state.langkah === LANGKAH_TERAKHIR) renderReceipt();
  });
  $('lap-tanggal').addEventListener('change', perbaruiKonteksForm);
  for (const chip of document.querySelectorAll('[data-tanggal]')) {
    chip.addEventListener('click', () => {
      $('lap-tanggal').value = addDays(todayLocal(), Number(chip.dataset.tanggal));
      perbaruiKonteksForm();
    });
  }
  for (const chip of document.querySelectorAll('#quick-jadwal [data-hari]')) {
    chip.addEventListener('click', () => {
      const tanggal = $('lap-tanggal').value;
      $('lap-suntik-jadwal').value = chip.dataset.hari && tanggal ? addDays(tanggal, Number(chip.dataset.hari)) : '';
      renderPreview();
    });
  }
  $('lap-pakan-range').addEventListener('input', (event) => {
    $('lap-pakan').value = event.target.value;
    renderPreview();
  });
  $('form-laporan').addEventListener('input', (event) => {
    if (event.target.id === 'lap-catatan') $('catatan-counter').textContent = `${event.target.value.length}/300`;
    if (event.target.id === 'lap-pakan') $('lap-pakan-range').value = String(Math.min(Number(event.target.value) || 0, 60));
    if (event.target.id !== 'lap-pakan-range') renderPreview();
    tandaiChipIsi();
    if ($('form-error').textContent) $('form-error').textContent = '';
  });
  $('lap-suntik-ada').addEventListener('change', () => {
    aturToggle();
    if ($('lap-suntik-ada').checked) $('lap-suntik-nama').focus();
  });
  $('lap-vit-ada').addEventListener('change', () => {
    aturToggle();
    if ($('lap-vit-ada').checked) $('lap-vit-nama').focus();
  });
  $('form-laporan').addEventListener('submit', kirimLaporan);
  // Simpan draf setelah handler lain selesai mengubah nilai (input, centang, chip tanggal/jadwal/isi cepat).
  for (const jenis of ['input', 'change', 'click']) {
    $('form-laporan').addEventListener(jenis, () => queueMicrotask(simpanDraf));
  }

  // Monitoring
  $('cari-kandang').addEventListener('input', (event) => { state.cari = event.target.value.trim().toLowerCase(); renderMonitoring(); });
  for (const chip of $('chip-status').querySelectorAll('[data-status]')) {
    chip.addEventListener('click', () => { state.status = chip.dataset.status; renderMonitoring(); });
  }
  $('btn-refresh').addEventListener('click', () => { segarkanMonitoring(); mulaiRefresh(); });

  // Kandang
  $('form-kandang').addEventListener('input', renderPratinjauKandang);
  $('form-kandang').addEventListener('submit', simpanKandang);
  for (const chip of document.querySelectorAll('[data-populasi]')) {
    chip.addEventListener('click', () => {
      $('kan-populasi').value = chip.dataset.populasi;
      renderPratinjauKandang();
    });
  }
}

function mulai() {
  const hariIni = todayLocal();
  $('lap-tanggal').value = hariIni;
  $('kan-chickin').value = hariIni;
  $('kan-chickin').max = hariIni;
  renderMateri();
  renderSimulasi();
  isiDefaultLaporan();
  tampilkanLangkah(1);
  pulihkanDraf();
  pasangEvent();
  tampilkanRute();
}

mulai();
