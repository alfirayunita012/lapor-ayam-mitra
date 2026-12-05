import { createJsonService, envPort, listen, readJson } from '../../shared/http.js';
import { bukaDatabase, dataFile } from '../../shared/database.js';
import { NotifikasiRepository } from './repository.js';
import { JadwalPenyuntikanRule, MortalitasTinggiRule, PenimbanganRule, PenyuntikanRule, PeringatanEngine } from './rules.js';
import { NotifikasiService } from './service.js';

const service = new NotifikasiService(
  new NotifikasiRepository(bukaDatabase(dataFile('notifikasi.db'))),
  new PeringatanEngine([
    new MortalitasTinggiRule(),
    new PenyuntikanRule(),
    new JadwalPenyuntikanRule(),
    new PenimbanganRule(),
  ]),
);

const server = createJsonService([
  {
    method: 'GET',
    path: /^\/notifikasi$/,
    handler: ({ url }) => [200, { notifikasi: service.list(url.searchParams.get('kandangId')) }],
  },
  {
    method: 'POST',
    path: /^\/events$/,
    handler: async ({ req }) => [201, service.terima(await readJson(req))],
  },
  {
    method: 'DELETE',
    path: /^\/notifikasi$/,
    handler: ({ url }) => [200, service.hapusPerKandang(url.searchParams.get('kandangId'))],
  },
]);

listen(server, envPort('NOTIFIKASI_PORT', 3003), 'Layanan notifikasi');
