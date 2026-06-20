import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {installSkill, resolveTargets} from '../lib/skill-install.mjs';

test('resolves supported skill install targets', () => {
  assert.deepEqual(resolveTargets('codex'), ['codex']);
  assert.deepEqual(resolveTargets('claude'), ['claude']);
  assert.deepEqual(resolveTargets('both'), ['codex', 'claude']);
});

test('installs the skill into both user skill homes by default', async () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'chatgpt-share-dump-home-'));
  const previousHome = process.env.CHATGPT_SHARE_DUMP_USER_HOME;
  process.env.CHATGPT_SHARE_DUMP_USER_HOME = home;

  try {
    const installed = await installSkill({
      sourceDir: new URL('../skills/chatgpt-share-dump', import.meta.url),
    });

    const codexDestination = path.join(home, '.codex', 'skills', 'chatgpt-share-dump', 'SKILL.md');
    const claudeDestination = path.join(home, '.claude', 'skills', 'chatgpt-share-dump', 'SKILL.md');
    assert.deepEqual(installed.map((item) => item.target), ['codex', 'claude']);
    assert.equal(fs.existsSync(codexDestination), true);
    assert.equal(fs.existsSync(claudeDestination), true);
    assert.match(fs.readFileSync(codexDestination, 'utf8'), /name: chatgpt-share-dump/);
    assert.match(fs.readFileSync(claudeDestination, 'utf8'), /name: chatgpt-share-dump/);
  } finally {
    if (previousHome === undefined) {
      delete process.env.CHATGPT_SHARE_DUMP_USER_HOME;
    } else {
      process.env.CHATGPT_SHARE_DUMP_USER_HOME = previousHome;
    }
    fs.rmSync(home, {recursive: true, force: true});
  }
});
