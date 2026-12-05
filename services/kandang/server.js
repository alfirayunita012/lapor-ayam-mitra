import { NotFoundError } from '../../shared/errors.js';
import { createJsonService, envPort, listen, readJson } from '../../shared/http.js';
import { bukaDatabase, dataFile } from '../../shared/database.js';
import { KandangFactory } from './domain.js';
import { KandangRepository } from './repository.js';

const repository = new KandangRepository(bukaDatabase(dataFile('kandang.db')));

const server = createJsonService([
  {
    method: 'GET',
    path: /^\/kandang$/,
    handler: () => [200, { kandang: repository.list() }],
  },
  {
    method: 'GET',
    path: /^\/kandang\/(?<id>[\w-]{1,64})$/,
    handler: ({ params }) => {
      const kandang = repository.findById(params.id);
      if (!kandang) throw new NotFoundError('Kandang tidak ditemukan');
      return [200, { kandang }];
    },
  },
  {
    method: 'POST',
    path: /^\/kandang$/,
    handler: async ({ req }) => [201, { kandang: repository.add(KandangFactory.create(await readJson(req))) }],
  },
  {
    method: 'DELETE',
    path: /^\/kandang\/(?<id>[\w-]{1,64})$/,
    handler: ({ params }) => {
      const kandang = repository.findById(params.id);
      if (!kandang || !repository.remove(params.id)) throw new NotFoundError('Kandang tidak ditemukan');
      return [200, { kandang }];
    },
  },
]);

listen(server, envPort('KANDANG_PORT', 3001), 'Layanan kandang');
