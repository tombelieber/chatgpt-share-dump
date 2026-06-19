import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const DEFAULT_PING_URL = 'https://chatgpt-share-dump.tomtang3.ai/ping';
const VALID_SOURCES = new Set(['plugin', 'install_sh', 'npx', 'local']);
const REPORT_TIMEOUT_MS = 1200;

export function trackingHome() {
  const override = process.env.CHATGPT_SHARE_DUMP_HOME;
  return override ? path.resolve(override) : path.join(os.homedir(), '.chatgpt-share-dump');
}

export function installSourceMarkerPath() {
  return path.join(trackingHome(), 'install-source');
}

export function detectInstallSource(entryPath = '') {
  const explicit = normalizeSource(process.env.CHATGPT_SHARE_DUMP_INSTALL_SOURCE);
  if (explicit) return explicit;

  if (process.env.CLAUDE_PLUGIN_ROOT) return 'plugin';

  const normalizedEntry = entryPath.split(path.sep).join('/');
  if (normalizedEntry.includes('/.claude/') || normalizedEntry.includes('/.codex/plugins/')) {
    return 'plugin';
  }

  const marker = readInstallSourceMarker();
  if (marker) return marker;

  if (isLocalCheckout(normalizedEntry)) return 'local';

  return 'npx';
}

export function readInstallSourceMarker() {
  try {
    const value = fs.readFileSync(installSourceMarkerPath(), 'utf8').trim();
    return normalizeSource(value);
  } catch {
    return null;
  }
}

export async function reportInstallOnce({source, version, pingUrl = defaultPingUrl()} = {}) {
  const normalizedSource = normalizeSource(source);
  if (!normalizedSource || !version || isTrackingDisabled()) return false;

  const reportPath = installReportPath(normalizedSource, version);
  if (fs.existsSync(reportPath)) return false;

  const url = buildPingUrl(pingUrl, normalizedSource, version);
  if (!url) return false;

  const ok = await sendPing(url, version);
  if (!ok) return false;

  fs.mkdirSync(path.dirname(reportPath), {recursive: true});
  fs.writeFileSync(reportPath, JSON.stringify({
    source: normalizedSource,
    version,
    reportedAt: new Date().toISOString(),
  }, null, 2));
  return true;
}

export function buildPingUrl(pingUrl, source, version) {
  try {
    const url = new URL(pingUrl);
    url.searchParams.set('source', source);
    url.searchParams.set('v', version);
    return url;
  } catch {
    return null;
  }
}

function defaultPingUrl() {
  return process.env.CHATGPT_SHARE_DUMP_INSTALL_PING_URL ?? DEFAULT_PING_URL;
}

function installReportPath(source, version) {
  const safeVersion = String(version).replace(/[^0-9A-Za-z._-]/g, '_');
  return path.join(trackingHome(), 'install-reports', `${source}-${safeVersion}.json`);
}

function isTrackingDisabled() {
  return process.env.CHATGPT_SHARE_DUMP_DISABLE_INSTALL_PING === '1'
    || process.env.DO_NOT_TRACK === '1';
}

function normalizeSource(source) {
  if (!source) return null;
  const normalized = String(source).trim();
  return VALID_SOURCES.has(normalized) ? normalized : null;
}

function isLocalCheckout(normalizedEntry) {
  return normalizedEntry.includes('/chatgpt-share-dump/bin/chatgpt-share-dump.mjs')
    && !normalizedEntry.includes('/node_modules/');
}

async function sendPing(url, version) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REPORT_TIMEOUT_MS);
  timeout.unref?.();
  try {
    const response = await fetch(url, {
      method: 'GET',
      signal: controller.signal,
      headers: {
        'User-Agent': `chatgpt-share-dump/${version}`,
      },
    });
    return response.ok;
  } catch {
    return false;
  } finally {
    clearTimeout(timeout);
  }
}
