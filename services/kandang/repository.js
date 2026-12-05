import { melanggarUnik } from '../../shared/database.js';
import { ConflictError } from '../../shared/errors.js';

// nama_kunci = nama dalam huruf kecil, agar "Kandang A" dan "kandang a" dianggap sama oleh database.
const SKEMA = `
  CREATE TABLE IF NOT EXISTS kandang (
    id               TEXT PRIMARY KEY,
    nama             TEXT NOT NULL,
    nama_kunci       TEXT NOT NULL UNIQUE,
    pemelihara       TEXT NOT NULL,
    perusahaan       TEXT NOT NULL,
    lokasi           TEXT NOT NULL DEFAULT '',
    tanggal_chick_in TEXT NOT NULL,
    populasi_awal    INTEGER NOT NULL CHECK (populasi_awal > 0),
    dibuat_pada      TEXT NOT NULL
  );
`;

const KOLOM = `id, nama, pemelihara, perusahaan, lokasi,
  tanggal_chick_in AS tanggalChickIn, populasi_awal AS populasiAwal, dibuat_pada AS dibuatPada`;

const keObjek = (baris) => (baris ? { ...baris } : null);

export class KandangRepository {
  constructor(db) {
    db.exec(SKEMA);
    this.semua = db.prepare(`SELECT ${KOLOM} FROM kandang ORDER BY rowid`);
    this.satu = db.prepare(`SELECT ${KOLOM} FROM kandang WHERE id = ?`);
    this.tambah = db.prepare(`INSERT INTO kandang
      (id, nama, nama_kunci, pemelihara, perusahaan, lokasi, tanggal_chick_in, populasi_awal, dibuat_pada)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`);
    this.hapusSatu = db.prepare('DELETE FROM kandang WHERE id = ?');
  }

  remove(id) {
    return Number(this.hapusSatu.run(id).changes) > 0;
  }

  list() {
    return this.semua.all().map(keObjek);
  }

  findById(id) {
    return keObjek(this.satu.get(id));
  }

  add(kandang) {
    try {
      this.tambah.run(
        kandang.id, kandang.nama, kandang.nama.toLocaleLowerCase('id-ID'), kandang.pemelihara, kandang.perusahaan,
        kandang.lokasi, kandang.tanggalChickIn, kandang.populasiAwal, kandang.dibuatPada,
      );
    } catch (error) {
      if (melanggarUnik(error)) throw new ConflictError(`Kandang dengan nama "${kandang.nama}" sudah ada`);
      throw error;
    }
    return kandang;
  }
}
