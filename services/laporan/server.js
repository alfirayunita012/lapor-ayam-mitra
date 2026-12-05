import { createJsonService, envPort, listen, readJson, serviceUrl } from '../../shared/http.js';
import { bukaDatabase, dataFile } from '../../shared/database.js';
import { HttpNotifikasiAdapter, KandangClient, LaporanPublisher } from './adapters.js';
import { LaporanRepository } from './repository.js';
import { LaporanService } from './service.js';

const service = new LaporanService({
  repository: new LaporanRepository(bukaDatabase(dataFile('laporan.db'))),
  kandangClient: new KandangClient(serviceUrl('KANDANG_URL', 3001)),
  publisher: new LaporanPublisher([
    new HttpNotifikasiAdapter(`${serviceUrl('NOTIFIKASI_URL', 3003)}/events`),
  ]),
});

const server = createJsonService([
  {
    method: 'GET',
    path: /^\/laporan$/,
    handler: ({ url }) => [200, { laporan: service.list(url.searchParams.get('kandangId')) }],
  },
  {
    method: 'POST',
    path: /^\/laporan$/,
    handler: async ({ req }) => [201, await service.create(await readJson(req))],
  },
  {
    method: 'DELETE',
    path: /^\/laporan$/,
    handler: ({ url }) => [200, service.hapusPerKandang(url.searchParams.get('kandangId'))],
  },
]);

listen(server, envPort('LAPORAN_PORT', 3002), 'Layanan laporan');
