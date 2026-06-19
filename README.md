<div align="center">

# chatgpt-share-dump

**Turn ChatGPT share links into agent-readable archives.**

<p>
  <a href="https://www.npmjs.com/package/chatgpt-share-dump"><img src="https://img.shields.io/npm/v/chatgpt-share-dump.svg" alt="npm version"></a>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/License-MIT-blue.svg" alt="License: MIT"></a>
  <a href="https://github.com/tombelieber/chatgpt-share-dump/stargazers"><img src="https://img.shields.io/github/stars/tombelieber/chatgpt-share-dump?style=social" alt="GitHub stars"></a>
</p>

```bash
npx chatgpt-share-dump --url "https://chatgpt.com/share/..." --out ./chatgpt-archive --zip
```

</div>

---

ChatGPT share pages are built for humans to read in a browser. Agents need something else: a complete, replayable archive with structured turns, current-state handoff context, and explicit media validation.

`chatgpt-share-dump` parses the ChatGPT share payload directly. It does not scroll the browser UI, so it avoids missing long conversations that are virtualized on screen.

## Output

Each dump writes:

- `visible-turns.json` - canonical structured visible turns
- `full-transcript.md` - readable Markdown transcript
- `CURRENT_SNAPSHOT.md` - latest-turn state and coverage
- `CHAT_CONTEXT_FOR_CODEX_FULL.md` - agent-ready context file
- `assets_manifest.json` / `assets_manifest.csv` - media rows and validation state
- `MEDIA_STATUS.md` - media coverage summary
- `MISSING_MEDIA.md` - written when strict media validation fails
- `raw-share.html` - raw share page payload for parser repair/debugging

## Usage

```bash
npx chatgpt-share-dump \
  --url "https://chatgpt.com/share/..." \
  --out "/absolute/output/dir" \
  --zip
```

If the shared conversation includes uploaded or generated media, provide the complete local assets folder:

```bash
npx chatgpt-share-dump \
  --url "https://chatgpt.com/share/..." \
  --out "/absolute/output/dir" \
  --assets-dir "/absolute/assets/folder" \
  --zip
```

Media validation is strict. If the share contains media and the local assets folder is missing, incomplete, or has files whose byte size does not match the share payload, the command exits non-zero and does not create a success zip.

## Agent Skill

This package includes a Claude/Codex-style skill for agents. Install through [tomstack](https://github.com/tombelieber/tomstack) once it is indexed:

```bash
claude plugin marketplace add tombelieber/tomstack
claude plugin install chatgpt-share-dump@tomstack
```

Use it when a user gives an agent a ChatGPT share link and asks the agent to continue, analyze, test, migrate, summarize, implement from, or preserve that conversation.

## Debug Inputs

Use `--raw /absolute/raw-share.html` to parse an already-fetched share page.

Use `--previous-turns /absolute/visible-turns.json` to compare against a previous dump and report prefix mismatches/appended turns.

Use `--timezone-offset-min 480` to control rendered timestamps. The default is UTC+8.

## License

MIT
