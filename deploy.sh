#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
DIST_DIR="${ROOT_DIR}/dist"
BRANCH="${DEPLOY_BRANCH:-gh-pages}"
REMOTE="${1:-${DEPLOY_REMOTE:-origin}}"

if [[ "${REMOTE}" =~ ^(https?://|git@|ssh://|file://) ]]; then
  REMOTE_URL="${REMOTE}"
else
  if ! REMOTE_URL="$(git -C "${ROOT_DIR}" remote get-url "${REMOTE}" 2>/dev/null)"; then
    echo "Error: git remote '${REMOTE}' is not configured." >&2
    echo "Add it with: git remote add ${REMOTE} https://github.com/<username>/<repo-name>.git" >&2
    echo "Or pass a URL directly: ./deploy.sh https://github.com/<username>/<repo-name>.git" >&2
    exit 1
  fi
fi

echo "Building site..."
(cd "${ROOT_DIR}" && npm run build)

if [[ ! -d "${DIST_DIR}" ]]; then
  echo "Error: build output directory '${DIST_DIR}' not found." >&2
  exit 1
fi

cleanup() {
  rm -rf "${DIST_DIR}/.git"
}
trap cleanup EXIT

# Prevent GitHub Pages from running Jekyll over the static output.
touch "${DIST_DIR}/.nojekyll"

GIT_AUTHOR_ARGS=()
if ! git -C "${ROOT_DIR}" config user.name >/dev/null 2>&1; then
  GIT_AUTHOR_ARGS+=(-c user.name="Deploy Script")
fi
if ! git -C "${ROOT_DIR}" config user.email >/dev/null 2>&1; then
  GIT_AUTHOR_ARGS+=(-c user.email="noreply@local")
fi

rm -rf "${DIST_DIR}/.git"
git -C "${DIST_DIR}" init -b main >/dev/null
git -C "${DIST_DIR}" add -A
git -C "${DIST_DIR}" ${GIT_AUTHOR_ARGS[@]+"${GIT_AUTHOR_ARGS[@]}"} commit -m "Deploy site ($(date -u '+%Y-%m-%d %H:%M:%S UTC'))" >/dev/null

echo "Pushing dist/ to ${REMOTE_URL} (${BRANCH})..."
git -C "${DIST_DIR}" push --force "${REMOTE_URL}" "HEAD:refs/heads/${BRANCH}"

echo "Done! Deployed dist/ to branch '${BRANCH}'."
