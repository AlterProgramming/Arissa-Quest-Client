import assert from 'node:assert/strict';
import test from 'node:test';
import { createQuestAccessStatus, getLocalHttpsUrl } from '../src/questAccess.js';

test('quest access prefers explicit proxy url when configured', () => {
  const config = {
    port: 8787,
    tlsPort: 8788,
    tlsEnabled: true,
    tlsCertPath: 'C:\\certs\\quest.pem',
    tlsKeyPath: 'C:\\certs\\quest-key.pem',
    questHostname: 'quest.example.internal',
    questProxyUrl: 'https://quest-proxy.internal',
  };

  const result = createQuestAccessStatus(config);

  assert.equal(result.mode, 'proxy');
  assert.equal(result.modeLabel, 'proxy');
  assert.equal(result.configured, true);
  assert.equal(result.preferredUrl, 'https://quest-proxy.internal');
  assert.equal(result.localTls.url, 'https://quest.example.internal:8788');
});

test('quest access derives local https url from hostname and tls port', () => {
  const config = {
    port: 8787,
    tlsPort: 443,
    tlsEnabled: true,
    tlsCertPath: 'C:\\certs\\quest.pem',
    tlsKeyPath: 'C:\\certs\\quest-key.pem',
    questHostname: 'quest.example.internal',
    questProxyUrl: '',
  };

  assert.equal(getLocalHttpsUrl(config), 'https://quest.example.internal');

  const result = createQuestAccessStatus(config);
  assert.equal(result.preferredUrl, 'https://quest.example.internal');
  assert.equal(result.localTls.enabled, true);
  assert.equal(result.mode, 'proxy');
  assert.equal(result.modeLabel, 'local-https');
});

test('quest access stays direct without proxy url or local tls hostname', () => {
  const result = createQuestAccessStatus({
    port: 8787,
    tlsPort: 8788,
    tlsEnabled: false,
    tlsCertPath: '',
    tlsKeyPath: '',
    questHostname: '',
    questProxyUrl: '',
  });

  assert.equal(result.mode, 'direct');
  assert.equal(result.modeLabel, 'direct');
  assert.equal(result.configured, false);
  assert.equal(result.preferredUrl, null);
  assert.equal(result.localTls.url, null);
});
