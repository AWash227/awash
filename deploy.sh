#!/usr/bin/env bash
# Uploads dist/ to a server over SFTP. Used by .github/workflows/deploy.yml; also runs locally
# (`bun run build && bun run deploy`) with the same environment variables set.
#
#   DEPLOY_HOST         server name or IP
#   DEPLOY_PORT         SSH port (default 22)
#   DEPLOY_USER         SFTP user
#   DEPLOY_PATH         folder on the server to publish into, e.g. /var/www/awash
#   DEPLOY_PASSWORD     that user's password (needs sshpass), or instead:
#   DEPLOY_SSH_KEY      a private key (contents, not a path) authorized for that user
#   DEPLOY_KNOWN_HOSTS  the server's host key line(s), from `ssh-keyscan -p PORT HOST`
#
# Pages are uploaded last, so a visitor mid-deploy never gets a page whose assets are missing.
# A list of uploaded files is kept on the server (.deploy-manifest); on the next deploy, files
# from that list that no longer exist are removed. Nothing else in DEPLOY_PATH is ever touched.
set -euo pipefail

dist="${DIST:-dist}"
port="${DEPLOY_PORT:-22}"
for name in DEPLOY_HOST DEPLOY_USER DEPLOY_PATH DEPLOY_KNOWN_HOSTS; do
  if [[ -z "${!name:-}" ]]; then echo "deploy: $name is not set" >&2; exit 1; fi
done
if [[ -z "${DEPLOY_PASSWORD:-}" && -z "${DEPLOY_SSH_KEY:-}" ]]; then
  echo "deploy: set DEPLOY_PASSWORD or DEPLOY_SSH_KEY" >&2; exit 1
fi
if [[ -n "${DEPLOY_PASSWORD:-}" ]] && ! command -v sshpass > /dev/null; then
  echo "deploy: password login needs sshpass (e.g. apt install sshpass)" >&2; exit 1
fi
remote="${DEPLOY_PATH%/}"
if [[ -z "$remote" || "$remote" == "~" || "$remote" == *'"'* || "$remote" == *$'\n'* ]]; then
  echo "deploy: DEPLOY_PATH must be a specific folder, not the server root or home" >&2; exit 1
fi
if [[ ! -f "$dist/index.html" ]]; then echo "deploy: $dist/index.html not found; run the build first" >&2; exit 1; fi

work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
printf '%s\n' "$DEPLOY_KNOWN_HOSTS" > "$work/known_hosts"
if [[ -n "${DEPLOY_PASSWORD:-}" ]]; then
  # sshpass reads the password from $SSHPASS, so it never appears in a command line.
  export SSHPASS="$DEPLOY_PASSWORD"
  login=(sshpass -e sftp -o BatchMode=no -o PubkeyAuthentication=no
    -o PreferredAuthentications=password,keyboard-interactive -o NumberOfPasswordPrompts=1)
else
  printf '%s\n' "$DEPLOY_SSH_KEY" > "$work/key"
  chmod 600 "$work/key"
  login=(sftp -o BatchMode=yes -o IdentitiesOnly=yes -i "$work/key")
fi

sftp_batch() {
  "${login[@]}" -q -b "$1" -P "$port" \
    -o StrictHostKeyChecking=yes -o UserKnownHostsFile="$work/known_hosts" \
    "$DEPLOY_USER@$DEPLOY_HOST" \
    2> >(grep -vE '^remote (mkdir|rmdir) ' >&2)
}

# What is being published, relative to dist/.
(cd "$dist" && find . -type f ! -name '.*' | sed 's#^\./##' | LC_ALL=C sort) > "$work/new"
if grep -q '"' "$work/new"; then echo "deploy: file names with double quotes aren't supported" >&2; exit 1; fi

# What the previous deploy published (absent on the first deploy; a leading "-" ignores the error).
printf -- '-get "%s/.deploy-manifest" "%s/old"\n' "$remote" "$work" > "$work/fetch"
if ! sftp_batch "$work/fetch" > /dev/null 2> "$work/fetch.log"; then
  cat "$work/fetch.log" >&2
  echo "deploy: couldn't connect to $DEPLOY_HOST:$port as $DEPLOY_USER. Check that DEPLOY_KNOWN_HOSTS matches" \
    "\`ssh-keyscan -p $port $DEPLOY_HOST\` and that the password or key is right for that user." >&2
  exit 1
fi
touch "$work/old"

# Upload: folders, then assets, then pages, then the new manifest.
{
  printf -- '-mkdir "%s"\n' "$remote"
  (cd "$dist" && find . -mindepth 1 -type d | sed 's#^\./##' | LC_ALL=C sort) |
    while IFS= read -r dir; do printf -- '-mkdir "%s/%s"\n' "$remote" "$dir"; done
  { grep -v '\.html$' "$work/new" || true; grep '\.html$' "$work/new" || true; } |
    while IFS= read -r file; do printf 'put "%s/%s" "%s/%s"\n' "$dist" "$file" "$remote" "$file"; done
  printf 'put "%s/new" "%s/.deploy-manifest"\n' "$work" "$remote"
} > "$work/upload"
sftp_batch "$work/upload"

# Remove files the previous deploy published that this one doesn't, then any folders left empty.
LC_ALL=C comm -23 <(LC_ALL=C sort "$work/old") "$work/new" > "$work/stale"
if [[ -s "$work/stale" ]]; then
  {
    while IFS= read -r file; do printf -- '-rm "%s/%s"\n' "$remote" "$file"; done < "$work/stale"
    # Parent folders of removed files, deepest first; rmdir only succeeds on empty folders.
    while IFS= read -r file; do
      while [[ "$file" == */* ]]; do file="${file%/*}"; echo "$file"; done
    done < "$work/stale" | LC_ALL=C sort -u | awk -F/ '{ print NF "\t" $0 }' | sort -rn | cut -f2- |
      while IFS= read -r dir; do printf -- '-rmdir "%s/%s"\n' "$remote" "$dir"; done
  } > "$work/clean"
  sftp_batch "$work/clean" > /dev/null || echo "deploy: warning: couldn't remove some old files" >&2
fi

echo "deploy: published $(wc -l < "$work/new") files to $DEPLOY_HOST:$remote ($(wc -l < "$work/stale") removed)"
