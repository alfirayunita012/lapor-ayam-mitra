// Presentation layer — efek interaksi & animasi.
// Dipisah dari app.js (Single Responsibility): app.js mengurus data & alur, file ini hanya mempercantik tampilan.
// Semua teks dimasukkan lewat textContent dan gaya lewat CSSOM (aman untuk CSP).

const GERAK = !matchMedia('(prefers-reduced-motion: reduce)').matches;
const MOUSE = matchMedia('(hover: hover) and (pointer: fine)').matches;
const $ = (id) => document.getElementById(id);

function buat(tag, kelas, teks) {
  const node = document.createElement(tag);
  if (kelas) node.className = kelas;
  if (teks) node.textContent = teks;
  return node;
}

function ulangKelas(node, kelas) {
  node.classList.remove(kelas);
  void node.offsetWidth;
  node.classList.add(kelas);
}

const tunggu = (ms) => new Promise((selesai) => setTimeout(selesai, ms));

// ---------- Navbar: indikator yang bergeser mengikuti menu ----------
function pasangIndikatorMenu() {
  const nav = $('nav-links');
  const indikator = buat('span', 'nav-indikator');
  indikator.setAttribute('aria-hidden', 'true');
  nav.prepend(indikator);
  nav.classList.add('ada-indikator');

  const geser = (link) => {
    if (!link || getComputedStyle(nav).flexDirection === 'column') {
      indikator.style.opacity = '0';
      return;
    }
    indikator.style.opacity = '1';
    indikator.style.width = `${link.offsetWidth}px`;
    indikator.style.height = `${link.offsetHeight}px`;
    indikator.style.transform = `translate(${link.offsetLeft}px, ${link.offsetTop}px)`;
  };
  const keAktif = () => requestAnimationFrame(() => geser(nav.querySelector('a.active')));

  nav.addEventListener('pointerover', (event) => {
    const link = event.target.closest('a');
    if (link) geser(link);
  });
  nav.addEventListener('pointerleave', keAktif);
  window.addEventListener('hashchange', keAktif);
  window.addEventListener('resize', keAktif);
  document.fonts?.ready.then(keAktif);
  keAktif();
}

// ---------- Progres gulir, bayangan navbar & tombol ke atas ----------
function pasangGulir() {
  const nav = document.querySelector('.nav');
  const bar = buat('div', 'progres-gulir');
  bar.setAttribute('aria-hidden', 'true');
  nav.append(bar);

  const naik = buat('button', 'ke-atas');
  naik.type = 'button';
  naik.setAttribute('aria-label', 'Kembali ke atas');
  naik.append(buat('span', '', '↑'));
  document.body.append(naik);
  naik.addEventListener('click', () => window.scrollTo({ top: 0, behavior: GERAK ? 'smooth' : 'auto' }));

  let antre = false;
  const perbarui = () => {
    antre = false;
    const maks = document.documentElement.scrollHeight - window.innerHeight;
    const persen = maks > 0 ? Math.min(1, window.scrollY / maks) : 0;
    bar.style.transform = `scaleX(${persen})`;
    naik.style.setProperty('--p', `${Math.round(persen * 100)}%`);
    naik.classList.toggle('tampil', window.scrollY > 500);
    nav.classList.toggle('tergulir', window.scrollY > 8);
  };
  const jadwalkan = () => {
    if (antre) return;
    antre = true;
    requestAnimationFrame(perbarui);
  };
  window.addEventListener('scroll', jadwalkan, { passive: true });
  window.addEventListener('resize', jadwalkan);
  window.addEventListener('hashchange', jadwalkan);
  perbarui();
}

// ---------- Transisi antarhalaman + ayam berlari di bawah navbar ----------
function pasangTransisiHalaman() {
  const pelari = buat('span', 'lari-ayam', '🐤');
  pelari.setAttribute('aria-hidden', 'true');
  document.querySelector('.nav').append(pelari);

  let halamanLalu = document.querySelector('.page:not([hidden])')?.id;
  let timer = null;
  window.addEventListener('hashchange', () => requestAnimationFrame(() => {
    const halaman = document.querySelector('.page:not([hidden])');
    if (!halaman || halaman.id === halamanLalu) return;
    halamanLalu = halaman.id;
    if (!GERAK) return;
    for (const lain of document.querySelectorAll('.page.masuk')) lain.classList.remove('masuk');
    ulangKelas(halaman, 'masuk');
    ulangKelas(pelari, 'lari');
    // Kelas dilepas setelah semua animasi judul selesai agar transform tidak tertinggal di elemen halaman.
    clearTimeout(timer);
    timer = setTimeout(() => halaman.classList.remove('masuk'), 900);
  }));
  pelari.addEventListener('animationend', (event) => {
    if (event.animationName === 'ayam-lari') pelari.classList.remove('lari');
  });
}

// ---------- Beranda ----------
function pecahJudulHero() {
  const h1 = document.querySelector('.hero h1');
  if (!h1) return;
  h1.setAttribute('aria-label', h1.innerText.replace(/\s+/g, ' ').trim());
  let urutan = 0;
  const jeda = () => `${150 + urutan++ * 75}ms`;
  for (const node of [...h1.childNodes]) {
    if (node.nodeType === Node.TEXT_NODE) {
      const potongan = document.createDocumentFragment();
      for (const bagian of node.textContent.split(/(\s+)/)) {
        if (!bagian) continue;
        if (/^\s+$/.test(bagian)) {
          potongan.append(' ');
          continue;
        }
        const kata = buat('span', 'kata', bagian);
        kata.setAttribute('aria-hidden', 'true');
        kata.style.animationDelay = jeda();
        potongan.append(kata);
      }
      node.replaceWith(potongan);
    } else if (node.classList?.contains('grad')) {
      node.setAttribute('aria-hidden', 'true');
      node.classList.add('grad-masuk');
      node.style.animationDelay = `${jeda()}, 0ms`;
    }
  }
}

async function pasangKetik() {
  const node = document.querySelector('[data-ketik]');
  if (!node || !GERAK) return;
  const daftar = node.dataset.ketik.split('|');
  let i = 0;
  for (;;) {
    await tunggu(2400);
    const lama = daftar[i];
    for (let n = lama.length; n >= 0; n -= 1) {
      node.textContent = lama.slice(0, n);
      await tunggu(30);
    }
    i = (i + 1) % daftar.length;
    const baru = daftar[i];
    for (let n = 1; n <= baru.length; n += 1) {
      node.textContent = baru.slice(0, n);
      await tunggu(60);
    }
  }
}

function pasangParalaks() {
  const hero = document.querySelector('.hero');
  if (!hero || !GERAK || !MOUSE) return;
  hero.addEventListener('pointermove', (event) => {
    const kotak = hero.getBoundingClientRect();
    hero.style.setProperty('--px', ((event.clientX - kotak.left) / kotak.width - 0.5).toFixed(3));
    hero.style.setProperty('--py', ((event.clientY - kotak.top) / kotak.height - 0.5).toFixed(3));
  });
  hero.addEventListener('pointerleave', () => {
    hero.style.setProperty('--px', '0');
    hero.style.setProperty('--py', '0');
  });
}

function pasangTombolMagnet() {
  if (!GERAK || !MOUSE) return;
  for (const tombol of document.querySelectorAll('.hero-cta .btn')) {
    tombol.addEventListener('pointermove', (event) => {
      const kotak = tombol.getBoundingClientRect();
      const x = (event.clientX - kotak.left - kotak.width / 2) * 0.18;
      const y = (event.clientY - kotak.top - kotak.height / 2) * 0.3;
      tombol.style.translate = `${x.toFixed(1)}px ${y.toFixed(1)}px`;
    });
    tombol.addEventListener('pointerleave', () => { tombol.style.translate = ''; });
  }
}

// ---------- Suara ayam: disintesis dengan Web Audio API (tanpa file audio) ----------
let konteks = null;

function audio() {
  const Konteks = window.AudioContext || window.webkitAudioContext;
  if (!Konteks) return null;
  konteks ??= new Konteks();
  if (konteks.state === 'suspended') konteks.resume();
  return konteks;
}

// frek: daftar [hz, posisi 0..1 dalam durasi] — nada meluncur di antara titik-titiknya.
function nada(ctx, { mulai, durasi, frek, tipe = 'sine', volume = 0.12, saring, getar }) {
  const osc = ctx.createOscillator();
  const penguat = ctx.createGain();
  osc.type = tipe;
  osc.frequency.setValueAtTime(frek[0][0], mulai);
  for (const [hz, posisi] of frek.slice(1)) osc.frequency.exponentialRampToValueAtTime(hz, mulai + posisi * durasi);
  penguat.gain.setValueAtTime(0.0001, mulai);
  penguat.gain.exponentialRampToValueAtTime(volume, mulai + Math.min(0.012, durasi / 4));
  penguat.gain.exponentialRampToValueAtTime(0.0001, mulai + durasi);

  let ujung = osc;
  if (saring) {
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = saring.hz;
    filter.Q.value = saring.q;
    ujung = ujung.connect(filter);
  }
  ujung.connect(penguat).connect(ctx.destination);

  if (getar) {
    const lfo = ctx.createOscillator();
    const kedalaman = ctx.createGain();
    lfo.frequency.value = getar.hz;
    kedalaman.gain.value = getar.dalam;
    lfo.connect(kedalaman).connect(osc.frequency);
    lfo.start(mulai);
    lfo.stop(mulai + durasi);
  }
  osc.start(mulai);
  osc.stop(mulai + durasi + 0.02);
}

const acak = (min, maks) => min + Math.random() * (maks - min);

// "Cip-cip-cip!" anak ayam: siulan tinggi yang naik lalu turun cepat.
function bunyiCicit() {
  const ctx = audio();
  if (!ctx) return;
  const t = ctx.currentTime + 0.01;
  const jumlah = 2 + Math.floor(Math.random() * 2);
  for (let i = 0; i < jumlah; i += 1) {
    const dasar = acak(2700, 3300);
    nada(ctx, { mulai: t + i * acak(0.11, 0.15), durasi: acak(0.07, 0.1), frek: [[dasar * 0.85, 0], [dasar * 1.35, 0.3], [dasar * 0.8, 1]] });
  }
}

// "Tok" petok ayam: gelombang gergaji yang disaring agar terdengar seperti suara tenggorokan.
function petok(ctx, mulai, hz, durasi = 0.09, volume = 0.3) {
  nada(ctx, { mulai, durasi, tipe: 'sawtooth', volume, frek: [[hz * 1.4, 0], [hz, 0.3], [hz * 0.65, 1]], saring: { hz: 1300, q: 4 } });
}

// "Pe-tok, pe-tok, PETOOOOK!" — dipakai saat slider jatuh di hari timbang.
function bunyiPetokHeboh(ctx, t) {
  petok(ctx, t, 560);
  petok(ctx, t + 0.12, 620);
  petok(ctx, t + 0.3, 560);
  petok(ctx, t + 0.42, 640);
  nada(ctx, { mulai: t + 0.58, durasi: 0.5, tipe: 'sawtooth', volume: 0.3, frek: [[480, 0], [950, 0.25], [700, 1]], saring: { hz: 1500, q: 2.5 }, getar: { hz: 11, dalam: 35 } });
}

// "Kukuruyuuuk!" ayam jago — hadiah saat slider mencapai umur panen (maksimum).
function bunyiKukuruyuk(ctx, t) {
  const suku = [[420, 0.12], [620, 0.12], [560, 0.16], [820, 0.75]];
  let mulai = t;
  for (const [hz, durasi] of suku) {
    const akhir = durasi > 0.5 ? hz * 0.7 : hz * 0.95;
    nada(ctx, { mulai, durasi, tipe: 'sawtooth', volume: 0.28, frek: [[hz * 0.9, 0], [hz, 0.2], [akhir, 1]], saring: { hz: 1600, q: 2 }, getar: durasi > 0.5 ? { hz: 7, dalam: 25 } : undefined });
    mulai += durasi + 0.02;
  }
}

let terakhirGeser = 0;
let terakhirHeboh = 0;

// Suara slider mengikuti umur: anak ayam mencicit makin rendah, lalu berubah jadi petok saat dewasa.
function bunyiGeser(umur, maks, timbang) {
  const ctx = audio();
  if (!ctx) return;
  const sekarang = performance.now();
  const t = ctx.currentTime + 0.01;
  if ((umur === maks || timbang) && sekarang - terakhirHeboh > 900) {
    terakhirHeboh = sekarang;
    terakhirGeser = sekarang;
    if (umur === maks) bunyiKukuruyuk(ctx, t);
    else bunyiPetokHeboh(ctx, t);
    return;
  }
  if (sekarang - terakhirGeser < 70 || sekarang - terakhirHeboh < 600) return;
  terakhirGeser = sekarang;
  if (umur <= 10) {
    const hz = 3400 - umur * 90;
    nada(ctx, { mulai: t, durasi: 0.07, volume: 0.09, frek: [[hz * 0.9, 0], [hz * 1.2, 0.3], [hz * 0.8, 1]] });
  } else {
    petok(ctx, t, 760 - umur * 7, 0.08, 0.22);
  }
}

const SAPAAN = [
  'Ciap! Sudah lapor hari ini? 📝',
  'Jangan lupa timbang tiap 5 hari ⚖️',
  'Pakan habis berapa sak? 🌾',
  'Sekam kering, ayam senang 🪵',
  'Vaksin tepat waktu ya 💉',
  'Vitamin bikin aku kuat 💊',
];

function pasangAyamJalan() {
  const ayam = $('ayam-jalan');
  if (!ayam) return;
  const gelembung = ayam.querySelector('.gelembung');
  let urutan = 0;
  let timer = null;
  ayam.addEventListener('click', () => {
    bunyiCicit();
    const strip = ayam.parentElement.getBoundingClientRect();
    const posisi = ayam.getBoundingClientRect();
    gelembung.classList.toggle('kanan', posisi.left - strip.left > strip.width / 2);
    gelembung.textContent = SAPAAN[urutan++ % SAPAAN.length];
    ulangKelas(gelembung, 'tampil');
    if (GERAK && ayam.animate) {
      ayam.animate([{ translate: '0 0' }, { translate: '0 -24px', offset: 0.4 }, { translate: '0 0' }], { duration: 550, easing: 'ease-out' });
    }
    if (GERAK) {
      for (let i = 0; i < 5; i += 1) {
        const hati = buat('span', 'hati', ['💙', '🩷', '✨'][i % 3]);
        hati.setAttribute('aria-hidden', 'true');
        hati.style.setProperty('--x', `${(Math.random() - 0.5) * 70}px`);
        hati.style.animationDelay = `${i * 60}ms`;
        ayam.append(hati);
        hati.addEventListener('animationend', () => hati.remove());
      }
    }
    clearTimeout(timer);
    timer = setTimeout(() => gelembung.classList.remove('tampil'), 2600);
  });
}

function pasangSimulasi() {
  const range = $('sim-range');
  const ayam = $('sim-chick');
  if (!range || !ayam) return;
  range.addEventListener('input', () => {
    bunyiGeser(Number(range.value), Number(range.max), $('sim-result').classList.contains('timbang'));
    ulangKelas(ayam, 'goyang');
    if (!GERAK || !$('sim-result').classList.contains('timbang')) return;
    const kartu = ayam.closest('.sim-card');
    for (let i = 0; i < 6; i += 1) {
      const kilau = buat('span', 'kilau', '✨');
      kilau.setAttribute('aria-hidden', 'true');
      const sudut = (Math.PI * 2 * i) / 6;
      kilau.style.left = `${ayam.offsetLeft + ayam.offsetWidth / 2}px`;
      kilau.style.top = `${ayam.offsetTop + ayam.offsetHeight / 2}px`;
      kilau.style.setProperty('--x', `${Math.cos(sudut) * 60}px`);
      kilau.style.setProperty('--y', `${Math.sin(sudut) * 50}px`);
      kartu.append(kilau);
      kilau.addEventListener('animationend', () => kilau.remove());
    }
  });
}

// ---------- Kartu 3D: miring mengikuti kursor + sorotan cahaya ----------
const KARTU_MIRING = '.feature, .k-card, .kpi, .materi, .mini, .sim-card, .opsi-kandang';

function pasangKartuMiring() {
  if (!GERAK || !MOUSE) return;
  let aktif = null;
  const lepas = (kartu) => {
    const awal = kartu.style.rotate;
    kartu.style.rotate = '';
    if (awal && kartu.animate) kartu.animate([{ rotate: awal }, { rotate: 'none' }], { duration: 350, easing: 'ease-out' });
  };
  document.addEventListener('pointermove', (event) => {
    const kartu = event.target.closest?.(KARTU_MIRING) ?? null;
    if (kartu !== aktif) {
      if (aktif) lepas(aktif);
      aktif = kartu;
    }
    if (!kartu) return;
    const kotak = kartu.getBoundingClientRect();
    const x = (event.clientX - kotak.left) / kotak.width;
    const y = (event.clientY - kotak.top) / kotak.height;
    kartu.style.setProperty('--mx', `${(x * 100).toFixed(1)}%`);
    kartu.style.setProperty('--my', `${(y * 100).toFixed(1)}%`);
    const maks = kartu.classList.contains('sim-card') ? 5 : 8;
    const rx = (0.5 - y) * maks;
    const ry = (x - 0.5) * maks;
    const sudut = Math.hypot(rx, ry);
    kartu.style.rotate = sudut < 0.05 ? '' : `${rx.toFixed(3)} ${ry.toFixed(3)} 0 ${sudut.toFixed(2)}deg`;
  });
  document.addEventListener('pointerleave', () => {
    if (aktif) lepas(aktif);
    aktif = null;
  });
}

// ---------- Riak klik & angka melayang ----------
function pasangRiak() {
  if (!GERAK) return;
  document.addEventListener('pointerdown', (event) => {
    const target = event.target.closest('.btn, .chip, .round, .nav-links a, .tabs button, .feature, .ke-atas');
    if (!target || target.disabled) return;
    const kotak = target.getBoundingClientRect();
    const ukuran = Math.max(kotak.width, kotak.height) * 2;
    const riak = buat('span', 'riak');
    riak.setAttribute('aria-hidden', 'true');
    riak.style.width = `${ukuran}px`;
    riak.style.height = `${ukuran}px`;
    riak.style.left = `${event.clientX - kotak.left - ukuran / 2}px`;
    riak.style.top = `${event.clientY - kotak.top - ukuran / 2}px`;
    target.append(riak);
    riak.addEventListener('animationend', () => riak.remove());
  });

  document.addEventListener('click', (event) => {
    const tombol = event.target.closest('.round[data-step]');
    if (!tombol || tombol.disabled) return;
    const langkah = Number(tombol.dataset.step);
    const kotak = tombol.getBoundingClientRect();
    const angka = buat('span', `angka-terbang${langkah < 0 ? ' kurang' : ''}`, `${langkah > 0 ? '+' : '−'}${String(Math.abs(langkah)).replace('.', ',')}`);
    angka.setAttribute('aria-hidden', 'true');
    angka.style.left = `${kotak.left + kotak.width / 2}px`;
    angka.style.top = `${kotak.top}px`;
    document.body.append(angka);
    angka.addEventListener('animationend', () => angka.remove());
  });
}

// ---------- Wizard: ayam tumbuh mengikuti langkah (🥚 → 🐔) ----------
const TAHAP_AYAM = ['🥚', '🐣', '🐤', '🐥', '🐔'];

function pasangAyamLangkah() {
  const steps = $('steps');
  const form = $('form-laporan');
  if (!steps || !form) return;
  const ayam = buat('span', 'langkah-ayam');
  ayam.setAttribute('aria-hidden', 'true');
  form.append(ayam);

  const atur = () => {
    const daftar = [...steps.children];
    const nomor = daftar.findIndex((li) => li.classList.contains('active'));
    const lingkaran = daftar[nomor]?.querySelector('span');
    if (!lingkaran || !form.offsetParent) return;
    const kotakForm = form.getBoundingClientRect();
    const kotak = lingkaran.getBoundingClientRect();
    ayam.style.left = `${kotak.left - kotakForm.left + kotak.width / 2}px`;
    ayam.style.top = `${kotak.top - kotakForm.top}px`;
    const tahap = TAHAP_AYAM[nomor] ?? '🐔';
    if (ayam.textContent !== tahap) {
      ayam.textContent = tahap;
      ulangKelas(ayam, 'lompat');
    }
  };
  new MutationObserver(atur).observe(steps, { subtree: true, attributes: true, attributeFilter: ['class'] });
  window.addEventListener('resize', atur);
  window.addEventListener('hashchange', () => requestAnimationFrame(atur));
  document.fonts?.ready.then(atur);
  atur();
}

function mulaiEfek() {
  pasangIndikatorMenu();
  pasangGulir();
  pasangTransisiHalaman();
  pecahJudulHero();
  pasangParalaks();
  pasangTombolMagnet();
  pasangAyamJalan();
  pasangSimulasi();
  pasangKartuMiring();
  pasangRiak();
  pasangAyamLangkah();
  pasangKetik();
}

mulaiEfek();
