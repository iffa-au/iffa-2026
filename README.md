# IFFA 2026

The public website for the Indian Film Festival of Australia (IFFA). It is built with Next.js 16 (App Router), React 19, TypeScript and Tailwind CSS 4, and organised by feature module. Festival content (films, submissions, nominations, winners, talent lab, podcasts, partners) comes from the **cms-hub** API.

## 1) Local Setup and Build (pnpm)

### Prerequisites

- **Node.js 24**, the version production builds use (see `amplify.yml`).
- **pnpm 11.13.0**, pinned in `package.json` (`packageManager`). Enable it through Corepack:

```bash
corepack enable
corepack prepare pnpm@11.13.0 --activate
```

Use pnpm only. Do not run `npm install` or `yarn`, and do not commit a `package-lock.json` or `yarn.lock`.

### Setup

1. Install dependencies:

```bash
pnpm install
```

2. Create `.env.local` in the project root. Ask a maintainer for the variable list (`.env.example`) and the values. The pages that read from cms-hub need at least `NEXT_PUBLIC_API_BASE_URL` and `NEXT_PUBLIC_CLOUDFRONT_URL`. `.gitignore` excludes every `.env*` file, so env files are never committed.

3. Start the dev server and open http://localhost:3000:

```bash
pnpm dev
```

### Scripts

| Command | What it does |
| --- | --- |
| `pnpm dev` | Start the dev server with hot reload. |
| `pnpm build` | Create a production build in `.next/`. |
| `pnpm start` | Serve the production build. Run `pnpm build` first. |
| `pnpm lint` | Run ESLint. |
| `pnpm exec tsc --noEmit` | Type-check the project. There is no separate script for this. |

Before opening a PR, run `pnpm lint` and `pnpm build`. The build fails on type errors as well.

### Production build (AWS Amplify)

Amplify builds the production site from the `prod-aws` branch (see [Branching Strategy](#6-branching-strategy)) and follows `amplify.yml`: Node 24, Corepack with pnpm 11.13.0, `pnpm install --frozen-lockfile`, then `pnpm run build`. Because the install is frozen, a `pnpm-lock.yaml` that is out of sync with `package.json` fails the deploy. Commit the lockfile whenever you change dependencies.

## 2) Architecture

### Folder layout

```text
src/
  app/                      Routes only (Next.js App Router)
    layout.tsx              Root HTML shell: fonts, Google Analytics, chat widget
    (root)/
      layout.tsx            Wraps every page in the shared header/footer layout
      (marketing)/          Home, film-in-{australia,malaysia,oman}, education, partner pages
      events/[year]/        Submissions, nominations, winners (ISR, refreshed by cms-hub)
      festivals/            Festivals, screenings, films, programs
      talent-lab/           Talent Lab hub, programs, events, apply/register
      podcast/, iffa-global/, latest-news/, contact/, submit-film/, ...
    api/
      chat/                 Chatbot endpoint (+ chat/feedback)
      revalidate/           On-demand revalidation, called by cms-hub

  modules/<feature>/        All feature code (see "Module shape" below)
    shared/                 Header, footer, nav, root layout, shared components
    chatbot/                Site assistant (see src/modules/chatbot/README.md)

  components/ui/            shadcn/ui primitives
  lib/                      Cross-feature helpers: cn(), EmailJS email/, image hosts,
                            media cache, Instagram and YouTube helpers
```

For a file-level dependency map, see [docs/GRAPH.md](docs/GRAPH.md). Regenerate it after structural changes with `node docs/build-graph.mjs`.

### Module shape

A feature module looks like this. Create only the folders it needs:

```text
src/modules/<feature>/
  data/        Static content and copy (TS/JSON)
  lib/         API clients for cms-hub, data mapping, pure helpers
  ui/
    views/       Page-level components rendered by src/app/**/page.tsx
    components/  Pieces used by this feature's views
    sections/    Large page sections (optional)
  server/      Server-only code, such as route handlers (optional)
```

Route files in `src/app` stay thin: they read params, load data through the module's `lib/`, and render a view from `ui/views`.

### Data flow

- **cms-hub API:** modules fetch from `NEXT_PUBLIC_API_BASE_URL` in their `lib/` files, for example `events/winners/lib/winners.ts`, `festivals/lib/festival-api.ts` and `talent-lab/lib/talent-lab-api.ts`. The film submission and enquiry forms post to cms-hub at `NEXT_PUBLIC_SUBMIT_FILM_URL`, and the talent lab forms post through `talent-lab/lib/form-submit.ts`.
- **Caching:** the event pages under `events/[year]` use ISR with `revalidate = 600` (10 minutes). When content changes, cms-hub calls `POST /api/revalidate` with the `x-revalidate-secret` header, so those pages refresh straight away.
- **Media:** images and video come from the CloudFront CDN (`NEXT_PUBLIC_CLOUDFRONT_URL`). Remote image hosts are allow-listed in `next.config.ts` and `src/lib/image-hosts.ts`.
- **Email:** confirmation and notification emails are sent from the browser through EmailJS (`src/lib/email`, see [docs/EMAILJS_SETUP.md](docs/EMAILJS_SETUP.md)).
- **Static content:** copy that is not in the CMS lives in each module's `data/` folder.

## 3) Architecture Rules (Must Follow)

These rules apply to all new code. Some older folders do not follow them yet (`modules/AboutUs`, `modules/contact`, `src/utils`, the loose files in `src/components`). Move them only in a dedicated refactor PR.

1. Keep route wiring inside `src/app/*`. Pages should do no more than load data and render a module view.
2. Keep feature code inside `src/modules/<feature>`, following the module shape above.
3. Use `src/components/ui` for shadcn primitives only. Add new ones with the shadcn CLI.
4. Keep all app-specific components inside `src/modules/<feature>/ui/*`.
5. Put components and layouts used by several features in `src/modules/shared`, and cross-feature helpers in `src/lib`.
6. Call cms-hub only from a module's `lib/`, never directly from components.
7. Keep server-only secrets (`CHATBOT_*`, `GEMINI_*`, `GROQ_*`, `REVALIDATE_SECRET`) out of `NEXT_PUBLIC_*` variables and out of client components.
8. When you add an env variable, add it to `.env.example` and tell the team. Amplify also needs it set in its environment settings.
9. Do not move files across layers without team agreement in a PR.
10. Avoid cyclic imports between modules.

## 4) Next.js Version Warning

This repository uses a newer Next.js version with breaking changes. Before using unfamiliar patterns or APIs, check docs from:

`node_modules/next/dist/docs/`

Do not assume older tutorials/snippets are valid.

## 5) Strict AI Usage Policy

AI can assist, but ownership is always human.

1. AI output must be reviewed line-by-line before commit.
2. Never paste sensitive data, secrets, private keys, or credentials into AI tools.
3. Do not generate large blind refactors with AI.
4. AI-generated code must pass `pnpm lint` and `pnpm build` before PR.
5. If AI wrote or heavily modified logic, mention it in the PR description under "AI Assistance".
6. You are accountable for correctness, security, performance, and maintainability.

## 6) Branching Strategy

Do all work in topic branches. Never commit directly to `main` or `prod-aws`.

Branches:

| Branch | Role |
| --- | --- |
| `prod-aws` | **Production.** AWS Amplify deploys the live site from this branch. |
| `main` | Stable, reviewed code that is ready to release. The default branch. |
| `dev` | Integration branch for work in progress. |
| `prod`, `prod-1` | Legacy. Not used; do not merge into them. |

Workflow:

1. Create a topic branch from `dev`.
2. Open a PR to merge it into `dev`.
3. When `dev` is stable, open a PR to merge `dev` into `main`.
4. To release, open a PR to merge `main` into `prod-aws`. Merging that PR deploys to production.

### Stable Branch Rule

Should you push day-to-day changes to `main` or `prod-aws`? No.

1. Keep current work in `dev` and in topic branches created from `dev`.
2. Move code to `main` only after review and stability checks.
3. Merge only `main` into `prod-aws`. Never merge a topic branch or `dev` into it directly.
4. If a hotfix lands on `prod-aws`, merge `prod-aws` back into `main` (and `main` into `dev`) so the branches don't drift.
5. Stable branches (`main`, `prod-aws`) are not scratch branches.

Branch naming rules:

1. New page work: `page/<route-or-page-name>`
2. Feature work (non-page): `feat/<short-description>`
3. Bug fixes: `fix/<short-description>`
4. Refactors/chore: `chore/<short-description>`

Examples:

1. `page/events-listing`
2. `page/home-hero-update`
3. `feat/home-testimonial-section`
4. `fix/layout-recursion-crash`

## 7) Commit Message Standard (No Generic Messages)

Every commit follows [Conventional Commits](https://www.conventionalcommits.org/). One commit is one logical change. Messages like "update", "changes", "fix stuff", "wip", or a list of unrelated changes joined with `;`, are not accepted.

### Format

```text
<type>(<scope>): <summary>

<optional body: what changed and why, wrapped at ~72 characters>

<optional footer: Closes #123, BREAKING CHANGE: ...>
```

- **type:** one of the types in the table below, in lowercase.
- **scope:** the module or area you changed, matching a folder name where possible: `home`, `festivals`, `talent-lab`, `events`, `chatbot`, `header`, `email`, `amplify`, `deps`, `readme`.
- **summary:** imperative mood ("add", not "added" or "adds"), lowercase first letter, no full stop, 72 characters or fewer.
- **body:** optional. Use it to explain *why* when the summary can't.

### Types

| Type | Use for | Optional emoji |
| --- | --- | --- |
| `feat` | A new feature or page | ✨ `:sparkles:` |
| `fix` | A bug fix | 🐛 `:bug:` |
| `perf` | A performance improvement | ⚡ `:zap:` |
| `refactor` | A code change that neither fixes a bug nor adds a feature | ♻️ `:recycle:` |
| `style` | Formatting or visual/CSS-only tweaks with no logic change | 💄 `:lipstick:` |
| `docs` | Documentation only | 📝 `:memo:` |
| `test` | Adding or fixing tests and test data | ✅ `:white_check_mark:` |
| `chore` | Tooling, dependencies, config, build or deploy | 🔧 `:wrench:` |

### Emoji (optional)

You may put one emoji before the type, either as the Unicode character or as the `:shortcode:`. Never use it in place of the type.

```text
✨ feat(home): add IFFA Awards 2026 hero banner
```

### Good examples

```text
feat(talent-lab): honour the CMS "Applications" open/closed override
fix(talent-lab): close applications automatically after the close date
perf(home): reduce bandwidth from inactive homepage trailers
chore(deps): sync pnpm-lock.yaml with package.json
docs(readme): document pnpm build and module architecture
🐛 fix(email): send IFFA notifications to a domain that exists
```

### Bad examples

| Bad | Why | Better |
| --- | --- | --- |
| `Update alignment and styling` | No type or scope, too vague | `style(festivals): align screening cards on the grid` |
| `(feat): Added open graph image metadata` | Type in brackets, past tense | `feat(seo): add Open Graph image metadata` |
| `✨(home) - featured selection expanded` | Emoji replaces the type | `✨ feat(home): expand featured selection to six films` |
| `Add security headers; update festival page; modify header` | Three changes in one commit | Split into three commits |
| `inputs validation done` | No type or scope, not imperative | `feat(submit-film): validate required inputs` |

## 8) Pull Request Rules (Required)

Every change must come through a PR.

PR checklist:

1. Branch is up to date with target branch.
2. Commits are clean and meaningful.
3. PR title is specific and scoped.
4. PR description includes:
	 - What changed
	 - Why it changed
	 - How it was tested
	 - AI Assistance (if used)
5. Screenshots/videos for UI changes.
6. No unrelated file changes.
7. At least one reviewer approval before merge.

## 9) Coordination to Avoid Merge Conflicts

1. Announce ownership of a page/feature before starting (team chat or issue).
2. Create small PRs and merge frequently.
3. Rebase or merge latest target branch daily for long-running branches.
4. If two people touch the same area, align on file boundaries before coding.
5. Resolve conflicts locally, rerun checks, then request re-review.
6. Do not force-push over someone else work.

## 10) SWE Best Practices for This Repo

1. Keep components small and focused.
2. Prefer composition over copy-paste.
3. Keep server concerns in `server/` and UI concerns in `ui/`.
4. Name things by intent, not implementation detail.
5. Write code for readability first.
6. Run `pnpm lint` and `pnpm build` before pushing.
7. Update docs when project conventions change.

## 11) Quick Working Agreement

If you are contributing to this repository, you agree to:

1. Follow this structure and workflow.
2. Use strict branch + commit + PR hygiene.
3. Use AI responsibly and transparently.
4. Coordinate early to prevent avoidable conflicts.

## 12) Code of Conduct

This project follows the [Contributor Covenant Code of Conduct](CODE_OF_CONDUCT.md). By participating, you agree to uphold it.

## 13) License

Licensed under the [Apache License 2.0](LICENSE). Copyright 2026 IFFA.
