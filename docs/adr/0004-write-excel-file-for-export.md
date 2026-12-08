# write-excel-file for XLSX export, with a minimatch override

For Export (#10) we considered `xlsx` (SheetJS, Apache-2.0) and `exceljs` (MIT) before settling on `write-excel-file` (MIT). Both alternatives were rejected on security grounds, not functionality: `xlsx`'s npm-published version is stuck at 0.18.5 with open advisories, and `exceljs` pulls in zip-handling dependencies (`archiver`, `unzipper`, `uuid`) carrying 8 known vulnerabilities — 2 high — in code paths we'd never exercise (we only ever write a new workbook, never parse an uploaded one), but `npm audit` and GitHub's Dependabot flag them regardless of reachability, which matters on a public portfolio repo.

`write-excel-file` has separate `/node` and `/browser` entry points; the browser export path in `ExportButtons.tsx` dynamically imports `/browser` only when the user clicks Export, so the writer never ships in the main bundle, and `/node` is used only in tests (to confirm the real library accepts our data shape and produces a valid archive).

Its own dependency tree still carried one moderate advisory — a ReDoS-shaped issue in a transitive `minimatch` (via `archiver-node`/`readdir-glob`, used only for internal file-globbing we never exercise). Rather than wait on upstream, `package.json` pins it directly via `overrides: { "minimatch": "^11.0.12" }`, which clears `npm audit` to zero vulnerabilities. If `write-excel-file` is ever removed, check whether this override is still needed by anything else before removing it too.

All exported money is written as text (`type: String`), never a numeric cell, so no spreadsheet application can re-round an exported value as a float - see ADR 0003 for the money-math rule this exists to protect.
