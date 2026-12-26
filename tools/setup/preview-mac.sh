#!/bin/bash
# Topdeck · Preview builds for macOS.
# Pass wallet to try card removal, preview for the artwork branch, or main to go back.
# Uses the same checkout and unpacked-extension path as the original helper.
# Uses your own account. No system installs, password prompts or Chrome edits.
set -euo pipefail

stop_setup() {
  printf '\nSetup stopped. %s\n' "$1" >&2
  exit 1
}

[ "$(uname -s)" = Darwin ] || stop_setup "Run this helper in Terminal on your Mac."
[ "$EUID" -ne 0 ] || stop_setup "Run as your usual user without sudo."
case "${1:-preview}" in
  preview|ui/card-art-checkout) branch="ui/card-art-checkout" ;;
  wallet|ui/wallet-remove-card) branch="ui/wallet-remove-card" ;;
  main) branch=main ;;
  *) stop_setup "Choose wallet, preview or main." ;;
esac
cd "$HOME"
repo="https://github.com/ericz23/dynamic-card-router.git"
project="$HOME/Developer/dynamic-card-router"
output="$project/apps/extension/.output/chrome-mv3"

printf '\n1/4  Checking Git and the project folder\n'
if ! git --version; then
  printf 'Finish installing Apple Command Line Tools, then run this same command again.\n'
  if ! xcode-select -p >/dev/null 2>&1; then
    xcode-select --install 2>/dev/null || true
  fi
  exit 1
fi

if [ -e "$project" ] || [ -L "$project" ]; then
  [ ! -L "$project" ] && [ -d "$project/.git" ] ||
    stop_setup "An existing item at $project is not the expected checkout. It was left alone."
  cd "$project"
  case "$(git config --get remote.origin.url || true)" in
    "$repo"|"${repo%.git}"|git@github.com:ericz23/dynamic-card-router.git) ;;
    *) stop_setup "The folder belongs to a different repository. It was left alone." ;;
  esac
  current=$(git symbolic-ref --quiet --short HEAD || true)
  case "$current" in
    main|ui/vault-themes|ui/save-settings|feature/m4-overture|ui/card-art-checkout|ui/wallet-remove-card) ;;
    *) stop_setup "This checkout is on another branch. It was left alone." ;;
  esac
  changes=$(git status --porcelain)
  [ -z "$changes" ] ||
    stop_setup "There are local changes in $project. Review them with git status before switching."
  git fetch --no-tags origin "refs/heads/$branch:refs/remotes/origin/$branch" ||
    stop_setup "Unable to fetch $branch. Check your GitHub connection."
  if git show-ref --verify --quiet "refs/heads/$branch"; then
    git merge-base --is-ancestor "refs/heads/$branch" "refs/remotes/origin/$branch" ||
      stop_setup "Your $branch branch has local commits. Review them before updating."
    if [ "$current" != "$branch" ]; then
      git checkout "$branch"
    fi
    git merge --ff-only "refs/remotes/origin/$branch"
  else
    git checkout -b "$branch" --track "refs/remotes/origin/$branch"
  fi
else
  mkdir -p "$HOME/Developer"
  git clone --branch "$branch" "$repo" "$project"
  cd "$project"
fi
printf 'Building %s at commit %s\n' "$branch" "$(git rev-parse --short HEAD)"

printf '\n2/4  Checking Node.js\n'
# Use an existing Node 24 if possible. Otherwise cache an isolated official build.
# Digests from https://nodejs.org/en/blog/release/v24.24.0
if ! node -e 'process.exit(process.versions.node.split(".")[0] === "24" ? 0 : 1)' 2>/dev/null ||
   ! command -v npx >/dev/null 2>&1; then
  case "$(uname -m)" in
    arm64) arch=arm64
      digest=a729e07b7a04780eaf657544ab0a6d6c25a64a06f835cbc4caf50d9fe4126e14 ;;
    x86_64) arch=x64
      digest=584e8ea7a28ae61bd74d550c23883026b6febf7c0def35588a0ff62128875272 ;;
    *) stop_setup "This helper supports Apple silicon and Intel Macs." ;;
  esac
  name="node-v24.24.0-darwin-$arch"
  cache="$HOME/Library/Caches/DynamicCardRouter"
  if [ ! -x "$cache/$name/bin/node" ]; then
    mkdir -p "$cache"
    stage=$(mktemp -d "$cache/download.XXXXXXXX")
    trap 'rm -rf -- "$stage"' EXIT
    printf 'Downloading Node.js 24 for this project from nodejs.org\n'
    curl --fail --show-error --location --proto '=https' --retry 2 \
      "https://nodejs.org/dist/v24.24.0/$name.tar.gz" -o "$stage/node.tar.gz"
    (cd "$stage" && printf '%s  node.tar.gz\n' "$digest" | shasum -a 256 -c -) ||
      stop_setup "The Node.js download failed verification. Please try again."
    tar -xzf "$stage/node.tar.gz" -C "$stage"
    [ ! -e "$cache/$name" ] || stop_setup "Check the existing Node cache at $cache/$name."
    mv "$stage/$name" "$cache/$name"
  fi
  export PATH="$cache/$name/bin:$PATH"
fi
node --version
pkg=$(node -p 'require("./package.json").packageManager')
[[ "$pkg" =~ ^pnpm@[0-9]+\.[0-9]+\.[0-9]+$ ]] ||
  stop_setup "The project package manager has changed. See the repo README."

printf '\n3/4  Installing the locked dependencies using %s\n' "$pkg"
npx --yes "$pkg" install --frozen-lockfile
printf '\n4/4  Running the checks and building the Chrome extension\n'
npx --yes "$pkg" check
[ -f "$output/manifest.json" ] || stop_setup "The extension directory could not be found."
printf '\nREADY FOR CHROME\n%s\n\n' "$output"
printf 'First time — open chrome://extensions, enable Developer mode and click Load unpacked.\n'
printf 'Press Command-Shift-G and enter the path above to select chrome-mv3.\n'
printf 'Already installed — click Reload on Topdeck, then refresh open store tabs.\n'
if [ "$branch" = ui/wallet-remove-card ]; then
  printf 'Open Wallet and select Remove beneath a card. Cancel to keep it.\n'
elif [ "$branch" = ui/card-art-checkout ]; then
  printf 'Open Wallet to check the artwork. Click a checkout suggestion for the comparison.\n'
  printf 'Press Escape to collapse the comparison or close the suggestion.\n'
fi
printf 'Use the same argument to refresh. Pass main to return to the main branch.\n'
open -R "$output" || printf 'Use the printed path to locate the folder.\n'
