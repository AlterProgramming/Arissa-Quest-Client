import assert from 'node:assert/strict';
import test from 'node:test';
import { loadConfig } from '../src/config.js';

const CONFIG_ENV_KEYS = [
  'ARISSA_PORT',
  'ARISSA_TLS_PORT',
  'ARISSA_BIND_HOST',
  'ARISSA_HEARTBEAT_INTERVAL_MS',
  'ARISSA_WORKSPACE_ROOT',
  'ARISSA_CLIENT_ROOT',
  'ARISSA_SESSION_STORE_PATH',
  'ARISSA_QUEST_PROXY_URL',
  'ARISSA_PUBLIC_BASE_URL',
  'ARISSA_BRIDGE_TOKEN',
  'ARISSA_TLS_KEY_PATH',
  'ARISSA_TLS_CERT_PATH',
  'ARISSA_QUEST_HOSTNAME',
  'ARISSA_ADB_BIN',
  'ARISSA_ADB_ARGS',
  'ARISSA_ALLOWED_ORIGIN',
];

function withCleanConfigEnv(t, values = {}) {
  const previous = new Map();

  for (const key of CONFIG_ENV_KEYS) {
    previous.set(key, process.env[key]);
    delete process.env[key];
  }

  for (const [key, value] of Object.entries(values)) {
    process.env[key] = value;
  }

  t.after(() => {
    for (const key of CONFIG_ENV_KEYS) {
      const previousValue = previous.get(key);
      if (typeof previousValue === 'undefined') {
        delete process.env[key];
      } else {
        process.env[key] = previousValue;
      }
    }
  });
}

test('loadConfig defaults the bridge bind host to localhost and leaves auth disabled', (t) => {
  withCleanConfigEnv(t);

  const config = loadConfig();

  assert.equal(config.bindHost, '127.0.0.1');
  assert.equal(config.bridgeAuthToken, '');
});

test('loadConfig accepts an explicit bind host and bridge token', (t) => {
  withCleanConfigEnv(t, {
    ARISSA_BIND_HOST: '0.0.0.0',
    ARISSA_BRIDGE_TOKEN: 'bridge-secret',
  });

  const config = loadConfig();

  assert.equal(config.bindHost, '0.0.0.0');
  assert.equal(config.bridgeAuthToken, 'bridge-secret');
});
