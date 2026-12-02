#!/usr/bin/env bash
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
root=$PWD
[[ -f dist/index.html && -d dist/assets ]]
src=${GITHUB_SHA:-$(git rev-parse HEAD)}
staging=$(mktemp -d)
cleanup() {
  git worktree remove --force "$staging/output" 2>/dev/null || true
  rm -rf "$staging"
}
trap cleanup EXIT
if git ls-remote --exit-code --heads origin refs/heads/dist > /dev/null; then
  git fetch origin refs/heads/dist
  git worktree add --detach "$staging/output" FETCH_HEAD
else
  result=$?
  [[ "$result" == 2 ]]
  git worktree add --detach "$staging/output" "$src"
  git -C "$staging/output" switch --orphan dist-initial
fi
cd "$staging/output"
git rm -r --ignore-unmatch . >/dev/null
cp -R "$root/dist/." .
git add --all
message=$(git -C "$root" log -1 --format=%B "$src")
git -c user.name='github-actions[bot]' -c user.email='41898282+github-actions[bot]@users.noreply.github.com' commit --allow-empty -m "$message" -m "Source: $src"
git push origin HEAD:refs/heads/dist
