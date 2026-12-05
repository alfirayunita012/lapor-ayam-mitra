import { melanggarUnik, transaksi } from '../../shared/database.js';
import { ConflictError } from '../../shared/errors.js';

// kandang_id tidak memakai FOREIGN KEY karena data kandang ada di database layanan lain (database per service);
// keberadaannya diperiksa lewat KandangClient. UNIQUE menjamin satu laporan per kandang per tanggal.
const SKEMA = `
  CREATE TABLE IF NOT EXISTS laporan (
    id                            TEXT PRIMARY KEY,
    kandang_id                    TEXT NOT NULL,
    tanggal                       TEXT NOT NULL,
    umur_hari                     INTEGER NOT NULL,
    pakan_sak                     REAL NOT NULL,
    ayam_mati                     INTEGER NOT NULL,
    populasi_sebelum              INTEGER NOT NULL,
    penyuntikan_nama              TEXT,
    jadwal_penyuntikan_berikutnya TEXT,
    vitamin_nama                  TEXT,
    vitamin_dosis                 TEXT,
    bobot_rata_gram               INTEGER,
    sekam_karung                  INTEGER NOT NULL,
    catatan                       TEXT NOT NULL DEFAULT '',
    dibuat_pada                   TEXT NOT NULL,
    UNIQUE (kandang_id, tanggal)
  );
`;

const PILIH = 'SELECT * FROM laporan';

function keObjek(baris) {
  return {
    id: baris.id,
    kandangId: baris.kandang_id,
    tanggal: baris.tanggal,
    umurHari: baris.umur_hari,
    pakanSak: baris.pakan_sak,
    ayamMati: baris.ayam_mati,
    populasiSebelum: baris.populasi_sebelum,
    penyuntikan: baris.penyuntikan_nama ? { nama: baris.penyuntikan_nama } : null,
    jadwalPenyuntikanBerikutnya: baris.jadwal_penyuntikan_berikutnya,
    vitamin: baris.vitamin_nama ? { nama: baris.vitamin_nama, dosis: baris.vitamin_dosis ?? '' } : null,
    bobotRataGram: baris.bobot_rata_gram,
    sekamKarung: baris.sekam_karung,
    catatan: baris.catatan,
    dibuatPada: baris.dibuat_pada,
  };
}

export class LaporanRepository {
  constructor(db) {
    db.exec(SKEMA);
    this.db = db;
    this.semua = db.prepare(`${PILIH} ORDER BY tanggal DESC, rowid`);
    this.perKandang = db.prepare(`${PILIH} WHERE kandang_id = ? ORDER BY tanggal DESC, rowid`);
    this.tambah = db.prepare(`INSERT INTO laporan
      (id, kandang_id, tanggal, umur_hari, pakan_sak, ayam_mati, populasi_sebelum, penyuntikan_nama,
       jadwal_penyuntikan_berikutnya, vitamin_nama, vitamin_dosis, bobot_rata_gram, sekam_karung, catatan, dibuat_pada)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
    this.hapusKandang = db.prepare('DELETE FROM laporan WHERE kandang_id = ?');
  }

  removeByKandang(kandangId) {
    return Number(this.hapusKandang.run(kandangId).changes);
  }

  list(kandangId) {
    return (kandangId ? this.perKandang.all(kandangId) : this.semua.all()).map(keObjek);
  }

  // Pemeriksaan duplikat, hitung populasi, dan penyimpanan dilakukan dalam satu transaksi.
  addWith(kandangId, factory) {
    return transaksi(this.db, () => {
      const laporan = factory(this.list(kandangId));
      try {
        this.tambah.run(
          laporan.id, laporan.kandangId, laporan.tanggal, laporan.umurHari, laporan.pakanSak, laporan.ayamMati,
          laporan.populasiSebelum, laporan.penyuntikan?.nama ?? null, laporan.jadwalPenyuntikanBerikutnya,
          laporan.vitamin?.nama ?? null, laporan.vitamin?.dosis ?? null, laporan.bobotRataGram, laporan.sekamKarung,
          laporan.catatan, laporan.dibuatPada,
        );
      } catch (error) {
        if (melanggarUnik(error)) throw new ConflictError(`Laporan untuk tanggal ${laporan.tanggal} sudah ada`);
        throw error;
      }
      return laporan;
    });
  }
}
