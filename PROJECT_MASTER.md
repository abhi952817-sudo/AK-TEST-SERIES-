# AK TEST SERIES — PROJECT MASTER

## Current working checkpoint
- Repository: `abhi952817-sudo/AK-TEST-SERIES-`
- Baseline: `main` at `161bf7786459346a6642fc503793ee792b2e8403` (verified at start of this checkpoint).
- Working branch: `fix/align-ranking-answer-key-policy-2026-12-01`, created from `main`.
- Scope: NEET scoring/backend parity audit; no unrelated branches or repositories are included.

## Confirmed finding and change
- Production `submitTestAttemptServerSide` used a stricter ranking eligibility expression than `validateAndMergeAnswerKeys`.
- Consequence: an official public test with omitted `countsTowardRanking` was treated as ranking-eligible for private-answer-key enforcement but non-ranking for actual submission/rank calculation.
- Added shared `isRankingEligibleTest` policy in `backend_functions/examScoring.js` and used it in both answer-key validation and production callable. The callable validation test helper now uses the same function.
- Added unit coverage for default official eligibility, explicit opt-out, public opt-in, and non-public rejection.
- This is a targeted backend consistency fix; it does not yet implement the year/stage/paper-specific NEET question exception contract.

## Verification status
- Source edits committed to the working branch.
- Automated tests have NOT been run in this session. CI is intentionally deferred per current project direction.
- No merge, Firebase deployment, data migration, or production claim has been made.


## Branch reconciliation decision
- `feature/question-level-scoring-strategy-2026-11-23` compares as 229 commits ahead and 83 behind `main`; its diff touches 55 files, including unrelated Community/UI/security work. Do not merge it wholesale. Audit and selectively port only scoring files after contract and caller review.
- The `scoringVersion` type difference (Room `TestEntity` numeric value versus exam policy string identifier) is not yet confirmed as a defect: the candidate NEET contract explicitly permits numeric `1` as a temporary compatibility alias while requiring canonical string identity for new uploads. Trace every producer/consumer before changing storage.

## Next tasks
1. Run targeted backend tests when CI/testing is resumed; inspect failures before merge.
2. Audit NEET Android/backend parity for dropped, multiple-correct, all-options-correct, no-valid-option, and invalid-question handling against the versioned NEET contract and golden fixtures.
3. Verify syllabus source/version and Android policy mapping.
4. After scoring is stable, build the reusable OpenRouter connector: server-side key storage, provider-neutral request/response schema, free-model availability checks, usage/error handling, and no client-side secret exposure.
5. Continue JEE scoring after NEET contract is verified.

## Guardrails
- Do not merge this branch until tests and review pass.
- Do not deploy Functions or change Firestore data/rules as part of this patch.
- Do not claim completion based only on committed source changes.
