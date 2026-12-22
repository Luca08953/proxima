#!/bin/bash
# Builds, tests and publishes the app/ folder to GitHub Pages. Commit your changes first.
set -e
cd "$(dirname "$0")"
npm run -s build && npm test -s > /dev/null
[ -z "$(git status --porcelain)" ] || { echo "Commit your changes first."; exit 1; }
git push -q origin main
git push -q origin "$(git subtree split -q --prefix app)":refs/heads/gh-pages
echo "Published. The phone picks it up the second time you open the app."
