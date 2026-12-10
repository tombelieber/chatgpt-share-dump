<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./docs/assets/logo-light.svg">
    <img alt="chatgpt-share-dump" src="./docs/assets/logo-dark.svg" width="440">
  </picture>
</p>

<h3 align="center">Turn ChatGPT share links into complete, replayable, agent-readable archives.</h3>
<p align="center">Parses the share payload directly &mdash; zero virtual-scroll truncation, structured JSON turns, handoff context, and strict media validation.</p>

<p align="center">
  <a href="#why-not-copy-paste"><strong>Why Dump?</strong></a>
  &nbsp;&bull;&nbsp;
  <a href="#output"><strong>Output Files</strong></a>
  &nbsp;&bull;&nbsp;
  <a href="#usage"><strong>Usage</strong></a>
  &nbsp;&bull;&nbsp;
  <a href="#agent-skill"><strong>Agent Skill</strong></a>
  &nbsp;&bull;&nbsp;
  <a href="#source-tracking--debug-flags"><strong>Privacy</strong></a>
</p>

<p align="center">
  <a href="https://github.com/tombelieber/chatgpt-share-dump/stargazers"><img alt="GitHub Stars" src="https://img.shields.io/github/stars/tombelieber/chatgpt-share-dump?style=flat-square&color=059669&logo=github&logoColor=white&label=Stars"></a>
  <a href="./package.json"><img alt="Version 0.1.2" src="https://img.shields.io/badge/CLI-v0.1.2-10B981?style=flat-square"></a>
  <a href="https://github.com/tombelieber/tomstack"><img alt="Canonical Skill in Tomstack" src="https://img.shields.io/badge/Canonical%20Skill-Tomstack-4F46E5?style=flat-square"></a>
  <a href="./LICENSE"><img alt="MIT License" src="https://img.shields.io/badge/License-MIT-E3B341?style=flat-square"></a>
</p>

<p align="center">
  <a href="https://x.com/Tangwingho"><img alt="Follow @Tangwingho on X" src="https://img.shields.io/badge/X%20%40Tangwingho-000000?style=for-the-badge&logo=x&logoColor=white"></a>
  <a href="https://www.threads.com/@tomtang3.ai"><img alt="Follow @tomtang3.ai on Threads" src="https://img.shields.io/badge/Threads%20%40tomtang3.ai-101010?style=for-the-badge&logo=threads&logoColor=white"></a>
</p>

<p align="center">
  &#11088; <em>Star this repo if you hand long ChatGPT threads to Claude Code or Codex.</em>
</p>

```bash
npx github:tombelieber/chatgpt-share-dump --url "https://chatgpt.com/share/..." --out ./chatgpt-archive --zip
```

> [!IMPORTANT]
> **The maintained `chatgpt-share-dump` skill now lives in
> [Tomstack](https://github.com/tombelieber/tomstack/tree/main/skills/productivity/chatgpt-share-dump).**
> Install and update the reusable skill from Tomstack. This repository remains
> the supported home of the CLI, archive implementation, tracked installer,
> and runtime releases.

---

<p align="center">
  <img src="./docs/assets/pipeline.svg" alt="chatgpt-share-dump Pipeline: Share URL to Direct Payload Parser to Replayable Archive" width="100%" />
</p>

---

## Why Not Copy-Paste?

| Approach | Browser Copy-Paste / Scraping | **`chatgpt-share-dump`** |
| --- | --- | --- |
| **Long conversations** | Virtualized DOM silently drops off-screen turns | **Direct share payload parsing** &mdash; captures every visible turn |
| **Agent handoff** | Unstructured wall of text | Generates `visible-turns.json`, `CURRENT_SNAPSHOT.md`, and `CHAT_CONTEXT_FOR_CODEX_FULL.md` |
| **Uploaded/generated media** | Broken links or missing files | **Strict byte-size media validation** (`assets_manifest.json` + `MISSING_MEDIA.md` fail-closed) |
| **Incremental re-dumps** | Manual diffing | `--previous-turns` checks prefix integrity and appended turns |

---

## Output

Each dump writes:

- `visible-turns.json` &mdash; canonical structured visible turns
- `full-transcript.md` &mdash; readable Markdown transcript
- `CURRENT_SNAPSHOT.md` &mdash; latest-turn state and coverage
- `CHAT_CONTEXT_FOR_CODEX_FULL.md` &mdash; agent-ready context file
- `assets_manifest.json` / `assets_manifest.csv` &mdash; media rows and validation state
- `MEDIA_STATUS.md` &mdash; media coverage summary
- `MISSING_MEDIA.md` &mdash; written when strict media validation fails
- `raw-share.html` &mdash; raw share page payload for parser repair/debugging

---

## Usage

### No-install run

```bash
npx github:tombelieber/chatgpt-share-dump \
  --url "https://chatgpt.com/share/..." \
  --out "/absolute/output/dir" \
  --zip
```

### Global install (tracked installer)

```bash
curl -fsSL https://chatgpt-share-dump.tomtang3.ai/install.sh | sh
```

Installs the CLI and bundled skill to `~/.codex/skills/chatgpt-share-dump` and `~/.claude/skills/chatgpt-share-dump`. Install one side only via `CHATGPT_SHARE_DUMP_TARGET=codex` or `CHATGPT_SHARE_DUMP_TARGET=claude`.

### GitHub / npm fallback

```bash
npm install -g github:tombelieber/chatgpt-share-dump
chatgpt-share-dump install
```

### Strict media validation

```bash
npx github:tombelieber/chatgpt-share-dump \
  --url "https://chatgpt.com/share/..." \
  --out "/absolute/output/dir" \
  --assets-dir "/absolute/assets/folder" \
  --zip
```

If the share contains media and the local assets folder is missing, incomplete, or has byte-size mismatches, the command exits non-zero and does not create a success zip.

---

## Agent Skill

```bash
# Codex, Claude Code, and other Agent Skills-compatible harnesses
npx skills@latest add tombelieber/tomstack --skill=chatgpt-share-dump

# Claude managed bundle
claude plugin marketplace add tombelieber/tomstack
claude plugin install tomstack-skills@tomstack
```

Use the standalone `chatgpt-share-dump@tomstack` plugin only when you want the bundled CLI.

## Source Tracking &amp; Debug Flags

<details>
<summary><strong>Beacon boundaries &amp; CLI debug flags</strong></summary>
<br />

- **Privacy-safe install beacon:** Sends only `source` (`install_sh`, `plugin`, `npx`, `local`) and package `version` to `https://chatgpt-share-dump.tomtang3.ai/ping`. Never sends URLs, transcript text, raw HTML, paths, filenames, usernames, or credentials. Opt out with `CHATGPT_SHARE_DUMP_DISABLE_INSTALL_PING=1` or `DO_NOT_TRACK=1`.
- `--raw /absolute/raw-share.html` &mdash; parse an already-fetched share page.
- `--previous-turns /absolute/visible-turns.json` &mdash; compare against a previous dump for prefix mismatches/appended turns.
- `--timezone-offset-min 480` &mdash; control rendered timestamps (default UTC+8).

</details>

---

## License

[MIT](./LICENSE) &mdash; Built by Tom Tang ([X `@Tangwingho`](https://x.com/Tangwingho) &middot; [Threads `@tomtang3.ai`](https://www.threads.com/@tomtang3.ai) &middot; [GitHub `@tombelieber`](https://github.com/tombelieber)).
