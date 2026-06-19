import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {ensureAbsolute} from './utils.mjs';

export function copyAssets(args, outDir) {
  if (!args['assets-dir']) return null;
  const source = ensureAbsolute(args['assets-dir'], '--assets-dir');
  const dest = path.join(outDir, 'assets');
  fs.rmSync(dest, {recursive: true, force: true});
  fs.cpSync(source, dest, {recursive: true});
  return dest;
}

export function zipOutput(outDir, zipArg) {
  if (!zipArg) return null;
  const zipPath = zipArg === true ? `${outDir}.zip` : ensureAbsolute(zipArg, '--zip');
  fs.rmSync(zipPath, {force: true});
  const result = spawnSync('zip', ['-qr', zipPath, path.basename(outDir)], {
    cwd: path.dirname(outDir),
    encoding: 'utf8',
  });
  if (result.status !== 0) {
    throw new Error(`zip failed: ${result.stderr || result.stdout}`);
  }
  return zipPath;
}

export function removeRequestedZip(outDir, zipArg) {
  if (!zipArg) return;
  const zipPath = zipArg === true ? `${outDir}.zip` : ensureAbsolute(zipArg, '--zip');
  fs.rmSync(zipPath, {force: true});
}
