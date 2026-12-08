## Agent skills

### Issue tracker

Issues are tracked in GitHub Issues (`Hamza-339/invoice-to-spreadsheet`), via the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Domain docs

Single-context layout (root `GLOSSARY.md` + `docs/adr/`). See `docs/agents/domain.md`.

### Manually testing uploads in a browser

See `docs/agents/browser-testing.md` for driving this app's file input from a live browser session.

## Build setup

CI runs lint, typecheck, test, and build on every pull request via `.github/workflows/ci.yml`. Run the same checks locally with the matching npm scripts (`npm run lint`, `npm run typecheck`, `npm run test`, `npm run build`). Never merge red.

## Coding standards

Judgement calls enforced during review live in `CODING_STANDARDS.md`.
