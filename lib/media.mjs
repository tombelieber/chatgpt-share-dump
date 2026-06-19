import fs from 'node:fs';
import path from 'node:path';
import {ensureAbsolute, writeJson} from './utils.mjs';

export function collectMediaRows(turns, localIndex) {
  const rows = [];
  for (const turn of turns) {
    for (const attachment of turn.attachments ?? []) {
      rows.push(mediaManifestRow(turn, 'attachment', attachment, localIndex));
    }
    for (const generated of turn.generated_assets ?? []) {
      rows.push(mediaManifestRow(turn, 'generated', generated, localIndex));
    }
  }
  return rows;
}

export function buildLocalIndex(assetsDir) {
  if (!assetsDir) return {files: [], byBasename: new Map()};
  const root = ensureAbsolute(assetsDir, '--assets-dir');
  if (!fs.existsSync(root)) throw new Error(`--assets-dir does not exist: ${root}`);
  const files = [];
  function walk(dir) {
    for (const entry of fs.readdirSync(dir, {withFileTypes: true})) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      if (entry.isFile()) files.push(full);
    }
  }
  walk(root);
  return {
    root,
    files,
    byBasename: new Map(files.map((file) => [path.basename(file), file])),
  };
}

function normalizeMediaKey(value) {
  return String(value ?? '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}._-]+/gu, '-')
    .replace(/^-+|-+$/g, '');
}

function findLocalFile(row, localIndex) {
  if (!localIndex?.files?.length) return '';
  const rowName = String(row.name ?? '');
  if (rowName && localIndex.byBasename.has(rowName)) return localIndex.byBasename.get(rowName);
  if (rowName) {
    const rowNameKey = normalizeMediaKey(rowName);
    const suffixMatch = localIndex.files.find((file) => {
      const base = path.basename(file);
      return base.endsWith(`_${rowName}`) || normalizeMediaKey(base).endsWith(`_${rowNameKey}`);
    });
    if (suffixMatch) return suffixMatch;
  }
  if (row.title) {
    const normalizedTitle = normalizeMediaKey(row.title);
    const match = normalizedTitle
      ? localIndex.files.find((file) => normalizeMediaKey(path.parse(file).name).includes(normalizedTitle))
      : '';
    if (match) return match;
  }
  return '';
}

function mediaManifestRow(turn, kind, media, localIndex) {
  const source = {
    turn_index: turn.index,
    role: turn.role,
    kind,
    name: media.name ?? '',
    title: media.title ?? '',
    dimensions: media.dimensions ?? '',
    bytes: media.bytes ?? '',
    library_file_id: media.library_file_id ?? '',
    asset_pointer: media.asset_pointer ?? '',
  };
  const local = findLocalFile(source, localIndex);
  const expectedBytes = Number(source.bytes);
  const localSize = local ? fs.statSync(local).size : null;
  const sizeMatches = Boolean(local) && (
    !Number.isFinite(expectedBytes) ||
    expectedBytes <= 0 ||
    localSize === expectedBytes
  );
  const localFile = local && localIndex?.root
    ? `assets/${path.relative(localIndex.root, local).split(path.sep).join('/')}`
    : '';
  return {
    ...source,
    local_file: localFile,
    local_exists: Boolean(local),
    local_size: localSize,
    size_matches: sizeMatches,
  };
}

function csvCell(value) {
  const text = value == null ? '' : String(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function writeManifest(outDir, rows) {
  const manifest = {
    asset_count: rows.length,
    local_file_count: rows.filter((row) => row.local_exists).length,
    rows,
  };
  writeJson(path.join(outDir, 'assets_manifest.json'), manifest);
  const columns = [
    'turn_index',
    'role',
    'kind',
    'name',
    'title',
    'dimensions',
    'bytes',
    'library_file_id',
    'asset_pointer',
    'local_file',
    'local_exists',
    'local_size',
    'size_matches',
  ];
  const csv = [
    columns.join(','),
    ...rows.map((row) => columns.map((column) => csvCell(row[column])).join(',')),
  ].join('\n');
  fs.writeFileSync(path.join(outDir, 'assets_manifest.csv'), `${csv}\n`, 'utf8');
}

export function writeMediaStatus(outDir, rows) {
  const missingRows = rows.filter((row) => !row.local_exists || !row.size_matches);
  const lines = [
    '# Media Status',
    '',
    '## Coverage',
    '',
    `- Manifest media rows: ${rows.length}`,
    `- Valid local media rows: ${rows.length - missingRows.length}`,
    `- Missing or invalid media rows: ${missingRows.length}`,
    '',
  ];
  if (missingRows.length) {
    lines.push('## Missing Or Invalid Rows', '', '| Turn | Kind | Filename | Expected bytes | Local bytes | Asset pointer |', '|---:|---|---|---:|---:|---|');
    for (const row of missingRows) {
      lines.push(`| ${row.turn_index} | ${row.kind} | \`${row.name}\` | ${row.bytes || ''} | ${row.local_size ?? ''} | \`${row.asset_pointer}\` |`);
    }
    lines.push('', 'These rows are present in the transcript but do not have matching local files in `assets/`.');
    lines.push('', 'Strict media validation fails until every row has a local file and matching byte size when the share payload provides bytes.');
  } else {
    lines.push('All manifest rows have valid local files.');
  }
  fs.writeFileSync(path.join(outDir, 'MEDIA_STATUS.md'), `${lines.join('\n')}\n`, 'utf8');
}

export function strictMediaValidation(mediaRows, args) {
  if (mediaRows.length === 0) {
    return {
      ok: true,
      reason: 'no_media_rows',
      media_rows: 0,
      local_media_rows: 0,
      missing_media_rows: 0,
      missing_rows: [],
    };
  }
  const missingRows = mediaRows.filter((row) => !row.local_exists);
  const sizeMismatchRows = mediaRows.filter((row) => row.local_exists && !row.size_matches);
  const missingAssetsDir = !args['assets-dir'];
  const invalidRows = [...missingRows, ...sizeMismatchRows];
  return {
    ok: !missingAssetsDir && invalidRows.length === 0,
    reason: missingAssetsDir
      ? 'assets_dir_required'
      : (missingRows.length ? 'missing_local_media' : (sizeMismatchRows.length ? 'media_size_mismatch' : 'all_media_present')),
    media_rows: mediaRows.length,
    local_media_rows: mediaRows.length - missingRows.length,
    valid_media_rows: mediaRows.length - invalidRows.length,
    missing_media_rows: missingRows.length,
    size_mismatch_rows: sizeMismatchRows.length,
    invalid_media_rows: invalidRows.length,
    missing_rows: invalidRows,
  };
}

export function writeMissingMediaReport(outDir, validation) {
  if (validation.ok) {
    fs.rmSync(path.join(outDir, 'MISSING_MEDIA.md'), {force: true});
    return;
  }
  const lines = [
    '# Missing Media',
    '',
    'Strict media validation failed. The transcript files were written, but this dump is not complete and no success zip was created.',
    '',
    '## Summary',
    '',
    `- Reason: ${validation.reason}`,
    `- Media rows: ${validation.media_rows}`,
    `- Local media rows: ${validation.local_media_rows}`,
    `- Valid media rows: ${validation.valid_media_rows}`,
    `- Missing media rows: ${validation.missing_media_rows}`,
    `- Size mismatch rows: ${validation.size_mismatch_rows}`,
    `- Invalid media rows: ${validation.invalid_media_rows}`,
    '',
  ];
  if (validation.reason === 'assets_dir_required') {
    lines.push('Provide `--assets-dir /absolute/assets/folder` containing every uploaded/generated media file, then rerun the command.', '');
  }
  if (validation.missing_rows.length) {
    lines.push('## Missing Or Invalid Rows', '', '| Turn | Role | Kind | Filename | Title | Expected bytes | Local bytes | Asset pointer |', '|---:|---|---|---|---|---:|---:|---|');
    for (const row of validation.missing_rows) {
      lines.push([
        `| ${row.turn_index}`,
        row.role,
        row.kind,
        `\`${row.name || ''}\``,
        row.title ? `\`${row.title}\`` : '',
        row.bytes || '',
        row.local_size ?? '',
        `\`${row.asset_pointer || ''}\` |`,
      ].join(' | '));
    }
  }
  fs.writeFileSync(path.join(outDir, 'MISSING_MEDIA.md'), `${lines.join('\n')}\n`, 'utf8');
}
