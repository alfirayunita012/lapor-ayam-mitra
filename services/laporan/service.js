import { ValidationError } from '../../shared/errors.js';
import { requireObject, text } from '../../shared/validation.js';
import { buatLaporan } from './domain.js';

// Application layer: mengoordinasikan domain, repository, dan layanan lain.
// Dependensi diterima dari luar (Dependency Inversion Principle).
export class LaporanService {
  constructor({ repository, kandangClient, publisher }) {
    this.repository = repository;
    this.kandangClient = kandangClient;
    this.publisher = publisher;
  }

  list(kandangId) {
    return this.repository.list(kandangId);
  }

  hapusPerKandang(kandangId) {
    return { dihapus: this.repository.removeByKandang(text(kandangId, 'Kandang', { max: 64 })) };
  }

  async create(input) {
    requireObject(input, 'Data laporan');
    const kandangId = text(input.kandangId, 'Kandang', { max: 64 });
    const kandang = await this.kandangClient.findById(kandangId);
    if (!kandang) throw new ValidationError('Kandang tidak ditemukan');

    const laporan = this.repository.addWith(kandang.id, (sebelumnya) => buatLaporan(input, kandang, sebelumnya));
    const gagalKirim = await this.publisher.publish({
      laporan,
      kandang: { id: kandang.id, nama: kandang.nama, pemelihara: kandang.pemelihara, perusahaan: kandang.perusahaan },
    });
    return { laporan, gagalKirim };
  }
}
