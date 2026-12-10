#!/usr/bin/env bash
# Packages a built plugin. Run from the root of the repository.
#
#   package.sh VERSION DIR
#
# DIR gets obsical-VERSION.zip (a folder to unzip in .obsidian/plugins), the
# loose files that Obsidian and BRAT download, and SHA256SUMS.
set -euo pipefail

version="${1:?usage: package.sh VERSION DIR}"
dir="${2:?usage: package.sh VERSION DIR}"
files=(main.js manifest.json styles.css)

rm -rf "${dir}"
mkdir -p "${dir}"
dir="$(cd "${dir}" && pwd)"
stage="$(mktemp -d)"
trap 'rm -rf "${stage}"' EXIT

plugin="$(node -p "JSON.parse(require('fs').readFileSync('manifest.json')).id")"
mkdir "${stage}/${plugin}"
cp "${files[@]}" "${stage}/${plugin}/"

# The packaged manifest carries the version of this build.
node -e '
const fs = require("fs");
const [path, version] = process.argv.slice(1);
const manifest = { ...JSON.parse(fs.readFileSync(path)), version };
fs.writeFileSync(path, JSON.stringify(manifest, null, "\t") + "\n");
' "${stage}/${plugin}/manifest.json" "${version}"

(cd "${stage}" && zip -q -r "${dir}/${plugin}-${version}.zip" "${plugin}")
cp "${stage}/${plugin}"/* "${dir}/"
(cd "${dir}" && sha256sum -- "${plugin}-${version}.zip" "${files[@]}" > SHA256SUMS)
