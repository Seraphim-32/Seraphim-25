'use strict';
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');

function loadEnv(file = path.join(ROOT, '.env')) {
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (!match || process.env[match[1]] !== undefined) continue;
    process.env[match[1]] = match[2].replace(/^(["'])(.*)\1$/, '$2');
  }
}

function list(value) {
  return String(value || '').split(/[,;\s]+/).map((s) => s.replace(/^["']+|["']+$/g, '').trim()).filter(Boolean);
}

function load() {
  loadEnv();
  const env = process.env;
  const config = {
    root: ROOT,
    name: 'SERAPHIM',
    developer: 'DOSK',
    prefix: env.PREFIX || '.',
    developerIds: list(env.DEVELOPER_IDS),
    adminIds: list(env.ADMIN_IDS),
    port: Number(env.SERVER_PORT || env.PORT) || 3000,
    dashboardUser: env.DASHBOARD_USER || 'DOSK',
    dashboardPassword: env.DASHBOARD_PASSWORD || '',
    sessionSecret: env.SESSION_SECRET || '',
    secureCookie: env.SECURE_COOKIE === 'true',
    dataDir: path.resolve(ROOT, env.DATA_DIR || 'data'),
    ai: {
      url: env.AI_API_URL || '',
      key: env.AI_API_KEY || '',
      model: env.AI_MODEL || '',
    },
  };
  const problems = [];
  if (config.dashboardPassword.length < 10) problems.push('DASHBOARD_PASSWORD (10 characters or more)');
  if (config.sessionSecret.length < 32) problems.push('SESSION_SECRET (32 characters or more)');
  if (problems.length) throw new Error(`Set these in .env: ${problems.join(', ')}`);
  return config;
}

module.exports = { load, loadEnv };
