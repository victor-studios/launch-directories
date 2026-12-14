# Changelog

All notable changes to this project are written here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the package follows [Semantic Versioning](https://semver.org/). Monthly link-check updates change the data, not the version; a release is cut when fields, values or the package API change.

## [0.1.0] - 2026-12-15

First version.

### Added

- `data/directories.csv`: 2,236 places to submit a startup, app or AI tool, with how to submit, cost, CAPTCHA, link status and the date of the last link check.
- `data/dead.csv`: 91 places found dead, parked or repurposed, with the reason.
- `data/sources.json` and `SOURCES.md`: where every row came from and under which licence.
- `lists/`: the same data as readable tables, one per category, plus a list of free open forms.
- `scripts/check-links.ts` (link check), `scripts/render.ts` (lists and README tables), `scripts/validate.ts` (data rules), `scripts/build.ts` (JSON and package data). No dependencies.
- A monthly GitHub Action that re-checks every link and opens a pull request.
- The npm package `@victor-studios/launch-directories` (not yet published): typed rows, `filterDirectories`, and plain JSON files.
