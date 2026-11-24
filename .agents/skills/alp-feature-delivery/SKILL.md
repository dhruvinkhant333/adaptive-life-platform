---
name: alp-feature-delivery
description: Implements bounded ALP product features and bug fixes using the existing architecture, fast Git workflow, focused tests and reliable desktop/mobile verification.
---

# ALP Feature Delivery

Use this skill for ALP feature implementation, bug fixes, refactors and browser regressions.

## 1. Load context

- Read root AGENTS.md and docs/ai/ALP_AI_CONTEXT.md.
- Read relevant architecture, engineering and design documents.
- For product/UX work, read docs/product/DAILY_PRODUCTIVITY_EXPERIENCE.md.
- Verify current branch and live PR state. Do not assume work from an open PR is already on main.

## 2. Fast preflight (one pass)

Run one compact snapshot from the repository root:

    printf '\\n== location ==\\n'; pwd
    printf '\\n== git ==\\n'; git status --short --branch
    printf 'branch: '; git branch --show-current
    printf 'head: '; git rev-parse --short HEAD
    printf '\\n== worktrees ==\\n'; git worktree list

Do not repeat the same checks unless a branch/worktree or working-tree state changed. Do not run a broad history audit unless a concrete risk requires it.

## 3. Scope before code

Write down:
- User-visible outcome and acceptance criteria.
- Smallest relevant file set.
- Existing domain records, AppData/store/repository APIs and projections involved.
- Data, migration, backup, performance, accessibility and responsive risks.
- Focused unit/repository/browser tests.

One primary agent writes in a worktree. Other agents review read-only. Do not let agents edit the same files concurrently.

## 4. Implement

- Extend current patterns rather than adding a parallel architecture.
- Keep React components away from direct Dexie access.
- Validate at Zod/application boundaries and preserve canonical records.
- Reuse tokens and components; do not create visual duplication.
- Keep mobile intentional, not compressed desktop.
- No new production dependencies or schema versions without explanation and owner approval.
- Do not silently change task completion, scheduling, habit history, Focus truth semantics or user preferences.

## 5. Verify efficiently

Inspect scripts in the current branch's package.json.

If check:fast exists, use:

    npm run check:fast

Otherwise use available scripts (commonly npm run lint, npm run typecheck and npm test). Run focused Vitest tests first.

For UI changes, run focused Playwright tests in relevant desktop and mobile projects. If split scripts exist, use npm run test:e2e:desktop and npm run test:e2e:mobile; otherwise use documented Playwright project flags. Avoid repeating the entire browser suite after every small edit; run the full relevant gate before proposing completion.

Always run git diff --check and inspect the final diff. If visual testing is unavailable, say so.

## 6. Finish

Report:
- What changed and why.
- Exact changed files.
- Commands run and exact pass/fail counts.
- Browser viewports/projects actually checked.
- Known failures, risks and follow-up.
- Branch/PR status and whether the change is merged (never imply it is merged when it is not).

Never reset/clean/stash/overwrite user work. Never merge or release without explicit product-owner approval.
