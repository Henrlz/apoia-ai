import dotenv from 'dotenv';
import { createApp } from './app.js';
import { loadConfig } from './config/env.js';
import { openDatabase } from './db/database.js';
import { createGateway } from './gateways/index.js';
import { consoleLogger as logger } from './logger.js';

// Procura o .env na pasta atual e na raiz do repositório.
dotenv.config({ path: ['.env', '../.env'] });

let config;
try {
  config = loadConfig();
} catch (err) {
  console.error((err as Error).message);
  process.exit(1);
}

const db = openDatabase(config.DATABASE_PATH);
const gateway = createGateway(config);
const app = createApp({ config, db, gateway, logger });

const server = app.listen(config.PORT, () => {
  logger.info('API no ar', {
    port: config.PORT,
    gateway: gateway.name,
    docs: `http://localhost:${config.PORT}/api/docs`,
  });
});

function shutdown(signal: string) {
  logger.info('Encerrando', { signal });
  server.close(() => {
    db.close();
    process.exit(0);
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
