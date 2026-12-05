import { transaksi } from '../../shared/database.js';

const SKEMA = `
  CREATE TABLE IF NOT EXISTS notifikasi (
    id           TEXT PRIMARY KEY,
    laporan_id   TEXT NOT NULL,
    kandang_id   TEXT NOT NULL,
    kandang_nama TEXT NOT NULL,
    perusahaan   TEXT NOT NULL,
    tanggal      TEXT NOT NULL,
    tingkat      TEXT NOT NULL,
    pesan        TEXT NOT NULL,
    dibuat_pada  TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_notifikasi_laporan ON notifikasi (laporan_id);
  CREATE INDEX IF NOT EXISTS idx_notifikasi_kandang ON notifikasi (kandang_id, tanggal);
`;

const PILIH = `SELECT id, laporan_id AS laporanId, kandang_id AS kandangId, kandang_nama AS kandangNama,
  perusahaan, tanggal, tingkat, pesan, dibuat_pada AS dibuatPada FROM notifikasi`;
const URUTAN = 'ORDER BY tanggal DESC, dibuat_pada DESC, rowid LIMIT 200';

export class NotifikasiRepository {
  constructor(db) {
    db.exec(SKEMA);
    this.db = db;
    this.semua = db.prepare(`${PILIH} ${URUTAN}`);
    this.perKandang = db.prepare(`${PILIH} WHERE kandang_id = ? ${URUTAN}`);
    this.adaUntukLaporan = db.prepare('SELECT 1 FROM notifikasi WHERE laporan_id = ? LIMIT 1');
    this.tambah = db.prepare(`INSERT INTO notifikasi
      (id, laporan_id, kandang_id, kandang_nama, perusahaan, tanggal, tingkat, pesan, dibuat_pada)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`);
    this.hapusKandang = db.prepare('DELETE FROM notifikasi WHERE kandang_id = ?');
  }

  removeByKandang(kandangId) {
    return Number(this.hapusKandang.run(kandangId).changes);
  }

  list(kandangId) {
    return (kandangId ? this.perKandang.all(kandangId) : this.semua.all()).map((baris) => ({ ...baris }));
  }

  // Idempoten: bila laporan sudah pernah diproses, tidak ada notifikasi yang ditambahkan.
  tambahUntukLaporan(laporanId, buat) {
    return transaksi(this.db, () => {
      if (this.adaUntukLaporan.get(laporanId)) return 0;
      const baru = buat();
      for (const n of baru) {
        this.tambah.run(n.id, n.laporanId, n.kandangId, n.kandangNama, n.perusahaan, n.tanggal, n.tingkat, n.pesan, n.dibuatPada);
      }
      return baru.length;
    });
  }
}
