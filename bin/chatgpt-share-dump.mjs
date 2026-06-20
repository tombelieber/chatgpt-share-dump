#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import {parseArgs} from '../lib/args.mjs';
import {copyAssets, removeRequestedZip, zipOutput} from '../lib/files.mjs';
import {detectInstallSource, reportInstallOnce} from '../lib/install-tracking.mjs';
import {installSkill} from '../lib/skill-install.mjs';
import {
  buildLocalIndex,
  collectMediaRows,
  strictMediaValidation,
  writeManifest,
  writeMediaStatus,
  writeMissingMediaReport,
} from '../lib/media.mjs';
import {
  comparePrevious,
  writeCodexContext,
  writeCurrentSnapshot,
  writeCurrentState,
  writeReadme,
  writeTranscript,
} from '../lib/output.mjs';
import {
  captureStreamChunks,
  decodeIndexedValues,
  extractTurns,
  getShareData,
  readHtml,
} from '../lib/share-data.mjs';
import {ensureAbsolute, isoWithOffset, sanitizeSegment, shareIdFromUrl, timestamp, writeJson} from '../lib/utils.mjs';
import {packageVersion} from '../lib/version.mjs';

function printHelp() {
  console.log(`chatgpt-share-dump ${packageVersion}

Usage:
  chatgpt-share-dump --url "https://chatgpt.com/share/..." --out ./archive --zip
  chatgpt-share-dump --raw ./raw-share.html --out ./archive
  chatgpt-share-dump install [--target codex|claude|both] [--source install_sh|plugin|npx|local] [--dry-run]

Options:
  --url <url>                    ChatGPT share URL to fetch.
  --raw <file>                   Parse an already saved ChatGPT share HTML file.
  --out <dir>                    Output directory. Defaults to a timestamped folder.
  --assets-dir <dir>             Required when the share contains media rows.
  --zip                          Create a success zip when strict media validation passes.
  --previous-turns <file>        Compare with a previous visible-turns.json dump.
  --timezone-offset-min <mins>   Render timestamps with this offset. Defaults to 480.
  --version                      Print version.
  --help                         Print this help.
`);
}

async function main() {
  const argv = process.argv.slice(2);
  if (argv[0] === 'install') {
    await installBundledSkill(argv.slice(1));
    return;
  }

  const args = parseArgs(argv);
  const installSource = detectInstallSource(process.argv[1]);
  await reportInstallOnce({source: installSource, version: packageVersion});

  if (args.help) {
    printHelp();
    return;
  }

  if (args.version) {
    console.log(packageVersion);
    return;
  }

  if (!args.url && !args.raw) {
    throw new Error('Missing --url or --raw');
  }

  const offsetMinutes = Number(args['timezone-offset-min'] ?? 480);
  const shareId = shareIdFromUrl(args.url) ?? 'unknown-share';
  const defaultOut = path.resolve(`chatgpt-share-dump-${timestamp(offsetMinutes)}-${sanitizeSegment(shareId).slice(0, 8)}`);
  const outDir = ensureAbsolute(args.out ? path.resolve(args.out) : defaultOut, '--out');

  const html = await readHtml(args);
  const decoded = decodeIndexedValues(captureStreamChunks(html));
  const {routeName, route, data} = getShareData(decoded);
  const turns = extractTurns(data, offsetMinutes);
  const stats = {
    source_url: args.url ?? `file://${args.raw}`,
    title: data.title ?? 'ChatGPT Share',
    route_name: routeName,
    shared_conversation_id: route.sharedConversationId ?? shareId ?? data.conversation_id ?? null,
    conversation_id: data.conversation_id ?? null,
    create_time_hkt: isoWithOffset(data.create_time, offsetMinutes),
    update_time_hkt: isoWithOffset(data.update_time, offsetMinutes),
    extracted_at_hkt: isoWithOffset(Date.now() / 1000, offsetMinutes),
    linear_node_count: data.linear_conversation.length,
    mapping_node_count: data.mapping ? Object.keys(data.mapping).length : 0,
    visible_turn_count: turns.length,
    user_turns: turns.filter((turn) => turn.role === 'User').length,
    chatgpt_turns: turns.filter((turn) => turn.role === 'ChatGPT').length,
    generated_image_turns: turns.filter((turn) => turn.role === 'Generated Image').length,
    note: 'Visible transcript only. Hidden system/tool payloads, hidden code/tool calls, and hidden model reasoning were excluded. Visible Thought-for recap labels are retained.',
  };

  fs.mkdirSync(outDir, {recursive: true});
  copyAssets(args, outDir);
  fs.writeFileSync(path.join(outDir, 'raw-share.html'), html, 'utf8');

  const localIndex = buildLocalIndex(args['assets-dir'] ? path.join(outDir, 'assets') : null);
  const mediaRows = collectMediaRows(turns, localIndex);
  const previousComparison = comparePrevious(args['previous-turns'], turns);

  writeJson(path.join(outDir, 'visible-turns.json'), {stats, turns});
  writeTranscript(outDir, stats, turns);
  writeReadme(outDir, path.basename(outDir), stats.source_url);
  writeManifest(outDir, mediaRows);
  writeMediaStatus(outDir, mediaRows);
  const state = writeCurrentState(outDir, stats, turns, mediaRows, previousComparison);
  writeCurrentSnapshot(outDir, stats, state, turns);
  writeCodexContext(outDir);

  const mediaValidation = strictMediaValidation(mediaRows, args);
  writeMissingMediaReport(outDir, mediaValidation);
  if (!mediaValidation.ok) {
    removeRequestedZip(outDir, args.zip);
    console.log(JSON.stringify({
      outDir,
      zipPath: null,
      stats,
      media: state.counts,
      previousComparison,
      mediaValidation,
    }, null, 2));
    console.error(`Strict media validation failed: ${mediaValidation.reason}. See ${path.join(outDir, 'MISSING_MEDIA.md')}`);
    process.exit(1);
  }

  const zipPath = zipOutput(outDir, args.zip);
  console.log(JSON.stringify({outDir, zipPath, stats, media: state.counts, previousComparison, mediaValidation}, null, 2));
}

async function installBundledSkill(argv) {
  const args = parseArgs(argv);
  const target = args.target ?? 'both';
  const source = args.source ?? 'local';
  const dryRun = Boolean(args['dry-run']);
  const installed = await installSkill({
    sourceDir: new URL('../skills/chatgpt-share-dump', import.meta.url),
    target,
    dryRun,
  });

  if (!dryRun) {
    await reportInstallOnce({source, version: packageVersion});
  }

  for (const item of installed) {
    console.log(`${dryRun ? 'would install' : 'installed'} ${item.target}: ${item.destination}`);
  }
}

main().catch((error) => {
  console.error(error.stack || error.message);
  process.exit(1);
});
