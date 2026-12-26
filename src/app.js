'use strict';
const config = require('./config').load();
// fca-nx تقرأ fca-config.json من مجلد العمل
process.chdir(config.root);
const { createLogger } = require('./core/logger');
const { Store } = require('./core/store');
const { Accounts } = require('./messenger/accounts');
const { Connection } = require('./messenger/connection');
const { createRouter } = require('./bot/router');
const { createDashboard } = require('./dashboard/server');

const logger = createLogger(config.dataDir);
const store = new Store(config.dataDir);
const accounts = new Accounts(store, config.sessionSecret);
const router = createRouter({ config, store, logger });
const connection = new Connection({ accounts, logger, onEvent: router.handle });
const dashboard = createDashboard({ config, store, logger, accounts, connection, router });

function shutdown(code) {
  connection.stop();
  try { store.flush(); } catch (error) { logger.error(error); }
  process.exit(code);
}

process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));
process.on('unhandledRejection', (error) => logger.error('unhandledRejection', error));
// State is unknown after this, so exit and let the supervisor restart.
process.on('uncaughtException', (error) => { logger.error('uncaughtException', error); shutdown(1); });

dashboard.on('error', (error) => { logger.error('dashboard', error); shutdown(1); });
dashboard.listen(config.port, '0.0.0.0', () => {
  logger.info(`لوحة التحكم تعمل على المنفذ ${config.port}`);
  connection.start();
});
