# Changelog

## Unreleased

- **Node.js runtime check**: flags a pinned Node.js version with a known
  runtime vulnerability, which no lockfile bump can fix. Reads `.nvmrc`,
  `.node-version`, `.tool-versions`, `package.json` (`engines.node` and
  `volta.node`, exact versions only) and the root `Dockerfile`. First
  advisory covered: CVE-2026-143945 (Node.js 26 `JSON.parse`, fixed in
  26.15.1). Bare majors such as `26` and ranges are not flagged.

## v1.3.0

- **pnpm lockfiles**: reads `pnpm-lock.yaml` (lockfile v5.x, v6 and v9,
  including workspaces), so pnpm projects get the same coverage as npm ones,
  including lockfile-only bumps of indirect dependencies. Peer-dependency
  suffixes are ignored, and git, tarball and local entries are skipped.

## v1.2.1

- Marketplace listing renamed to "Bivouac Dependency Bump Advisor". No code changes; `uses: Bivouac-VE/bivouac-action@v1` keeps working.

## v1.2.0

- **npm lockfiles**: reads `package-lock.json` and `npm-shrinkwrap.json`
  (v1 to v3), so Dependabot security PRs that only bump an indirect dependency
  are covered. Indirect dependencies are labelled as such.
- **Python**: `requirements*.txt` (pinned `==`), `poetry.lock` and `uv.lock`.
- **Go**: `go.mod`, including `// indirect` modules.
- Each bump in the comment now shows its ecosystem and file.
- Breaking-change detection ignores negated or lower-case mentions such as
  "no breaking changes" or "fixed a bug breaking X".
- Large lockfiles (over 1 MB) are read in full; at most 40 bumps are analysed
  per PR, direct dependencies first.
- `actions/checkout` is no longer needed in the workflow.

## v1.1.1

- Each breaking-change finding is its own quote block in the comment.
- README shows an example comment.

## v1.1.0

- Every npm bump is checked against the GitHub Advisory Database, replacing a
  built-in list of five packages.
- New "Fixed by this bump" and "Still vulnerable after this bump" sections, with
  the lowest version that clears all remaining advisories.
- Fixed a v1.0.0 bug that stopped the Action from loading.
- `github-token` is optional.

## v1.0.0

- First Marketplace release.
