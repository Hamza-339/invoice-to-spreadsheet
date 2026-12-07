---
name: ship
description: Commit staged changes to a new branch, push, open a PR linked to an issue, wait for checks, merge with rebase, and clean up. Takes an issue number, a branch name, and a commit message.
disable-model-invocation: true
---

# Ship

Args: `<issue-number> <branch-name> <commit message>` — the first word is the issue number, the second is the branch name, the rest is the commit message.

Never commit directly to `main`. If the current branch is `main`, create and switch to `<branch-name>` first; otherwise confirm the current branch's name matches `<branch-name>` before proceeding.

1. Stage and commit the relevant changes with the given commit message.
2. Push the branch with `-u origin <branch-name>`.
3. Open a PR with `gh pr create`. Include `Closes #<issue-number>` in the PR body.
4. Run `gh pr checks <pr-number> --watch`. If this reports a failure (or the repo has no checks configured, which exits non-zero), **stop here** and report the failure to the user — do not merge.
5. Merge with `gh pr merge <pr-number> --rebase --delete-branch`. This already switches the local checkout back to `main` and deletes the local feature branch — do not run `git checkout main` or `git branch -d` afterward; both are no-ops at best and a confusing "branch not found" error at worst.
6. Run `git pull` to bring `main` up to date with `origin/main`.

Done when `main` is checked out, up to date with `origin/main`, and the feature branch exists in neither `git branch` nor `git branch -a`.
