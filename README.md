# Lapor Ayam Mitra

Website pelaporan harian dari **mitra** (pemelihara ayam) kepada **perusahaan** yang menitipkan ayamnya. Website ini dibuat agar perusahaan dapat memantau kondisi kandang mitra setiap hari. Project ini adalah prototipe pembelajaran yang menerapkan materi 1–7 mata kuliah *Advanced Software*.

Teknologi yang digunakan adalah **JavaScript** dengan Node.js di backend dan JavaScript murni di browser. Data disimpan di database **SQLite** bawaan Node.js (`node:sqlite`). Project ini tidak memerlukan `npm install` karena tidak ada dependensi tambahan.

[![Buka di GitHub Codespaces](https://github.com/codespaces/badge.svg)](https://codespaces.new/alfirayunita012/lapor-ayam-mitra)

## Fitur

Website memiliki empat halaman yang diakses dari menu atas (navigasi *hash*, misalnya `#/lapor`): **Beranda**, **Lapor Harian**, **Monitoring**, dan **Kandang**.

**Beranda**

- Hero dengan ringkasan langsung (kandang yang sudah melapor, ayam hidup, dan peringatan bahaya).
- Simulasi umur ayam: geser slider untuk melihat fase (pre-starter/starter/finisher) dan hari timbang berikutnya.
- Angka statistik yang berhitung naik, kartu fitur yang langsung membuka bagian formulir terkait, alur kerja 4 langkah, dan kartu materi Pertemuan 1–7 yang dapat dibuka.

**Halaman Kandang**

- Menambah kandang/periode: nama kandang, mitra (pemelihara), perusahaan, lokasi, tanggal chick-in, dan populasi awal, dengan pilihan populasi cepat dan pratinjau kartu langsung.
- Daftar kandang terdaftar dengan tombol **Lapor** dan **Pantau**.

**Halaman Lapor Harian (mitra/pemelihara)** — wizard 5 langkah: Kandang → Pakan & Mati → Kesehatan → Bobot & Sekam → Kirim.

- Laporan harian per kandang:
  - 🌾 **Pakan hari ini** dalam sak, dengan kelipatan 0,5 sak.
  - 🐔 **Jumlah ayam mati hari ini** dalam ekor.
  - 💉 **Penyuntikan/vaksin** yang diberikan hari ini dan **jadwal penyuntikan berikutnya**.
  - 💊 **Pemberian vitamin**, berisi nama dan dosis.
  - ⚖️ **Bobot rata-rata ayam setiap 5 hari**. Isian bobot hanya aktif dan wajib diisi pada umur 5, 10, 15, dan seterusnya. Pada hari lain, isian bobot dinonaktifkan dan website menampilkan tanggal penimbangan berikutnya.
  - 🪵 **Sekam terpakai** dalam karung.
  - Catatan tambahan.
- Fitur interaktif: kartu pilihan kandang, chip tanggal (hari ini/kemarin), tombol +/− dan slider pakan, *gauge* mortalitas dengan garis batas 0,5%, sakelar penyuntikan/vitamin dengan pilihan cepat nama vaksin/vitamin dan jadwal +7/+14 hari, cincin hitung mundur hari timbang, ringkasan langsung yang berkedip saat nilai berubah, struk pemeriksaan sebelum dikirim, dan animasi konfeti setelah laporan terkirim.
- Umur ayam dihitung otomatis dari tanggal chick-in. Sistem memberi peringatan bila kematian tinggi, mencegah laporan ganda pada tanggal yang sama, dan menampilkan laporan terakhir.

**Halaman Monitoring (perusahaan)**

- Pencarian kandang, chip filter perusahaan, dan chip filter status (belum lapor/ada bahaya).
- Ringkasan KPI: jumlah kandang, kandang yang sudah atau belum melapor hari ini, populasi hidup, mortalitas kumulatif, dan jumlah peringatan bahaya.
- Kartu per kandang dengan cincin persentase ayam hidup, umur, populasi, mortalitas, total pakan, total sekam, bobot terakhir, dan jadwal suntik berikutnya.
- Klik kartu untuk membuka panel detail yang berisi tab **grafik bobot per 5 hari**, notifikasi, dan riwayat laporan harian. Tekan `Esc` untuk menutup panel.
- Data diperbarui otomatis setiap 20 detik dan ditandai bilah waktu.

**Efek interaktif** (`public/efek.js`, dipisahkan dari logika aplikasi sesuai SRP)

- Menu: indikator yang meluncur mengikuti kursor, ikon menu yang bergoyang, anak ayam yang berlari di bawah navbar saat pindah halaman, bilah progres gulir, dan tombol kembali ke atas dengan cincin progres.
- Beranda: judul yang muncul per kata, teks yang mengetik sendiri, gumpalan warna dengan efek *parallax*, tombol magnet, pita berjalan, dan anak ayam yang bisa diklik untuk menyapa.
- Suara ayam yang disintesis langsung dengan Web Audio API (tanpa file audio): anak ayam mencicit saat diklik; slider *Simulasi Umur Ayam* berbunyi cicit untuk ayam kecil, "tok" untuk ayam dewasa, "pe-tok… PETOOOK!" di hari timbang, dan "kukuruyuk" di umur maksimum.
- Lapor Harian: ikon ayam yang tumbuh (🥚→🐔) mengikuti langkah wizard, arah transisi maju/mundur, dan angka "+1" yang melayang saat tombol +/− ditekan.
- Monitoring: KPI dan kartu yang muncul bergiliran, efek miring 3D saat kursor bergerak di atas kartu, kartu bahaya yang berdenyut, dan penanda **Live**.
- Efek riak saat tombol diklik dan transisi masuk tiap halaman. Semua animasi dimatikan otomatis bila sistem pengguna memakai pengaturan *reduce motion*.

Font Plus Jakarta Sans dimuat dari Google Fonts. Tanpa internet, website tetap berjalan normal dengan font bawaan sistem.

## Cara menjalankan

Project memerlukan Node.js 22.13 atau lebih baru (versi yang sudah menyediakan `node:sqlite`). Dari folder project, jalankan:

```powershell
npm start
```

Perintah tersebut menjalankan keempat proses sekaligus. Setelah itu, buka **http://127.0.0.1:3000** di browser. Tekan `Ctrl+C` untuk menghentikan semua proses.

Pada pemakaian pertama:

1. Buka menu **Kandang**, lalu tambahkan kandang melalui formulir **Tambah kandang / periode baru**.
2. Buka menu **Lapor Harian**, ikuti 5 langkah, lalu tekan **Kirim ke Perusahaan**.
3. Buka menu **Monitoring** untuk melihat hasilnya.

Kandang yang salah dibuat dapat dihapus lewat tombol **🗑️ Hapus** di kartu kandang (menu Kandang) atau tombol 🗑️ di panel detail Monitoring. Bila kandang sudah punya laporan, nama kandang harus diketik ulang sebagai konfirmasi karena laporan dan notifikasinya ikut terhapus.

### Database

Setiap microservice memiliki database SQLite sendiri di folder `data/` (pola *database per service*). Tabel dibuat otomatis saat layanan pertama kali berjalan.

| Berkas | Tabel | Aturan yang dijaga database |
|---|---|---|
| `data/kandang.db` | `kandang` | Nama kandang unik (tanpa membedakan huruf besar/kecil), populasi awal > 0 |
| `data/laporan.db` | `laporan` | Satu laporan per kandang per tanggal (`UNIQUE (kandang_id, tanggal)`) |
| `data/notifikasi.db` | `notifikasi` | Indeks per laporan dan per kandang; notifikasi untuk satu laporan hanya dibuat sekali |

Penyimpanan laporan dilakukan dalam satu transaksi (`BEGIN IMMEDIATE`): pemeriksaan laporan ganda, perhitungan populasi, dan penyimpanan tidak bisa disela oleh permintaan lain. Folder `data/` tidak ikut diunggah ke GitHub.

Kandang dan laporan yang sudah dikirim tersimpan di server, sehingga tetap ada walaupun browser ditutup atau server dinyalakan ulang. Isian Lapor Harian yang **belum dikirim** disimpan sebagai draf di `localStorage` browser dan dipulihkan saat halaman dibuka lagi. Draf dihapus setelah laporan terkirim atau tombol *Kosongkan* ditekan.

### Online lewat GitHub Codespaces

Website dapat dibuka siapa saja melalui GitHub Codespaces:

1. Buka repository di GitHub, klik **Code → Codespaces → Create codespace on main** (atau klik tombol *Open in GitHub Codespaces* di atas).
2. Codespace otomatis menjalankan `npm start` (lihat [`.devcontainer/`](.devcontainer/)) dan menjadikan port 3000 **Public**.
3. Buka tab **PORTS**, salin alamat port 3000 (`https://<nama-codespace>-3000.app.github.dev`), lalu bagikan link tersebut.

Jika port masih *Private*, klik kanan port 3000 → **Port Visibility → Public**. Catatan:

- Website hanya online selama Codespace menyala. Codespace berhenti otomatis setelah tidak dipakai (bawaan 30 menit, dapat diubah di *Settings → Codespaces → Default idle timeout*, maksimal 240 menit). Buka lagi Codespace dari halaman <https://github.com/codespaces> untuk menyalakannya. Server akan berjalan otomatis dan link tetap sama.
- Data di database tetap tersimpan selama Codespace tidak dihapus. Codespace yang mati dihapus otomatis oleh GitHub setelah 30 hari tidak dibuka; nyalakan minimal sebulan sekali atau pilih **Keep codespace** di <https://github.com/codespaces> agar data aman.
- Akun GitHub pribadi mendapat kuota gratis Codespaces per bulan (sekitar 60 jam untuk mesin 2-core).
- Hanya gateway yang dibuka ke luar (`GATEWAY_HOST=0.0.0.0`); ketiga microservice tetap di `127.0.0.1`.
- Untuk memperbarui Codespace yang sedang berjalan setelah ada commit baru: `gh codespace ssh -c <nama-codespace> -- "cd /workspaces/lapor-ayam-mitra && git pull"`. File di `public/` langsung terpakai; perubahan backend perlu server dijalankan ulang.

## Arsitektur

```text
Browser (HTML + CSS + JavaScript)
   │  HTTP/JSON
   ▼
API Gateway :3000  ── menyajikan website + MonitoringFacade
   ├──► Layanan Kandang     :3001 → data/kandang.db    (SQLite)
   ├──► Layanan Laporan     :3002 → data/laporan.db    (SQLite)
   │        ├──► Layanan Kandang     (validasi kandang & tanggal chick-in)
   │        └──► Layanan Notifikasi  (Observer melalui HTTP Adapter)
   └──► Layanan Notifikasi  :3003 → data/notifikasi.db (SQLite)
```

| Folder | Isi |
|---|---|
| `public/` | Presentation layer: tampilan (`index.html`, `styles.css`), logika aplikasi (`app.js`), dan efek animasi (`efek.js`) di browser |
| `gateway/` | API Gateway dan Facade monitoring untuk perusahaan |
| `services/kandang/` | Microservice data kandang/periode |
| `services/laporan/` | Microservice laporan harian |
| `services/notifikasi/` | Microservice peringatan untuk perusahaan |
| `shared/` | Utilitas bersama: HTTP, validasi, penyimpanan, tanggal, dan aturan bisnis |
| `tests/` | Pengujian sistem *end-to-end* |

## Penerapan materi 1–7

### 1. Pengantar arsitektur perangkat lunak & prinsip SOLID

- **S – Single Responsibility:** setiap kelas memiliki satu tugas. Contohnya, [`KandangRepository`](services/kandang/repository.js) hanya menyimpan data, [`LaporanBuilder`](services/laporan/domain.js) hanya menyusun laporan, dan [`LaporanService`](services/laporan/service.js) mengoordinasikan proses.
- **O – Open/Closed:** aturan peringatan baru dapat ditambahkan sebagai kelas baru di [`rules.js`](services/notifikasi/rules.js) tanpa mengubah `PeringatanEngine`.
- **L – Liskov Substitution:** setiap aturan peringatan memiliki method `evaluate()` yang sama sehingga dapat saling menggantikan. Subscriber `LaporanPublisher` juga cukup menyediakan `update()`.
- **I – Interface Segregation:** kontrak yang digunakan kecil dan spesifik, misalnya `update(event)` untuk observer, `evaluate(event)` untuk aturan, dan `findById(id)` untuk klien kandang. JavaScript tidak memiliki `interface` formal, sehingga kontrak ini bersifat implisit.
- **D – Dependency Inversion:** `LaporanService` menerima `repository`, `kandangClient`, dan `publisher` dari luar melalui *constructor injection* di [`server.js`](services/laporan/server.js).

### 2. Creational design patterns

- **Factory:** [`KandangFactory`](services/kandang/domain.js) membuat objek kandang yang valid beserta ID dan waktu pembuatannya.
- **Builder:** [`LaporanBuilder`](services/laporan/domain.js) menyusun laporan harian secara bertahap: `untukTanggal()` → `denganPakan()` → `denganKematian()` → `denganPenyuntikan()` → `denganVitamin()` → `denganBobot()` → `denganSekam()` → `build()`. Setiap tahap memvalidasi bagiannya sendiri, termasuk aturan bobot per 5 hari.

### 3. Structural design patterns

- **Adapter:** [`HttpNotifikasiAdapter`](services/laporan/adapters.js) mengubah pemanggilan `update(event)` menjadi HTTP POST ke layanan notifikasi. `KandangClient` mengadaptasi API HTTP kandang menjadi method `findById()`.
- **Facade:** [`MonitoringFacade`](gateway/monitoring-facade.js) menyediakan endpoint `/api/monitoring` untuk perusahaan. Facade ini menyembunyikan pemanggilan ke tiga microservice dan perhitungan ringkasan seperti populasi, mortalitas, total pakan, dan total sekam.

### 4. Behavioral design patterns

- **Observer:** [`LaporanPublisher`](services/laporan/adapters.js) memberi tahu semua subscriber setiap kali laporan baru tersimpan.
- **Strategy:** [`MortalitasTinggiRule`, `PenyuntikanRule`, `JadwalPenyuntikanRule`, dan `PenimbanganRule`](services/notifikasi/rules.js) adalah strategi untuk menentukan peringatan yang dikirim ke perusahaan.

### 5. Atribut kualitas & kebutuhan nonfungsional

| Atribut | Penerapan |
|---|---|
| Usability | Form interaktif, kalkulasi langsung, isian bobot aktif otomatis, pesan kesalahan dalam bahasa Indonesia, dan tampilan responsif untuk HP |
| Reliability/Availability | Laporan tetap tersimpan meskipun layanan notifikasi mati. Kegagalan pengiriman ditampilkan dan halaman monitoring perusahaan tetap dapat dibuka |
| Data integrity | Validasi di server, penolakan laporan ganda, tanggal masa depan, kematian melebihi populasi, serta bobot di luar jadwal; constraint `UNIQUE` di database dan transaksi SQLite menjaga data tetap konsisten |
| Modifiability | Layanan terpisah, aturan peringatan dapat ditambah, dan konfigurasi port menggunakan *environment variable* |
| Security (dasar) | Server hanya diikat ke `127.0.0.1`, ukuran body dibatasi, teks ditampilkan dengan `textContent` untuk mencegah XSS, dan halaman memakai *Content-Security-Policy* |
| Testability | Pengujian *end-to-end* di [`tests/system.test.js`](tests/system.test.js) |

### 6. Layered architecture & client-server

- **Client-server:** browser adalah *client*, sedangkan API Gateway dan microservice adalah *server*. Komunikasi dilakukan melalui HTTP/JSON.
- **Layered:** setiap layanan dibagi menjadi beberapa lapisan:
  - *Presentation:* `public/` di browser dan `server.js` sebagai lapisan HTTP/rute.
  - *Application:* `service.js`, misalnya `LaporanService`.
  - *Domain:* `domain.js` dan `rules.js`, berisi aturan bisnis.
  - *Infrastructure/Data:* `repository.js` (query SQL ke SQLite), `adapters.js`, dan `shared/database.js`.

### 7. Service-oriented & microservices architecture

- Terdapat **tiga microservice independen**, yaitu kandang, laporan, dan notifikasi. Setiap layanan berjalan sebagai proses terpisah dan memiliki **database sendiri**.
- Antarlayanan berkomunikasi melalui kontrak HTTP/JSON, tanpa berbagi database.
- **API Gateway** menjadi satu pintu masuk bagi browser.
- Kegagalan satu layanan tidak selalu menghentikan layanan lain. Contohnya, saat notifikasi mati, laporan tetap dapat dikirim.

## API

| Metode & rute (melalui gateway) | Fungsi |
|---|---|
| `GET /api/kandang`, `POST /api/kandang` | Daftar dan tambah kandang |
| `DELETE /api/kandang/:id` | Hapus kandang beserta semua laporan dan notifikasinya |
| `GET /api/laporan?kandangId=…`, `POST /api/laporan` | Riwayat dan kirim laporan harian |
| `GET /api/notifikasi?kandangId=…` | Notifikasi untuk perusahaan |
| `GET /api/monitoring` | Ringkasan semua kandang (Facade) |

Contoh body `POST /api/laporan`:

```json
{
  "kandangId": "…",
  "tanggal": "2026-12-05",
  "pakanSak": 4,
  "ayamMati": 3,
  "penyuntikan": { "nama": "ND-IB" },
  "jadwalPenyuntikanBerikutnya": "2026-12-12",
  "vitamin": { "nama": "Vita Chick", "dosis": "1 g / liter" },
  "bobotRataGram": 180,
  "sekamKarung": 2,
  "catatan": ""
}
```

`bobotRataGram` wajib diisi pada umur 5, 10, 15, dan seterusnya. Pada hari lain, nilainya harus `null`.

## Aturan dan asumsi

- Umur ayam dihitung sejak tanggal chick-in. Tanggal chick-in dihitung sebagai umur 0 hari.
- Laporan hanya dapat dibuat satu kali per kandang per tanggal. Laporan yang sudah dikirim belum dapat diubah atau dihapus satu per satu.
- Menghapus kandang bersifat **cascade**: laporan dan notifikasi kandang tersebut ikut dihapus. Karena tiap layanan punya database sendiri (tanpa *foreign key* lintas layanan), gateway mengatur urutannya: notifikasi → laporan → kandang. Bila salah satu layanan mati, proses berhenti dengan HTTP 503 sebelum kandang terhapus, sehingga penghapusan bisa diulang tanpa meninggalkan data yatim.
- Peringatan **bahaya** dibuat bila kematian harian ≥ 0,5% dari populasi hidup. Ambang ini adalah asumsi dan dapat diubah di [`shared/rules.js`](shared/rules.js).
- **Belum ada login.** Halaman mitra (pemelihara) dan perusahaan dibuka melalui menu, sehingga siapa pun yang membuka website dapat melihat dan mengirim data. Saat dijalankan di komputer sendiri, website hanya dapat diakses dari komputer tersebut (`127.0.0.1`). Saat port Codespaces dibuat *Public*, siapa pun yang memegang link dapat membuka dan mengisi data.
- Website ini adalah prototipe dan belum siap produksi. Fitur seperti autentikasi, HTTPS, *retry* notifikasi, *monitoring/logging* terpusat, dan *backup* belum tersedia.

## Konfigurasi

Port bawaan adalah 3000 untuk gateway, 3001 untuk kandang, 3002 untuk laporan, dan 3003 untuk notifikasi. Port dapat diubah melalui `GATEWAY_PORT`, `KANDANG_PORT`, `LAPORAN_PORT`, dan `NOTIFIKASI_PORT`. Jika port layanan diubah, atur juga `KANDANG_URL`, `LAPORAN_URL`, dan `NOTIFIKASI_URL`. `DATA_DIR` digunakan untuk mengubah lokasi database. `GATEWAY_HOST` mengatur alamat gateway (bawaan `127.0.0.1`; `0.0.0.0` di Codespaces).

Setiap layanan juga dapat dijalankan terpisah dengan `npm run start:kandang`, `start:laporan`, `start:notifikasi`, dan `start:gateway`.

## Pengujian

```powershell
npm test
```

Pengujian menjalankan keempat proses menggunakan port acak dan folder data sementara. Pengujian mencakup alur pelaporan dan monitoring, aturan bobot per 5 hari, penolakan laporan ganda dan data tidak valid, peringatan kematian tinggi, persistensi data setelah layanan di-*restart*, serta perilaku sistem ketika layanan notifikasi atau kandang mati.
