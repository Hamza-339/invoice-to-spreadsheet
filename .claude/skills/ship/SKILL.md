---
name: ship
description: Commit staged changes to a new branch, push, open a PR, wait for checks, merge with rebase, and clean up. Takes a branch name and a commit message.
disable-model-invocation: true
---

# Ship

Args: `<branch-name> <commit message>` — the first word is the branch name, the rest is the commit message.

Never commit directly to `main`. If the current branch is `main`, create and switch to `<branch-name>` first; otherwise confirm the current branch's name matches `<branch-name>` before proceeding.

1. Stage and commit the relevant changes with the given commit message.
2. Push the branch with `-u origin <branch-name>`.
3. Open a PR with `gh pr create`.
4. Run `gh pr checks <pr-number> --watch`. If this reports a failure (or the repo has no checks configured, which exits non-zero), **stop here** and report the failure to the user — do not merge.
5. Merge with `gh pr merge <pr-number> --rebase --delete-branch`.
6. Switch back to `main` and `git pull`.

Done when `main` is checked out, up to date with `origin/main`, and the feature branch exists in neither `git branch` nor `git branch -a`.
