# How Adaptive Life Platform was built

This guide explains the work in the order it was done and gives you commands to repeat the checks locally.

## 1. Set up the project

The app is a React and TypeScript application bundled with Vite. Tailwind CSS supplies the styling utilities, Lucide React provides icons, React Router handles screens, Zustand holds UI/domain state, Dexie stores records in IndexedDB, and Zod validates data.

The browser prototype named `Adaptive Life Platform v0.1.html` was not in the workspace, so the v0.1 visual direction and feature requirements came from the project brief. The migration notes record this limitation rather than claiming a direct file-by-file comparison.

To install and start the project:

```bash
npm ci
npm run dev
```

Open the local address printed by Vite, usually `http://localhost:5173`.

## 2. Establish the data and application layers

Domain records are validated in `src/data/schemas/`. Repository interfaces in `src/data/repositories/types.ts` separate task, habit, focus, preference, and dashboard operations from the IndexedDB implementation in `src/data/repositories/dexie.ts`.

The database schema is versioned in `src/data/db.ts`; later schema changes add migrations instead of discarding existing user data. Pure calculations such as date progress and timer recovery live in `src/utils/` so they can be tested without rendering the interface.

## 3. Build the application shell and screens

The shared shell and routes live under `src/app/`. Reusable controls and dialogs are in `src/components/`, while dashboard, planning, focus, and module hub screens live in `src/modules/`.

The shell adapts navigation to screen width. On mobile, the fixed destinations are Today, Plan, Focus, Discover, and More. Discover opens the module hub; More contains secondary destinations and settings.

## 4. Add local productivity workflows

- **Dashboard:** reusable widgets, five experience presets, personal layouts, and controls for adding, removing, resizing, reordering, and restoring widgets.
- **Tasks:** create, edit, complete/reopen, delete/undo, prioritize, set due dates, and complete subtasks.
- **Habits:** daily completion is recorded as dated habit logs; history and weekly progress are derived from those records.
- **Focus:** running and paused state is saved as timestamps and recovered after reload. Elapsed time is not presented as proof of concentration.
- **Search and Quick Add:** keyboard-accessible global search and a validated task form.
- **Preferences and backup:** local appearance/module preferences and validated JSON export/import; no server or cloud sync is implied.

## 5. Verify behavior

Run the TypeScript check, unit tests, and production build:

```bash
npm run typecheck
npm test
npm run build
```

Run the desktop/mobile browser journeys after installing Playwright's Chromium browser once:

```bash
npx playwright install chromium
npm run test:e2e
```

The Vitest suite exercises domain and repository behavior; the Playwright suite checks real browser workflows and responsive navigation. See [testing](./testing.md) for coverage boundaries.

## 6. Keep the scope honest

This milestone is local-first. Accounts, cloud synchronization, production notifications, complete PWA/offline installation, and several module previews are not implemented. See [known limitations](./KNOWN_LIMITATIONS.md) before extending the project.

## 7. Commit and publish changes

After checks pass, review the changed files and commit only the intended source, tests, and documentation. Push to a repository you own; do not include `.env` files, dependencies, build output, or Playwright artifacts.

```bash
git status --short
git diff --check
git add <reviewed-files>
git diff --cached --check
git commit -m "Describe the change"
git push
```

The repository's `.gitignore` excludes common generated output and environment files. Review the staged diff before every commit.
