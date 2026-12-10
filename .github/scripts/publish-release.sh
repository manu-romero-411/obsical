#!/usr/bin/env bash
# Publishes the files of a build as a GitHub Release (the gh CLI).
#
#   publish-release.sh continuous DIR VERSION   the continuous pre-release
#   publish-release.sh tag TAG DIR              the release of a tag
#
# GH_TOKEN (contents: write), GITHUB_REPOSITORY and GITHUB_SHA come from the
# workflow. The continuous release is always the tag "continuous": it is deleted
# and made again on the new commit, so there is a single one.
set -euo pipefail

die() {
    printf 'publish-release: %s\n' "$*" >&2
    exit 1
}

usage="usage: publish-release.sh continuous DIR VERSION | tag TAG DIR"
case "${1:-}" in
    continuous)
        dir="${2:?${usage}}"
        version="${3:?${usage}}"
        tag=continuous
        ;;
    tag)
        tag="${2:?${usage}}"
        dir="${3:?${usage}}"
        ;;
    *) die "${usage}" ;;
esac
repo="${GITHUB_REPOSITORY:?GITHUB_REPOSITORY is not set}"
sha="${GITHUB_SHA:?GITHUB_SHA is not set}"

shopt -s nullglob
files=("${dir}"/*)
((${#files[@]} > 0)) || die "${dir} has no files"

if [[ "${tag}" == continuous ]]; then
    gh release delete continuous --repo "${repo}" --cleanup-tag --yes 2> /dev/null || true
    notes="Continuous build of ${sha::7} (version ${version}), made by every push to main."
    notes+=$'\n\n'"Not a release: the next push replaces it."
    gh release create continuous --repo "${repo}" --target "${sha}" --prerelease \
        --title "Continuous build (${version})" --notes "${notes}" "${files[@]}"
elif gh release view "${tag}" --repo "${repo}" > /dev/null 2>&1; then
    gh release upload "${tag}" "${files[@]}" --repo "${repo}" --clobber
    gh release edit "${tag}" --repo "${repo}" --draft=false
else
    gh release create "${tag}" --repo "${repo}" --verify-tag --title "${tag}" \
        --generate-notes "${files[@]}"
fi
