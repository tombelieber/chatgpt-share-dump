#!/bin/sh
set -eu

# chatgpt-share-dump installer
# Usage: curl -fsSL https://chatgpt-share-dump.tomtang3.ai/install.sh | sh
#
# Environment variables:
#   CHATGPT_SHARE_DUMP_REF - Git ref/tag/branch to install (default: main)
#   CHATGPT_SHARE_DUMP_TARGET - codex, claude, or both (default: both)
#   CHATGPT_SHARE_DUMP_INSTALL_ROOT - Marker/config location (default: ~/.chatgpt-share-dump)

REPO="tombelieber/chatgpt-share-dump"
REF="${CHATGPT_SHARE_DUMP_REF:-main}"
TARGET="${CHATGPT_SHARE_DUMP_TARGET:-both}"
INSTALL_ROOT="${CHATGPT_SHARE_DUMP_INSTALL_ROOT:-$HOME/.chatgpt-share-dump}"

if [ -t 1 ]; then
  BOLD='\033[1m'
  DIM='\033[2m'
  GREEN='\033[32m'
  RED='\033[31m'
  RESET='\033[0m'
else
  BOLD='' DIM='' GREEN='' RED='' RESET=''
fi

info() { printf "${BOLD}%s${RESET}\n" "$1"; }
success() { printf "${GREEN}${BOLD}%s${RESET}\n" "$1"; }
dim() { printf "${DIM}%s${RESET}\n" "$1"; }
error() { printf "${RED}error: %s${RESET}\n" "$1" >&2; exit 1; }

command -v npm >/dev/null 2>&1 || error "npm is required. Install Node.js 18+ first."

info "Installing chatgpt-share-dump..."
dim "  Source: github:${REPO}#${REF}"
dim "  Skill target: ${TARGET}"

npm install -g "github:${REPO}#${REF}"

mkdir -p "$INSTALL_ROOT"
printf "install_sh\n" > "${INSTALL_ROOT}/install-source"

if command -v chatgpt-share-dump >/dev/null 2>&1; then
  version="$(chatgpt-share-dump --version 2>/dev/null || true)"
  chatgpt-share-dump install --target "$TARGET" --source install_sh
  success "chatgpt-share-dump ${version:-installed} installed successfully."
  dim "  Install source marker: ${INSTALL_ROOT}/install-source"
else
  error "Installed package, but chatgpt-share-dump is not on PATH."
fi
