import { randomUUID } from 'node:crypto';
import { todayLocal } from '../../shared/date.js';
import { ValidationError } from '../../shared/errors.js';
import { dateValue, integer, requireObject, text } from '../../shared/validation.js';

// Creational pattern (Factory): satu tempat untuk membuat objek Kandang yang valid.
export class KandangFactory {
  static create(input, hariIni = todayLocal()) {
    requireObject(input, 'Data kandang');
    const tanggalChickIn = dateValue(input.tanggalChickIn, 'Tanggal chick-in');
    if (tanggalChickIn > hariIni) throw new ValidationError('Tanggal chick-in tidak boleh di masa depan');
    return {
      id: randomUUID(),
      nama: text(input.nama, 'Nama kandang'),
      // Mitra = pemelihara ayam; perusahaan = pihak yang menitipkan ayam.
      pemelihara: text(input.pemelihara, 'Nama mitra (pemelihara)'),
      perusahaan: text(input.perusahaan, 'Nama perusahaan'),
      lokasi: text(input.lokasi, 'Lokasi', { required: false, max: 120 }),
      tanggalChickIn,
      populasiAwal: integer(input.populasiAwal, 'Populasi awal', { min: 1, max: 1_000_000 }),
      dibuatPada: new Date().toISOString(),
    };
  }
}
