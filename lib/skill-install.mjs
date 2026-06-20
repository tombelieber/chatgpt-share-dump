import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const skillName = 'chatgpt-share-dump';

const targets = {
  codex: () => path.join(resolveHome(), '.codex', 'skills', skillName),
  claude: () => path.join(resolveHome(), '.claude', 'skills', skillName),
};

export async function installSkill({sourceDir, target = 'both', dryRun = false} = {}) {
  const selectedTargets = resolveTargets(target);
  const sourcePath = fileURLToPath(sourceDir);

  if (!fs.existsSync(sourcePath)) {
    throw new Error(`skill source not found: ${sourcePath}`);
  }

  const installed = [];
  for (const selected of selectedTargets) {
    const destination = targets[selected]();
    installed.push({target: selected, destination});

    if (dryRun) continue;

    fs.mkdirSync(path.dirname(destination), {recursive: true});
    fs.rmSync(destination, {recursive: true, force: true});
    fs.cpSync(sourcePath, destination, {recursive: true});
  }

  return installed;
}

export function resolveTargets(target) {
  if (target === 'both') return ['codex', 'claude'];
  if (target in targets) return [target];
  throw new Error(`unsupported target: ${target}`);
}

function resolveHome() {
  return process.env.CHATGPT_SHARE_DUMP_USER_HOME ?? process.env.HOME ?? os.homedir();
}
