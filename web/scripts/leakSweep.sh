#!/bin/bash
# Leak sweep over tracked files, recent commit messages and (optionally) a production build.
# Looks for: secret games' ids and titles outside their own folders,
# local paths (your home folder), .for-lewis, token/key shapes, and any extra patterns (one extended regex
# per line) in a git-ignored file: GM_LEAK_PATTERNS, else .leak-patterns.local at the repository root, else
# .for-lewis/leak-patterns.local in the main checkout. Use it for names that must not appear, such as 1990s buyers' names. Secret names are never printed:
# only counts and file paths (names are shown as <secret>, personal patterns as <private>).
# Builds also check private addresses, tailnet hosts and unrecognized email addresses.
# Usage: npm run check:leaks -- [dist-folder] [since-rev]   (default: no build, last 300 commits)
# downloads.html lists only the public catalog (seoDownloads.ts), so the build scan covers it too.
# Exits 1 if a build holds any hit. Hits in tracked files are for a person to judge (code, tests
# and docs may name a secret game; players must not see it).
sweepdir=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
dist=${1:-}
if [ -n "$dist" ]; then
  [[ "$dist" = /* ]] || dist="$PWD/$dist"
  [[ -d "$dist" && -r "$dist" && -x "$dist" ]] || { echo "Cannot scan requested build folder" >&2; exit 2; }
fi
cd "$(git rev-parse --show-toplevel)" || exit 2
since=${2:-HEAD~300}
ids=()
words=()
for f in $(grep -l '"secret": *true' games/*/about.json); do
  d=$(basename "$(dirname "$f")")
  ids+=("$d")
  t=$(node -e 'const a=require("./'"$f"'");console.log(a.title||a.name||"")')
  [ -n "$t" ] && words+=("$t")
done
pat=$(printf '%s\n' "${ids[@]}" "${words[@]}" | paste -sd'|' -)
mask() {
  local args=(-e "s#($pat)#<secret>#Ig") p
  for p in "${extra[@]}" "$homepat" "$homeShape"; do
    [ -n "$p" ] && args+=(-e "s#${p//#/\\#}#<private>#Ig")
  done
  sed -E "${args[@]}"
}
excl=()
for i in "${ids[@]}"; do excl+=(":(exclude)games/$i"); done
tmp=$(mktemp)
trap 'rm -f "$tmp"' EXIT
# Both grep commands use 1 for no matches. A failed scan must stop before reporting a count.
scan() {
  local label=$1
  shift
  "$@" >"$tmp" 2>/dev/null
  [ $? -lt 2 ] || { echo "Cannot scan $label" >&2; exit 2; }
}
bad=0
# Personal patterns stay out of the repository: this home folder, and the local file's lines.
homepat=$(printf '%s' "$HOME" | sed 's/[][\.*^$(){}?+|/]/\\&/g')
extra=()
main=$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")
lp=${GM_LEAK_PATTERNS:-}
[ -z "$lp" ] && for c in .leak-patterns.local "$main/.for-lewis/leak-patterns.local"; do [ -f "$c" ] && lp=$c && break; done
if [ -n "$lp" ]; then
  [[ -f "$lp" && -r "$lp" ]] || { echo "Cannot read extra pattern file" >&2; exit 2; }
  while IFS= read -r l || [ -n "$l" ]; do
    l=$(printf '%s' "$l" | sed 's/^[[:space:]]*//;s/[[:space:]]*$//')
    case "$l" in ''|'#'*) continue;; esac
    grep -E -e "$l" /dev/null 2>/dev/null
    [ $? -lt 2 ] || { echo "Invalid extra pattern $((${#extra[@]} + 1))" >&2; exit 2; }
    extra+=("$l")
  done <"$lp"
fi
echo "== extra patterns: ${#extra[@]}"
# GitHub tokens (classic gh[pousr]_ and fine-grained github_pat_), npm tokens, and an npm _authToken
# line with a literal value (the ${NODE_AUTH_TOKEN} form the package READMEs show is fine).
credentials=('sk-[A-Za-z0-9]{20,}' 'gh[pousr]_[A-Za-z0-9]{20,}' 'github_pat_[A-Za-z0-9_]{20,}' 'npm_[A-Za-z0-9]{20,}'
  '_authToken="?[A-Za-z0-9_-]' 'AKIA[0-9A-Z]{16}' 'BEGIN (RSA |EC )?PRIVATE KEY')
homeShape='/(Users|home)/[[:alnum:]_.-]+/'

echo "== secret ids/titles in tracked files outside their own folders"
scan 'tracked secret ids/titles' git grep -ilE -e "\b($pat)\b" -- . "${excl[@]}" ':(exclude)cd' ':(exclude)code' ':(exclude)package-lock.json'
mask <"$tmp" | head -20
echo "   $(wc -l <"$tmp" | tr -d ' ') file(s)"

echo "== secret ids/titles in commit messages since $since (history may name them)" | mask
git log "$since"..HEAD --format=%B | grep -icE "\b($pat)\b"

echo "== other patterns in tracked files (not cd/, code/, tests, AGENTS.md, CLAUDE.md)"
pattern=0
for p in "${extra[@]}" "$homepat" "$homeShape" '\.for-lewis' "${credentials[@]}"; do
  pattern=$((pattern + 1))
  scan "tracked pattern $pattern" git grep -lIE -e "$p" -- . ':(exclude)cd' ':(exclude)code' ':(exclude)package-lock.json' ':(exclude)*.test.ts' ':(exclude)AGENTS.md' ':(exclude)CLAUDE.md' ':(exclude).gitignore' ':(exclude).prettierignore'
  echo "-- pattern $pattern: $(wc -l <"$tmp" | tr -d ' ') file(s)"
  head -6 "$tmp" | mask | sed 's/^/     /'
done

if [ -n "$dist" ]; then
  echo "== build in $dist (skipped: games/extra-N.json and videos/walk-HASH.json, which are loaded only once a secret game is listed, and the secret games' own folders)" | mask
  # assets/bonus-*.js is the egg system's own code (src/eggs/bonus.ts): it names the secret games' ids by design, is on no page and loads only once an egg is found
  skip=(--exclude='extra-*.json' --exclude='walk-*.json')
  for i in "${ids[@]}"; do skip+=("--exclude-dir=$i"); done
  pattern=0
  for p in "$pat" "$homepat" "$homeShape" '\.for-lewis' "${extra[@]}" "${credentials[@]}"; do
    pattern=$((pattern + 1))
    scan "build pattern $pattern" grep -rIlE "${skip[@]}" -e "$p" "$dist"
    # Only the secret-name pass (pattern 1) may skip the egg bundle, and only at assets/.
    if [ "$pattern" -eq 1 ]; then
      grep -v -E "^$(printf '%s' "$dist" | sed 's/[][\.*^$(){}?+|/]/\\&/g')/assets/bonus-[^/]*\.js\$" "$tmp" >"$tmp.f"
      mv "$tmp.f" "$tmp"
    fi
    c=$(wc -l <"$tmp" | tr -d ' ')
    echo "-- pattern $pattern: $c file(s)"
    head -6 "$tmp" | mask | sed 's/^/     /'
    [ "$c" -gt 0 ] && bad=1
  done
  # A NUL-delimited list keeps any whitespace in file names intact.
  scan 'build contact candidates' grep -rIlZ -E "${skip[@]}" -e '[@:.]' "$dist"
  output=$(node "$sweepdir/leakContacts.mjs" <"$tmp") || bad=1
  printf '%s\n' "$output" | mask
fi
exit $bad
