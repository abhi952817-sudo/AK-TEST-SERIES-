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


## 2026-12-01 — NEET scoring parity checkpoint
- Re-verified the active repository and working branch; main remains untouched.
- Confirmed Android numerical comparison accepted identical non-finite strings such as NaN before validating the numeric value, while the backend strict numerical comparator rejects non-finite/malformed values. This was a concrete Android/backend parity defect.
- Fixed Android ExamScoringEngine.areOptionsEquivalent(..., isNumerical = true) to parse both values and require finite numbers before comparing; non-numerical option equivalence remains separate.
- Added focused Android regression coverage for NaN, Infinity, malformed text, and equivalent finite decimals.
- Commits: 94d94e00f45b9b9325cbcad760582a5affa01b24 (Android fix); e24db48a41cd060bf25b862733f64598294ead73 (Android regression test).
- Verified by re-fetching both changed files and confirming the expected implementation/test are present. Automated tests have NOT been run; do not mark this fix test-passed.
- Branch comparison at checkpoint: 9 commits ahead, 0 behind main; changed paths include the existing backend eligibility fix and the two Android scoring files. No merge or deployment.
- Parallel execution constraint: connected GitHub actions are available, but this chat does not expose a native Codex task/thread creation interface or a verified shared local checkout for the Coordinator. Therefore no parallel writer tasks were fabricated; continue with non-overlapping read-only audits and sequential reviewed edits until safe task coordination is available.
- Next: inspect NEET exception handling and golden fixtures on the question-level candidate branch; map each rule to Android/backend call sites, then add parity vectors before any further implementation.

## 2026-12-01 — Mandatory independent error-detection gate (NEET and later modules)
- User instruction: use an additional checking/review tool so implementation mistakes are caught, reported, and corrected before proceeding.
- Adopt the connected Superpowers development/review workflow as a mandatory quality gate: test-driven development (write the regression test first, verify the expected failure, implement the smallest fix, then verify it passes); systematic debugging for failures; and a separate code-review pass after each meaningful NEET scoring task and before merge.
- Verification must be evidence-based: run the relevant Android/backend unit tests and build/compile checks where the connected execution environment permits; inspect the complete output and report exact failures. Use configured static-analysis/lint/security checks when present. A written test or code change alone is not proof of success.
- For every detected issue: identify file/rule/call path, reproduce it with a test where practical, fix it, add regression coverage, rerun checks, and record any unresolved blocker. Do not proceed to the next NEET scoring case while a critical/important review finding remains open.
- Tooling limitation: Superpowers skills provide the review/TDD procedure, but this chat currently has no verified subagent-dispatch or local shared-checkout execution surface. Do not claim an independent reviewer agent or automated scan actually ran unless a real run/result is available. Use available GitHub review/check results when configured; otherwise perform and label the available review honestly.
- This gate applies first to NEET scoring, then JEE and shared scoring/connector work. CI remains deferred until the user reopens that phase; targeted tests/build checks are still required whenever an execution route is available.
## 2026-12-01 — NEET UG 2026 special-answer scoring audit (root cause confirmed)
- Official source checked: NTA NEET (UG)-2026 Information Bulletin, Chapter 4, Examination Scheme, page 21: https://nta.gov.in/cms/uploads/neet_Information_Bulletin_2026_6aee60b758.pdf
- Official 2026 pattern: 180 compulsory questions in 180 minutes; Physics 45, Chemistry 45, Biology 90; 720 total marks. Standard scoring: +4 correct, -1 incorrect, 0 unanswered.
- Official exceptions: (a) multiple correct options — +4 only to candidates who marked any correct option; (b) all options correct — +4 to candidates who attempted; (c) no option correct, wrong question, or dropped question — +4 to every candidate who appeared, whether attempted or not.
- Confirmed active-branch root cause: Android `ExamScoringEngine.evaluateTestAttempt` and Backend `evaluateTestAttempt` both use `isAnswerKeyVerified(correctAnswer)` and skip scoring for an unverified key. A blank answer is counted unanswered with 0. The current answer-key contract therefore cannot apply the NTA bonus rules above.
- Confirmed data-contract gap: `QuestionEntity` in `app/src/main/java/Com/ak/testseries/data/Entities.kt` stores `correctAnswer` as a string and has no typed grading-status/accepted-answer metadata. `UniversalQuestionModel` similarly has only `correctAnswer`/`sourceAnswer`; backend `validateAndMergeAnswerKeys` merges trusted `correctAnswer` and explanation, not a typed question outcome.
- Candidate branch `feature/question-level-scoring-strategy-2026-11-23` contains a generic QuestionLevelScoringEngine and backend rubric integration, but that engine only reports CORRECT/PARTIAL/WRONG and does not directly model NTA's distinction between bonus-for-all, all-options-correct-on-attempt, and accepted-multiple-answer rules. The candidate modules are not present on the current working branch and are NOT approved for wholesale port/merge.
- Do not implement special values as magic strings in `correctAnswer`. Next design task: define a typed, year-scoped NEET grading contract (question status + accepted options) shared by Android and backend; determine the smallest safe Room/JSON/private-answer-key migration and all serialization/call sites. Keep special-answer metadata trusted/private and never expose it in public test payloads.
- Required RED test matrix before production edits: standard correct/wrong/blank; MULTIPLE_CORRECT each accepted option and non-accepted option; ALL_OPTIONS_CORRECT attempted and blank; NO_VALID_OPTION and DROPPED attempted and blank; unverified/missing metadata fail-closed; answer-key metadata missing/duplicate/malformed; Android/backend identical score and counters. Run tests on exact commit before implementation and again after; no CI run was started.
- Status: root cause and official rule verified by source/code inspection; no NEET exception code changed yet; tests not run; no merge/deploy. Current working branch remains `fix/align-ranking-answer-key-policy-2026-12-01`.
## 2026-12-01 — NEET special-scoring integration map and schema blocker
- Android local scoring has at least two active `NEETViewModel.kt` call paths into `ExamScoringEngine.evaluateTestAttempt`: local/practice attempt persistence and pre-submit result preview. Server scoring is authoritative through `submitTestAttemptServerSide` → `validateAndMergeAnswerKeys` → `evaluateTestAttempt`.
- `TestRepositoryImpl.persistRemoteTests` hydrates `QuestionEntity` from `questionsJson`; current entity has no typed grading status or accepted-option set. Backend trusted-key merge currently carries `correctAnswer` and explanation only. Therefore a correct fix must preserve one trusted metadata contract through private-key storage, server merge, Android local model, JSON hydration/serialization, and result counters.
- `AppDatabase` is currently Room version 20 with migrations through 19→20; there is no 20→21 migration. It still calls `.fallbackToDestructiveMigration()`. Any new Room grading fields require an explicit non-destructive 20→21 migration and a separate audit of fallback behavior / supported historical paths before release.
- Candidate `QuestionLevelScoringEngine` can express simple response tables and unanswered marks, but its outcome model (`CORRECT`, `PARTIAL`, `WRONG`) does not represent NTA bonus-for-all semantics and its active integration is absent from this branch. Do not port it as-is.
- Execution constraint: the connected GitHub tools can read/write repository files and inspect existing workflow runs, but do not provide a shell/test-runner or workflow-dispatch action in this session. The container has no repository checkout. Because user deferred CI, do not dispatch CI as a workaround. No test-first implementation has been committed; the next code change is blocked until a permitted local test execution path is available or the user authorizes a targeted workflow run.
- Next bounded implementation sequence: (1) establish test execution path; (2) add failing Backend tests for each NTA 2026 exception and counters; (3) add matching Kotlin tests; (4) define versioned typed grading metadata and private-key merge validation; (5) implement backend then Android parity; (6) add Room 20→21 migration only after serialization/call-site map is complete; (7) code review and exact-commit verification. No CI run, code implementation, merge, or deployment performed in this checkpoint.

## 2026-12-01 — User-authorized automated NEET scoring checks
- User explicitly authorized proceeding automatically with the required work and targeted GitHub Actions checks, with the condition that errors must be caught and corrected rather than ignored.
- Added branch-scoped workflow `.github/workflows/neet-scoring-targeted.yml` in the active branch. It runs Backend syntax + `node --test backend_functions/examScoring.test.js`, and focused Android `gradle testDebugUnitTest --tests "Com.ak.testseries.exam.ExamScoringEngineTest"`. It triggers for relevant scoring/workflow changes on this branch and supports manual dispatch.
- Workflow commit: 9810eaa411ba47a2557eece49ecacccc5f57d0d6. This does not alter main, deploy Firebase, publish an APK, or merge branches.
- Immediate run lookup after the workflow commit returned zero workflow runs. Therefore the workflow file is committed, but no test run/result is yet confirmed. Investigate Actions trigger/permissions and explicitly dispatch only if a supported dispatch action becomes available; do not label tests passed.
- Quality rule reaffirmed: inspect each failure/log, fix only in the active branch, add regression coverage, rerun the relevant checks, and independently review the diff. If a failure is environmental or cannot be fixed safely, record it as blocked rather than masking it.
- Existing NEET typed grading-contract design and test matrix remain the next implementation task; no special-case scoring code or Room migration has been implemented yet.


## 2026-12-01 — Targeted Android workflow filter failure and correction
- First authorized GitHub Actions run: `46601663415` on commit `9810eaa411ba47a2557eece49ecacccc5f57d0d6`. Backend syntax check and `node --test backend_functions/examScoring.test.js` passed.
- Android setup and Kotlin test compilation succeeded, but Gradle reported: `No tests found for given includes: [Com.ak.testseries.exam.ExamScoringEngineTest](--tests filter)`. This was a test-selection/configuration failure, not a demonstrated scoring assertion failure. The log also contains existing deprecation warnings; they were not the cause.
- Corrected `.github/workflows/neet-scoring-targeted.yml` to run `gradle testDebugUnitTest` without the over-restrictive class filter, so the Android unit-test task discovers tests normally. Workflow correction commit: `dd7ff7e9ba05870375743c52373e06c0b4489528`.
- A second workflow run was observed queued: `46602371853`, on the correction commit. Its Android/backend outcomes are pending; do not call the checks passed until final job conclusions are fetched.
- No NEET special-scoring implementation, Room migration, merge, or deployment was performed in this correction.


## 2026-12-01 — Targeted validation green; NEET contract integration findings
- Corrected workflow run 46602371853 completed with overall conclusion success on code/workflow commit dd7ff7e9ba05870375743c52373e06c0b4489528. Backend syntax + scoring tests passed; the Node test output reported 22 tests, 22 passed, 0 failed. Android gradle testDebugUnitTest completed with BUILD SUCCESSFUL. The Android log does not expose a reliable test count in the captured summary, so only task success is recorded.
- The preceding run 46601663415 failed only because its exact Gradle --tests filter matched no test class; Android Kotlin test compilation had succeeded. Removing the filter allowed the full Android unit-test task to run successfully. This correction is recorded; no scoring production code was changed by the workflow fix.
- Candidate branch feature/question-level-scoring-strategy-2026-11-23 has a NEET 2026 contract document describing private-key statuses NORMAL, MULTIPLE_CORRECT, ALL_OPTIONS_CORRECT, DROPPED, NO_VALID_OPTION, and INVALID_QUESTION, but the candidate tree does not contain the claimed dedicated neetUgScoring.js or a dedicated Kotlin NEET exception engine. Its shared golden fixture currently contains only two standard-scoring cases. Its generic engine's CORRECT/PARTIAL/WRONG outcomes are insufficient for NTA's bonus-for-all vs attempted-only distinctions. Do not port it wholesale or treat the contract document as implemented code.
- Active-branch private-key merge currently builds a Map by question ID, silently overwriting duplicate IDs, and merges only correctAnswer and explanation. It has no typed special-status validation, accepted-answer-set validation, duplicate-key rejection, or malformed/extra-key rejection. This is a concrete test-first backend task.
- Active Android QuestionEntity contains only scalar correctAnswer; remote hydration reads it from public questionsJson. TestEntity.scoringVersion is currently nullable Int, while the candidate NEET contract names a canonical string neet-ug-2026-v1. Trace all producers/consumers and compatibility aliases before changing this storage contract.
- Current attempt flow stores a local provisional score first, then replaces it with the callable's authoritative score when online; failed/offline submissions remain pending for later server sync. Keep NEET exception metadata in protected private answer-key storage and score it on the server. Do not leak grading status/accepted answers into public question JSON or accept them from student submissions. Assess provisional/offline result labeling and persistence before deciding whether any Room migration is needed; do not add fields to QuestionEntity merely to mirror private metadata.
- NTA scoring semantics to preserve: MULTIPLE_CORRECT awards +4 for any accepted option; ALL_OPTIONS_CORRECT awards +4 only when attempted; DROPPED/NO_VALID_OPTION/wrong-question cases award +4 whether attempted or unanswered; ordinary unanswered remains 0; ordinary incorrect remains -1. Keep bonus awards separate from correct/attempted accuracy counters so bonus-for-unanswered does not inflate accuracy; a dedicated bonus counter/result field may be required after persistence/UI impact is traced.
- Active branch now has 17 commits ahead and 0 behind main (verified after the documentation checkpoint). No merge, deployment, or Room migration performed. NEET exception implementation remains pending; next step is test-first typed metadata validation and a versioned NEET policy integration design.

## 2026-12-01 — No-duplicate implementation rule and private-key regression test
- User explicitly confirmed the recommended NEET result policy: any NTA bonus marks must be shown separately as Bonus (+4), not counted as an ordinary correct answer. This keeps correct count and accuracy truthful. Any result-schema, persistence, or UI change must be traced before implementation.
- User's explicit repository-wide coding constraint: do not add duplicate code, rules, models, helpers, or overlapping implementations anywhere in this active repository. Before adding a capability, search existing implementations across the active branch and relevant branches; reuse/extend the canonical implementation where appropriate. If duplicates/overlap exist, compare behavior and tests, preserve the more complete canonical implementation, and remove only when safe. No parallel NEET-only scoring engine if the universal engine can be extended cleanly.
- Test-first progress: added a Backend regression test in `backend_functions/examScoring.test.js` requiring duplicate question IDs in private answer-key data to fail with `failed-precondition`. Test-only commit: `33c3aa24dd65634301fefd80abf2c03e2703e76a`. This is expected to fail against current implementation, which silently overwrites duplicate IDs in a Map; the failure must be confirmed by Actions before implementing the smallest fix.
- GitHub Actions run `46603924133` was triggered by that test commit and was queued/in progress at checkpoint time. Android job was in progress and backend job queued; no result claimed yet.
- Current work remains on `fix/align-ranking-answer-key-policy-2026-12-01`. Do not merge to main, deploy, or create a database migration until test-first fixes, Android/backend parity, data-contract impact, and review are verified.


## 2026-12-01 — Duplicate private answer-key ID fix and persistence audit
- Test-first regression confirmed the defect on Actions run `46603924133`: Backend suite had 23 tests, 22 passed and the new duplicate-private-key test failed with `Missing expected exception`. The same run's Android job was cancelled by the subsequent same-branch push/concurrency policy; do not count it as an Android pass/fail.
- Implemented the smallest fix in the existing canonical `validateAndMergeAnswerKeys` function: normalize each private question ID once and throw `failed-precondition` if that ID is already present in the Map, rather than silently overwriting. Fix commit: `9b5ff0f61c9604ae61c447ec1eadce7f889aef95`.
- Follow-up Actions run `46604034626` on the fix commit: Backend syntax and all 23 tests passed (23 passed, 0 failed), including the new duplicate-ID regression. Android job was still running at checkpoint time; final run conclusion remains pending.
- Persistence/UI audit: Room database is version 20; `AttemptEntity` currently has no bonus fields. Server result fields are copied into `AttemptEntity` in the online submit path, while pending-attempt sync currently copies score/accuracy but not correct/wrong/skipped counters. Any separate bonus result must be traced through both submission and pending-sync paths, Firestore attempt documents, attempt history UI, and Room migration tests.
- Existing migration test file `app/src/test/java/Com/ak/testseries/data/AppDatabaseMigrationTest.kt` exercises real SQLite migrations; exported schemas 19 and 20 exist. Current database builder still uses `.fallbackToDestructiveMigration()`. Do not introduce Room 20→21 solely for bonus fields until destructive fallback and all supported historical migration paths are audited and the data-preservation test is added.
- No NTA special grading implementation or Room schema change has been made. Keep bonus marks separate from correct count/accuracy as already approved. Continue test-first and reuse the one existing Backend/Kotlin scoring engine; do not create parallel scoring engines or duplicate policy code.
