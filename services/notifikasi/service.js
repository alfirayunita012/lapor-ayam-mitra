import { randomUUID } from 'node:crypto';
import { dateValue, integer, optionalObject, requireObject, text } from '../../shared/validation.js';

function validasiEvent(event) {
  requireObject(event, 'Event');
  const laporan = requireObject(event.laporan, 'Data laporan');
  const kandang = requireObject(event.kandang, 'Data kandang');
  text(laporan.id, 'ID laporan', { max: 64 });
  text(laporan.kandangId, 'ID kandang', { max: 64 });
  dateValue(laporan.tanggal, 'Tanggal laporan');
  integer(laporan.umurHari, 'Umur ayam', { max: 10_000 });
  integer(laporan.ayamMati, 'Jumlah ayam mati');
  integer(laporan.populasiSebelum, 'Populasi');
  if (laporan.bobotRataGram !== null && laporan.bobotRataGram !== undefined) {
    integer(laporan.bobotRataGram, 'Bobot rata-rata', { min: 1, max: 10_000 });
  }
  const penyuntikan = optionalObject(laporan.penyuntikan, 'Data penyuntikan');
  if (penyuntikan) text(penyuntikan.nama, 'Nama vaksin/obat suntik');
  if (laporan.jadwalPenyuntikanBerikutnya) dateValue(laporan.jadwalPenyuntikanBerikutnya, 'Jadwal penyuntikan');
  text(kandang.nama, 'Nama kandang');
  text(kandang.perusahaan, 'Nama perusahaan');
  return { laporan, kandang };
}

export class NotifikasiService {
  constructor(repository, engine) {
    this.repository = repository;
    this.engine = engine;
  }

  terima(event) {
    const { laporan, kandang } = validasiEvent(event);
    const dibuat = this.repository.tambahUntukLaporan(laporan.id, () => {
      const dibuatPada = new Date().toISOString();
      return this.engine.evaluate({ laporan, kandang }).map((peringatan) => ({
        id: randomUUID(),
        laporanId: laporan.id,
        kandangId: laporan.kandangId,
        kandangNama: kandang.nama,
        perusahaan: kandang.perusahaan,
        tanggal: laporan.tanggal,
        ...peringatan,
        dibuatPada,
      }));
    });
    return { dibuat };
  }

  list(kandangId) {
    return this.repository.list(kandangId);
  }

  hapusPerKandang(kandangId) {
    return { dihapus: this.repository.removeByKandang(text(kandangId, 'Kandang', { max: 64 })) };
  }
}
