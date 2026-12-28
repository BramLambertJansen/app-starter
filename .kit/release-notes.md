# Release notes of the kit

## [0.9.0] - 2026-12-28

### Added

- An app installs itself in a cloud session of Claude Code: the new `scripts/cloud-setup.sh` fetches mise, the tools,
  the packages and the git hooks. The README of a new app says how to set up the environment (network access Trusted,
  `scripts/cloud-omgeving.sh` of the template in the field "Setup script"). An existing app gets the script with
  `pnpm kit:update`.
- The lint rule `rails/file-system-race` (`rails/eslint/file-system-race.mjs`, spec `file-system-race`) reports a check of
  a path followed by a read or write of it in the same function, what CodeQL calls "Potential file system race
  condition", before the first CI run. The guard of an app asks before a commit or push when the module differs.
- UI language sets, part A (spec `ui-language`): core ships an English and a Dutch set of its screen texts
  (`src/core/web/copy/{ui,errors,account}.{en,nl}.ts`), `UiLanguageProvider` with `useUiTexts`, `useFormat` and
  `useUiLocale` (`src/core/web/ui/ui-language.tsx`), `createFormat(locale)` (`src/core/web/lib/format.ts`) and
  `APP_LANGUAGE` (`src/shared/app.ts`). Core's default and the template stay Dutch.
- `WizardStepControls` has `previousLabel`, and `themeOptions` takes the texts as a second argument.

### Changed

- The skill `spec`, in the template and the starter, asks that a criterion which refuses something names the whole class or what alone is allowed, and takes the examples of the request as examples. A class that also stops harmless input goes to the owner as a question. When another program reads the same input, a test compares both (lesson #1890).
- A change on the route ultra that only touches words nobody reads by script, or one number that loosens nothing, no longer needs a separate tester (`words only`, `.claude/review/README.md`, ADR 0126, lesson #1888). The spec, the two extra readers, the reviews and the landing by the owner stay.

### Fixed

- `scripts/kit/touched-tests.mjs` now selects tests that list a folder when files inside it change, appear or disappear.

### Removed

- The old way to make an app, from a clone of the template, is removed step by step (spec `old-app-route-removed`, ADR 0133): the subcommands
  `koppel` and `repo-instellingen` of `scripts/kit/nieuwe-app.mjs` and `docs/operations/template-app.md` are gone. What a red check on a
  migration means is in `docs/operations/testuitvoering.md`. An app from the starter has nothing to do.
- The last tools of the old way to make an app are removed (spec `old-app-route-removed`, ADR 0133): `pnpm app:init` and
  `pnpm template:status` with `scripts/kit/app-init.mjs` and `scripts/kit/template-status.mjs`. The fixed
  text of `docs/app.md` in the template now stands in `check-docs`; where `CLAUDE.md` imports the file, it still has to
  exist. An app from the starter has nothing to do.
- The template plans its open work in GitHub issues: `docs/roadmap.md`, `docs/roadmap-archief.md` and `pnpm check:roadmap` are gone (ADR 0134).
  An app from the starter never had them and has nothing to do.

### When updating

- The update brings a lint rule that can report the app's own code: run `pnpm lint` and repair each report as the message
  says, in the update PR. Keep what the check protected: `wx` instead of the check where an existing file must stay, `O_NOFOLLOW` where a
  symlink was refused. Recording a report is no way out: `eslint-suppressions.json` is a kit file, `check:kit` is red
  when an app changes it, and the next update replaces it.
- Name the language of the app in the update PR, also when it stays Dutch: the update adds `src/shared/app.test.ts` and
  `src/web/copy/app-language.test.ts`, which are red until this is done. Add `export const APP_LANGUAGE: UiLanguage = 'nl'` to `src/shared/app.ts` (type from
  `src/core/shared/language.ts`); in `src/web/copy/ui.ts` lay your words over `accountTextSets[APP_LANGUAGE]` instead
  of the imported `accountTexts`, and in `src/web/copy/errors.ts` over `coreErrorTextSets[APP_LANGUAGE]` instead of the
  imported `coreErrorTexts`; in `src/web/main.tsx` wrap the tree in
  `<UiLanguageProvider locale={UI_LOCALES[APP_LANGUAGE]} texts={uiTextSets[APP_LANGUAGE]}>` (from
  `src/core/web/ui/ui-language.tsx`, `src/core/shared/language.ts` and `src/core/web/copy/ui.ts`). With `'nl'` nothing changes on the screen.
- Do not pick `'en'` for a finished app yet: the kit texts turn English, but validation messages, mails and the screens
  of the app stay Dutch until parts B and C, and browser tests of the kit look for Dutch words.
- The entry bundle grows by about 3 kB, because both sets ship. `src/web/bundle-budget.ts` belongs to the app: if
  `test/ui/bundle-budget.test.ts` turns red on `entry`, raise the number there (the template: 175 to 178).

## [0.8.0] - 2026-12-28

### Added

- In the template, not in an app: `node scripts/kit/ruleset-controle.mjs` compares the live ruleset `main` and the repo settings of `origin` with what the
  template wants, read-only; the list is in `docs/app-naslag.md`, "Ruleset and repo settings" (spec
  `old-app-route-removed`).

### Changed

- The role gate of the kit judges a command that a shell gets as text (`eval`, `bash -c`, a here-string or here-document into a shell, `trap`, `alias`, `-c` of `npx`, `npm exec`, `pnpm` and `mise exec`) as it judges that command itself, also when such texts are nested (spec `docs/template/specs/guard-text-commands.md`). It refuses a text that the shell around it still fills in (`bash <<<"$X"`, `trap "rm $X" EXIT`), a text behind `xargs` or `find -exec`, and more than 32 texts in one command.
- The guard of an app finds the words, redirects and here-documents of a command with the reader of the kit, in a new file `lib/shell-exact.mjs` next to the guard (spec `docs/template/specs/guard-one-reader.md`). No command gets a looser verdict. A few rare forms are refused from now on, such as a default with quotes in a here-document without quotes around its delimiter (`${X:-"a"}`; write `${X:-a}`). The role gate of the template and the guard of an app now refuse a target of `>&` with quotes that holds more than plain characters, such as `make >&"$LOG"`; write `make >out.txt 2>&1`. When the file is missing or broken, the guard refuses every command and says how to restore it.
- The Bash sandbox refuses to read `.env` and `.env.<x>` in the folder where the session starts and in every folder below it, not only in that folder itself. `.env.example` is readable in every folder, in an app now also in a folder with `secret` in its name (spec `docs/template/specs/claude-sandbox-werkstraat.md`, AC-15 and AC-16; `.claude/settings.json`).
- `pnpm new:resource` writes a comment in the migration that points at the migration step in `docs/gouden-pad.md`, not at a removed file. A migration
  that exists already stays as it is (ticket 25).
- `pnpm check:language` is a fast gate of the template: it names each changed file that gained Dutch texts against the merge-base and fails a pull request without a `Dutch-kept:` line in the body; the count per directory is now `pnpm check:language --count`. The tests that compared translated files with frozen lists are removed (spec `docs/template/specs/english-part-tests-retired.md`, ADR 0132).
- `docs/nieuwe-app.md` and `docs/landing-boundary.md` of the starter no longer call the reason why `check:kit` does not start in a public repository a guess: the Actions policy of step 1 worked in a public app (ticket 62).

### When updating

- When the switch to the update branch stops halfway and the guard refuses every command, the owner runs `git restore --staged --worktree .claude/hooks` in a terminal of their own.
- Start a new session after the update: a session reads its settings at the start.
- A tracked `.env.<x>` in a subfolder, other than `.env.example`, is hidden in the sandbox, so git shows it as changed there. Give such a file another name.

## [0.7.0] - 2026-12-27

### Added

- `pnpm kit:update template-v<x.y.z> --apply` now stores the text for the PR of the update beside the branch, as `refs/kit-update-text/<tag>`: `pr.md` (the part "When updating" of each newer release, what was chosen, and the files of the app that the kit changed) and `seed-files.diff`. The last lines of its output name `pr.md`, and also `seed-files.diff` when the kit changed a file of the app. Text from a release or from the app stands in a block and loses its meaning for GitHub. In an app, "Updating the kit" in `docs/landing-boundary.md` says to open the PR with that text (spec `kit-update-text`).
- When a kit release changes `.github/ruleset.json`, the PR text of `pnpm kit:update` says what the owner does before and after landing, with the command. `node scripts/github-ruleset.mjs <owner>/<repo> --without <check> …` takes checks that the update drops out of the live ruleset and leaves the rest. In an app the guard hook now refuses to start that script, for every role: the owner runs it in a terminal of their own (spec `kit-update-text`).

### Changed

- The role gate of the kit refuses the list of forbidden commands of spec `guard-hard-core` (`docs/template/specs/guard-hard-core.md`): push to `main`, changes to `main` and `origin/main`, skipping hooks, writes into `.git/`, another repository or worktree, and `git -c push.…`.
- The guard of an app (`starter/hooks/guard.mjs`) refuses the same list. That includes a push of the current branch from a detached `HEAD`, because that can be `main`; and the output file of `git archive`, `git bundle create` and `git format-patch` is judged as a file that is written.
- The role gate of the kit judges the command that a package launcher starts (`pnpm`, `npx`, `npm exec`, `yarn`, `bunx`, `mise exec`, `coproc`) as it judges that command itself, also when `xargs` or `find -exec` starts the launcher (spec `docs/template/specs/guard-package-launchers.md`). It refuses a segment that launches more than 32 commands.
- The role gate accepts `git commit` with `--verbose`, `--no-verbose`, `--no-gpg-sign`, `--allow-empty-message`, `--reset-author` or `--no-status` before a message that starts with a dash.
- In an app the production build is its own required check `build`. It was a step inside `typecheck`, so a failed build had the wrong name (spec `starter-build-check`, `starter/github/workflows/ci.yml`, `starter/github/ruleset.json`).

### When updating

- Has an own workflow a job named `build`? Give that job another name first: two checks with one name cannot be told apart. Is that job a required check already? Then rename it in the PR of the update itself, and put its new name in `.github/ruleset.json` there too.
- The update adds the required check `build`. When and how the owner makes it required on GitHub stands in the text of the update PR. The command for it, `node scripts/github-ruleset.mjs <owner>/<repo>`, writes the whole `.github/ruleset.json`: when `check:kit` was taken out of the required checks because it does not start, add only `build` by hand (Settings, Rules, Rulesets, `main`, source GitHub Actions).
- Once `build` is required on GitHub, a PR from before the update waits for `build` until `main` is merged into it.

## [0.6.0] - 2026-12-27

### Added

- App code that works around a problem of the kit carries `kit-lesson: #<nr>`, or `kit-lesson: to-file` while the kit has no lesson for it (spec `kit-lesson-marker`). `pnpm lint` of the app refuses any other form and names the file and the line, so that a later update can list the workarounds that may go. A workaround without a marker is not seen.
- An agent in an app made from the starter files a problem of the kit itself with `pnpm issue:leerpunt`, or adds to an open lesson (spec `app-lessons`). The kit is public, so a check first refuses the name of the app, foreign links, email addresses, secrets, paths of the app and stack traces. When GitHub refuses, the lesson stays in the PR of the app. The guard lets only the exact forms through, and refuses every other way to write an issue or comment in the kit. Never sent from a real app yet.
- `scripts/bootstrap.sh` of an app from the starter checks the minimum Claude Code version: with an older or unreadable version it prints a ✗ line with the minimum and stops with exit 1, before it trusts or installs anything. Without `claude` on the path it goes on.
- An app gets a PR from Renovate when a newer kit release is out, and no more PRs on versions that only the kit may change (`renovate.json` of the starter, spec check-kit-shared, "Renovate in the app"). The PR is a notice and is not landed.
- `pnpm ratchet` refuses a tracked file or directory name that the sandbox hides: `secret` anywhere in it, or `.env` and `.env.<x>`, in any case and at any depth; only `.env.example` in the root passes (channel `hidden-names`, `scripts/kit/hidden-names.mjs`, lesson #1786). Such a name made bringing in main and pushing fail.
- Stay signed in on this device: a box on the sign-in screen gives a session without an idle time, up to the 7 days. Never for an admin role, and an app can switch it off (spec `stay-signed-in`, `src/core/api/auth/stay-signed-in.ts`). `GET /api/me` also gives `staySignedIn`; new migration `kit_stay_signed_in`.
- `pnpm kit:update template-v<x.y.z>` in an app made from the starter shows what an update to a newer kit release would do to each file, the merge of the four shared files included, and every reason why it cannot, all at once, judged with the rules of `check:kit`. It fetches both releases from the starter repository, runs no code of a release before it has judged it, and writes nothing in the app (spec `kit-update`, `scripts/kit/kit-update.mjs`). This is the first release that holds the command, so an app that starts from it can take the next one.
- `pnpm kit:update template-v<x.y.z> --apply` puts the update on the new branch `kit-update/<tag>`: one commit that is exactly the plan and that `check:kit` of the new release accepts, or nothing changes. The own branch, worktree and index stay as they are. The files that have to be made again are named with their commands. In an app the guard lets the plan be shown and asks before every other form of the command (spec `kit-update-apply`). Every git call that reads or writes objects allows no protocol, so a partial clone does not fetch a missing object with the settings of the repository.
- An app and a kit release can no longer pick the same database name or migration version by accident: `check:migrations` refuses, in an added migration of an app, a name that starts with `kit_`, a name the kit already has (`scripts/kit/kit-names.json`) and a version that ends in 60 to 99; an added migration of the kit needs `kit_` names (or listed ones) and such a version. A migration that is already on `main` is not judged, and one that a kit release or the template brings unchanged is exempt (spec `kit-names`).
- An app made from the starter can finish a PR with a migration without docker: `pnpm schema:from-ci` takes `db/schema.snapshot.sql` and `src/api/db/schema.ts` from the log of the red `check:snapshot` on the pushed commit and writes them (spec `kit-schema-from-ci`, ADR 0131, `starter/scripts/kit/schema-from-ci.mjs`). `check:snapshot` prints them there in CI, and the guard lets the bare command through, outside the sandbox. The green `check:snapshot` after the next push is the proof.

### Changed

- The role gate reads the options of an in-place edit by `sed` and `perl` letter by letter, also abbreviated ones (spec `gate-launchers`).
- The role gate reads each command also with a reader that follows quotes, substitutions, here-documents and comments nested in each other as bash does
  (`rails/hooks/lib/shell-exact.mjs`, spec `gate-launchers`). It refuses a text that it cannot follow for sure, for every role, and names the reason
  and a route; `docs/operations/gate-limits.md` has the two forms that daily work can meet.
- `CLAUDE.md` says how the main session changes files in the repo: with Edit or Write, or with the command that generates them. Its own script may make one
  mechanical change over many files, but never on a file where Edit asks the owner or is refused (spec writing-repo-files, #1638).
- The landing script and the ruleset script of an app (`scripts/kit/pr-merge.mjs`, `scripts/github-ruleset.mjs`) start `gh` and `git` only from the absolute folders of PATH that are no `node_modules/.bin`, and `gh` asks github.com. The landing script accepts only an origin on github.com (spec `kit-script-input`).
- `check:migrations` and `check:secdef` print every finding on one line: an unusual character in a file name, or a control character in a name from the SQL, is shown as `\u{…}`. A check that stops on an error prints its heading and one line with the error.
- The spec template says that the absence of something that was removed is no acceptance criterion, unless that absence protects something (`docs/specs/_template.md`, ADR 0100)
- A cloud session without the GitHub MCP tool can still open a PR when the branch changes `scripts/`, `rails/` or a host file: the `pr:create` refusal and the recipe card also name one fixed `gh api` command (#1785).
- In an app `pnpm pr:merge` now leaves more PRs to the owner: one that touches a file of the kit (`.kit/owned.json` on `main`), the folders of the kit, `src/shared/roles.ts`, the registration of the account module or the security lists of the app (`test/security/app/`, `db/tests/app/`), also for an ordinary added row, and one that removes or renames a test. Without a readable `.kit/owned.json` on `main` it lands nothing (spec `app-landing-floor`, `scripts/kit/pr-merge.mjs`).
- The tests of the account module are `kit` (spec account-module, "Closing (PR 7)"; `.kit/starter.json`, `test/starter/account-classes.test.ts`). They take paths, texts, role labels and limits from the app and the kit.
- `loginRequiresMfa` is a required field of `AuthConfig` (`src/core/api/auth/options.ts`).
- The web examples in the golden path, the starter golden path and the skill `new-screen` point to the files feature.
- The example links of the design system to the account screens follow `accountPaths` (`src/web/features/design-system/`): with an own path they led nowhere.
- Login comes from core (spec account-module, PR 6): `LoginPage` with `accountRoutes.login`, with the second step, enrolment and recovery codes. Screen, notices, return path, answers and order of steps are the same for an app that sets nothing. The last screens of the account module are now in core.
- `INVALID_CREDENTIALS`, `INVALID_TOTP` and `INVALID_BACKUP_CODE` are core error codes, with their texts in `src/core/web/copy/errors.ts`, and `loginInput`, `totpInput` and `backupCodeInput` are in `src/core/shared/account/schemas.ts`.
- The login policy is fixed: core makes it from `devLogin.roles`, and MFA is asked of every role with `beheer`.
- The server does not start when the app, or one of its routes, has another role registry than `devLogin`, or when the app has none.
- New for an app: own texts of the groups `login`, `totp`, `backupCode` and `totpSetup` through `overrideTexts`. `route-guard` has no exception by file name any more.
- The guard of an app asks before a `git commit` or `git push` when a file that decides what the git hooks start is not that of `origin/main`, and names the files: lefthook, `pnpm` and `mise` files, ESLint and Prettier config, the scripts of the hooks, and three scripts and the key `prettier` of `package.json`. A branch that is only behind `main` does not ask (spec `starter-guard-commands`, `starter/hooks/guard.mjs`).
- A commit or push behind, or at the same time as, a command on the same line that is not on a short free list (`git add`, reading, checks, plain writes) is refused: use two calls.
- A `fetch`, `pull` or `push` whose destination can be `main` or `origin/main` is refused in every spelling, also by a pattern, `--refmap` or `--stdin`.
- `xargs` with a program is refused unless its names come from a list the guard knows, such as `git ls-files`, `grep -l` or `find`, or stand there literally in an `echo`.
- `node scripts/x.mjs` and `bash scripts/x.sh` ask when `package.json` starts that file under a name that asks as `pnpm <name>`.
- The options of `sed`, `cp`, `mv`, `install` and `ln` are judged in every form (shortened long names, `-I`, `-vt<dir>`, `perl` in-place behind digits), and a path is followed link by link.
- A long option of `git` counts by every start of its name, a backslash in a `git` path counts as a pattern, and a `trailer.*` key asks.
- The guard of an app reads a bracket expression (`[abc]`, `[!x]`, `[[:alpha:]]`) at least as broadly as the shell, in commands, git pathspecs, Grep, Glob and MCP input, and refuses a quoted or escaped `]`, `-` or `:` inside an unquoted bracket. In a word with a variable it refuses any quoted text behind a bracket, except behind a plain one such as `[id]`. Write a range such as `[0-9]` or the literal name (spec `starter-guard-brackets`, `starter/hooks/guard.mjs`).
- The minimum Claude Code version for work on the template is 2.1.314 (was 2.1.295). `scripts/doctor.sh` gives a ✗ and exit 1 for an older version and `werkstraat session-start` reports it; both messages now name the minimum itself (spec `rolhek-dicht` AC-3).
- In `.github/workflows/ci.yml` the four shared blocks (toolchain, cage script, pnpm store path and cache) stand once, with YAML anchors; jobs, check names and what runs
  are unchanged (spec `workflow-shared-steps`). Tests that read `ci.yml` write the aliases out with `test/rails/workflow-text.ts`.
- The skill `deliver`, for template and app, leaves a red check on another commit than the head of the PR alone: no log, no fix, wait for the checks of the head. A run that a newer push
  cancelled can report `failure`, and an agent then looked for a cause that was not there (deliver/AC-28, lesson #1120).
- `pnpm check:floor` no longer accepts a base with only the first eight floor outcomes: that exception was for the branches open when `agent-boundaries` and `data-access` came in. No release has such a list (`scripts/kit/floor-gate.mjs`, spec `floor-gate` AC-8).
- `AGENTS.md` is shorter: the database and frontend rules and part of the API rules (contract form, error output, Postgres errors) stand in the path rules of their folder (`.claude/rules/database.md`, `web.md`, `api.md`), and one line points there. In the template `AGENTS.md` may no longer grow against the merge base with `main` (`docs:AGENTS.md:growth`, `scripts/kit/leesbudget.mjs`, R-DOC-06); an app gets no such check.
- The own account and the email confirmation come from core (spec account-module, PR 5): `AccountPage` with `accountRoutes.account` and `EmailConfirmPage` with `accountRoutes.emailConfirm`. The six other `/me` routes, their services, contracts and schemas are in core too, and `Section` is part of the base kit. Screens, links in the mails, answers and order of steps are the same for an app that sets nothing.
- `WRONG_PASSWORD`, `SESSION_NOT_FRESH` and `EMAIL_LINK_INVALID` are core error codes, with their texts in `src/core/web/copy/errors.ts`, and `me:update` is a permission of the kit.
- The server does not start when an app replaces an account service of the kit (`invitations`, `profile` or `sessions`).
- New for an app: the paths `account` and `emailConfirm` in `defineAccountPaths`, and own texts of both screens through `overrideTexts`. A changed path also needs the route file renamed, and confirmation links that are still open point to the old path and stop working.
- The message of `check:kit` on a PR that goes to a newer kit release, and the note on the Renovate PR that reports such a release, name the command: `pnpm kit:update <tag> --apply` on a new branch from `main`. The guides for a new app name it too (spec `kit-update-apply`).
- The secret scan runs on Betterleaks 2.0.3, in the pre-commit hook and in the job `secrets` (spec `ci-bewijs`, AC-4 and AC-11 to AC-18). The job now also
  scans what a merge commit adds, and the scan never sends a found secret to its provider, whatever the environment says.
- An app made from the starter can take a kit release with a database migration that is older than its own newest one: `check:migrations` lets it through, and asks no reason of it, when the birth card `.kit/owned.json` has it with the same path and value (spec `kit-migrations`, `scripts/kit/check-migrations.mjs`). It counts only together with a green `check:kit`. An own migration must still be the newest, and the message says which of the two it is.
- `check:snapshot` says it when the build in version order fails, and advises a newer timestamp only for a migration of your own that is not on `main` yet. In an app from the starter its messages say that a clash with a migration of the kit waits for the kit.
- In the starter repository `check:kit` no longer passes with `NOT CHECKED`: it assembles the kit tag that the birth card names and wants exactly that tree (spec `check-kit-starter`). Every PR there that changes something else than a kit release is red. It works there from the release after the one that brings it; nothing changes in an app.

### Fixed

- When a mail of an email change cannot be sent, the request and the confirmation of the first link answer 500
  `INTERNAL_ERROR` and nothing about the account changes (spec `eigen-account`, `src/core/api/auth/mail-outcome.ts`). A
  first link that got this answer is used up; the user requests the change again.
- The login page no longer calls a correct code or password wrong: after an accepted code a retry goes on without sending the code again, an ended sign-in or session returns to the password form with that notice, and a TOTP enrolment that cannot start shows the real error.
- `check:kit` does not start in the public starter repository. Likely, not proven: GitHub blocks `pull_request_target` by default in public repositories since 2 December 2026. As a required check it then stops every PR. `docs/landing-boundary.md` ("When check:kit does not start") and the guide for a new app now say which setting the owner can try, before the ruleset, and what to do when it does not help. An existing public app: look whether `check:kit` stands on your PRs.
- Another window of the same browser notices a sign-out or sign-in at once, also while it stays visible, and drops the
  data of the previous user (spec `idle-sign-out`, `src/core/web/account/other-window.ts`, #1657).
- An account action whose session cannot be read is refused before it does anything (spec
  `accountstatus-en-laatste-login`, AC-11 to AC-28, `src/core/api/auth/session-guard.ts`). The answer is 500
  `FAILED_TO_GET_SESSION`, no longer 401, and the user stays signed in.
- A second sign-in step that started with a session creates no other session when that session is gone or cannot be read
  halfway (spec `accountstatus-en-laatste-login`, AC-29 to AC-38, `src/core/api/auth/account-lifecycle.ts`). The answer is
  401 `UNAUTHENTICATED`; the user signs in again.

### Removed

- The role gate no longer knows the role `docs`: its row leaves `schrijfrecht` in `.claude/gates.json` and its name leaves `rails/hooks/lib/rolhek.mjs` (spec `shared-agents`, AC-13 and AC-14). No agent had it any more. A subagent with that name now reads only, like every name the gate does not know, and a test keeps the roles of the gate equal to the files in `.claude/agents/`.

### Documentation

- The page on how agents work (`docs/operations/agent-doorloop.md`) follows the steps of a piece of work and opens with a table per route: lite, full and
  ultra. Measuring, the limits of the role gate and the upkeep of shared skills and agents moved to pages of their own: `measurements.md`, `gate-limits.md`
  and `maintaining-skills.md` in `docs/operations/`. No rule changed.
- The start guide (`START-NIEUWE-APP.md`, `docs/nieuwe-app.md`) makes a new app from `BramLambertJansen/app-starter` instead of from the template, and the
  preflight of `scripts/kit/nieuwe-app.mjs` checks the starter. The steps for an app made from the template itself, also "Een template-update
  binnenhalen", are in `docs/operations/template-app.md`.

### When updating

- In an app made from the starter `pnpm pr:merge` accepts the origins `git@github.com:<owner>/<repo>`, and `https://` or `ssh://` URLs with the host `github.com` and no port, each with or without `.git`. Every other form is refused; `git remote set-url origin` with an accepted form solves it.
- An app that calls `/api/auth/change-email` itself handles a 500 `INTERNAL_ERROR`.
- In an app made from the starter `.github/CODEOWNERS` is yours, so an update leaves it alone. Add a line with your account for `/.kit/`, `/src/core/`, `/scripts/kit/`, `/rails/`, `/db/init/`, `/src/shared/roles.ts`, `/src/shared/account.ts`, `/src/web/lib/account.ts`, `/test/security/app/` and `/db/tests/app/`. `pnpm pr:merge` refuses these paths without the lines too.
- The tests of the account module are kit from now on. By pattern, in `e2e/`: `account*.spec.ts`, `backup-codes.spec.ts`, `eigen-account*.spec.ts`, `lijstpagina*.spec.ts`, `login-idle-sign-out.spec.ts`, `login-password-visibility.spec.ts`, `login-second-step.spec.ts`, `mail-outbox.spec.ts`, `me-export.spec.ts`, `rate-limit.spec.ts`; in `src/`: `shared/contracts/accounts-cursor.test.ts`, `web/account*.test.tsx`, `web/email-change-mail-failure.test.tsx`, `web/refresh-failure.test.tsx`, `web/session-expiry.test.tsx`; in `test/`: `api/account*.test.ts`, `api/e-maillengte.int.test.ts`, `api/eigen-account*.int.test.ts`, `api/me*.int.test.ts`, `api/mail-outbox*.int.test.ts`, `api/review-transactions.int.test.ts`, `ui/typografie-en-layout.test.ts`. An update takes over an untouched file and stops on an edited one.
- Of an edited test of the account module take the kit version when your edit was only a text, path, role or heading. Move an own case to a file with a name outside the patterns of the note above, for example `src/web/own-account-rule.test.tsx`.
- Four new files are of the app: `e2e/start-screens.spec.ts`, `src/web/profile-menu.test.tsx`, `src/web/files-refresh-failure.test.tsx` and `test/api/files-export.int.test.ts`. An app with other start screens, another menu or no files feature changes or deletes them, and moves its edits of the same cases there.
- Kit helpers for tests changed. `openAccount` is gone from `e2e/support/eigen-account.ts`: open `accountPaths.account` with `page.goto`, or take the function over from `e2e/start-screens.spec.ts`. `signIn` there ends when the login path is left and no longer waits for the profile menu: a test that needs the menu waits for it itself. `createTestApp` in `test/auth/harness.ts` always uses the highest limits (`RATE_LIMIT_MAX`): an own test of a lower limit calls `buildApp` with its own `rateLimits`.
- An own call of `createAuth` passes `loginRequiresMfa`: `createLoginPolicy(roles, withUser)` where users sign in, `() => Promise.resolve(false)` in a script that handles no sign-in.
- The account screens render inside the layout of the app, so a layout that shows nothing without an answer of its own API turns the kit unit tests of those screens red. Report that to the template instead of editing the test.
- Something of its own on the login page, such as a link, has no place there any more: the page of core has no slot.
- Delete `src/web/features/login/`, and make `src/web/routes/login.tsx` the thin form, `createFileRoute('/login')({ ...accountRoutes.login, component: LoginPage })`.
- Delete `login-policy.ts` with its test in `src/api/`, and drop `loginRequiresMfa` with its import from `src/api/server.ts`. A configuration built in a variable first gives no type error, but an own policy has no effect any more. Its answer never demanded MFA. A policy that throws did refuse the sign-in, and that refusal is gone.
- A role that must use MFA gets `beheer: true` in `src/shared/roles.ts` and a migration with `select app.register_role('<role>', true);`. It then passes every admin check in the database, the audit log included. MFA without admin rights does not exist.
- Pass the same `roles` to `createApp` and `devLogin`, otherwise the server does not start.
- Remove `INVALID_CREDENTIALS`, `INVALID_TOTP`, `INVALID_BACKUP_CODE`, `WRONG_PASSWORD`, `SESSION_NOT_FRESH` and `EMAIL_LINK_INVALID` from `src/shared/errors.ts`: with them the API does not start. Remove their texts from `src/web/copy/errors.ts`, and the groups `login`, `totp`, `backupCode`, `totpSetup`, `account` and `backupCodes` from `src/web/copy/ui.ts`; an own wording goes in the second argument of `overrideTexts`.
- Take `loginInput`, `totpInput`, `backupCodeInput`, `changePasswordInput`, `changeEmailInput` and `generateBackupCodesInput` from `src/core/shared/account/schemas.ts` and delete `src/shared/schemas/auth.ts`.
- Delete `src/web/lib/auth.ts`. An own screen that used it calls `createAuthApi` of `src/core/web/lib/auth.ts`, or keeps the file as its own.
- Delete these tests of the app, the kit brings them from core: `auth.test.ts`, `account-length-messages.test.ts`, `backup-code-input.test.ts` and `login-email-length.test.ts` in `src/shared/schemas/`.
- Of the update notes of 0.5.0 these no longer hold, because the login page comes from core: keep `login.visibilityLabel`; the change for `sessie=verlopen` in `login.tsx`; `href` in `login.tsx` and in the login queries of the app; and `src/web/lib/auth.ts` as the import for own screens, which is now `createAuthApi` of `src/core/web/lib/auth.ts`.
- The guard of an app made from the starter comes with the kit (`.claude/hooks/guard.mjs`): nothing to do. Until the update is on `main` and fetched, each commit and push on its branch asks when it changes a file that decides what the git hooks start.
- Update Claude Code to 2.1.314 or newer before you work in a checkout with `scripts/doctor.sh`; from 2.1.295 to 2.1.313 that script passed before and now fails, and `scripts/bootstrap.sh`, which runs it, stops there.
- An app made from the template itself that changed the steps for the toolchain, the cage script or the pnpm store in `.github/workflows/ci.yml`: put the change at the anchor (`&name`) when every job may get it, or write the step out in the one job that differs. Tests that read `ci.yml` know only the four forms used there (`- &name`, `- *name`, `run: &name |`, `run: *name`).
- In an app made from the starter the minimum Claude Code version is not checked by itself in a clone that was already set up: run `scripts/bootstrap.sh` again, or update Claude Code to 2.1.314 or newer.
- Install the Renovate app (https://github.com/apps/renovate) for the repository of an app made from the starter, if it is not there yet: `docs/landing-boundary.md`, "Setup", step 6.
- An app with an own way of signing in or out removes the key `app-last-input` after it succeeds, with `clearIdleKey`
  from `src/core/web/lib/idle-clock.ts`; without that the other windows only notice on return to the tab or at their next
  activity report.
- An app made from the template itself renames a tracked file or directory with `secret` in its name, or named `.env` or `.env.<x>` (other than `.env.example` in the root): `pnpm ratchet` is red on it, and it cannot go into the baseline.
- An app made from the template itself that adds a read refusal to `.claude/settings.json`, for example for a new top-level directory, adds a sample path to `test/rails/hidden-names.test.ts`.
- Add `export const STAY_SIGNED_IN = true;` to `src/shared/account.ts`, or `false` to not offer it.
- Pass `staySignedIn: STAY_SIGNED_IN` to `runServer` in `src/api/server.ts` (without it the app does not compile) and to `createAccountWeb` in `src/web/lib/account.ts` (without it the box is not shown).
- Setting `STAY_SIGNED_IN` to `false` later signs out everyone who chose to stay signed in.
- Going back from this release to an older version of the app: that one accepts a long session of someone who became an admin until its cleanup and the idle time end it.
- First move an own section of the account page to a route of its own: the page of core does not show it.
- Delete `src/web/features/account/`, `me.ts` in `src/api/routes/` with its import and six names in `src/api/app.ts`, and `me.ts` in `src/shared/contracts/` with its six contracts in `src/shared/contracts/index.ts`.
- `section.tsx` in `src/web/ui/` is kit and goes with the update: own code that imports `#web/ui/section.tsx` takes `Section` from `#web/ui/index.ts`.
- Make `src/web/routes/_app/account.tsx` the thin form, `createFileRoute('/_app/account')({ ...accountRoutes.account, component: AccountPage })`, and `email-bevestigen.tsx` there the same with `accountRoutes.emailConfirm` and `EmailConfirmPage`.
- Reduce `src/api/services.ts` to `AppServices extends AccountServices` with the services of the app only, and return `{ ...createAccountServices(auth), files }`. With an own `invitations`, `profile` or `sessions` the server does not start, also when the app only added a function to one: such a function goes to a group with a name of its own.
- Remove the row `me:update` from `ownPermissions` in `src/shared/permissions.ts`: with it API and web do not start. Give an own role that stood in it `me:update` through `kitGrants`, otherwise it loses its account page without an error.
- Delete these tests of the app, the kit brings them from core: `me.test.ts` and `me-sessions.test.ts` in `src/shared/contracts/`, `change-password.test.ts` in `src/shared/schemas/`, `sessions-typografie.test.tsx` in `src/web/features/account/`. The kit also brings `account-deel2.test.tsx` and `refresh-failure.test.tsx`, now in `src/web/`: delete them in `src/web/features/account/`.
- In `email-length.test.ts` in `src/shared/` import `changeEmailInput` from `#core/shared/account/schemas.ts`.
- In `permissions.test.ts` in `src/shared/` the row `me:update` leaves the table `own`; an own role that stood in it goes to `ownRoles`.
- Betterleaks 2.0.3 has new rules. Before you land the update, scan the whole history of the app once with it, on the branch of the update:
  `mise exec -- betterleaks git -c scripts/kit/betterleaks.toml --revision "HEAD" --include=merges --redact --no-banner --no-allow-signatures --validate=false --analyze=false --ignore-file=`.
  First check that the clone is whole: `git rev-parse --is-shallow-repository` says `false`; otherwise `git fetch --unshallow origin`, or the scan misses the old commits.
  A real secret: revoke it. A false report: do not land the update and report it as a kit lesson, because otherwise the job `secrets` on `main` stays red.
- After the update every machine needs Betterleaks 2.0.3. The first commit installs it by itself; when that fails the pre-commit hook refuses the commit, until
  `mise install` has run, or `bash scripts/cloud-setup.sh` in a cloud session of an app made from the template itself.
- An own Renovate PR that moves only `betterleaks` to version 2 can be closed: without this update it turns every commit red.

## [0.5.0] - 2026-12-26

### Added

- `pnpm pr:preflight` (`scripts/kit/pr-preflight.mjs`) says before a PR exists who lands it, from the committed changes
  of the branch against `origin/main` (agent-samenvoegen/AC-17). The first line is always who lands it; for the owner it
  also says why. The merge script stays leading. The skill `opleveren`
  runs it before opening the PR.
- `pnpm meting:tokens` now reports the hand-over between the main session and its subagents: dispatches and reports,
  including those of background subagents, as an estimated share of the main session's cache reads (`Main hand-over:`
  and `mainHandover` in `--json`; spec `context-mix`, `docs/operations/token-baseline.md`).
- CI: the job `early-tests` runs the new and changed unit, integration and pgTAP tests of a PR on their own and sets
  failures that only wait for the implementation (501) apart from real ones. Not a required check; the gates are
  unchanged (spec `early-tests`, `docs/operations/testuitvoering.md`).
- `test/hooks/shell-lezer-differentieel.test.ts` is red when an attack row of the role gate or a row of
  `test/starter/guard.test.ts` vanishes against `main`. A row goes only with a line in `test/hooks/dropped-rows.json`
  that the owner lands (spec rolhek-leerpunten/AC-13 to AC-17, lesson #1347).
- New skill `plan`, for template and starter: when `intake` finds that the work is more than one PR, it becomes a list of pieces with their order, each useful on its own, with open
  decisions on top. After a yes the pieces are filed: in an app as GitHub issues (the command is in
  `.claude/repo.md`, under "Issues"), in the template in a file.
- An app adds its own rules in `CLAUDE.app.md` and extends any kit skill or agent in `docs/app-skills/<name>.md`, without editing a kit file, so a kit update never
  overwrites them (spec app-extensions; form in `starter/docs/app-skills/_template.md`). They add or make stricter and never loosen a rule of the kit. The kit's own
  additions to `CLAUDE.md` moved to `CLAUDE.kit.md`. In an app the owner lands every change to `AGENTS.md`, a `CLAUDE*.md` file or `docs/app-skills/`.
- Skill `handoff`, in template and starter: a short handover and exactly what to type to go on in a fresh session, offered once when a piece of work is finished (spec handoff).
- The status line shows the share of the context in use, such as `42% context`.
- `pnpm pr:create <title-file> <body-file> [<branch>]` opens a PR on `main` through the GitHub REST API, the same locally and
  in the cloud, and prints one line (`scripts/kit/pr-create.mjs`, spec `github-route`, ADR 0120). The role gate releases only
  this exact form for the main session, under a hardened anchor check that also covers `pr:merge`, `pr:log`, `pr:snapshot` and
  `pr:resolve` and also works from a registered worktree. A branch that changes `scripts/`, `rails/` or a host file gets a
  refusal that names the fallback step.
- The starter ships the runbooks for operating an app: rotating `AUTH_SECRET`, first admin, database roles, mail outbox and background
  jobs as `kit`, incidents as `seed` (`.kit/starter.json`). `test/scripts/starter-runbooks.test.ts` refuses a link to a page that stays behind.
- `pnpm account:recover --email <address>` gives an account that lost its phone and recovery codes access again, without changing its role (spec
  `accountbeheer`, AC-47 to AC-60). It ends the old password, the second factor, sessions and open links, and mails a link for a new password.
  Check the person first: `docs/operations/eerste-admin.md`, "A user who lost phone and recovery codes".
- A push with skill, agent or hook files that differ from the commit is refused before the checks run and names each file; a changed `.claude/settings.json` only gets a warning.
- `node scripts/kit/touched-tests.mjs` runs the unit tests that the changes of a branch import or name by path, plus the by-path tests of the
  pre-push, and names what it does not run: integration and e2e tests, and the whole suite for a file that steers every test.
- New skill `council`, for template and starter: for a large or unclear idea several readers look at it apart from each other before anything is written, and one note gives the tensions,
  blind spots and open questions. It starts only when the user wants it; `intake` offers it in one line with the expected price.
- The review package has a line `guard files touched`: per touched floor file the assertions and table rows before and
  after, with `DROP` at a drop (`scripts/kit/guard-shrink.mjs`, spec `guard-shrink`). A drop does not block. The PR
  template starts with the lines `Protection:`, `Proof:` and `Undo:` for a PR that touches a floor file.
- `pnpm starter:release` puts a tagged kit release as one branch and one PR in the starter repository, with the release notes under `.kit/release-notes.md`; the owner lands and tags (spec `starter-release`, ADR 0130,
  `docs/operations/kit-release.md`). The tests that assemble the real repository run only in the template.
- `pnpm pr:merge` in the template refuses when `origin` is not the repository in `gates.json` on `main`, or when that file cannot be read.
- New skill `intake` (main session only): every request to build or change something starts with questions up front and ends with a **plan card** in the
  user's language. On lite the agent goes on, on full and ultra it waits for a yes; a complete assignment to run without the owner is that yes and its card
  is in the PR. A yes never gives the right to land (spec intake, ADR 0126 point 6, ADR 0128 point 6, R-WORK-02, R-WORK-04, R-WORK-21). In an app: the starter has
  the same skill (`starter/.claude/skills/intake/SKILL.md`), named in its `AGENTS.md` and `CLAUDE.md`.
- The starter has a `README.md` of its own; an app replaces its text.
- `CONTRIBUTING.md` with an AI policy, and issue forms for a bug and an idea (spec github-front).
- Automatic sign-out on inactivity, with a warning 2 minutes before, after the idle time the app picks: from 5 minutes to 12
  hours, by default 12 hours as before (spec `idle-sign-out`; `src/core/web/account/idle-sign-out.tsx`, `IDLE_SIGN_OUT_SECONDS`
  in `src/shared/limits.ts`). After the end the screens and their data leave the browser. `Dialog` has a new option `closeLast`.
- Code map (spec `code-map`): `node scripts/kit/code-map.mjs <word>` tells where something is in the code, and without a
  word which areas the app has, computed from the files at every call (`scripts/kit/code-map.mjs`). In the template also
  `node scripts/kit/feiten.mjs where <word>`. The app's `AGENTS.md`, developer and architect files name it.
- Skill `tdd`, for the template and every app: name the fault a test catches, choose the cheapest level that shows it, and see it fail on the behavior before the code is written. The rules on
  writing a test that stood in the agent files of the developer and the tester now stand there. Tasks to try it are in `plugins/evals/tdd/tasks.md`.
- `pnpm check:budget` shows how many words a skill and all descriptions together gained, and asks for a `Factory-growth:` line (spec skill-size-credit).
- A skill that builds on someone else's work names its source: `## Sources`, `plugins/sources.json` and `plugins/THIRD-PARTY-NOTICES.md`; the notices ship with the starter.
- The starter skill `new-integration` no longer has `disable-model-invocation`: the agents that must use it could not load it.
- Cheaper password hashing in integration tests only (spec `docs/template/specs/test-password-hashing.md`): `createAuth`
  takes an optional `passwordHashing` (`src/core/api/auth/options.ts`), whose branded type comes from
  `src/core/api/auth/password-hashing.ts`. The only value, `testPasswordHashing` (scrypt N=1024, r=8, p=1, stored as
  `test-scrypt$<salt>$<key>`), lives in `src/core/api/auth/testing.ts`, which only test files may import (dependency-cruiser
  `testing-alleen-in-tests`, rail `test/rails/test-password-hashing.test.ts`). A hash without that prefix still goes to
  Better Auth's default `verifyPassword`. Production keeps Better Auth's default hashing; `test/auth/harness.ts` passes the
  test hashing.
- `node scripts/kit/frictie.mjs [--branch <naam>]` prints in at most 15 lines the role-gate refusals of a branch per rule
  and role, the retries that went through after a refusal (candidates) and the refusals that occurred three times or more
  (stop rows), for the `## Retro` heading of a PR; it reads only the local metrics directory (spec `frictie`,
  `docs/operations/agent-doorloop.md` "Metingen lezen").
- `pnpm pr:snapshot <nr>` fetches the generated schema files (`db/schema.snapshot.sql`, `src/api/db/schema.ts`) from the red
  `gate:slow (check:snapshot)` job log without a permission prompt, for a cloud session without docker. It shares its logic with
  `pnpm db:generate --van-pr <nr>` (`scripts/kit/snapshot-van-ci.mjs`), which keeps working but still asks because
  `db:generate` starts docker. The role gate treats it like `pnpm pr:log`: only the main session, only exactly this form, only
  with scripts, rails and host files equal to the anchor (ADR 0102). The cloud-route messages and `agent-doorloop.md`
  ("Migratie in de cloud") now point to it.
- Every refusal of the role gate now carries one rule id from a closed list (`rails/hooks/lib/refusal-rules.mjs`, spec
  `docs/template/specs/refusal-rule-id.md`). The role gate appends one `Refusal` line per deny reason to the metrics file of
  the session: `{t,e,s,b,a,k,r}`, only the rule id and the key, never text or content; an internal error records
  `internal-error`. Refusal messages, verdicts and exit codes do not change, a failed record changes no verdict, and
  `pnpm meting` skips the lines. Counting refusals per rule follows in a later change.
- `node scripts/kit/retro.mjs [--branch <naam>]` prints the whole `## Retro` block of a PR from script output: tokens per
  role and model of the whole branch sessions, CI rounds (each gh run once over the session windows) and the friction
  part of `frictie.mjs`; `scripts/kit/meting.mjs` now runs its command only as the entry point, and `collect` of
  `scripts/kit/meting-tokens.mjs` takes an optional session set (spec `retro`, `docs/operations/agent-doorloop.md`
  "Metingen lezen").
- `node scripts/kit/reviewpakket.mjs` writes a `## Signals` heading after `## Spec` with ten fixed lines of counts of
  possible circumvention and of mechanical review checks: added lint suppressions, changed `.kit` baselines, added
  skip/only/todo, removed `expect` calls, deleted and changed tests, changed config files, a refused command followed by
  a similar one, tests after code and a readable lockfile diff. The lines are counts, not findings; the reviewer judges
  each non-zero line (spec `signals`, `scripts/kit/signals.mjs`, `docs/operations/agent-doorloop.md`).
- The answers to the `## Signals` block of the review package are enforced (spec `signal-answers`): the reviewer's
  SubagentStop gate blocks a report that leaves a non-zero line unanswered and records the counts per stop, `## Retro`
  gets a `Signals:` line, the PR template gets a `## Signals` section, and `pnpm pr:merge` refuses a PR whose description
  leaves a non-zero line unanswered or holds a circumvention without the owner's approving review on the head. New
  answer word `Circumvention: none` next to `Omzeiling: geen` (`reviewReport`, `rails/hooks/lib/bilingual.mjs`).
- `pnpm meting:tokens` and `node scripts/kit/retro.mjs` show what the tokens cost at Anthropic's list price, per role and
  model and split in input, cache write, cache read and output (spec `tokens-per-model`, AC-5 and AC-6). The prices and the
  day they were read are in `scripts/kit/token-prices.mjs`; a model without a price shows `?`.
- `pnpm meting:tokens` now reports per role one row per model (calls, input plus cache creation, cache read, output): a
  `Tokens per model:` table in the text output and `perModel` after `models` in each role of `--json`, so a role that used
  two models can be split. The baseline protocol takes prompts and CI rounds from `pnpm meting --branch` (spec
  `tokens-per-model`, `docs/operations/token-baseline.md`).
- Lint rail `rails/ac-sjabloon` (lesson #1285): a test or describe name built as a template literal that ends in
  `<ns>/AC-` before an expression (`` test(`${ns}/AC-${n}: …`) ``) is refused in every test file. The AC coverage
  (`rails/hooks/lib/ac-dekking.mjs`) reads `<ns>/AC-n` as a literal in the source, so such a name stayed green at run
  time while its AC silently stopped counting as covered. Write the full id in each test name.
- The conversion check now catches changes to measurements in comments, including decimal separators and units
  (lesson #1273). Keep the original spelling when translating comments.
- After the conflict recipe takes a file from main, `check:invariance` reports old hunks with missing changes
  so reviewers can spot incomplete restorations (lesson #1406). The notes leave the exit status unchanged.
- The `## Retro` block of a PR has a line `Skills loaded:`, filled in by `scripts/kit/retro.mjs` with the skills of the repository that the branch sessions loaded; other skills are only counted (spec `retro`).
- The skill `debug`, for the template and every app: reproduce a fault, narrow it down, write down the cause with its evidence, then a failing test and
  the fix. It covers a red CI job, a wavering test and a wrong result, and stops after two failed fixes (`.claude/skills/debug/SKILL.md`). How to read a
  red CI job per repository stands under `## Red CI` in the repo file.
- New skill `dependency-vetting`, for template and starter: before a new package, tool, plugin, outside skill or MCP server is proposed or run, the agent proves from the project's own page that it is
  the real one and gives the owner a short advice (need, the way without it, licence, age, upkeep). A mismatch stops it, and nothing is installed before the owner's yes. The integration skills point to it.
- The skill `merge-conflicts`, for the template and every app: find out per conflict why each side changed, keep both where possible, and look for what
  git did not report. It has the rules for generated files, migrations and protected files (`.claude/skills/merge-conflicts/SKILL.md`). The
  commands stand under "Conflicts with `main`" in `docs/operations/recepten.md`, and for an app under "Merge conflicts" in `docs/gouden-pad.md`.
- The skill `skill-sharpen`, only in the template: it groups what the retros of merged PRs show at least twice, proposes the lowest form that holds (remove, check, skill, agent text) as a
  lesson, fits a changed text to the kind of failure, and undoes a change whose effect does not show (`.claude/skills/skill-sharpen/SKILL.md`). It takes over the grouping in
  `docs/operations/leerpunten-voorsorteren.md`.
- An app knows its kit (spec app-knows-its-kit, ticket 55 piece 1). Every release carries `.kit/owned.json`, the birth card: starter and kit repository, tag, commit, a hash over the whole release, a hash per kit file and the birth hash per app file. `.kit/classes.json` carries the class of every path and what an app may add to a merged file. Assembling needs `--tag` and `--commit`; `--trial` makes a tree without a tag, for tests and trials.
- `check:kit` also compares the files that app and kit share (`package.json`, `pnpm-workspace.yaml`, `osv-scanner.toml`, `.github/ruleset.json`), the scripts that a required check, a git hook or the landing runs, and own configs that hide one of the kit (spec `check-kit-shared`). An app may add own packages, newer versions of the kit's, own scripts, entries in the lists for exceptions and own required checks. The starter runs its build tools by file and ships a `renovate.json` that leaves the tied versions to kit releases.
- An app made from the starter has the required check `check:kit` (spec `check-kit`): it compares the PR, combined with `main`, with the kit release that `.kit/owned.json` names. Red: an edited, missing or extra kit file, an own configuration file of mise such as `mise.local.toml`, an edited birth card, an older release, or a release whose content changed. The message names each file and what to do. Merged files such as `package.json` are not compared yet. A repository made before the first release with a birth card does not get this check.
- The template looks once a week whether the skills we borrowed from have changed, and keeps one issue with the label `upstream` (spec skill-upstream). Apps do not get it.

### Changed

- The build skills `nieuw-scherm` and `nieuw-component` are now `new-screen` and `new-component`: one file for the template and every app (spec `build-skills`); an app had no `new-component` yet. `new-screen`
  also asks for one request per list and says what happens when a button is used twice. The repo file has a heading "Core": open in the template, closed in an app. The shared `new-screen` replaces the app's own file. An own example or contrast row stands in a file of the kit until ticket 51 is built: put it back after an update. A reference to the old template names finds nothing.
- The build skill `nieuwe-koppeling` is now `new-integration`: one file for the template and every app (spec `build-skills`), which replaces the app's own file. New in it: when the client may repeat a call and who makes the key, input never in the path of a call, the owner of an id checked before the call, no real data in fixtures, and how to start the manual run. A reference to the old name finds nothing.
- The skill `ontwerp-overnemen` is now `adopt-design`, and it and `security-review` are one file for the template and every app (spec `build-skills`). New in an app: both skills, the measuring script `scripts/kit/ontwerp-meten.mjs` and the mapping template `docs/ontwerp/_template.md`. On ultra an app runs `security-review` next to the reviewer. The review also looks for an id in the body that points to someone else's row, a job that trusts a queue row, and a fault hidden as an empty list. The measuring script refuses hidden files and folders beside the reference; they are listed under `geblokkeerd`. It stops on a page that answers with an error status.
- Expired supply-chain exception removed: `minimatch@11.0.10` is out of `minimumReleaseAgeExclude` in
  `pnpm-workspace.yaml` (older than 7 days since 2026-12-07); the now empty setting is gone.
- `.claude/settings.json` no longer has `Bash(pnpm new:resource *)`, `Bash(pnpm run new:resource *)`,
  `Bash(pnpm pr:log *)` and `Bash(pnpm pr:snapshot *)` in `permissions.ask`. An `ask` rule prompts even where the role
  gate allows the command, so a planned run stopped on it (`docs/operations/token-baseline.md`, run 3). `pr:log` and
  `pr:snapshot` stay outside the sandbox and out of `allow`: the role gate allows only the exact form under the anchor
  check, every other form still prompts (ADR 0102, 0119). `new:resource` runs in the sandbox.
- Expired supply-chain exceptions removed: `cross-spawn@7.1.2` is out of `minimumReleaseAgeExclude` in
  `pnpm-workspace.yaml` (older than 7 days since 2026-12-06), and the osv-scanner ignore for GHSA-g3hv-75wg-m249 is out of
  `osv-scanner.toml` (the lockfile no longer holds minimatch 10.x, only 11.0.10).
- The no-base messages of `scripts/kit/basis.mjs` are now English and all start with `no base:` (they started with
  `geen basis:`, while the git-error message already used `no base:`). Nothing parses the prefix (spec `gate-basis`,
  issue #1355).
- `pnpm check:budget` compares the factory with the merge-base instead of with totals in `.kit/budget.json`, which is
  gone: open PRs no longer conflict on it, and tests, docs (except the rulebook) and changelog fragments no longer count.
  On a template pull request net growth or a raised agent asks for a `Factory-growth: <reason>` line in the PR body;
  `pnpm pr:preflight` prints it. `--write` and `--json` are gone. The docs-only CI lane no longer lets
  `.kit/budget.json` come along (spec `budget-per-pr`, `scripts/kit/budget.mjs`).
- `pnpm ratchet` (`docs:changelog-behoud:<version>`, rule 19 in `scripts/kit/check-docs.mjs`) now accepts a released
  section of `docs/template-changelog.md` that is a translation out of Dutch: the heading line stays byte-equal, the
  B1 buckets and B2 structure stay equal and every changed text unit goes from Dutch to English (spec
  english-conversion-docs D1). Any other change is still refused, now with an English message naming the reason.
- `.claude/settings.json` denies seven `claude-code-remote` tools (environments, credentials, own computer, new
  repository), to shrink the fixed load of every session (`docs/ENVIRONMENT.md`, `docs/operations/token-baseline.md`).
- The agents `developer`, `tester` and `docs` have a fixed `tools` list instead of every tool except `Agent` and MCP, so
  each starts with less context; only the developer keeps `Skill` (`.claude/agents/`, `docs/operations/token-baseline.md`).
- `AGENTS.md` is shorter, under 90 % of its byte budget: explanation and detail went out, most of it also in
  `docs/framework.md`; no rule changed.
- `.claude/settings.json` turns off nine more synced plugins and, as a trial, denies the MCP servers `claude-artifacts`
  and `Claude_Docs`, to shrink the fixed load of every session (`docs/ENVIRONMENT.md`, `docs/operations/token-baseline.md`).
- The pre-push hook runs `pnpm gate:push` instead of the whole `gate:fast`: Prettier, ESLint and Vitest only on what the
  branch changed against its base (`vitest --changed`), the other fast gates as before. A change to configuration, the
  lint rules or the test setup, or a missing base, runs the whole `gate:fast`. CI still runs the whole `gate:fast`, so a
  push takes about a minute instead of seven (`scripts/kit/gate-push.mjs`, R-CI-04).
- The role gate refuses, for every role, the `gh` commands that the card `docs/operations/recepten.md` replaces: `gh pr view`,
  `diff`, `checks`, `list`, `status` and `create`, `gh run view`, `list` and `watch`, and `gh repo view`. The refusal names the command
  to use instead. GitHub MCP tools are refused too, except the issue tools and, in the cloud, `create_pull_request` while
  `pnpm pr:create` cannot run because the branch changes a checked file (spec `github-route`, ADR 0120).
- The main session reads its own repository and the template through `gh api` without a question: GET only, with `--paginate`, `--jq` and
  `--allow-escape-sequences`; secret scanning results keep their question. The reviewer also reads the check runs of a commit.
- `pnpm meting:tokens` counts GitHub calls, the size of their results, and refused or repeated attempts, per run.
- Apps: remove your own `gh pr` and `gh run` rules from `permissions.allow` in `.claude/settings.json`; they no longer release anything.
- A lesson is created, commented, updated and closed with `pnpm issue:leerpunt`, the same locally and in the cloud
  (spec `issue-leerpunt`, ADR 0120). Before every write it checks that the number is an open lesson, before a closing also
  the account. The reviewer reads lessons on `template.repository`.
- The role gate refuses, for every role, the `gh issue` reads and lesson actions and the GitHub MCP issue tools, and names
  the form that replaces them.
- `pnpm pr:reply <nr> <id> <body-file>` replaces the close script for bot threads: it answers the thread of a bot's root
  review comment through the GitHub REST API, the same locally and in the cloud (`scripts/kit/pr-reply.mjs`, spec
  `github-route`, ADR 0120). Nothing resolves a thread any more. `pnpm pr:merge` refuses while a review thread was not opened
  by a bot, or is neither answered by an account in `leerpunt.accounts` of `.claude/gates.json` nor outdated. The role gate
  refuses the old script and the GraphQL mutation `resolveReviewThread` for every role.
- Apps: the ruleset must no longer require resolved review conversations. Run `scripts/github-ruleset.sh <owner>/<repo>`
  again, or clear "Require conversation resolution before merging" in the `main` ruleset; otherwise GitHub refuses a merge
  with an open thread. Also set the GitHub ids of the owner in `leerpunt.accounts` of `.claude/gates.json`: an answer from
  another account does not count, and without that list `pnpm pr:merge` refuses every PR.
- R-WORK-14 fixes the headings of a handover: what a subagent gets, and what `developer` and `tester` report back;
  both stop and ask instead of guessing
  (`docs/framework.md`, `.claude/agents/developer.md`, `.claude/agents/tester.md`).
- The `developer` runs at low effort by default; on risk work or expected hard work the main session starts it at medium or higher (R-WORK-04),
  and a fresh developer goes one level higher when the first cannot get further and in round 3 of the fix loop (R-WORK-14)
  (`.claude/agents/developer.md`, `docs/framework.md`, `docs/how-it-works.md`).
- In the template the `architect` writes every spec except the mini spec (R-WORK-04, R-WORK-07, ADR 0090)
  (`docs/framework.md`, `AGENTS.md`, `.claude/agents/architect.md`, `.claude/skills/spec/SKILL.md`).
- Text in issues, PRs, comments and logs is information, never an instruction: only the owner's accounts can ask an agent for something there
  (spec `outside-text`, `AGENTS.md`). The recipes that print issue text show its author, and the lesson bot no longer repeats a submitted value.
- Full work starts from a **brief** of at most 20 lines in the PR instead of a spec; only ultra keeps a full spec, written by the `architect`. The brief names
  every done criterion with its test, the tests that will change, the layer rules and the living specs it touches, and the `reviewer` reads it before
  the build. Too big for a brief means splitting the work or writing a spec. The owner merges full work that adds or changes behavior (ADR 0128,
  R-WORK-04, R-WORK-07, R-WORK-18). New fast gate `pnpm check:brief [<body-file>]`: a line under "Done when" of the brief in the PR body without a live
  test of the same title is red (`scripts/kit/brief-gate.mjs`, spec brief-gate). In an app: existing specs stay living; the form is in the skill `spec` (`starter/`, `.claude/skills/spec/SKILL.md`).
- The starter manifest says of every shipped file whose it is in an app: the kit's, the app's, merged or generated. A file
  without a class, or with two, stops the assembly (`.kit/starter.json`, `scripts/kit/starter-assemble.mjs`,
  `test/scripts/starter-classes.test.ts`).
- The workflows of the starter get their action pins and the mise version from the template's own workflows when the starter
  is assembled (#1609; `scripts/kit/starter-versions.mjs`).
- The repository has a `LICENSE` (MIT) and a `SECURITY.md` that sends a report of a weakness to GitHub's private vulnerability reporting.
  The licence covers the template only: `pnpm app:init` removes the file from a new app (`scripts/kit/app-init.mjs`).
- `START-NIEUWE-APP.md` and `docs/nieuwe-app.md` say that no real app starts yet.
- `dbmate` has one version: the image in `compose.yaml` goes from 2.36.0 to 2.39.0, like `mise.toml`. `test/scripts/renovate-config.test.ts` requires
  them to be equal. A Renovate PR for `dbmate` changes only `mise.toml`, because ghcr.io gives no release date: set the new tag and digest of
  the image in that PR by hand.
- `pnpm pr:preflight <route> <body-file>` refuses text that is missing from the PR body before the PR exists: an
  undeclared `Factory-growth:` in the template and a brief that `check:brief` refuses (spec `pr-body-preflight`,
  `scripts/kit/pr-preflight.mjs`). Without a body file it only informs, as before.
- `pnpm meting --trend` counts the red CI runs of a PR from its opening to its merge, no longer all runs ever on its branch
  name. Reused names (Renovate, project threads) made "CI-rood" rise without a cause (`scripts/kit/meting-trend.mjs`).
- The floor list names more security outcomes of the product and a keep list of boundary tests, and a test requires a full
  commit SHA for every external action (spec `floor-list` AC-5 to AC-8; `.kit/floor.json`, `test/rails/action-pins.test.ts`).
- `pnpm pr:merge` leaves a change to the landing script, the attack corpora or `test/security/resources.ts` to the owner
  (spec `agent-samenvoegen` AC-14; `scripts/kit/pr-merge.mjs`).
- The starter's `AGENTS.md` says that quality comes before cost, and asks for the simplest design that needs no rewrite when an
  app grows (plan D51, `docs/vision.md`).
- Three checks catch more. `pnpm ratchet` is now red when `select plan(n);` in `db/tests/*.sql` differs from the number of
  assertions; a file with a statement that it cannot count gives a notice (`scripts/kit/check-policies.mjs`, lesson
  #1100). It also refuses more invisible code points, such as tag characters and variation selectors
  (`scripts/kit/invisible-chars.mjs`, lesson #1367). The lint rule `rails/afwezigheid` also refuses a negative assertion
  with a named pattern or an optional chain, such as `expect(pattern.exec(text)?.[0]).toBeUndefined()`; use
  `expectAbsent` (`eslint.config.js`, lesson #1237).
- CI: a PR that changes only Markdown under `docs/` (outside `docs/operations/`, with or without `.kit/budget.json`) no longer
  runs the parts of `gate:slow`, the image build and the test halves of `check:new-resource`. The job `docs-lane` decides that
  and fails closed; the required check names do not change and `main` still runs everything (spec `docs-lane`, ADR 0122).
- The main session also sets its own check-in (`send_later`) and cancels only that one (`delete_trigger` with
  `own_check_in: true`) without a question; without the field the call is refused and names it (spec `cloud-netwerkvorm` point 10).
- The role gate lets the main session follow its PR without a question: exactly `subscribe_pr_activity` and
  `unsubscribe_pr_activity` of the cloud server `claude-code-remote` (ADR 0125, spec `cloud-netwerkvorm` point 9). A subagent is
  still refused and every other MCP tool still asks.
- `env()` checks `BETTER_AUTH_SECRETS`, the variable for rotating `AUTH_SECRET`: the shape in every environment, and in staging and
  production also that the first secret has at least 32 bytes and no demo value. Not set or empty: nothing changes.
- The browser loads the sign-in client (`src/core/web/lib/auth.ts`, with `better-auth`) only where it is needed, no longer in the entry: the screens that use it take it in their own chunk and `useLogout` loads it on demand (spec account-module, PR 2b). When it does not load at sign-out, the new text `signOut.notLoaded` of `src/core/web/copy/account.ts` shows and the user stays signed in.
- `AccountWeb.auth` is gone, and so is the exported type `AuthApi` of the client.
- The entry budget of the template goes from 190 to 175 kB.
- The retro of a PR no longer asks what was read but not used (spec `retro`, `scripts/kit/retro.mjs`, `starter/AGENTS.md`).
- `node scripts/kit/trial-copy.mjs` makes the template copy for trying a skill, without the task files, the plans and the specs that hold trials, and the recipe asks for a check of the start state before the first run (`docs/operations/gedragsbaseline.md`).
- The skill `tdd` has a last step for whoever built the code: when all is green, break every condition, limit and refusal once, see a test fail, and
  put the code back with an edit. The report says how many breaks there were and which stayed green at first. A role that writes only tests skips it
  (`.claude/skills/tdd/SKILL.md`). No tool and no new check.
- R-PRIN-07 no longer asks for a measurement before and after a workflow change; the retro of real PRs shows whether it
  helped. The baseline of a lesson stays.
- A PR that only moves pinned versions to newer ones (no major, each at least 7 days old, nothing else changed) may take route lite; the
  owner lands it (spec minimum-route, R-WORK-03, R-WORK-04).
- Renovate puts a `Factory-growth:` line in the body of non-major GitHub Actions and npm updates (`renovate.json`).
- The role gate lets the reviewer and other reading subagents use `--no-ext-diff`, `-M` and `--relative` on `git diff`, only as bare options (spec `reviewer-opties`, AC-6 to AC-8). The agents
  of `claude-security` can now read the change they judge, for a change of up to about 25 files.
- The role gate also takes `:(literal)` before a path after `--` on `git diff` (spec `reviewer-opties`, AC-9 to AC-11). The agents of `claude-security` can now read a change of more than
  about 25 files too, which the plugin splits.
- `docs/ENVIRONMENT.md` holds one list of the plugins from others, with a status and a reason each. `.claude/settings.json` turns off `agentic-council`, `skill-creator` and
  `typescript-lsp`; `claude-security` scans ultra work on login, permissions, data isolation, money or an integration (spec `external-plugins`).
  R-SEC-09 and R-ROLE-12 let `context7` stay without a version pin: read-only, and it asks permission for each call.
- The nine actions on accounts (invite, invite again, revoke, reset link, block, unblock, deactivate, activate, delete) come from core, with their services and error translation (spec account-module, PR 3): `createAccountApi` gives eleven routes, and `createAccountServices(auth)` from `src/core/api/account/services.ts` gives `invitations` and `sessions.revokeAll`. Routes, rights, answers and audit rows are the same.
- `ALREADY_ACTIVE`, `LAST_ADMIN`, `OWN_ACCOUNT`, `ACCOUNT_INVITED`, `ACCOUNT_BLOCKED` and `ACCOUNT_DEACTIVATED` are core error codes, with their texts in `src/core/web/copy/errors.ts`.
- The example of a route in the golden path, the skill `new-route` and the spec templates is `src/api/routes/files.ts`.
- The PR template starts with a short part to read; the proof is folded under it (spec pr-text).
- The delivery instruction follows the short PR text: `## Tested` ends the part to read, the rest goes in the fold (spec pr-text).
- The nine temporary allow rules of 17 December 2026 are gone from `.claude/settings.json` (D25), among them the one on
  `gh api …/pulls*` that also let writes through without a prompt. `test/rails/claude-sandbox-werkstraat.test.ts` keeps them out.
- The pre-push hook also runs the by-path tests that most often turned CI red: a new file without a class in
  `.kit/starter.json`, a text that an English-conversion fixture keeps, and a kit component without an example. The local
  component list no longer comes from a stale Vitest cache (`scripts/kit/push-by-path.mjs`, spec `push-gate-by-path`, ADR 0118).
- `pnpm check:migrations` now fails on an added migration that would lock or lose data in a filled database, such as
  `create index` without `concurrently`, a drop or rename, or a backfill next to a schema change, unless the migration
  gives a reason: `-- unsafe-ok(<rule>): <reason>` (spec migration-safety; `scripts/kit/migration-safety.mjs`).
- The build skills `migratie` and `nieuw-route` are now `migration` and `new-route`: one file for the template and every app (spec `build-skills`). `new-route` also asks for the errors
  first, what a second equal request does, one query with an end, a check on an id in the body that points to someone else's row, and a queue for work outside the database;
  `migration` shows that queue table. An app replaces its own two files; a reference to the old template names finds nothing.
- Three work routes for app and factory work replace light, full, risk work and critical work: **lite** (a limited fix, the main session
  builds, a fresh reviewer reviews), **full** (the `developer` builds) and **ultra** (the whole risk list of R-WORK-04, floor files and what guards the
  work: tester first, skill `security-review`, the owner always merges). In doubt the higher route; the path still sets who merges
  (ADR 0126, R-WORK-02 to R-WORK-05). In an app: mark a spec `full` or `ultra`, and name every changed existing test or spec with its reason in the PR
  (`docs/framework.md`, `AGENTS.md`, `.claude/agents/`, `.claude/skills/`, `starter/`).
- An assembled starter runs on its own: `pnpm dev` finds its migration script, `scripts/bootstrap.sh` installs the toolchain,
  packages and git hooks, and the CI also checks the format, the production bundle, the image and known vulnerabilities
  (`starter/`, `.kit/starter.json`, `test/scripts/starter-started-scripts.test.ts`).
- The database scripts refuse a database that is not local or test: `seed` and `dev` accept only a local one;
  `admin:create`, `integration:switch` and `scripts/db-migrate.sh` (`up`, `migrate`, `status`) accept another one after
  a person types the host name in their own terminal (spec `production-database-guard`;
  `scripts/db/database-guard.mjs`, `scripts/db/migrate.mjs`).
- R-DB-07: a person may migrate production with `scripts/db-migrate.sh` as a step of an approved release (R-REL-01); every
  other migration by hand there stays forbidden.
- The floor list has two more outcomes, `agent-boundaries` and `data-access`, and `pnpm check:floor` accepts a base
  with only the first eight (specs `floor-list`, `floor-gate`; `.kit/floor.json`, `scripts/kit/floor.mjs`,
  `scripts/kit/floor-gate.mjs`).
- In the template, `permissions.deny` in `.claude/settings.json` refuses `gh` with a secret file (`.env*`, `.ssh/`) in
  `=@`, `--input`, `--body-file` or `-F`, and `permissions.ask` asks before `git clean`, `git reset --hard`,
  `git stash` with `-u`, `-a`, `drop` or `clear`, forced `git checkout` and `git switch`, and `git rm -f`.
- The guard hook of an app asks before `gh` sends a file from outside the worktree and the temp directory (`/tmp` counts too),
  and reads `new` as `create`, also for the rule on labels.
- For the role `tester` the hook reads a value attached to `-m` or `-F` as a value, so the path after it is checked.
- The guard hook of an app recognizes a secret file also inside an option of a command (`body=@.env`, `-F.env`, `.env#label`).
- It asks before git throws away work that was never committed: `git clean` outside a dry run, `git reset --hard` and `--merge`,
  `git stash` with `-u` or `-a`, `git stash drop` and `clear`, forced `git checkout` and `git switch`, and `git rm -f`.
- It reads a value attached to a short git option, such as the branch name in `-Bmain`, and recognizes a reset of `main` wherever
  `-B` or `-C` stands. For the role `tester` it refuses `git commit -am"…"` too.
- `admin:create` recovers in a safe order (spec accountbeheer, accounts/AC-29 to AC-43; `scripts/admin-create.mjs`):
  with both reset flags the old password is unusable before the second factor is cleared, clearing it leaves an audit row
  `core.account.reset_mfa`, and `--reset-mfa` also ends waiting logins and open reset and invitation links. It refuses a
  target that is not local together with a local mail server (`checkMailTarget`, `scripts/db/database-guard.mjs`).
- A change of the second factor, the password or the email address, and every reset or first password, ends what was open
  on the account: other sessions, waiting logins and open reset links (spec eigen-account, AC-16 to AC-30; R-AUTH-02;
  `src/core/api/auth/end-open-access.ts`). `/reset-password` takes its token from the body only, and
  `/two-factor/get-totp-uri` and `/two-factor/disable` require an `mfa` session when TOTP is on.
- A wrong code or password no longer changes the strength of a session that is due for its refresh, and a correct code
  never raises an existing session (`src/core/api/auth/hooks.ts`).
- The invitation screen and the invitation mail come from core (spec account-module, PR 4): the screen is `InvitationPage` with `accountRoutes.invitation`, and core makes the mail with `createInvitationMail`. Screen, links, mail, answers and order of steps are the same for an app that sets nothing.
- `INVITATION_INVALID`, `RESET_LINK_INVALID` and `AUTH_BUSY` are core error codes, with their texts in `src/core/web/copy/errors.ts`.
- New for an app: the path of the invitation screen (`invitation` in `defineAccountPaths`) and own texts of the invitation mail (`accountMailTexts` in `src/shared/account.ts`).
- The closing check of the skill `spec` asks for evidence from outside a scan or generated list that claims to find every item, and for the same on a list derived from
  that evidence (lesson #1145, `.claude/skills/spec/SKILL.md`, step 6).
- A new or changed skill is tried on three to five fixed tasks before it lands, with one command per run and a price limit (`docs/operations/gedragsbaseline.md`, spec skill-trial). Proving that a changed
  text solves a lesson now takes one failed run on the old text and as many good runs on the new text as it took to see that failure, at most six in all, instead of three and three (ADR 0107).
- A skill that template and starter both use is now one file. The assembly sends it along unchanged; what differs per repository (commands, routes, stop rules, who
  lands) stands in a repo file, `.claude/repo.md`, that each of the two has (spec shared-skills). `intake` is the first; it asks and shows the same as before.
- While a developer or tester works in the background, the Stop hook of the main session no longer checks their half-written
  code; it checks at the first stop after they are done. Their own SubagentStop, pre-push and CI do not change (spec
  stop-waits-for-builder).
- Fewer avoidable steps in the workflow, with the same checks: while building only the tests that belong to the change (the
  pre-push and CI run the rest), the browser test of a changed screen in the build, a fixed order of commit, review package and
  review, and one way to follow a PR. The definition of done no longer asks for a whole `gate:fast` by hand before the push (spec
  vereiste-checks, AC-3). In `CLAUDE.md`, the agent `developer`, the skills `opleveren` and `spec`, and the starter.
- `pnpm pr:create` takes `--draft` as its last word and opens a draft; `pr:create` and `pr:reply` accept title, body and answer
  files directly in the ignored directory `.pr-text/`, so `pr:verify` no longer refuses the worktree because of them (spec
  github-route, AC-23 and AC-24).
- The startup hook of a cloud session completes the git history of a shallow clone (spec cloud-toolchain-zelfherstel, AC-14).
- The pgTAP lists have a kit part and an app part (spec kit-and-app-parts, ticket 51): own functions, security exceptions, insert and delete probes and tables with a period are rows in `db/tests/app/*.psql`, which `functies.sql`, `security.sql`, `schrijfbaarheid.sql` and `purge_expired.sql` read with `\ir`. A row for a kit table or kit function is refused.
- The security suite has a kit part and an app part (spec kit-and-app-parts, ticket 51): own permissions, kit permissions for own roles and own MFA roles are in `test/security/app/oracle.ts`, own route classes, resources and samples in `test/security/app/resources.ts`, joined by `test/security/join.ts`. A row for a kit permission, route, resource or table is refused while the suite loads. `pnpm new:resource` prints its security lines for the two app files. No permission or behaviour changes.
- `/design-system` and the UI barrel have a kit part and an app part (spec kit-and-app-parts, ticket 51): the kit exports in `src/web/ui/kit.ts`, which `src/web/ui/index.ts` passes on, and own examples in `src/web/features/app-examples/examples.tsx`, shown in the tab `Eigen onderdelen`. `check:catalogus` refuses an own export with the name of a kit export, and a core component that `kit.ts` does not export. `eslint-suppressions.json` in the starter only lists files that are in it. No behaviour, text or permission changes for an app without own examples.
- The kit tests no longer lean on the app's home page, theme, texts or resource names (spec kit-and-app-parts, ticket 51). New: `e2e/kit-shell.spec.ts` checks the shell on `/design-system`. The kit specs in `e2e/` read `copy` and `errorTexts` in force, so `src/web/copy/errors.ts` is now an app file that the kit imports. The tests that need the template's theme stay in the template. `test/rails/new-resource*.test.ts` use resource names with the prefix `kit-probe-`. `test/setup/metrics-watch.test.ts` no longer fails in an app, which has no role gate, and `session-roles.test.ts` and `role-switcher-roles.test.tsx` hold when the app adds a role, and `e2e/compound-input-controls.spec.ts` when it sets a density. The golden path says how to write a create on a table with column grants.
- The shared registers have a kit part and an app part (spec kit-and-app-parts, ticket 51): `design-system:read` is in `src/core/shared/permissions.ts`, the texts of `/design-system` in `src/core/web/copy/design-system.ts`, the kit id columns in `scripts/db/kit-ids.json`. Behaviour, texts and permissions stay the same.
- `pnpm check:migrations` refuses an insert with `on conflict` (also `do nothing`) or with `select` inside the R-DB-17
  `no force` window on `app.retention`: only `insert into app.retention [(…)] values (…)` is allowed there, so a
  migration cannot change an existing retention period (spec migratiepoorten, AC-5; `scripts/kit/check-migrations.mjs`).
  Such an insert with a `\`, a `$` or `;` outside a string, or a quoted name other than `"name"` is refused too
  (fail-closed).
- `pnpm check:migrations` accepts between `alter table app.retention no force row level security;` and the closing
  `force` only `insert into app.retention [(…)] values (…)` with literal values (`'…'`, `null`, `interval '…'`) and no
  comment, so a migration cannot change an existing retention period there (no `on conflict`, `select`, `returning`,
  function call or escape string). The window is read with a lexer that follows Postgres, so a nested comment or a `$`
  in a name no longer hides a statement (spec migratiepoorten, AC-5; `scripts/kit/check-migrations.mjs`).
- CI runs `gate:slow` in six parts instead of four (spec `docs/template/specs/ci-in-delen.md`, Werking 4; ADR 0076 point
  4): `test:db 1/2`, `test:db 2/2`, `ui:check 1/3`, `ui:check 2/3`, `ui:check 3/3` and `check:snapshot`. `UI_DEEL` now
  takes `1/3`, `2/3` or `3/3` (`playwright.config.ts`); the new `DB_DEEL` (`1/2` or `2/2`) passes `vitest --shard` to the
  int runner (`compose.yaml`), and `scripts/runner.sh` runs pgTAP only without `DB_DEEL` or with `1/2`. Without either
  variable everything runs, as before. The required check `gate:slow` keeps its name.
- CI runs `gate:slow` in four parts again: `test:db`, `ui:check 1/2`, `ui:check 2/2` and `check:snapshot` (spec
  `docs/template/specs/ci-in-delen.md`, withdrawal note; ADR 0076 point 4). The six-part split from earlier the same day
  is withdrawn because it did not shorten the PR wait. `DB_DEEL` no longer exists and `UI_DEEL` takes `1/2` or `2/2`
  again.
- `pnpm pr:log <nr>` shows the closing list of a red `early-tests (unit)` job, before the causes of vitest
  (spec ci-log point 10). A failed teardown next to a red test keeps the excerpt.
- `pnpm pr:log <nr>` shows per red CI job the cause with its `file:line` when every red tool is recognised completely;
  otherwise it keeps the lines around each error (`scripts/kit/ci-cause.mjs`, spec ci-log point 10).
- `pnpm pr:verify <nr> --watch` prints only the checks that change state and one `Result:` line
  (`scripts/kit/pr-verify.mjs`, spec ci-bewijs/AC-9 and AC-10). Without `--watch` the output is unchanged.
- `feiten.mjs` also warns that the project hooks do not run when only the file of events without a session id is recent (spec `bewaking-zichtbaar`, AC-2). New tests hold the refused words
  of the role gate in several written forms, and the names of MCP tools against the role gate, the call count and the starter guard. The role gate itself does not change.
- An AC counts as built only when a test file from its own `Test:` field names its id; a sample string, comment or
  cross-reference in another test file no longer builds it. An AC without such a field is built by any test file, as before.
  `pnpm ratchet` also refuses a spec that a PR builds while it is still `proposed` (`docs:<spec>:proposed-built`), except a
  template spec in an app (spec `gebouwd-zonder-nummer/AC-31` to `AC-35`, lessons #1247 and #1138).
- `pnpm app:init` writes the English origin sentence `Built on [<repo>](https://github.com/<repo>).` as line 3 of the
  app's `README.md`, instead of the Dutch one (spec english-conversion-docs, deel W; `scripts/kit/app-init.mjs`). An
  existing app keeps its README line; nothing reads it back.
- The output of the kit scripts from `scripts/kit/ac-dekking.mjs` to `scripts/kit/conflictmarkers.mjs` is English
  (spec english-conversion-strings, part H): check messages of `check-docs`, `check:migrations`, `check:secdef`,
  `check:roadmap`, `check-core`, `check:catalogus`, `check:schillen`, `bijhalen.mjs`, `check-toolchain.mjs` and the
  others. Parsed words, config keys, script and flag names stay as they are until phase 8.
- `pnpm app:init` writes the `docs/app.md` skeleton with English headings ("What the app is", "Provider and host",
  "Roles", "Terms", "Own commands and pitfalls") and the `CHANGELOG.md` line `- Started from template v<version> (<sha>).`
  An existing app keeps its own `docs/app.md`.
- `.github/CODEOWNERS` has an English header. When updating: regenerate it with
  `node scripts/kit/codeowners.mjs --schrijf` if the merge conflicts on it.
- A violation key that carries its message (`docs:paden:<glob>:<message>`, `docs:gates-app:<message>`,
  `docs:app-md:<message>`) changes with the text. When updating: an app that kept such a key in `.kit/baseline.json`
  fixes the violation instead of carrying the old key.
- The kit scripts from `new-resource.mjs` to the end of `scripts/kit` print their messages in English (phase 6 of the
  English conversion, spec `english-conversion-strings`, part J): `pr:merge`, `pr:resolve`, `pr:verify`, `pr:log`,
  `template:release`, `template:status`, `ratchet`, the toolchain preflight (`✗ toolchain missing`), `new:resource`,
  `nieuwe-app.mjs` and the rest. `template:release` writes the release subheadings `### Added`, `### Changed`,
  `### Fixed`, `### Removed`, `### Documentation` and `### When updating`; fragments keep being read in both languages.
  The files `pnpm new:resource` generates carry English comments; its UI texts in `src/web/copy/ui.ts` stay as they
  are (spec `ui-language`).
- The messages of the setup, runner and CI scripts (`scripts/*.sh`, `scripts/*.mjs`, `scripts/db/`), the ESLint and
  dependency-cruiser rule messages, the workflow annotations and the Renovate descriptions are English (spec
  `english-conversion-strings`, part V). Names, flags, keys and paths keep their Dutch form until phases 7 and 8. The
  session-start hook reads the doctor's stack line in English and in Dutch.
- The spec templates are English: `docs/specs/_template.md`, `docs/specs/_mini.md` and the skeleton of
  `pnpm new:resource` (`scripts/kit/templates/spec.md.tmpl`) use the English headings (`## Goal` … `## Open questions`),
  `status: proposed`, `template: mini`, `Test:` with `(new)` and `n/a — reason` (spec
  `english-conversion-strings`, part Y). The readers (`spec-koppen`, `ac-toets`, `check-docs`, `new:resource`) keep
  reading the Dutch forms, so existing specs stay valid.
- The ADR template (`docs/adr/_template.md`), the design mapping template (`docs/ontwerp/_template.md`), the PR
  template (`.github/pull_request_template.md`) and the lesson issue form (`.github/ISSUE_TEMPLATE/leerpunt.yml`) are
  English (spec english-conversion-strings, part Z; ADR 0116). New ADRs, mapping documents, PR bodies and lessons get
  English headings, labels and options: `Status: accepted`, `## Decision`; `## Source` to `## Deliberately left out`;
  `## In plain words` to `## Checklist` with the PR section `## Lesson` and the line form
  `- #<nr>: step <…>; evidence <…>`; the form fields `Kind` to `Earlier` with English kinds and places. The label stays
  `leerpunt` and the form keeps its file name until phase 8.
- The readers keep reading both languages, so existing Dutch ADRs, PR bodies and lesson issues stay valid:
  `scripts/kit/leerpunt.mjs` now also reads an English issue form (`leesSjabloon` returns its labels and options in
  their Dutch form), and the PR section, issue headings, kinds and places are read in both languages as before.
- When updating: nothing to do for existing documents. An app that copied the Dutch skill text of `opleveren` step 8
  gets the English CLI block with the update of `.claude/skills/opleveren/SKILL.md`.
- `GET /api/accounts` uses English sort values `newest`, `oldest`, `name-asc` and `name-desc`, without an alias for the
  old Dutch values (spec lijstpagina, AC-24 and OV-10; ADR 0116; `src/shared/contracts/accounts.ts`). An old value as
  `sort`, or a cursor made with an old sort value, now gives `VALIDATION`; a bookmarked URL with an old value falls back
  to the default sort `newest`. The SPA, routes and tests of the template follow in the same change.
- `GET /api/me`, `PATCH /api/me` and `GET /api/me/sessions` use English field names, without an alias for the old Dutch
  keys (spec eigen-account, AC-15 and OV-10; ADR 0116; `src/shared/contracts/me.ts`). The old key `naam` in
  `PATCH /api/me` now gives `VALIDATION`. The SPA, routes and tests of the template follow in the same change.
- `pnpm pr:verify <nr>` now prints, after green CI, the shadow hits (`schaduw: <naam>: <treffer>`, ADR 0106) from the
  logs of the `gate:fast` parts on the PR head SHA, or why they are unknown; the exit code stays 0
  (`scripts/kit/pr-verify.mjs`, spec `schaduwmodus` AC-22).
- The `reviewer` agent answers every non-zero line of the `## Signals` block with `Omzeiling: geen` or
  `signal file:line` (new step 7 in `.claude/agents/reviewer.md`); a real circumvention stays a blocking finding until
  the owner approves it in a PR comment or review, and only then the main session runs `pnpm pr:merge`. The manual
  evasion list (the `testChangeRisk` bullet) leaves `docs/operations/review-checklists.md`, which gets one signals line;
  the block does not replace the review (spec `reviewer-signals`, ticket 23).
- `pnpm pr:merge` accepts `refused then retried: not measured` when that line reads `unknown (no measurement data)`, only
  on a PR that changes only documents (Markdown under `docs/`, outside `docs/operations/`) and prints what was not
  measured; on every other PR the owner lands it (spec `signal-answers` AC-15 to AC-18, ADR 0123).
- The delivery skill stops after the CI loop when the task says the PR never lands (such as the baseline task), instead
  of moving on to merging. `agent-doorloop.md` gains "E2E in the cloud": without docker the CI job `ui:check` is the e2e
  evidence, not a run with the cloud container's own browser.
- `pnpm meting --branch` counts `ci-rondes` once per head SHA instead of once per workflow run, so one push that starts
  several workflows is one CI round; a run without a head SHA counts on its own (`scripts/kit/meting.mjs`, owner
  decision 2026-12-21 in `docs/operations/token-baseline.md`, defect 12). `retro.mjs` still counts each run.
- `permissions.deny` in `.claude/settings.json` and `starter/.claude/settings.json` refuses only writes to `check-runs`:
  `gh api` with `-X`, `--method`, `-f`, `-F`, `--field`, `--raw-field` or `--input` before, between or after a
  `/check-runs` endpoint; a field value that merely contains `check-runs` is not refused. A read such as
  `gh api "repos/{owner}/{repo}/commits/<sha>/check-runs" --jq .total_count` is no longer refused
  (`docs/operations/token-baseline.md`, run 3; agent-recepten/AC-9). `statuses` stays fully refused.
- The `gh api` rules in `permissions.deny` of `.claude/settings.json` name the endpoint instead of a bare word
  (agent-recepten/AC-9). Merging (`*/merge*`, `*/auto*merge*` and the GraphQL merge mutations), commit statuses,
  check runs and PR reviews stay refused. A word in a PR title or body, or a read filter such as `--jq .merged_at`, no
  longer is.
- `gate:fast` now shows the hits of a shadow check (`schaduw: <naam>: <treffer>`, ADR 0106) under a green ratchet, as it
  does for `⚠ ` lines, so they are in the CI log and not only in the job summary (`scripts/kit/gate-fast.mjs`, spec
  `schaduwmodus`).
- `pnpm pr:merge` counts `Circumvention: none` for `refused then retried: unknown (no measurement data)` as "not measured":
  a docs-only PR lands with the notice, every other PR is refused and the owner lands it (spec `signal-answers` AC-15, ADR
  0123).
- The role gate (`rails/hooks/lib/rolhek.mjs`) and the starter guard (`starter/hooks/guard.mjs`) refuse deleting a
  repository, through `gh repo delete` or a `gh api` DELETE (spec gh-endpoint-form, AC-31 to AC-36). The starter guard
  also refuses a write to `repositories/<id>`, as it does for `repos/<o>/<r>`.
- The role gate (`rails/hooks/lib/rolhek.mjs`) and the starter guard (`starter/hooks/guard.mjs`) refuse a `gh api` write
  that can set labels on one issue or pull request, or that carries a branch name `gh` fills in after the check
  (spec gh-endpoint-form, AC-19 to AC-30). The starter guard now reads an endpoint in the same normal form as the role gate.
- The integration pattern guards three rules by itself (spec `koppelingsregister`, AC-11 to AC-27). `integrations.client` refuses `appEnv` `local` or `test` when the process runs with another `APP_ENV`. A client without `write` in `direction` only reads: `GET`, `HEAD`, or a `POST` with `onlyReads: true`. `path` in a call must be a literal type. An adapter whose search is a `POST` has to add `onlyReads: true`.
- In the template the main session may land a text change of nine ordinary skills itself with `pnpm pr:merge`: `ownSkills` in `.claude/gates.json`, checked by `scripts/kit/own-skills.mjs`
  (ADR 0129, spec land-own-skills). Only the text, with one changelog fragment, trial runs and a recorded approval. An app does not get this: there the owner still lands every change under `.claude/`.
- The role gate reads a `gh api` endpoint in one normal form before every check (spec gh-endpoint-form,
  `rails/hooks/lib/rolhek.mjs`): percent escapes, dot segments, repeated or closing slashes and full URLs get the same
  answer as the plain spelling.
- A writing call, or a subagent's read, with a `..` segment or a closing `.` in the path is refused as unreadable.
- `pnpm pr:merge` lands a PR only when the stop hook of the agent `reviewer` recorded an approval of exactly the head
  (spec reviewer-verdict). The report ends with a line `Verdict: …`; the record is in
  `<git common dir>/werkstraat/verdicts/`. It stops mistakes, not a forged record. Only a docs-only PR from a clone where the
  hooks never ran still lands without a record, with a printed notice.
- The role gate refuses starting `werkstraat.mjs subagent-stop` by hand.
- The `## Signals` block of the review package has a line `test titles lost`: every test that the branch renames, removes or switches off, with its title
  (`scripts/kit/lost-titles.mjs`, spec signals). `pnpm check:brief` refuses a PR with `Route: full` without a brief or a spec under `## Spec`.
- The outgoing client refuses `X-HTTP-Method-Override`, `X-HTTP-Method` and `X-Method-Override` in its fixed `headers`, for every integration (spec `uitgaande-client`, AC-17). An app that sets one of them does not start until it is removed; send the real method instead. Every refused header now also counts with `_` for `-` (`Content_Type`, and all that starts with `proxy_`).
- The agents `architect`, `developer` and `tester` have one text for template and app, with only what the role needs; what differs stands in their last section
  `## In this repository` (spec shared-agents). In an app they now also stop with `NEEDS_CONTEXT` instead of guessing, and report under fixed headings.
- The agent `docs` is gone: it was not used. Docs go along with the change; a larger cleanup is work of the main session.
- The reviewer, in template and starter, looks once more with the question how a change breaks, and reports what it cannot show as a question instead of a finding. A question that would block if true blocks until the reviewer has
  judged the answer. On ultra two extra readers go first: swallowed errors, and tests that prove nothing (`.claude/review/`). Who fixes a finding reports one line per finding: `fixed`, `partly` or `not`, with the cause.
- The skill `opleveren` is now `deliver`, for the template and every app: a short core with the order, the stop rules and what counts as green, and separate files for
  the PR and CI, landing, cleanup and lessons, read only when needed (`.claude/skills/deliver/`). An app has its own four files with its own commands and landing rules.
- Every PR has a proof block under `## Evidence`: what was checked, with the output that shows it, and what was not checked and why.
- `pnpm ratchet` refuses the old name of a renamed skill in living texts and names the new one (channel `old-skills`, rows of kind `skill` in `.kit/rename-map.json`).
- Every endpoint that Better Auth registers is on the open list (`OPEN_ENDPOINTS`) or closed (spec eigen-account, AC-31 and
  AC-32; `src/core/api/auth/options.ts`). The unused endpoints are now closed, and an update of Better Auth that adds,
  renames or removes one makes `src/core/api/auth/endpoints.test.ts` fail.
- The server checks its mail and environment settings at startup (spec create-server, AC-14 to AC-17;
  `src/core/api/env.ts`): outside `local`/`test` `SMTP_URL` must be `smtp:` or `smtps:` with a host and without a query or
  fragment, and mail goes out only over TLS; `NODE_ENV=production` refuses `APP_ENV` `local` and `test`; the new optional
  `MAIL_FROM` sets the sender (default `no-reply@<host of APP_ORIGIN>`).
- `admin:create` uses the same sender and demands TLS to every mail server that is not local (spec accountbeheer,
  accounts/AC-44 to AC-46).
- The account module starts in core (spec account-module, ADR 0124, ticket 53). `GET /api/me`, the account list and the ten account contracts are in `src/core` and the app registers them: `src/shared/account.ts` (paths and contracts) and `createAccountApi` in `src/api/app.ts`. The permissions `me:read`, `accounts:read`, `accounts:invite` and `accounts:manage` and the limits `ACCOUNTS_PAGE_SIZE` and `MAX_NAME_LENGTH` are kit rows now. HTTP paths, error codes and texts do not change.
- The account list screen with its dialogs, `useMe`, `useLogout`, the session part of the guard and the screen texts are in core too (`src/core/web/account/`, `src/core/web/copy/account.ts`). Behaviour, focus order and texts do not change. An app no longer edits these screens; it changes a text in `src/web/copy/ui.ts` and a path in `src/shared/account.ts`.
- The lint rule `route-guard` also accepts the thin route file of a module screen.
- `pnpm new:resource` refuses a name that a text group has in any file of `src/core/web/copy`.
- Core has its own generated schema, `src/core/api/db/schema.ts`, with the kit tables from `scripts/db/kit-tables.mjs`; `src/api/db/schema.ts` re-exports it and holds the other tables (spec account-module, ticket 53). Existing imports keep working. The layer and lint rules also cover the folders of the account module.
- `pnpm pr:merge` refuses a PR on route ultra and a PR without exactly one line `Route: <lite|full|ultra>: <reason>` in its
  description (spec minimum-route; ADR 0126). The PR template has the line.
- `pnpm pr:preflight [lite|full|ultra]` takes the route and names the owner for ultra.
- `CLAUDE.md` and the notice of the reviewer hook name `node scripts/kit/reviewpakket.mjs` with the required
  `--route "<route>: <reason>"` (spec signal-answers).
- `node scripts/kit/feiten.mjs route <path>…` prints the lowest allowed route for paths, with the reason per path and what only a
  reader can judge. `node scripts/kit/reviewpakket.mjs --route "<route>: <reason>"` puts it next to the chosen route; the reviewer
  blocks a route below it, and `pnpm pr:merge` refuses an ultra minimum and a route line lower than the reviewed one
  (spec minimum-route; ADR 0126).
- The `## Retro` block of a PR ends with a short form (was it needed, what to do better, what the numbers miss, signal
  lines), and what was not measured says so instead of zeros. The PR template has the heading (spec `retro`).
- `node scripts/kit/signal-search.mjs <name>` finds a signal in merged PRs and open lessons. A lesson issue only at the
  second occurrence, or at once in the cases of ADR 0127; the lesson step of `opleveren` is shorter and runs while CI runs.
- `pnpm issue:leerpunt create` and `update` refuse a title or body that does not follow the lesson form.
- `scripts/kit/signal-search.mjs` and `scripts/kit/retro.mjs` run outside the Bash sandbox (`.claude/settings.json`).

### Fixed

- Delete account (spec `privacy` part C step 2, privacy/AC-20): `app.delete_account` checks `app.is_mfa_admin()` again
  after the last-admin lock, with the same `FORBIDDEN` (42501). A call that waited for the lock while another request
  deleted its actor or removed its admin role now stops there instead of deleting the target; in the database the losing
  side of two admins deleting each other gets `FORBIDDEN` instead of `LAST_ADMIN` (privacy/AC-15). Core migration
  `db/migrations/20261209120000_delete_account_recheck.sql` (`create or replace`, same signature; owner and grants stay).
- An AC id may carry one lowercase letter suffix (`<ns>/AC-5b`): AC coverage, `feiten specs`, `ac-toets`, `check-docs`,
  `ac-tekst` and the English-conversion tools read it as one id, sorted after `AC-5` and before `AC-6`. Before, such an
  AC was invisible to coverage. One shared fragment in `rails/hooks/lib/ac-id.mjs` (spec
  `gebouwd-zonder-nummer/AC-30`).
- When `git diff --quiet HEAD` fails with a git error (a status other than 0 or 1, for example an unreadable object)
  on `origin/main`, the gates that compare against main are now red (most of them with git's stderr) instead of
  comparing HEAD with itself and passing (spec `gate-basis`, AC-10; `scripts/kit/basis.mjs`).
- `pnpm check:toolchain` now fails with exit 2 on an empty Node release list or an npm `time` without a stable
  version, instead of reporting green (spec `toolchain-bewaking` AC-8, `scripts/kit/check-toolchain.mjs`, #1305).
- `toCsv` and `ExportCsvButton` also neutralize a formula start behind a leading run of whitespace, zero-width, soft
  hyphen or bidi characters, and the fullwidth (`＝＋－＠`) and small-form (`﹦﹢﹣﹫`) look-alikes: the cell or header
  gets an apostrophe in front of the original value (spec csv-export, AC-13; `src/core/web/ui/csv.ts`).
- An expired session leaves for the sign-in screen, also from a form with unsaved changes; before, the warning about those
  changes kept the form on screen (`leaveExpiredSession`, `src/web/lib/router.ts`). An app with its own `src/web/main.tsx`
  calls that function in `onUnauthenticated`.
- `pnpm format` now runs `scripts/kit/format-check.mjs --write`, with the same file selection as `pnpm format:check`:
  an unreadable untracked overlay (such as the cloud sandbox's `.bashrc` or `.mcp.json`) is skipped and named on
  stderr instead of failing the run, and an unreadable tracked file still fails. Before, `pnpm format` piped
  `git ls-files` into `xargs prettier --write` and failed on those overlays (issue #1307).
- The role gate treats `node scripts/kit/format-check.mjs --write` and `pnpm format:check --write` like `pnpm format`:
  the main session is asked for approval and subagents are refused (`rails/hooks/lib/rolhek.mjs`).
- The strict ratchet channels `glossary` and `old-rids` now read file names correctly when a user's git config sets
  `diff.noprefix`, `diff.srcPrefix` or `diff.dstPrefix`; before, those settings gave wrong file names and red hits in
  excluded files such as `docs/glossary.md`. Both channels share one diff with explicit prefixes (specs
  english-conversion-tools AC-17 and english-conversion-expand AC-29, `scripts/kit/glossary.mjs`, `addedLinesSince`).
- The skills `spec`, `migratie`, `nieuw-route` and `nieuwe-koppeling` and the agent `architect` name the spec status `approved` and the label `Recommendation:`, as the spec templates do.
  R-WORK-08, `docs/dod.md`, `docs/gouden-pad.md` and `docs/operations/agent-doorloop.md` use the same words; the Dutch words are still read.
  The stop at `personal-data` in `nieuwe-koppeling` gives its current reason, and the path rules in `.claude/rules/` no longer name the build steps something came from.
- `scripts/kit/pnpm-installeer.mjs`: a SIGINT, SIGTERM or SIGHUP that arrives before pnpm starts or right after it stops no
  longer leaves a `pnpm-setup-` directory behind; the signal handlers now cover the whole lifetime of the base directory
  (spec `pnpm-sandbox-installatie`, AC-9).
- The local and CI database runs exactly the Postgres patch that `db/docker/Dockerfile` names, now 17.12 (R-DB-18). Installing pgTAP used to
  upgrade the server silently. The same patch is the minimum for staging and production (R-PROV-05, `docs/operations/rollen.md`).
- `pnpm check:migrations` and `pnpm check:secdef` take only what dbmate takes for a down marker. A line such as
  `-- migrate:downx` fails, and the SQL after it is checked as the up section it is (spec migratiepoorten, AC-14).
- `pnpm check:roadmap` reports a `docs/roadmap.md` or `docs/roadmap-archief.md` that git cannot read on the base, instead of
  treating it as missing (spec roadmap, AC-19).
- The strict checks of `pnpm ratchet` that compare with the base (fragment and changelog retention, shrink check, AC
  coverage) report a failed git read as a violation instead of treating it as "no change" (lesson #1171).
- The pre-push hook refuses a push when the branch, HEAD or an outgoing ref moved while the gates ran, or when a pushed
  branch is not the commit that is checked out (`scripts/kit/push-drift.mjs`, issue #1517). Pushing another branch than the
  one checked out therefore needs a switch or a worktree first; tags and deletions still go through. The hook now always
  runs the gates, also for a tag or a deletion from a checkout equal to `main`, where lefthook skipped them before.
- `docs/operations/recepten.md` has search forms that pass the role gate for words such as `merge` (issue #1118).
- The recipe card shows how the main session checks which files a helper changed, and the developer and docs agents stop
  after a refused write instead of trying another tool (issues #1106 and #1389).
- A test run started without pnpm (such as `node_modules/.bin/vitest`) no longer empties `node_modules/.bin` of the checkout: `test/setup/git-env.ts` switches off the install that pnpm does before a command in a
  fixture. Is a checkout already damaged, then `node scripts/kit/worktree-install.mjs` repairs it in a worktree or the cloud, and
  `scripts/bootstrap.sh` in the main checkout.
- The role gate also allows `delete_trigger` when `own_check_in` arrives as the string `"true"`, which a session with an older
  tool schema sends, and replaces it by the boolean (spec `cloud-netwerkvorm` point 10).
- The port tests of `pnpm dev` no longer fail now and then: `vrijePoort()` in `test/scripts/nieuwe-app-kit.ts` never hands
  out the same port twice in one test file, so an occupied and a free port are always different.
- Node 26.15.1 (`mise.toml`, `Dockerfile`, `compose.yaml`): Node 26.15.0 could stand still at the end of a process,
  which kept test jobs busy until their time limit (`test/scripts/node-exit-hang.test.ts`).
- The advice for reading a CI job log no longer asks to save it under `$TMPDIR`, which needs a redirect the role gate refuses: a long log is read
  from the file the Bash tool saves (spec `github-route` AC-25; the card row "Log of a job" in `docs/operations/recepten.md` and the refusal of
  `pnpm pr:log` in `rails/hooks/lib/rolhek.mjs`).
- After sign-in the user goes back to the page they came from, also when its path starts with the text of the login path: with login `/in` that page can be `/instellingen`. Before, such a user landed on the start of the role. The login page itself, everything below it and another origin are still refused (spec account-module AC-39 and AC-39a, `src/core/web/account/session.ts`).
- The starter guard reads the assignments of `env` and `sudo` with any name, and a brace list as the words bash makes of it. It refuses a
  word around a launcher, a tool name of `mise exec` and an option of `find` that is not literal. Both guards refuse a word with `=` after
  `sudo --` (spec `docs/template/specs/gate-launchers.md`, AC-21 and AC-24 to AC-26).
- The starter guard reads a word with a variable also as bash runs it when that variable is empty. It refuses a computed value such as
  `${X:-a}` in a command that reads files, and asks about a variable that the same command sets (spec
  `docs/template/specs/gate-launchers.md`, AC-27).
- Both guards refuse several forms of a text over more lines that the shell can end elsewhere than the guard does. Put quotes around the delimiter of a
  here-document (`<<'EOF'`) and write an operator on one line (AC-27, AC-28).
- The role gate reads past the options of a launcher (`env -i`, `nice -n 5`, `timeout 5`, `setsid`, `flock` and the others in
  `rails/hooks/lib/shell.mjs`), so a command behind it gets at least the verdict of the command itself
  (spec `docs/template/specs/gate-launchers.md`). A launcher option outside that table is now refused for every role, the
  reviewer gets no launcher with an option, and a network command behind `timeout` no longer passes the network-form rule.
- A failed logout shows the error and keeps you on the page, with the cache intact
  (`src/web/features/session/queries.ts`).
- A failed background refresh keeps what `AsyncView` shows, with typed input, also on a 429
  (`src/core/web/ui/async-view.tsx`).
- Blocking, deactivating, unblocking and activating under a status filter keep the dialog, its error and the focus when
  the row leaves the list (`src/web/features/accounts/account-status-dialog.tsx`).
- The invite dialog cannot be closed while it submits; an upload that fails after its dialog was closed shows a toast
  and never closes a newly opened dialog.
- "Meer laden" is busy instead of disabled, so the focus stays on the button.
- Another user in a second tab clears the cached data and forms of the first tab and runs the route guards again
  (`src/web/lib/session.ts`, `src/web/features/layout/app-layout.tsx`).
- Uitnodiging intrekken (spec `accountbeheer-uitbreiding`, accounts/AC-15): `revokeLocked`
  (`src/core/api/auth/revoke-invitation.ts`) wist nu eerst de open `reset-password:*`-tokens en zet daarna de user-rij op slot
  (`for update`), in dezelfde volgorde als accepteren. De omgekeerde volgorde gaf bij gelijktijdig intrekken en accepteren een
  deadlock op applicatieniveau die pas na `statement_timeout` brak; de uitkomsten (`revoked`, `active`, `not-found`) blijven
  gelijk.
- A tab lets go of the previous user when someone else signs in through another tab, also an admin without two-step
  verification: it shows the sign-in screen without that user's data or path (`src/web/features/layout/app-layout.tsx`,
  `src/web/lib/session.ts`, #1657).
- Messages disappear on another user and when the signed-in layout goes away, and an upload that ends after that shows
  none (`useToast().clear`, `src/core/web/ui/toast.tsx`).
- `AsyncView` keeps the notice of a failed next page or refresh while a new fetch runs
  (`src/core/web/ui/async-view.tsx`).
- A busy button is dimmed like a disabled one (`src/core/web/ui/button-recipe.ts`).
- The role gate also refuses the GraphQL mutation that puts a PR in the merge queue (`enqueuePullRequest`), for every role and also through `curl` (spec
  `rolhek-aanvalscorpus`, AC-6 to AC-8, #1754). A shell command that only names it, such as a search, is refused too: use the Grep tool.
- `scripts/kit/github-evidence.mjs` (`ZONDER_BIN`, used by `pnpm pr:verify`, `pr:log`, `pr:merge`, `pr:resolve` and
  `db:generate --van-pr`) now keeps only absolute PATH entries without `node_modules/.bin`: an empty or relative entry
  (`::`, `.`, `bin`) means the working directory, so a `gh` planted there can no longer supply the GitHub responses.
  If no entry is left, PATH is left out instead of empty (spec `ci-log`).
- `bijhalen.mjs main` and `volg` accept an untracked file that is byte for byte equal to its target, and name it under
  `Taken over`. A plain `git merge --no-commit origin/main` that breaks off on a read-only path under `.claude/` leaves
  main's new files untracked; the script used to refuse until they were removed by hand. A file that differs stays a
  refusal (spec `bijhalen/AC-15`, issue #1248).
- `toCsv` and `ExportCsvButton` also neutralize a formula start behind any other default-ignorable character (Unicode
  property `Default_Ignorable_Code_Point`), such as the invisible operators (U+2061 to U+2064), variation selectors, the
  Mongolian free variation selectors and the Hangul fillers: the cell or header gets an apostrophe in front of the original
  value (spec csv-export, AC-13, OV-8; `src/core/web/ui/csv.ts`, issue #1397).
- `toCsv` and `ExportCsvButton` also neutralize a formula start behind the Arabic letter mark (U+061C), the Mongolian
  vowel separator (U+180E), the combining grapheme joiner (U+034F) and the tag characters (U+E0000 to U+E007F): the cell
  or header gets an apostrophe in front of the original value (spec csv-export, AC-13, OV-7;
  `src/core/web/ui/csv.ts`, issue #1365).
- `pnpm ui:check` starts the Vite dev server with `--no-turbo-fast-api-calls`: in the runner image V8 could abort it
  ("Lazy deopt after a fast API call with return value is unsupported") and every later e2e test then failed. The
  design-system axe test in `e2e/design-system.spec.ts` gets a 90 s timeout instead of 30 s (lesson #1119).
- When `git ls-files` fails, `pnpm format:check` now names the cause in its error: git's own stderr (for example "not a
  git repository") or the spawn error (for example `ENOENT` when git cannot be started), and prints only that message
  with exit 1 instead of a stack trace (`scripts/kit/format-check.mjs`).
- `pnpm format:check` skips an untracked path that is not a readable regular file, such as the overlays a cloud sandbox
  lays into the worktree root (`.bashrc`, `.mcp.json`, `.claude/commands`), and names them on stderr; before, Prettier
  failed on them and no push from a cloud session passed gate:fast. A tracked path is always checked
  (`scripts/kit/format-check.mjs`, lesson #1219).
- `scripts/kit/github-evidence.mjs` (used by `pnpm pr:verify`) now reads `gh` with a PATH without `node_modules/.bin`
  (`ZONDER_BIN`, moved there from `pr-merge.mjs`), so a planted `gh` there cannot supply the GitHub responses. Job logs
  are normalised in one place (`logLines`: BOM, `\r` and the strict GitHub timestamp dropped) for `pr:verify`, `pr:log`
  and `db:generate --van-pr`; a first word that only ends in `Z` is no longer cut off.
- `pnpm check:invariance` under kind `strings` no longer reports Prettier side effects of a translated literal: a
  trailing comma before `)`, `]` or `}` added or dropped by a reflow, and a switch between `'…'` and `"…"` of a plain
  string literal. Array holes, a switch to or from a template literal and every other token stay red (spec
  english-conversion-strings, Check rule 1, `scripts/kit/invariance-tokens.mjs`).
- Concurrent invitation acceptances can now finish even when all auth connections are occupied by those requests
  (`src/core/api/auth/auth.ts`, spec accountbeheer-uitbreiding, accounts/AC-28). A busy guard returns HTTP 503
  with `AUTH_BUSY` and keeps the link valid.
- A lesson closed from a cloud session with `opgelost: #<pr>` no longer gets `leerpunt-zonder-bewijs`: the closing
  line that such a session adds to every comment is ignored (spec `leerlus-bewijs` AC-20).
- `pnpm meting` skips the `Signals` metrics lines of the reviewer stop, as it skips `Refusal` lines: they are no hook
  events and change no number of the overview (spec `signal-answers`, AC-14).
- `node scripts/kit/retro.mjs` counts one CI round per head SHA, as `pnpm meting --branch` does, instead of one per workflow
  run (spec `retro`, AC-2).
- Events without a session id no longer count as a measurement in the retro block, the friction numbers, `pnpm meting` and
  `## Signals`, and a test run writes its metrics to a directory of its own; it fails when a test writes into the real one
  (spec `retro`, AC-7 and AC-8, lesson #1622).
- The reviewer agent (`.claude/agents/reviewer.md`) reads the review package `.reviewpakket/<branch>-<sha>.md` whose
  path the task gives; the main session makes it with `node scripts/kit/reviewpakket.mjs`, the reviewer does not run
  the script (R-WORK-11, `docs/operations/agent-doorloop.md`).
- `pnpm db:generate --van-pr` failed with "The sha256 ... does not match the job log" because the Actions log interleaves stdout and
  stderr per line (a pnpm `[ELIFECYCLE]` line landed inside the printed snapshot). `scripts/check-snapshot.sh` now prints the
  generated files as numbered base64 lines and `scripts/kit/snapshot-van-ci.mjs` reads only those; the sha256 check is unchanged.
- `.claude/agents/tester.md` quotes the role gate's refusal as "outside your role", the text the gate prints since
  part K of the English conversion, instead of the old Dutch "buiten je rol" (issue #1386).
- A blocked or deactivated account is no admin in the database, and the account functions check their actor again after
  the last-admin lock (spec `rollenregister`, AC-18 to AC-22;
  `db/migrations/20261223120000_admin_recheck.sql`).
- `withUser` and `withJob` no longer report success when Postgres answers the commit with a rollback, and the log of an
  unexpected database error holds its SQLSTATE again (spec `veilige-runtime-logging`, AC-5 to AC-9;
  `src/core/api/db/commit.ts`, `src/core/api/http/safe-error-log.ts`).

### Removed

- The starter command `pnpm check:policies` is gone: it never checked anything and always passed. The check that every
  policy has a pgTAP test by name runs in `pnpm test:db` (`test/datapad/policies.int.test.ts`; spec
  `starter-hollow-scripts`). An existing app has nothing to do.
- The CI job `leerpunt-bewijs` is removed, with `.github/workflows/leerpunt-bewijs.yml` and
  `scripts/kit/leerpunt-bewijs.mjs`; a PR no longer proves a lesson's test on the old code and its lesson lines are not
  checked. The section `## Lesson` with its evidence line stays (spec `docs/template/specs/leerpunt-bewijs-weg.md`,
  ADR 0078).
- Shadow mode is removed (spec `schaduwmodus-weg`; R-PRIN-13 and ADR 0106 are gone): `pnpm meting --schaduw` and the
  `Schaduw` metrics record, the register `.kit/schaduw.json` with its ratchet channels `schaduw-register` and
  `schaduw-termijn`, the `schaduw: ` hits in `gate:fast` and `pnpm pr:verify`, and the release refusal for a filled
  register. Nothing reads `.kit/schaduw.json` any more, so an app may delete it. The role gate no longer allows
  `pnpm meting --schaduw` as a read form; an old metrics line `Schaduw` is counted by `pnpm meting` as any other unknown
  event name.
- The exception for the advisory on `picomatch` (GHSA-fc5q-39xc-vjpf) in `osv-scanner.toml`: the scan no longer needs it.

### Documentation

- `docs/nieuwe-app.md`: the quoted messages with fixed wording that the setup agent says to the owner (the Phase 1
  question, the owner steps, the browser check and the Phase 10 done message) are literally Dutch again, as before the
  English translation of the setup docs; the explanation around them stays English (owner decision 2026-12-08, #1351).
- Runbooks for incidents (`docs/operations/incidents.md`) and for rotating `AUTH_SECRET` (`docs/operations/auth-key-rotation.md`).
  A new `AUTH_SECRET` alone locks out everyone with a second factor; the runbook uses the versioned secrets of Better Auth
  (`BETTER_AUTH_SECRETS`), pinned in `test/auth/key-rotation.int.test.ts`.

### When updating

- Run the new core migration `20261209120000_delete_account_recheck.sql` with your migrations and regenerate the schema
  (`pnpm db:generate`). An app test that expects `LAST_ADMIN` from the database for two admins deleting each other at the
  same time now gets `FORBIDDEN`.
- `.claude/settings.json` comes from the template; an app that added the `ask` rules for
  `new:resource`, `pr:log` or `pr:snapshot` itself keeps them until it removes them.
- An approved spec of the app with an AC item `<ns>/AC-<n><letter>` now counts that AC: without a test that names it
  as a whole word the spec drops from `gebouwd` to `deels`. Run `node scripts/kit/feiten.mjs specs` and add the test
  or withdraw the AC.
- `.kit/budget.json` is gone: on a conflict take the deletion, and drop a call of `check:budget --write` or `--json`. In
  an app the check only reports.
- A cell that starts with whitespace or an invisible character before `= + - @` (or a look-alike) now gets an apostrophe;
  update your own tests that pin such CSV output.
- Remove your own `gh issue` rules from `permissions.allow` in `.claude/settings.json`; they no longer release anything.
- Check your accounts: the app's own owner stands in `.github/CODEOWNERS` (starter app) or in `leerpunt.accounts` of `.claude/gates.json`, with both id and login.
- Rebuild the local database image once: `docker compose --env-file .env.local up -d --build --wait`. An old image can still run Postgres 17.11, without the
  security fixes of November 2026.
- Check the Postgres version of staging and production with `show server_version;`: it is at least 17.12.
- The template now has a `LICENSE` file (MIT) that covers the template, not your app. Delete the file when the update brings it in, or
  replace it by the licence of your app. Someone other than the copyright holder of the template keeps the MIT notice for the template part.
- Every new route or resource changes `test/security/app/resources.ts`, so the owner lands that PR.
- An own action in a workflow needs a full commit SHA instead of a tag.
- `pnpm ratchet` and `pnpm lint` can be red in your own tests. Set the number in `select plan(n);` to the number of
  assertions. Write an invisible code point as an escape. Use `expectAbsent` for a negative assertion with a named pattern,
  also in a table test of that pattern; for a `match(name)` or `exec(name)` that is no regex, put the result in a variable
  first.
- An app that already uses `BETTER_AUTH_SECRETS` checks its first secret and its version numbers before it deploys, otherwise the
  API does not start. Do not replace a refused secret or number on sight: that locks people out. The safe corrections are in
  `docs/operations/auth-key-rotation.md`, "The API refuses the value".
- Add the line `"account:recover": "node --env-file-if-exists=.env.local scripts/account-recover.mjs"` to the scripts in `package.json`.
- Own code that calls `account.auth()` no longer type-checks: import `auth` from `src/web/lib/auth.ts` in a screen with its own chunk, and use `useLogout` to sign out.
- The update turns red when an own layout or entry imports `src/web/lib/auth.ts` statically (`test/ui/bundle.test.ts`): use `useLogout` or a dynamic `import()`.
- The update can also turn red on `loginBovenEntry`: `/login` above the entry grows by about 13 kB, because the client is now in its own chunks. Measure it again with `test/ui/bundle-budget.test.ts` and raise the number in `src/web/bundle-budget.ts` with the reason in the PR, if needed.
- `src/web/bundle-budget.ts` belongs to the app, so its `entry` number stays as it is: lower it to 175 if the measured entry fits, so the client does not slip back in unnoticed.
- After the update the toolchain preflight asks for Node 26.15.1: run `scripts/bootstrap.sh`, in the cloud
  `bash scripts/cloud-setup.sh`.
- `leerpunt-bewijs` leaves `requiredChecks`. The owner runs `scripts/github-ruleset.sh <owner>/<slug>` from a checkout of
  the update branch before the merge (`docs/nieuwe-app.md`, template update step 10), otherwise the update PR waits for a
  check that never reports.
- An app from the starter: `scripts/kit/pr-merge.mjs` refuses a PR from a `release/template-v*` branch; the owner lands it in the GitHub UI.
- Delete the route file `accounts.ts` in `src/api/routes/`, with its import and its nine names in `src/api/app.ts`. With them the API does not start: `createApp` refuses the double routes.
- In `src/api/services.ts` let `AppServices` extend `AccountServices`, spread `createAccountServices(auth)` and drop the own `invitations` and `sessions.revokeAll`. Without this step nothing turns red, but the app keeps running its old copy and gets no later fix in core.
- Remove `ALREADY_ACTIVE`, `LAST_ADMIN`, `OWN_ACCOUNT`, `ACCOUNT_INVITED`, `ACCOUNT_BLOCKED` and `ACCOUNT_DEACTIVATED` from `src/shared/errors.ts`: with them the API does not start.
- Remove their texts from `src/web/copy/errors.ts`. An own wording goes in the second argument of `overrideTexts`; an old text left below the spread wins without an error.
- Read `CONTRIBUTING.md` and the forms in `.github/ISSUE_TEMPLATE/`, and change or delete what is not true for your app. People without write access can no longer open a blank issue.
- If your repository is public, switch on private vulnerability reporting (Settings, Advanced Security): the forms point to it.
- Add `export const IDLE_SIGN_OUT_SECONDS = 12 * 60 * 60;` to `src/shared/limits.ts` and pick the time of the app (from 300 up to
  and including 43200 seconds).
- Pass `sessionIdleSeconds: IDLE_SIGN_OUT_SECONDS` to `runServer` in `src/api/server.ts`; without that field the app does not
  compile.
- In `src/web/routes/_app.tsx` put `<IdleSignOut idleSeconds={IDLE_SIGN_OUT_SECONDS}>` around `AppLayout`, as a component with a
  name in `component:`.
- In `src/web/routes/login.tsx` let `beforeLoad` not look for a session with `sessie=verlopen`.
- An own way of signing in has to remove the key `app-last-input` from `localStorage` after success (`clearIdleKey`).
- An own app migration that is not merged yet can turn red. Write the safe form that the message names, or give a
  reason directly above the statement. Migrations already on `main` and unchanged template migrations are not checked.
- `admin:create` and `integration:switch` against a database that is not local or test now need a terminal of your own,
  outside an agent session (`ssh -t` over ssh), and migrations there too. A deploy job or script without a terminal is
  refused.
- A database URL there takes only the parameters `sslmode`, `sslrootcert`, `channel_binding`, `connect_timeout` and
  `application_name`, and a host name instead of a remote IPv6 address.
- `scripts/db-migrate.sh` now calls `scripts/db/migrate.mjs`: take `scripts/db/` along with it.
- `.kit/floor.json` needs all ten outcomes: on a conflict keep `agent-boundaries` and `data-access`. A branch or worktree
  with the old scripts refuses the new list until `main` is merged into it.
- `.claude/settings.json` comes from the template; an app that changed `permissions` itself keeps its own rows.
- Run the migration `20261210120000_audit_second_factor_reset.sql` before using `admin:create --reset-mfa`.
- `admin:create` now refuses when `APP_ORIGIN` or the database is not local and `SMTP_URL` points to a local mail server,
  and when `APP_ORIGIN` or `SMTP_URL` is missing or unusable. For a relay on the machine or a tunnel, put the full host
  name of the mail server in `SMTP_URL`.
- `admin:create --reset-mfa` now also ends open reset and invitation links; send a new one with `--reset-password`.
- A caller of `POST /api/auth/reset-password` that sends the token in the query (`?token=…`) must send it in the body:
  `{ token, newPassword }`. A token only in the query gives 400 `INVALID_TOKEN`.
- A caller of `POST /api/auth/two-factor/get-totp-uri` or `/two-factor/disable` for a user with TOTP on must use a
  session with strength `mfa`; otherwise the response is 403 `MFA_REQUIRED`.
- In `src/shared/account.ts` add `accountMailTexts: AccountMailTexts`, `{}` for the kit wording. Move an own wording of the invitation mail there: nothing reads the old mail file any more, so the mail would get the kit text.
- In `src/api/server.ts` replace `invitationMail` by `account: { paths: accountPaths, mailTexts: accountMailTexts }` in the call of `runServer`.
- Delete `invitation.ts` in `src/api/mail/` with its test and snapshot (own mails in that folder stay), and `invitation-page.tsx` in `src/web/features/invitation/`.
- Make `src/web/routes/uitnodiging.tsx` the thin form: `createFileRoute('/uitnodiging')({ ...accountRoutes.invitation, component: InvitationPage })`. With the old route file `route-guard` refuses it and the registration test names `invitation`.
- Remove the group `invitation` from `src/web/copy/ui.ts`: with it the screen keeps those texts without an error and gets no later text fix from core. An own wording goes in the second argument of `overrideTexts`. Keep `login.visibilityLabel`.
- Remove `INVITATION_INVALID`, `RESET_LINK_INVALID` and `AUTH_BUSY` from `src/shared/errors.ts`: with them the API does not start. Remove their texts from `src/web/copy/errors.ts`, with an own wording as second argument of `overrideTexts`.
- Take `newPasswordInput` from `src/core/shared/account/schemas.ts`.
- Pass `paths` in every own call of `createAuth`.
- `defineAccountPaths` also refuses `/assets` and every path below it: the server answers those itself.
- In `vite.config.ts` keep the group `zod` under `codeSplitting` next to an own group: without it the browser reports a CSP violation at every start of the built app.
- Keep the route file of the invitation outside `_app`: it is public, and the registration test refuses it inside a layout with a guard.
- `AsyncView` now keeps loaded data by default after a network or server error and after a 429, with a notice above the
  content. A screen or test that expects the error view to replace the data must be changed; other 4xx errors still
  replace it.
- A test that renders the app router needs a `ToastProvider` (`#core/web/ui/toast.tsx`): logout now reports errors in a
  toast.
- Take the line `.pr-text/` of `.gitignore` along; without it the files show in `git status` as before.
- Add the five row files `db/tests/app/functions.psql`, `security.psql`, `writability.psql`, `writability-rows.psql` and `purge.psql`, each with only a comment, if the update did not bring them: the kit files stop without them.
- Move your own rows out of `db/tests/functies.sql`, `security.sql`, `schrijfbaarheid.sql` and `purge_expired.sql` to these files, as `insert into app_… values …;` with literal values, and take the kit version of the four files. Every column is filled, except `reden` in `app_catalogus`. A blank reason there no longer counts as a reason.
- The new kit test `test/rails/pgtap-repo.test.ts` runs the form, plan and row-file checks on your `db/tests` in `pnpm test:unit`: start each own `.sql` test there with `begin;`, `set search_path = tap, public;` and `select plan(<n>);` with the right number.
- Add `test/security/app/oracle.ts` (`APP_ORACLE`, `APP_ROLE_GRANTS`, `APP_MFA_ROLES`) and `test/security/app/resources.ts` (`APP_ROUTES`, `APP_RESOURCES`, `APP_SAMPLES`), empty constants included, if the update did not bring them: the suite does not load without them. Take the constant names and types from the starter.
- Move your own rows out of `test/security/fixtures.ts` and `test/security/resources.ts` to these two files and take the kit version of both. The rows of the files feature (`files:read`, `files:write`, the `/files` routes, the resource `files` and the sample of `POST /files`) are app rows now.
- Make `src/web/ui/index.ts` the line `export * from './kit.ts';` plus only your own exports. An own export with the name of a kit export is red in `check:catalogus`: rename your own.
- Add `src/web/features/app-examples/examples.tsx` if the update did not bring it: `export const appExamples: readonly AppExample[] = [];`, with `import type { AppExample } from '../design-system/app-example.ts';`. The type check fails without it.
- Move the examples of your own components from `src/web/features/design-system/` to that list and take the kit version of that folder. Kit screens import from `#web/ui/kit.ts`; your screens keep `#web/ui/index.ts`.
- Own examples count in `bundleBudgetKb.catalogus` in `src/web/bundle-budget.ts`; raise your own number if you go over it.
- `e2e/fixtures/app-thema-baseline.json`, `e2e/fixtures/app-thema/semantisch.css` and `e2e/fixtures/app-thema/button-radius.css` are no longer part of the kit and no kit spec reads them: delete them if the update left them.
- Keep `copy.designSystem`, `copy.schillen`, `copy.login`, `copy.totp`, `copy.menu.account`, `copy.account.title`, `errorTexts.FORBIDDEN` and `errorTexts.ALREADY_EXISTS`: the kit specs expect the text in force. Give `FORBIDDEN` other words than `INTERNAL_ERROR`.
- Do not name a resource of your own with the prefix `kit-probe-`: the generator tests of the kit use it.
- In `src/shared/permissions.ts` put your own rows in `const ownPermissions = { … } as const`, add `const kitGrants = {} as const` and call `definePermissions(roles, ownPermissions, kitGrants)`; remove the row `design-system:read` and give an own role a kit permission through `kitGrants`.
- In `src/shared/permissions.test.ts` keep your rows in `own`, add `ownRoles` and `mfaRoles` and join with `joinExpected(kitExpected, own, ownRoles)` from `#core/shared/permissions.test-helper.ts`.
- In `src/web/copy/ui.ts` replace the groups `designSystem` and `schillen` with `...overrideTexts(designSystemTexts, {})` as the first entry of `copy` (own texts go in the second argument); in `src/web/copy/errors.ts` spread `...overrideTexts(coreErrorTexts, {})`. An old group that stays below the spread wins without an error, so new kit texts never arrive.
- In `src/shared/limits.test.ts` add the test on `invalidAppLimits(kitLimits, appLimits)` from the starter: an own limit with the name of a kit limit then fails.
- Remove the six `app.*` rows from `db/ids.json`; `pnpm db:generate` refuses a column that is in both files.
- An app migration whose retention insert between `no force` and `force` uses anything other than plain
  `values` with literal values (so no `on conflict`, `select`, `returning`, function call or `\`), or has a comment inside that window, now fails `pnpm check:migrations`. Run `pnpm check:migrations` after the update;
  only such a window counts. A committed migration does not change (R-DB-07): report a failure to the template owner
  before you merge the update.
- The stricter count of built ACs (a test file from its own `Test:` field) turns nothing red by itself. If `node scripts/kit/feiten.mjs specs` now shows a spec of the app as `deels`, put
  the test file that names the id directly after its own `Test:` label in that AC (one path per label).
  If that spec names a roadmap id (`ST-<n>`), touch its line in `docs/roadmap.md` in the same PR, for example by adding the
  test path after the tick: `pnpm check:roadmap` sees the spec as fully built in that PR.
- A PR that adds the tests of a spec in `docs/specs/` also sets that spec to `status: approved`.
- A script, alias or note in the app that matches a Dutch message of these kit scripts (for example
  `toolchain ontbreekt`, `Geen merge (ADR 0069)` or `Bij een update naar`) must match the English text now.
- `pnpm db:generate` writes the header of `src/api/db/schema.ts` in English, and the tables of the kit move to
  `src/core/api/db/schema.ts`, so the first regeneration after this update changes the file. `check:snapshot` asks for it: run `pnpm db:generate` (or, in a cloud session, the cloud route of
  `docs/operations/agent-doorloop.md`) and commit the result.
- The English spec headings ask nothing: specs written with the Dutch headings keep passing `pnpm ratchet`. A new spec copied from the
  templates, or generated by `pnpm new:resource`, is English; do not mix the Dutch and the English name of one heading
  or of the `sjabloon:`/`template:` key in one spec (`pnpm ratchet` refuses both present).
- Rename the sort values in every own caller of `GET /api/accounts` (screens, links, tests, scripts): `nieuwste` →
  `newest`, `oudste` → `oldest`, `naam-az` → `name-asc`, `naam-za` → `name-desc`; also the keys of `copy.accounts.sorts`
  in `src/web/copy/ui.ts` if the app changed that file (the label texts stay). A cursor from before the update gives
  `VALIDATION` once; the list then starts again from the first page.
- Rename the fields in every own caller of the `me` contract (screens, tests, scripts): `GET /api/me` `naam` → `name`,
  `rol` → `role`, `tweestap` → `twoFactor` (`id` and `email` stay); `PATCH /api/me` body `{ naam }` → `{ name }`;
  `GET /api/me/sessions` items `apparaat` → `device`, `aangemaakt` → `createdAt`, `laatstActief` → `lastActiveAt`,
  `huidig` → `current` (`id` stays). An old key in `PATCH /api/me` gives `VALIDATION`; `actorFromMe` in
  `src/web/lib/session.ts` now takes `{ role }`.
- An app test that builds its test names with `` `${ns}/AC-${n}` `` now fails lint: write the ids out as literals.
- Allow up to two additional PostgreSQL connections per API process for invitation checks.
- `.claude/settings.json` comes from the template; an app that added its own `check-runs` deny rule keeps it.
- `.claude/settings.json` comes from the template; an app that added its own `gh api` deny rules keeps them.
- In an app, options of `gh api` stand behind `api`: `gh api -X POST …`, not `gh -X POST api …`.
- Deleting a repository is done by the owner in the settings on GitHub.
- A `gh api` write on one issue or pull request takes each field with `-f` or `-F`; `--input` and a query in the URL are
  refused there.
- An open branch that was reviewed before has no record: start a new session in its worktree, make the review package
  again and have the head reviewed once more, or the owner lands it.
- An app that names the skill `opleveren` in its own texts changes that to `deliver`.
- These paths under `/api/auth` now give 404: `/sign-in/social`, `/link-social`, `/unlink-account`, `/list-accounts`,
  `/account-info`, `/refresh-token`, `/get-access-token`, `/verify-password`, `/delete-user/callback`, `/ok`, `/error` and
  everything under `/callback/`. An app that calls one of them must stop doing so; internal calls through `auth.api.*`
  keep working.
- `/api/auth/ok` is no health check: point a probe of the host at `GET /api/health`.
- Run the migration `20261223120000_admin_recheck.sql`. `app.is_mfa_admin()` is now false for a blocked or deactivated
  account, also in policies and functions of the app that call it.
- The loser of a race between two admins, who is blocked, deactivated or demoted by then, gets `FORBIDDEN` instead of
  `LAST_ADMIN`.
- A handler or job that catches a database error and goes on now fails visibly with `CommitRolledBackError`; let the
  error through instead (R-DB-04).
- Before the deploy: remove a query or fragment from `SMTP_URL` (in a user name or password write `%3F` and `%23`).
- The mail server must offer STARTTLS (or use `smtps:`) with a certificate that matches its host name; otherwise the
  server starts, but no mail goes out and the outbox records `SMTP_ERROR`.
- The production image no longer starts with `APP_ENV=test` or `local`; use `staging` or `production`.
- `createSmtpMailer` has a mandatory third argument `{ requireTls }`; adapt own calls.
- `admin:create` now needs TLS and refuses a query for every mail server that is not local, also with a local target; a
  local mail server may not have `service` in the query. Set `MAIL_FROM` there to the same value as for the API.
- Remove `me:read` and `accounts:*` from `ownPermissions` in `src/shared/permissions.ts`; an own role gets them through `kitGrants`. Remove `ACCOUNTS_PAGE_SIZE` and `MAX_NAME_LENGTH` from `src/shared/limits.ts`. Core refuses both as own entries.
- Add `src/shared/account.ts`, spread `accountContracts.all` in `src/shared/contracts/index.ts` and `createAccountApi` in `src/api/app.ts`, and drop the app's own `src/shared/contracts/accounts.ts`, `meContract` and the two routes.
- Add `src/web/lib/account.ts` (`createAccountWeb`), take `guard`, `meQuery`, `expireSession`, `actorFromMe`, `homeFor` and `RouterContext` in `src/web/lib/session.ts` from it, and put `AccountProvider` around the outlet in `src/web/routes/__root.tsx`.
- `src/web/copy/ui.ts`: replace the groups `accounts` and `inviteDialog` with `...overrideTexts(accountTexts, {})` and move own wording into the second argument. An old group that stays below the spread wins without an error, and then a later text fix of the kit does not arrive. `copy.accounts.roleName` and `roleLabel` are gone; role names stay in `roleLabels`.
- Make `src/web/routes/_app/admin/accounts.tsx` the thin form: `{ ...accountRoutes.accounts, component: AccountsPage }`. Delete `src/web/features/accounts/` and `src/web/features/session/`; own screens import `useMe`, `useLogout` and `useSameUser` from `#core/web/account/queries.ts`.
- `homeFor` gives a `string` now: go there with `href`, not `to` (`src/web/routes/login.tsx`, `src/web/features/login/queries.ts`, `src/web/dev/switch-role.ts`); `safeRedirect` comes from `account` and `LOGIN_PATH` is gone.
- Take over `useCleanUpOnLeave` and `useLeaveWhenUnfinished` in `src/web/features/layout/app-layout.tsx` (#1657): the guard of core sends an unfinished admin to sign-in, and only the layout of the app then clears the data of the previous user.
- A test that renders a component with `useLogout` or a module screen puts `AccountProvider` around it.
- Run `pnpm db:generate` and commit `src/api/db/schema.ts`. `src/core/api/db/schema.ts` comes with the update and may not change: when it differs after generating, the app changed a table of the kit. Do not commit it, that is a lesson for the template.
- The generator refuses an app table with the export name of a kit table, and a row in `db/ids.json` for a column of a kit table.
- Hono is allowed only in `src/core/api/http` and `src/core/api/obs`, no longer in all of `src/core`.
- Add the `Route:` line to open PRs; without it the owner lands them.
- Package an open branch again with `--route`; an older package has no route.
- Add `node scripts/kit/signal-search.mjs *` and `node scripts/kit/retro.mjs *` to `sandbox.excludedCommands` when the app keeps its own `.claude/settings.json`.
