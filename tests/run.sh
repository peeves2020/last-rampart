#!/bin/bash
# Quick checks of the game rules (well under a minute). Stops with an error at the first failure.
# tests/page.py checks the finished page in a browser; game/release.py runs both.
cd "$(dirname "$0")" || exit 1
for t in rules seam straight levels; do
  echo "--- $t"
  timeout 120 node "$t.js" || { echo "FAILED: $t"; exit 1; }
done
echo "All rule checks passed."
