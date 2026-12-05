import { daysBetween, todayLocal } from '../shared/date.js';
import { ServiceUnavailableError } from '../shared/errors.js';
import { requestJson } from '../shared/http.js';

async function ambil(url, serviceName) {
  const { status, data } = await requestJson(url, { serviceName });
  if (status !== 200) throw new ServiceUnavailableError(data.error ?? `Layanan ${serviceName} mengembalikan HTTP ${status}`);
  return data;
}

export function ringkasKandang(kandang, laporan, notifikasi, hariIni = todayLocal()) {
  const urut = [...laporan].sort((a, b) => a.tanggal.localeCompare(b.tanggal));
  const totalMati = urut.reduce((total, item) => total + item.ayamMati, 0);
  const terakhir = urut.at(-1) ?? null;
  const denganJadwal = urut.filter((item) => item.jadwalPenyuntikanBerikutnya).at(-1);
  return {
    ...kandang,
    umurHari: daysBetween(kandang.tanggalChickIn, hariIni),
    jumlahLaporan: urut.length,
    totalMati,
    populasiSaatIni: kandang.populasiAwal - totalMati,
    mortalitasPersen: Number(((totalMati / kandang.populasiAwal) * 100).toFixed(2)),
    totalPakanSak: urut.reduce((total, item) => total + item.pakanSak, 0),
    totalSekamKarung: urut.reduce((total, item) => total + item.sekamKarung, 0),
    laporanTerakhir: terakhir?.tanggal ?? null,
    sudahLaporHariIni: urut.some((item) => item.tanggal === hariIni),
    riwayatBobot: urut
      .filter((item) => item.bobotRataGram !== null)
      .map((item) => ({ tanggal: item.tanggal, umurHari: item.umurHari, gram: item.bobotRataGram })),
    jadwalPenyuntikanBerikutnya: denganJadwal?.jadwalPenyuntikanBerikutnya ?? null,
    peringatanBahaya: notifikasi ? notifikasi.filter((item) => item.tingkat === 'bahaya').length : null,
  };
}

// Structural pattern (Facade): satu endpoint sederhana untuk perusahaan yang
// menyembunyikan pemanggilan ke tiga microservice sekaligus.
export class MonitoringFacade {
  constructor({ kandangUrl, laporanUrl, notifikasiUrl }) {
    this.kandangUrl = kandangUrl;
    this.laporanUrl = laporanUrl;
    this.notifikasiUrl = notifikasiUrl;
  }

  async ringkasan(hariIni = todayLocal()) {
    const [kandang, laporan, notifikasi] = await Promise.allSettled([
      ambil(`${this.kandangUrl}/kandang`, 'kandang'),
      ambil(`${this.laporanUrl}/laporan`, 'laporan'),
      ambil(`${this.notifikasiUrl}/notifikasi`, 'notifikasi'),
    ]);
    if (kandang.status === 'rejected') throw kandang.reason;
    if (laporan.status === 'rejected') throw laporan.reason;

    const semuaNotifikasi = notifikasi.status === 'fulfilled' ? notifikasi.value.notifikasi : null;
    return {
      tanggal: hariIni,
      notifikasiError: notifikasi.status === 'rejected' ? notifikasi.reason.message : null,
      kandang: kandang.value.kandang.map((item) => ringkasKandang(
        item,
        laporan.value.laporan.filter((lap) => lap.kandangId === item.id),
        semuaNotifikasi?.filter((notif) => notif.kandangId === item.id) ?? null,
        hariIni,
      )),
    };
  }
}
