# Release checklist

- [ ] Confirm scope and update `CHANGELOG.md`.
- [ ] Review schema changes and verify a migration from each supported prior Dexie version.
- [ ] Run `npm ci`, `npm run typecheck`, `npm test`, `npm run build`, and `npm run test:e2e`.
- [ ] Review responsive navigation, focus behavior, accessibility announcements, theme contrast and reduced-motion behavior.
- [ ] Verify backup export/import, including invalid data, duplicates, broken references and active focus-session conflicts.
- [ ] Inspect `git diff` and `git status`; ensure no secrets, local backups, generated output, `node_modules/` or `dist/` are included.
- [ ] Confirm repository name, owner and visibility before creating or pushing to a Git remote.
- [ ] Document known limitations and the tested Node/browser versions in the release notes.
- [ ] Create a release commit/tag only after all required checks pass.
