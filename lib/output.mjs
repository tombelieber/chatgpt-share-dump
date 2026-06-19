import fs from 'node:fs';
import path from 'node:path';
import {mediaLine} from './share-data.mjs';
import {ensureAbsolute, preview, writeJson} from './utils.mjs';

function markdownForTurn(turn) {
  const lines = [
    `### Turn ${String(turn.index).padStart(3, '0')} - ${turn.role} | ${turn.create_time_hkt ?? 'unknown time'}`,
    '',
    `Message ID: ${turn.message_id}`,
  ];
  if (turn.update_time_hkt) lines.push(`Updated: ${turn.update_time_hkt}`);
  if (turn.thought_recap) lines.push(`Thought recap: ${turn.thought_recap}`);
  if (turn.title) lines.push(`Title: ${turn.title}`);
  if (turn.attachments?.length) {
    lines.push('', 'Attachments:');
    for (const attachment of turn.attachments) lines.push(`- ${mediaLine(attachment)}`);
  }
  if (turn.generated_assets?.length) {
    lines.push('', 'Generated assets:');
    for (const asset of turn.generated_assets) lines.push(`- ${mediaLine(asset)}`);
  }
  lines.push('', turn.text ?? '', '');
  return lines.join('\n');
}

export function writeTranscript(outDir, stats, turns) {
  const lines = [
    `# ${stats.title}`,
    '',
    `Source: ${stats.source_url}`,
    `Shared conversation ID: ${stats.shared_conversation_id}`,
    `Conversation ID: ${stats.conversation_id}`,
    `Created: ${stats.create_time_hkt}`,
    `Updated: ${stats.update_time_hkt}`,
    `Extracted: ${stats.extracted_at_hkt}`,
    '',
    '## Extraction Notes',
    '',
    '- This is the visible shared-chat transcript extracted from the ChatGPT share page data stream.',
    '- Hidden system messages, tool payloads, code-execution internals, and hidden reasoning contents are intentionally excluded.',
    '- Visible `Thought for ...` recap labels are retained when present.',
    '- Uploaded/generated image assets are represented by filename or asset pointer metadata from the share payload.',
    '',
    '## Counts',
    '',
    `- Linear data nodes: ${stats.linear_node_count}`,
    `- Mapping nodes: ${stats.mapping_node_count}`,
    `- Visible transcript turns written: ${stats.visible_turn_count}`,
    `- User turns: ${stats.user_turns}`,
    `- ChatGPT final-text turns: ${stats.chatgpt_turns}`,
    `- Generated image turns: ${stats.generated_image_turns}`,
    '',
    '## Transcript',
    '',
    ...turns.map(markdownForTurn),
  ];
  fs.writeFileSync(path.join(outDir, 'full-transcript.md'), lines.join('\n'), 'utf8');
}

export function writeReadme(outDir, snapshotId, sourceUrl) {
  const readme = [
    '# ChatGPT Share Transcript Dump',
    '',
    `Snapshot ID: \`${snapshotId}\``,
    '',
    `Source: \`${sourceUrl}\``,
    '',
    'Files:',
    '',
    '- `README.md` - this file.',
    '- `CURRENT_SNAPSHOT.md` - latest high-signal continuation state.',
    '- `CHAT_CONTEXT_FOR_CODEX_FULL.md` - current snapshot plus full transcript.',
    '- `full-transcript.md` - readable Markdown transcript.',
    '- `visible-turns.json` - structured canonical visible-turn export.',
    '- `current_state.json` - machine-readable state and latest-turn previews.',
    '- `raw-share.html` - raw fetched ChatGPT share HTML / route data stream.',
    '- `assets_manifest.json` / `assets_manifest.csv` - media rows and local/remote status.',
    '- `MEDIA_STATUS.md` - local versus remote-only media summary.',
    '- `MISSING_MEDIA.md` - written only when strict media validation fails.',
    '',
    'Notes:',
    '',
    '- This artifact may contain private chat history.',
    '- Hidden system/tool internals and hidden reasoning contents are excluded from the transcript.',
    '- Visible `Thought for ...` recap labels are retained.',
    '- Media validation is strict: if the share contains media, every media row must resolve to a local file from `--assets-dir` before the run is considered successful.',
    '',
  ].join('\n');
  fs.writeFileSync(path.join(outDir, 'README.md'), readme, 'utf8');
}

export function comparePrevious(previousPath, turns) {
  if (!previousPath) return null;
  const parsed = JSON.parse(fs.readFileSync(ensureAbsolute(previousPath, '--previous-turns'), 'utf8'));
  const previous = Array.isArray(parsed) ? parsed : parsed.turns;
  if (!Array.isArray(previous)) throw new Error('--previous-turns must be an array or {turns: [...]} JSON file');
  const limit = Math.min(previous.length, turns.length);
  const mismatches = [];
  for (let index = 0; index < limit; index += 1) {
    const a = previous[index];
    const b = turns[index];
    if (a.role !== b.role || a.message_id !== b.message_id || (a.text ?? '') !== (b.text ?? '')) {
      mismatches.push({index: index + 1, previous_id: a.message_id, current_id: b.message_id});
      if (mismatches.length >= 20) break;
    }
  }
  return {
    previous_turn_count: previous.length,
    current_turn_count: turns.length,
    compared_prefix_turns: limit,
    appended_turns: Math.max(0, turns.length - previous.length),
    mismatches,
  };
}

export function writeCurrentState(outDir, stats, turns, mediaRows, previousComparison) {
  const latest = turns.at(-1) ?? null;
  const state = {
    export_version: 'chatgpt-share-transcript-dump.v1',
    created_at: stats.extracted_at_hkt,
    source_url: stats.source_url,
    counts: {
      linear_node_count: stats.linear_node_count,
      mapping_node_count: stats.mapping_node_count,
      visible_turn_count: stats.visible_turn_count,
      user_turns: stats.user_turns,
      chatgpt_turns: stats.chatgpt_turns,
      generated_image_turns: stats.generated_image_turns,
      media_rows: mediaRows.length,
      local_media_rows: mediaRows.filter((row) => row.local_exists).length,
      valid_media_rows: mediaRows.filter((row) => row.local_exists && row.size_matches).length,
      invalid_media_rows: mediaRows.filter((row) => !row.local_exists || !row.size_matches).length,
      media_size_mismatch_rows: mediaRows.filter((row) => row.local_exists && !row.size_matches).length,
      remote_only_media_rows: mediaRows.filter((row) => !row.local_exists).length,
    },
    previous_comparison: previousComparison,
    latest_context: latest ? {
      last_turn_index: latest.index,
      last_turn_role: latest.role,
      last_turn_time: latest.create_time_hkt,
      last_turn_message_id: latest.message_id,
      last_turn_preview: preview(latest.text, 1600),
    } : null,
    latest_turns: turns.slice(-12).map((turn) => ({
      index: turn.index,
      role: turn.role,
      message_id: turn.message_id,
      create_time: turn.create_time_hkt,
      content_type: turn.content_type,
      text_preview: preview(turn.text, 900),
    })),
  };
  writeJson(path.join(outDir, 'current_state.json'), state);
  return state;
}

export function writeCurrentSnapshot(outDir, stats, state, turns) {
  const lines = [
    '# Current Snapshot',
    '',
    `Source: \`${stats.source_url}\``,
    `Extracted: ${stats.extracted_at_hkt}`,
    '',
    '## Coverage',
    '',
    `- Visible turns: ${state.counts.visible_turn_count}`,
    `- User turns: ${state.counts.user_turns}`,
    `- ChatGPT final-text turns: ${state.counts.chatgpt_turns}`,
    `- Generated image turns: ${state.counts.generated_image_turns}`,
    `- Media manifest rows: ${state.counts.media_rows}`,
    `- Local media rows: ${state.counts.local_media_rows}`,
    `- Valid media rows: ${state.counts.valid_media_rows}`,
    `- Missing or invalid media rows: ${state.counts.invalid_media_rows}`,
    '',
  ];
  if (state.previous_comparison) {
    lines.push('## Previous Comparison', '');
    lines.push(`- Previous turns: ${state.previous_comparison.previous_turn_count}`);
    lines.push(`- Compared prefix turns: ${state.previous_comparison.compared_prefix_turns}`);
    lines.push(`- Appended turns: ${state.previous_comparison.appended_turns}`);
    lines.push(`- Prefix mismatches: ${state.previous_comparison.mismatches.length}`);
    lines.push('');
  }
  lines.push('## Latest 12 Visible Turns', '');
  for (const turn of turns.slice(-12)) {
    lines.push(`### Turn ${turn.index} - ${turn.role} | ${turn.create_time_hkt ?? 'unknown time'}`, '');
    lines.push(`Message ID: ${turn.message_id}`, '');
    lines.push(preview(turn.text, 1800), '');
  }
  fs.writeFileSync(path.join(outDir, 'CURRENT_SNAPSHOT.md'), `${lines.join('\n')}\n`, 'utf8');
}

export function writeCodexContext(outDir) {
  const current = fs.readFileSync(path.join(outDir, 'CURRENT_SNAPSHOT.md'), 'utf8');
  const transcript = fs.readFileSync(path.join(outDir, 'full-transcript.md'), 'utf8');
  fs.writeFileSync(
    path.join(outDir, 'CHAT_CONTEXT_FOR_CODEX_FULL.md'),
    `${current}\n\n---\n\n${transcript}`,
    'utf8',
  );
}
