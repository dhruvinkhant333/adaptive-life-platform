# ALP Engineering Standards

**Product:** Adaptive Life Platform  
**Guiding priority:** Balanced engineering  
**Applies to:** All ALP development and maintenance

## 1. Engineering philosophy

ALP prioritizes a balance of delivery speed, reliability, performance,
maintainability and useful product improvements.

Engineering quality should be proportionate to the risk and importance
of the change. Avoid both rushed implementation and unnecessary
engineering complexity.

## 2. Scope and implementation

- Understand the existing implementation before proposing a new one.
- Keep changes limited to the agreed feature or bug fix.
- Prefer extending established patterns over creating parallel systems.
- Separate domain logic, persistence, application operations and UI.
- Keep pure calculations and transformations independently testable.
- Avoid duplicated sources of truth and duplicated business rules.
- Do not introduce speculative abstractions for hypothetical future needs.
- Preserve existing user workflows unless a change is explicitly agreed.
- Explain trade-offs when multiple reasonable solutions exist.

## 3. Architecture and data integrity

Follow the architecture and data-integrity rules in [AGENTS.md](../AGENTS.md)
and the current [Architecture documentation](./ARCHITECTURE.md).

In particular:

- Persisted domain records remain authoritative.
- UI views and widgets should be projections of canonical records.
- React components must not bypass application operations and repositories
  to access IndexedDB directly.
- Validate data at established schema and repository boundaries.
- Preserve existing records, references, migrations and backup compatibility.
- Treat database, domain-schema and backup-format changes as explicit
  architectural decisions requiring a migration and compatibility review.

## 4. TypeScript and maintainability

- Prefer explicit, narrow and useful types at application boundaries.
- Avoid introducing `any` or suppressing type errors to bypass a problem.
- Keep functions focused and name them according to their responsibility.
- Keep components understandable; extract logic when doing so improves
  clarity or independent testability.
- Avoid unnecessary state, effects and duplicated derived state.
- Handle loading, empty, validation, failure and success states deliberately.
- Write comments for non-obvious reasoning, constraints and trade-offs,
  not to narrate self-explanatory code.

## 5. Performance

Measure before optimizing.

Pay attention to:

- Initial JavaScript and CSS payloads.
- Expensive rendering and unnecessary component updates.
- Repeated database reads and writes.
- Large lists, derived calculations and event listeners.
- Timer and subscription cleanup.
- Interaction responsiveness on lower-powered devices.

Do not add memoization, virtualization, caching, workers or code-splitting
without a reason grounded in the actual implementation or measurements.

Treat build-size warnings as signals to investigate, not automatic
justification for architectural changes.

## 6. Dependencies and tooling

- Prefer the existing React, TypeScript, Vite, Zustand, Dexie, Zod,
  Vitest and Playwright stack.
- Do not add a production dependency without explaining its benefit,
  alternatives and maintenance cost, and obtaining product-owner approval.
- Prefer existing scripts and deterministic local checks.
- Do not add duplicate testing, formatting, styling or state-management
  systems.
- Keep development-only tools out of the production runtime bundle.

## 7. Testing and verification

Choose tests according to the changed behavior:

- Unit tests for pure logic, utilities and domain rules.
- Repository or integration tests for persistence and data boundaries.
- Playwright tests for important user workflows and browser interactions.
- Responsive browser checks for layout and navigation changes.

Use the scripts defined by the current package.json:

    npm run typecheck
    npm test
    npm run build
    npm run test:e2e

Run focused checks during development and the relevant broader checks
before declaring the work complete.

For UI work, inspect the actual rendered interface at relevant desktop
and mobile sizes. A successful build does not prove that a layout or
interaction works correctly.

Report commands that were not run and tests that failed. Never claim
unperformed verification passed.

## 8. Review and completion

Review each change for:

1. Agreed behavior and acceptance criteria.
2. Correct domain ownership and data integrity.
3. Maintainability and unnecessary complexity.
4. Accessibility and keyboard behavior.
5. Responsive layout and interaction states.
6. Performance implications proportionate to the change.
7. Focused diffs without unrelated files.

A change is complete when the behavior is verified, the relevant checks
are reported honestly, and the product owner has reviewed the result.

Do not commit, merge, push or release without explicit approval.

## 9. AI-assisted development

- Use one primary coding agent per working tree.
- Keep independent reviews read-only while implementation is in progress.
- Give agents bounded tasks, relevant file context and explicit acceptance
  criteria.
- Ask agents to inspect existing patterns before introducing new ones.
- Require exact changed-file lists and actual verification results.
- Do not treat an agent's claim as independent verification.
- Preserve the repository's Git safety and local-file rules.

## 10. Decision rule

When choosing between approaches, prefer the simplest option that
satisfies the product need, preserves data integrity, remains testable
and meets the expected quality.

Do not sacrifice reliability for speed or add complexity merely to
make an implementation appear sophisticated.
