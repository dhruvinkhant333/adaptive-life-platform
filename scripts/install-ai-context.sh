#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(git rev-parse --show-toplevel 2>/dev/null || true)"
if [[ -z "$ROOT_DIR" || ! -f "$ROOT_DIR/docs/ai/ALP_GLOBAL_AGENT_BRIDGE.md" ]]; then
  echo "Run this script from inside the ALP repository."
  exit 1
fi

SOURCE="$ROOT_DIR/docs/ai/ALP_GLOBAL_AGENT_BRIDGE.md"
START_MARKER="<!-- ALP_AGENT_CONTEXT_START -->"
END_MARKER="<!-- ALP_AGENT_CONTEXT_END -->"
STAMP="$(date +%Y%m%d-%H%M%S)-$$"

install_block() {
  local target="$1"
  local parent
  parent="$(dirname "$target")"
  mkdir -p "$parent"

  if [[ ! -f "$target" ]]; then
    install -m 600 "$SOURCE" "$target"
    printf 'Installed ALP context: %s\n' "$target"
    return
  fi

  if grep -Fq "$START_MARKER" "$target"; then
    if ! grep -Fq "$END_MARKER" "$target"; then
      echo "Refusing to edit malformed managed block in $target" >&2
      return 1
    fi

    local temp
    temp="$(mktemp "${target}.XXXXXX")"
    awk -v start="$START_MARKER" -v end="$END_MARKER" -v source="$SOURCE" '
      $0 == start {
        while ((getline line < source) > 0) print line
        close(source)
        skipping = 1
        next
      }
      $0 == end { skipping = 0; next }
      !skipping { print }
    ' "$target" > "$temp"

    cp -p "$target" "$target.bak.$STAMP"
    cat "$temp" > "$target"
    rm -f "$temp"
    chmod 600 "$target"
    printf 'Updated ALP context in %s (backup: %s.bak.%s)\n' "$target" "$target" "$STAMP"
    return
  fi

  cp -p "$target" "$target.bak.$STAMP"
  {
    cat "$target"
    printf '\n'
    cat "$SOURCE"
  } > "$target.tmp"
  cat "$target.tmp" > "$target"
  rm -f "$target.tmp"
  chmod 600 "$target"
  printf 'Appended ALP context to %s (backup: %s.bak.%s)\n' "$target" "$target" "$STAMP"
}

case "${1:---all}" in
  --antigravity)
    install_block "$HOME/.gemini/config/AGENTS.md"
    ;;
  --codex)
    install_block "$HOME/.codex/AGENTS.md"
    ;;
  --all)
    install_block "$HOME/.gemini/config/AGENTS.md"
    install_block "$HOME/.codex/AGENTS.md"
    ;;
  *)
    echo "Usage: $0 [--all|--antigravity|--codex]" >&2
    exit 2
    ;;
esac

echo "Done. Open a NEW Antigravity/Codex session in the ALP repository to load the global bridge plus repository AGENTS.md."
