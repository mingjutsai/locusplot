# Releasing

1. On a branch: set `version` in `package.json`, give the CHANGELOG entry its date, run `npm test`, the browser tests
   (`BROWSER=chromium` and `BROWSER=firefox`) and `npm run build`.
2. Open a pull request and merge it into `main`.
3. Tag the merge commit on `main`: `git tag -a vX.Y.Z -m "locusplot X.Y.Z"` and push the tag. A tag is never moved or
   reused; a fix gets a new patch version.
4. `npm pack` on the tagged commit and create the GitHub release `vX.Y.Z` with the CHANGELOG entry as notes and the
   tarball (`locusplot-X.Y.Z.tgz`) attached, with its SHA-256 in the notes.
5. Applications pin an exact version (for example `"locusplot": "0.3.0"` once published to npm, or the release
   tarball until then), never a branch or an untagged commit.
