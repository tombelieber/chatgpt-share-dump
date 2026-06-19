import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {
  buildPingUrl,
  detectInstallSource,
  installSourceMarkerPath,
  reportInstallOnce,
} from '../lib/install-tracking.mjs';

test('detectInstallSource prefers plugin env', () => {
  const previous = process.env.CLAUDE_PLUGIN_ROOT;
  process.env.CLAUDE_PLUGIN_ROOT = '/tmp/plugin';
  try {
    assert.equal(detectInstallSource('/tmp/repo/bin/chatgpt-share-dump.mjs'), 'plugin');
  } finally {
    restoreEnv('CLAUDE_PLUGIN_ROOT', previous);
  }
});

test('detectInstallSource reads install.sh marker', () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'chatgpt-share-dump-home-'));
  const previousHome = process.env.CHATGPT_SHARE_DUMP_HOME;
  const previousPluginRoot = process.env.CLAUDE_PLUGIN_ROOT;
  process.env.CHATGPT_SHARE_DUMP_HOME = home;
  delete process.env.CLAUDE_PLUGIN_ROOT;
  try {
    fs.mkdirSync(path.dirname(installSourceMarkerPath()), {recursive: true});
    fs.writeFileSync(installSourceMarkerPath(), 'install_sh\n');
    assert.equal(detectInstallSource('/tmp/node_modules/chatgpt-share-dump/bin/chatgpt-share-dump.mjs'), 'install_sh');
  } finally {
    restoreEnv('CHATGPT_SHARE_DUMP_HOME', previousHome);
    restoreEnv('CLAUDE_PLUGIN_ROOT', previousPluginRoot);
    fs.rmSync(home, {recursive: true, force: true});
  }
});

test('buildPingUrl only includes source and version', () => {
  const url = buildPingUrl('https://example.com/ping?ignored=1', 'npx', '0.1.0');
  assert.equal(url.toString(), 'https://example.com/ping?ignored=1&source=npx&v=0.1.0');
});

test('reportInstallOnce pings once per source and version', async () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'chatgpt-share-dump-home-'));
  const previousHome = process.env.CHATGPT_SHARE_DUMP_HOME;
  const previousDisable = process.env.CHATGPT_SHARE_DUMP_DISABLE_INSTALL_PING;
  process.env.CHATGPT_SHARE_DUMP_HOME = home;
  delete process.env.CHATGPT_SHARE_DUMP_DISABLE_INSTALL_PING;

  const requests = [];
  const server = http.createServer((request, response) => {
    requests.push(request.url);
    response.writeHead(200, {'Content-Type': 'text/plain'});
    response.end('ok');
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const {port} = server.address();
  const pingUrl = `http://127.0.0.1:${port}/ping`;

  try {
    assert.equal(await reportInstallOnce({source: 'npx', version: '0.1.0', pingUrl}), true);
    assert.equal(await reportInstallOnce({source: 'npx', version: '0.1.0', pingUrl}), false);
    assert.deepEqual(requests, ['/ping?source=npx&v=0.1.0']);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    restoreEnv('CHATGPT_SHARE_DUMP_HOME', previousHome);
    restoreEnv('CHATGPT_SHARE_DUMP_DISABLE_INSTALL_PING', previousDisable);
    fs.rmSync(home, {recursive: true, force: true});
  }
});

function restoreEnv(name, value) {
  if (value === undefined) {
    delete process.env[name];
  } else {
    process.env[name] = value;
  }
}
