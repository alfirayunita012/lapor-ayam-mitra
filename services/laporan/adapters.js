import { ServiceUnavailableError } from '../../shared/errors.js';
import { requestJson } from '../../shared/http.js';

// Behavioral pattern (Observer): laporan baru diteruskan ke semua subscriber.
export class LaporanPublisher {
  constructor(subscribers = []) {
    this.subscribers = subscribers;
  }

  async publish(event) {
    const hasil = await Promise.allSettled(this.subscribers.map((subscriber) => subscriber.update(event)));
    return hasil.filter((item) => item.status === 'rejected').map((item) => item.reason.message);
  }
}

// Structural pattern (Adapter): kontrak observer update(event) diadaptasi menjadi HTTP POST.
export class HttpNotifikasiAdapter {
  constructor(url) {
    this.url = url;
  }

  async update(event) {
    const { status } = await requestJson(this.url, { method: 'POST', body: event, serviceName: 'notifikasi' });
    if (status >= 400) throw new Error(`Layanan notifikasi menolak laporan (HTTP ${status})`);
  }
}

// Adapter untuk mengambil data dari microservice kandang.
export class KandangClient {
  constructor(baseUrl) {
    this.baseUrl = baseUrl;
  }

  async findById(id) {
    const { status, data } = await requestJson(`${this.baseUrl}/kandang/${encodeURIComponent(id)}`, { serviceName: 'kandang' });
    if (status === 404) return null;
    if (status !== 200) throw new ServiceUnavailableError(`Layanan kandang mengembalikan HTTP ${status}`);
    return data.kandang;
  }
}
