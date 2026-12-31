# Turning feedback into rules

Knut should only have to give a piece of feedback once. When he corrects how something looks, reads or behaves, record it before you finish the task.

## Steps

1. **Fix the instance** he pointed at.
2. **Look for the same mistake elsewhere** in the repo and fix those too, in the same PR.
3. **Write the decision** in `decisions.md`: decision, scope, why, source (his words, quoted, with the date), exceptions, a bad and a good example. If he gave no reason, write "no reason recorded". Don't make one up.
4. **Decide test or guidance:**
   - Make it a **test or a check** when code can catch the failure without rendering, with few false positives, and the failure message can say how to fix it. Put it in `test/style.test.ts` for CSS and markup patterns, or `scripts/check-layout.mjs` when it needs a browser (overflow, wrapping, tap size, scene layers). Point the failure message at the decision.
   - Keep it **written guidance** when only a person can judge it (taste, wording, what a scene should feel like), or when a check would flag too much good code.
5. **Say what you did** in the PR: the decision, and whether it is now a test or guidance.

## Examples from this repo

| Feedback | Became | Why that form |
| --- | --- | --- |
| No coloured left-border boxes (Dec 13) | `test/style.test.ts`, side borders over 1px fail | A regex finds it in source with no rendering, and the fix is clear |
| Sun showed through the far hills (Dec 14) | `test/style.test.ts`, the sky group must come before the far hills | The order in `RoadScene.astro` decides it |
| Check overflow (Dec 11) | `scripts/check-layout.mjs` at 360, 390 and 768 px | Needs a real browser to measure |
| All URLs are links (Dec 12) | `AGENTS.md` rule, `linkify` and `messageParts` | Partly code, partly judgement in copy |
| Cite sources for chain advice (Dec 13) | Written guidance | Only a reader can tell whether a claim needs a source |

## Several repos

Knut's design feedback often holds for his other projects too (the side-border ban went into both vegmcp and roadmcp). When a decision is about taste rather than this site's data, say in the PR that it may belong in the other repos' skills too. Don't change another repo from this one.
