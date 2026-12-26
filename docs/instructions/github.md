# Laterbox GitHub workflow

## Issues and parallel work

- Read the task issue, its parent or workstream issue, and its linked spec. Use the deliverable and merge prerequisites to decide when the task is ready.
- Start independent tasks in parallel once their prerequisites are met. For subagent work, assign each agent an issue, the files it owns, and the verification it should run. Use separate branches or worktrees for separate PRs, or disjoint file ownership on a shared branch.
- Coordinate shared files through one owner. During the TypeScript migration, Workspace (A) owns the root lockfile. Follow the migration issue's initial sequence and use the task prerequisites to order later work. [Migration issue #4](https://github.com/jeyeldotgit/laterbox/issues/4) · [Migration plan](../typescript-monorepo-migration.md)

## Branches

Start scoped work on a new branch from `main` unless the task specifies another base. Use a lowercase, kebab-case description with a prefix that describes the change. Include the version when it helps identify the work.

| Change | Example |
| --- | --- |
| Feature | `feat/v2/add-task` |
| Refactor | `refactor/typescript-monorepo-foundation` |
| Maintenance or docs | `chore/document-github-workflow` |
| Bug fix | `fix/restore-link-preview` |

## Commits

- Commit in slices that can be reviewed on their own. Keep a workspace's manifest and corresponding lockfile changes together. Stage only the files in the slice and inspect the staged diff before committing.
- Use a short imperative subject, such as `build: establish npm workspaces` or `fix: preserve preview redirects`. In the body, use `Refs #12` when a commit is tied to an issue.
- Run the relevant tests, builds, or typechecks for the change. Record the exact commands and results for the PR.

## Pull requests

- When the task includes publishing, open a draft PR targeting `main` by default. State the change, relevant issues, verification evidence, and any remaining work or dependencies reviewers need to know about.
- Use `Refs #12` for partial work or an umbrella issue that stays open. Use `Closes #12` in the description when the PR fulfills the issue and is ready to close it on merge into the default branch. [GitHub issue linking](https://docs.github.com/en/issues/tracking-your-work-with-issues/using-issues/linking-a-pull-request-to-an-issue)
- Check the issue's merge prerequisites and the PR's verification before marking it ready. Record any hosted checks still pending in the PR.
