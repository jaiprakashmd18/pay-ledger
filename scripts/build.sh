#!/usr/bin/env bash
set -euo pipefail

project_root=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
dist_root="$project_root/dist"

rm -rf "$dist_root"
mkdir -p "$dist_root/server" "$dist_root/.openai"
cat worker/app.mjs > dist/server/index.js
node -e 'console.log("const page="+JSON.stringify(require("fs").readFileSync("index.html","utf8"))+";")' >> dist/server/index.js
cp "$project_root/.openai/hosting.json" "$dist_root/.openai/hosting.json"

echo "Built $dist_root"
