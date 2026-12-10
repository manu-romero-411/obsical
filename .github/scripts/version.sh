#!/usr/bin/env bash
# Prints the version of a build. Run from the root of the repository, with the
# tags fetched.
#
#   version.sh tag TAG    the version of the tag, which manifest.json must have
#   version.sh continuous the next version, as a pre-release with the build time
#
# A continuous version (1.0.1-dev.20261210120000) is above the last release and
# below the next one, so each build updates the previous one.
# CONTINUOUS_STAMP sets the time (tests).
set -euo pipefail

die() {
    printf 'version: %s\n' "$*" >&2
    exit 1
}

# X.Y or X.Y.Z, with or without "v", as X.Y.Z; fails for anything else.
normalize() {
    local version="${1#v}"
    [[ "${version}" =~ ^[0-9]+\.[0-9]+(\.[0-9]+)?$ ]] || return 1
    [[ "${version}" == *.*.* ]] || version="${version}.0"
    printf '%s\n' "${version}"
}

manifest="$(node -p "JSON.parse(require('fs').readFileSync('manifest.json')).version")"

case "${1:-}" in
    tag)
        tag="${2:?usage: version.sh tag TAG}"
        version="$(normalize "${tag}")" || die "not a version tag: ${tag}"
        [[ "${version}" == "${manifest}" ]] ||
            die "tag ${tag} does not match manifest.json (${manifest}); use npm version"
        printf '%s\n' "${version}"
        ;;
    continuous)
        last="$(git tag --list | while read -r tag; do normalize "${tag}" || true; done |
            sort -V | tail -n 1)"
        next="${manifest}"
        # manifest.json is already released: aim at the following patch.
        if [[ -n "${last}" && "$(printf '%s\n' "${manifest}" "${last}" | sort -V | tail -n 1)" == "${last}" ]]; then
            next="${last%.*}.$((${last##*.} + 1))"
        fi
        printf '%s-dev.%s\n' "${next}" "${CONTINUOUS_STAMP:-$(date -u +%Y%m%d%H%M%S)}"
        ;;
    *) die "usage: version.sh tag TAG | continuous" ;;
esac
