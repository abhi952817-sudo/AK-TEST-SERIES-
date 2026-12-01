const { test } = require("node:test");
const assert = require("node:assert");
const {
  isAnswerKeyVerified,
  areOptionsEquivalent,
  isUserAnswerCorrect,
  getMarkingSchemeForExam,
  getMarkingSchemeForQuestion,
  evaluateTestAttempt,
  calculatePopulationPercentile,
  calculateScorePercentileFromCounts,
  isRankingEligibleTest,
  validateAndMergeAnswerKeys,
  createAnswerKeyFingerprint,
  normalizeExamKey,
} = require("./examScoring.js");

test("Answer verification: standard options, numbers, and multiple keys", () => {
  assert.strictEqual(isAnswerKeyVerified("A"), true);
  assert.strictEqual(isAnswerKeyVerified("d"), true);
  assert.strictEqual(isAnswerKeyVerified("1"), true);
  assert.strictEqual(isAnswerKeyVerified("42.5"), true);
  assert.strictEqual(isAnswerKeyVerified("A, C"), true);
  assert.strictEqual(isAnswerKeyVerified(""), false);
  assert.strictEqual(isAnswerKeyVerified("INVALID_KEY"), false);
});

test("Option equivalence: index to letter and numerical precision", () => {
  assert.strictEqual(areOptionsEquivalent("1", "A"), true);
  assert.strictEqual(areOptionsEquivalent("B", "2"), true);
  assert.strictEqual(areOptionsEquivalent("3.14", "3.15", true), false);
  assert.strictEqual(areOptionsEquivalent("10.0", "10.000", true), true);
  assert.strictEqual(areOptionsEquivalent("A", "C"), false);
});

test("User answer correctness: single, index, multiple correct", () => {
  assert.strictEqual(isUserAnswerCorrect("A", "A"), true);
  assert.strictEqual(isUserAnswerCorrect("1", "A"), true);
  assert.strictEqual(isUserAnswerCorrect("A, B", "B, A"), true);
  assert.strictEqual(isUserAnswerCorrect("A", "A, B"), true);
  assert.strictEqual(isUserAnswerCorrect("C", "A, B"), false);
});

test("Marking schemes for distinct exams", () => {
  const neet = getMarkingSchemeForExam("NEET UG");
  assert.strictEqual(neet.pos, 4.0);
  assert.strictEqual(neet.neg, 1.0);

  const upsc = getMarkingSchemeForExam("UPSC CSE");
  assert.strictEqual(upsc.pos, 2.0);
  assert.strictEqual(upsc.neg, 0.66);

  const ssc = getMarkingSchemeForExam("SSC CGL");
  assert.strictEqual(ssc.pos, 2.0);
  assert.strictEqual(ssc.neg, 0.50);

  const ctet = getMarkingSchemeForExam("CTET");
  assert.strictEqual(ctet.pos, 1.0);
  assert.strictEqual(ctet.neg, 0.0);
});

test("Authoritative evaluation: NEET standard attempt", () => {
  const questions = [
    { id: "q1", correctAnswer: "A", section: "SECTION_A", subject: "Physics" },
    { id: "q2", correctAnswer: "B", section: "SECTION_A", subject: "Physics" },
    { id: "q3", correctAnswer: "C", section: "SECTION_A", subject: "Physics" },
    { id: "q4", correctAnswer: "D", section: "SECTION_A", subject: "Physics" },
  ];

  const answers = {
    q1: { ans: "A" }, // correct: +4
    q2: { ans: "C" }, // wrong: -1
    q3: { ans: "" },  // unanswered: 0
    // q4 unattempted: 0
  };

  const result = evaluateTestAttempt("NEET UG", questions, answers, 120);
  assert.strictEqual(result.totalQuestions, 4);
  assert.strictEqual(result.correctCount, 1);
  assert.strictEqual(result.wrongCount, 1);
  assert.strictEqual(result.unansweredCount, 2);
  assert.strictEqual(result.positiveMarksEarned, 4.0);
  assert.strictEqual(result.negativeMarksPenalty, 1.0);
  assert.strictEqual(result.finalScore, 3.0);
  assert.strictEqual(result.rawScore, 3.0);
  assert.strictEqual(result.accuracyPercent, 50.0);
});

test("NEET practice tests score all questions without legacy Section B caps", () => {
  for (const count of [12, 45, 90, 180, 200]) {
    const questions = Array.from({ length: count }, (_, index) => ({
      id: `q${index + 1}`,
      correctAnswer: "A",
      section: index % 2 === 0 ? "SECTION_A" : "SECTION_B",
      subject: "Physics"
    }));
    const answers = Object.fromEntries(questions.map(question => [question.id, "A"]));
    const result = evaluateTestAttempt("NEET UG", questions, answers);
    assert.strictEqual(result.totalQuestions, count);
    assert.strictEqual(result.correctCount, count);
    assert.strictEqual(result.finalScore, count * 4);
    assert.strictEqual(result.maxScore, count * 4);
  }
});

test("Scoring rejects missing exam identity instead of assuming NEET", () => {
  assert.throws(
    () => evaluateTestAttempt("", [{ id: "q1", correctAnswer: "A" }], { q1: "A" }),
    error => error.code === "invalid-argument"
  );
});

test("CAT TITA questions have zero negative penalty", () => {
  const questions = [
    { id: "q1", correctAnswer: "15", section: "QA", subject: "Quant", questionType: "TITA" },
    { id: "q2", correctAnswer: "A", section: "VARC", subject: "Verbal", questionType: "MCQ" },
  ];

  const answers = {
    q1: { ans: "20" }, // wrong TITA: 0 penalty
    q2: { ans: "B" },  // wrong MCQ: -1 penalty
  };

  const result = evaluateTestAttempt("CAT", questions, answers, 100);
  assert.strictEqual(result.wrongCount, 2);
  assert.strictEqual(result.negativeMarksPenalty, 1.0);
});

test("Population Percentile: standard ranking formula and boundary cases", () => {
  // Candidate Rank 1 out of 1
  assert.strictEqual(calculatePopulationPercentile(1, 1), 100.0);

  // Candidate Rank 1 out of 10
  assert.strictEqual(calculatePopulationPercentile(1, 10), 100.0);

  // Candidate Rank 2 out of 10: ((10 - 2 + 1) / 10) * 100 = 90.0%
  assert.strictEqual(calculatePopulationPercentile(2, 10), 90.0);

  // Candidate Rank 5 out of 10: ((10 - 5 + 1) / 10) * 100 = 60.0%
  assert.strictEqual(calculatePopulationPercentile(5, 10), 60.0);

  // Candidate Rank 10 out of 10: ((10 - 10 + 1) / 10) * 100 = 10.0%
  assert.strictEqual(calculatePopulationPercentile(10, 10), 10.0);

  // Boundary: Invalid or zero cohort
  assert.strictEqual(calculatePopulationPercentile(1, 0), 0.0);
  assert.strictEqual(calculatePopulationPercentile(0, 10), 0.0);
  assert.strictEqual(calculatePopulationPercentile(-1, 10), 0.0);

  // Rank exceeding cohort size gracefully clamped to lowest percentile bracket (1/N * 100)
  assert.strictEqual(calculatePopulationPercentile(15, 10), 10.0);
});

test("Score Percentile From Counts: exact testing formula with ties", () => {
  // Top score: 9 candidates below, 1 equal out of 10 total -> 100.0%
  assert.strictEqual(calculateScorePercentileFromCounts(9, 1, 10), 100.0);

  // Median score: 4 below, 1 equal out of 10 total -> 50.0%
  assert.strictEqual(calculateScorePercentileFromCounts(4, 1, 10), 50.0);

  // Ties: 3 below, 3 equal (tied with 2 others) out of 10 -> (3 + 3)/10 * 100 = 60.0%
  assert.strictEqual(calculateScorePercentileFromCounts(3, 3, 10), 60.0);

  // Lowest score: 0 below, 1 equal out of 10 -> 10.0%
  assert.strictEqual(calculateScorePercentileFromCounts(0, 1, 10), 10.0);

  // Zero candidates edge case
  assert.strictEqual(calculateScorePercentileFromCounts(0, 0, 0), 0.0);
});

// ==========================================
// PHASE 8.1: SCORING ENGINE PARITY TESTS
// ==========================================

test("Phase 8.1: Marking schemes for all 9 verified exam types", () => {
  // 1. IBPS PO (+1.0 / -0.25)
  const ibpsPo = getMarkingSchemeForExam("IBPS PO");
  assert.strictEqual(ibpsPo.pos, 1.0);
  assert.strictEqual(ibpsPo.neg, 0.25);

  // 2. IBPS Clerk (+1.0 / -0.25)
  const ibpsClerk = getMarkingSchemeForExam("ibps_clerk");
  assert.strictEqual(ibpsClerk.pos, 1.0);
  assert.strictEqual(ibpsClerk.neg, 0.25);

  // 3. SBI PO (+1.0 / -0.25)
  const sbiPo = getMarkingSchemeForExam("SBI PO");
  assert.strictEqual(sbiPo.pos, 1.0);
  assert.strictEqual(sbiPo.neg, 0.25);

  // 4. SBI Clerk (+1.0 / -0.25)
  const sbiClerk = getMarkingSchemeForExam("sbi_clerk");
  assert.strictEqual(sbiClerk.pos, 1.0);
  assert.strictEqual(sbiClerk.neg, 0.25);

  // 5. UGC NET (+2.0 / 0.0)
  const ugcNet = getMarkingSchemeForExam("UGC NET");
  assert.strictEqual(ugcNet.pos, 2.0);
  assert.strictEqual(ugcNet.neg, 0.0);

  // 6. SSC CPO (+1.0 / -0.25)
  const sscCpo = getMarkingSchemeForExam("SSC CPO");
  assert.strictEqual(sscCpo.pos, 1.0);
  assert.strictEqual(sscCpo.neg, 0.25);

  // 7. SSC GD (+2.0 / -0.25)
  const sscGd = getMarkingSchemeForExam("SSC GD");
  assert.strictEqual(sscGd.pos, 2.0);
  assert.strictEqual(sscGd.neg, 0.25);

  // 8. RRB ALP (+1.0 / -0.33)
  const rrbAlp = getMarkingSchemeForExam("rrb_alp");
  assert.strictEqual(rrbAlp.pos, 1.0);
  assert.strictEqual(rrbAlp.neg, 0.33);

  // 9. CAT Base (+3.0 / -1.0)
  const cat = getMarkingSchemeForExam("CAT");
  assert.strictEqual(cat.pos, 3.0);
  assert.strictEqual(cat.neg, 1.0);
});

test("Phase 8.1: CAT question-level scoring evaluates MCQ vs TITA separately", () => {
  const mcqScheme = getMarkingSchemeForQuestion("CAT", "VARC", "Verbal", "MCQ");
  assert.strictEqual(mcqScheme.pos, 3.0);
  assert.strictEqual(mcqScheme.neg, 1.0);

  const titaScheme = getMarkingSchemeForQuestion("CAT", "QA", "Quant", "TITA");
  assert.strictEqual(titaScheme.pos, 3.0);
  assert.strictEqual(titaScheme.neg, 0.0);

  const numericalScheme = getMarkingSchemeForQuestion("CAT", "QA", "Quant", "NUMERICAL");
  assert.strictEqual(numericalScheme.pos, 3.0);
  assert.strictEqual(numericalScheme.neg, 0.0);
});

test("Phase 8.1: Authoritative evaluation: Banking incorrect answers accumulate -0.25 penalty", () => {
  const questions = [
    { id: "q1", correctAnswer: "A", section: "eng_sec", subject: "English" },
    { id: "q2", correctAnswer: "B", section: "qa_sec", subject: "Quant" },
    { id: "q3", correctAnswer: "C", section: "reaz_sec", subject: "Reasoning" },
    { id: "q4", correctAnswer: "D", section: "reaz_sec", subject: "Reasoning" },
  ];

  const answers = {
    q1: { ans: "A" }, // Correct: +1.0
    q2: { ans: "C" }, // Wrong: -0.25
    q3: { ans: "" },  // Unanswered: 0.0
    q4: { ans: "A" }, // Wrong: -0.25
  };

  const result = evaluateTestAttempt("IBPS PO", questions, answers, 180);
  assert.strictEqual(result.totalQuestions, 4);
  assert.strictEqual(result.correctCount, 1);
  assert.strictEqual(result.wrongCount, 2);
  assert.strictEqual(result.unansweredCount, 1);
  assert.strictEqual(result.positiveMarksEarned, 1.0);
  assert.strictEqual(result.negativeMarksPenalty, 0.50);
  assert.strictEqual(result.rawScore, 0.50);
  assert.strictEqual(result.finalScore, 0.50);
});

test("Phase 8.1: Authoritative evaluation: UGC NET incorrect answers have ZERO negative penalty", () => {
  const questions = [
    { id: "q1", correctAnswer: "A", section: "ta_sec", subject: "Teaching Aptitude" },
    { id: "q2", correctAnswer: "B", section: "ta_sec", subject: "Research Aptitude" },
    { id: "q3", correctAnswer: "C", section: "ta_sec", subject: "Communication" },
  ];

  const answers = {
    q1: { ans: "A" }, // Correct: +2.0
    q2: { ans: "D" }, // Wrong: ZERO penalty (0.0)
    q3: { ans: "" },  // Unanswered: 0.0
  };

  const result = evaluateTestAttempt("UGC NET", questions, answers, 150);
  assert.strictEqual(result.totalQuestions, 3);
  assert.strictEqual(result.correctCount, 1);
  assert.strictEqual(result.wrongCount, 1);
  assert.strictEqual(result.unansweredCount, 1);
  assert.strictEqual(result.positiveMarksEarned, 2.0);
  assert.strictEqual(result.negativeMarksPenalty, 0.0);
  assert.strictEqual(result.rawScore, 2.0);
  assert.strictEqual(result.finalScore, 2.0);
});

test("Phase 8.1: Authoritative evaluation: CAT MCQ (-1.0) and TITA (0.0) incorrect answers evaluated separately", () => {
  const questions = [
    { id: "q1", correctAnswer: "A", section: "VARC", subject: "Verbal", questionType: "MCQ" },
    { id: "q2", correctAnswer: "B", section: "VARC", subject: "Verbal", questionType: "MCQ" },
    { id: "q3", correctAnswer: "42", section: "QA", subject: "Quant", questionType: "TITA" },
    { id: "q4", correctAnswer: "99", section: "QA", subject: "Quant", questionType: "TITA" },
  ];

  const answers = {
    q1: { ans: "A" },  // Correct MCQ: +3.0
    q2: { ans: "C" },  // Wrong MCQ: -1.0 penalty
    q3: { ans: "42" }, // Correct TITA: +3.0
    q4: { ans: "50" }, // Wrong TITA: 0.0 penalty
  };

  const result = evaluateTestAttempt("CAT", questions, answers, 240);
  assert.strictEqual(result.totalQuestions, 4);
  assert.strictEqual(result.correctCount, 2);
  assert.strictEqual(result.wrongCount, 2);
  assert.strictEqual(result.positiveMarksEarned, 6.0);
  assert.strictEqual(result.negativeMarksPenalty, 1.0); // Only MCQ penalized
  assert.strictEqual(result.rawScore, 5.0);
  assert.strictEqual(result.finalScore, 5.0);
});

test("Phase 8.1: Unknown or missing exam handling throws controlled error without defaulting to NEET", () => {
  // Empty exam name throws invalid-argument
  assert.throws(
    () => getMarkingSchemeForExam(""),
    (err) => err.code === "invalid-argument"
  );

  // Unknown exam name throws invalid-argument rather than returning NEET +4/-1
  assert.throws(
    () => getMarkingSchemeForExam("NON_EXISTENT_OLYMPIAD_XYZ"),
    (err) => err.code === "invalid-argument"
  );

  // evaluateTestAttempt with unknown exam throws invalid-argument
  assert.throws(
    () => evaluateTestAttempt("UNKNOWN_EXAM_FOO", [{ id: "q1", correctAnswer: "A" }], { q1: "A" }),
    (err) => err.code === "invalid-argument"
  );
});

test("Phase 8.1: Railway normalization preserves all 5 distinct railway exam keys", () => {
  assert.strictEqual(normalizeExamKey("rrb_ntpc"), "RRB_NTPC");
  assert.strictEqual(normalizeExamKey("rrb_group_d"), "RRB_GROUP_D");
  assert.strictEqual(normalizeExamKey("rrb_alp"), "RRB_ALP");
  assert.strictEqual(normalizeExamKey("rrb_technician"), "RRB_TECHNICIAN");
  assert.strictEqual(normalizeExamKey("rrb_je"), "RRB_JE");
});

test("Phase 8.1: Railway normalization handles supported aliases without cross-exam identity loss", () => {
  assert.strictEqual(normalizeExamKey("RRB NTPC CBT-1"), "RRB_NTPC");
  assert.strictEqual(normalizeExamKey("Railway Group D Level 1"), "RRB_GROUP_D");
  assert.strictEqual(normalizeExamKey("Assistant Loco Pilot (ALP)"), "RRB_ALP");
  assert.strictEqual(normalizeExamKey("RRB Technician Grade III"), "RRB_TECHNICIAN");
  assert.strictEqual(normalizeExamKey("RRB Junior Engineer CBT 1"), "RRB_JE");
});

test("Phase 8.1: Normalization: Missing or unrecognized inputs do not silently become NEET or RRB NTPC", () => {
  assert.strictEqual(normalizeExamKey(""), "UNKNOWN");
  assert.strictEqual(normalizeExamKey(null), "UNKNOWN");
  assert.strictEqual(normalizeExamKey(undefined), "UNKNOWN");
  assert.strictEqual(normalizeExamKey("   "), "UNKNOWN");
  assert.strictEqual(normalizeExamKey("Special State Board Exam"), "SPECIAL_STATE_BOARD_EXAM");
});

test("Phase 8.1: Regression test for existing NEET, JEE Main, and UPSC marking schemes", () => {
  const neet = getMarkingSchemeForExam("NEET UG");
  assert.strictEqual(neet.pos, 4.0);
  assert.strictEqual(neet.neg, 1.0);

  const jee = getMarkingSchemeForExam("JEE Main Paper 1");
  assert.strictEqual(jee.pos, 4.0);
  assert.strictEqual(jee.neg, 1.0);

  const upsc = getMarkingSchemeForExam("UPSC Civil Services Prelims");
  assert.strictEqual(upsc.pos, 2.0);
  assert.strictEqual(upsc.neg, 0.66);
});

test("Strict numerical equivalence rejects malformed and non-finite values", () => {
  // Valid finite decimal representations remain equivalent.
  assert.strictEqual(areOptionsEquivalent("10.0", "10.000", true), true);
  assert.strictEqual(areOptionsEquivalent("+1.25", "1.25", true), true);
  assert.strictEqual(areOptionsEquivalent("-.5", "-0.5", true), true);

  // Identical malformed strings must not pass via the exact-string shortcut.
  for (const value of ["12abc", "1.2.3", "Infinity", "-Infinity", "NaN", ""]) {
    assert.strictEqual(
      areOptionsEquivalent(value, value, true),
      false,
      `Expected invalid numerical value "${value}" to be rejected`
    );
  }

  // Malformed values must not compare equal to an otherwise valid number.
  assert.strictEqual(areOptionsEquivalent("12abc", "12", true), false);
  assert.strictEqual(areOptionsEquivalent("1e3", "1000", true), false);
});


test("Ranking eligibility policy is consistent for answer-key protection and production submission", () => {
  assert.strictEqual(isRankingEligibleTest({ isOfficial: true, isPublic: true }), true);
  assert.strictEqual(isRankingEligibleTest({ isOfficial: true, isPublic: true, countsTowardRanking: false }), false);
  assert.strictEqual(isRankingEligibleTest({ isOfficial: false, isPublic: true, countsTowardRanking: true }), true);
  assert.strictEqual(isRankingEligibleTest({ isOfficial: false, isPublic: false, countsTowardRanking: true }), false);
});


test("Duplicate private answer-key question IDs are rejected", () => {
  const testData = { isOfficial: true, isPublic: true };
  const questions = [{ id: "q1", question: "Question 1", options: ["A", "B", "C", "D"] }];
  const privateKeyData = {
    questions: [
      { id: "q1", correctAnswer: "A" },
      { id: "q1", correctAnswer: "B" }
    ]
  };

  assert.throws(
    () => validateAndMergeAnswerKeys(testData, questions, privateKeyData),
    (err) => err.code === "failed-precondition" && /duplicate/i.test(err.message)
  );
});


test("NEET UG 2026 private grading metadata is merged only for the exact versioned policy", () => {
  const testData = {
    examId: "neet_ug",
    examYear: 2026,
    scoringVersion: "neet-ug-2026-v1",
    stageId: "neet_main",
    paperId: "neet_paper_1",
    isOfficial: true,
    isPublic: true
  };
  const rawQuestions = [
    { id: "q1", question: "Question", correctAnswer: "" }
  ];
  const privateKeyData = {
    questions: [{
      id: "q1",
      scoringStatus: "MULTIPLE_CORRECT",
      acceptedAnswers: ["A", "C"],
      explanation: "Trusted explanation"
    }]
  };

  const merged = validateAndMergeAnswerKeys(testData, rawQuestions, privateKeyData);
  assert.equal(merged.questions[0].scoringStatus, "MULTIPLE_CORRECT");
  assert.deepEqual(merged.questions[0].acceptedAnswers, ["A", "C"]);
  assert.equal(merged.questions[0].explanation, "Trusted explanation");
  assert.deepEqual(merged.solutionKeys.q1, {
    correctAnswer: "A, C",
    explanation: "Trusted explanation"
  });
  assert.equal(Object.hasOwn(merged.solutionKeys.q1, "scoringStatus"), false);
  assert.equal(Object.hasOwn(merged.solutionKeys.q1, "acceptedAnswers"), false);
});

test("NEET UG 2026 private grading metadata rejects unknown status and malformed accepted answers", () => {
  const testData = {
    examId: "neet_ug",
    examYear: 2026,
    scoringVersion: "neet-ug-2026-v1",
    stageId: "neet_main",
    paperId: "neet_paper_1",
    isOfficial: true,
    isPublic: true
  };
  const rawQuestions = [{ id: "q1", correctAnswer: "" }];

  assert.throws(
    () => validateAndMergeAnswerKeys(testData, rawQuestions, {
      questions: [{ id: "q1", scoringStatus: "GIVE_FREE_MARKS" }]
    }),
    error => error.code === "failed-precondition"
  );

  assert.throws(
    () => validateAndMergeAnswerKeys(testData, rawQuestions, {
      questions: [{ id: "q1", scoringStatus: "MULTIPLE_CORRECT", acceptedAnswers: ["A", "A"] }]
    }),
    error => error.code === "failed-precondition"
  );
});

test("NEET special grading statuses are rejected when the exact year/version/stage/paper identity does not match", () => {
  const identities = [
    { examId: "neet_ug", examYear: 2025, scoringVersion: "neet-ug-2026-v1", stageId: "neet_main", paperId: "neet_paper_1" },
    { examId: "neet_ug", examYear: 2026, scoringVersion: "1", stageId: "neet_main", paperId: "neet_paper_1" },
    { examId: "neet_ug", examYear: 2026, scoringVersion: "neet-ug-2026-v1", stageId: "neet_other", paperId: "neet_paper_1" },
    { examId: "neet_ug", examYear: 2026, scoringVersion: "neet-ug-2026-v1", stageId: "neet_main", paperId: "neet_paper_2" }
  ];

  for (const identity of identities) {
    assert.throws(
      () => validateAndMergeAnswerKeys(
        { ...identity, isOfficial: true, isPublic: true },
        [{ id: "q1", correctAnswer: "" }],
        { questions: [{ id: "q1", scoringStatus: "DROPPED" }] }
      ),
      error => error.code === "failed-precondition"
    );
  }
});


test("NEET UG 2026 exception statuses award bonus separately from ordinary correct counts", () => {
  const questions = [
    { id: "normal", correctAnswer: "A", scoringStatus: "NORMAL" },
    { id: "multi", correctAnswer: "", acceptedAnswers: ["A", "C"], scoringStatus: "MULTIPLE_CORRECT" },
    { id: "all", correctAnswer: "", scoringStatus: "ALL_OPTIONS_CORRECT" },
    { id: "dropped", correctAnswer: "", scoringStatus: "DROPPED" },
    { id: "no-valid", correctAnswer: "", scoringStatus: "NO_VALID_OPTION" },
    { id: "invalid", correctAnswer: "", scoringStatus: "INVALID_QUESTION" }
  ];
  const answers = {
    normal: "A",
    multi: "C",
    all: "B",
    dropped: "",
    "no-valid": "D"
  };

  const result = evaluateTestAttempt("NEET UG", questions, answers, 60);
  assert.equal(result.correctCount, 2);
  assert.equal(result.wrongCount, 0);
  assert.equal(result.unansweredCount, 2);
  assert.equal(result.attemptedCount, 4);
  assert.equal(result.bonusCount, 4);
  assert.equal(result.bonusMarksEarned, 16);
  assert.equal(result.positiveMarksEarned, 8);
  assert.equal(result.negativeMarksPenalty, 0);
  assert.equal(result.rawScore, 24);
  assert.equal(result.finalScore, 24);
  assert.equal(result.maxScore, 24);
  assert.equal(result.accuracyPercent, 100);
});

test("NEET UG 2026 MULTIPLE_CORRECT rejects unaccepted options with the normal negative mark", () => {
  const result = evaluateTestAttempt(
    "NEET UG",
    [{ id: "multi", correctAnswer: "", acceptedAnswers: ["A", "C"], scoringStatus: "MULTIPLE_CORRECT" }],
    { multi: "B" }
  );
  assert.equal(result.correctCount, 0);
  assert.equal(result.wrongCount, 1);
  assert.equal(result.negativeMarksPenalty, 1);
  assert.equal(result.bonusCount, 0);
  assert.equal(result.finalScore, 0);
});

test("NEET UG 2026 ALL_OPTIONS_CORRECT awards only when attempted; dropped and invalid questions award when blank", () => {
  const result = evaluateTestAttempt(
    "NEET UG",
    [
      { id: "all-blank", correctAnswer: "", scoringStatus: "ALL_OPTIONS_CORRECT" },
      { id: "dropped-blank", correctAnswer: "", scoringStatus: "DROPPED" },
      { id: "invalid-blank", correctAnswer: "", scoringStatus: "INVALID_QUESTION" }
    ],
    {}
  );
  assert.equal(result.unansweredCount, 3);
  assert.equal(result.bonusCount, 2);
  assert.equal(result.bonusMarksEarned, 8);
  assert.equal(result.finalScore, 8);
});


test("NEET UG 2026 authoritative subject breakdown includes private bonus marks without inflating accuracy", () => {
  const result = evaluateTestAttempt(
    "NEET UG",
    [
      { id: "p1", subject: "Physics", correctAnswer: "A", scoringStatus: "NORMAL" },
      { id: "p2", subject: "Physics", correctAnswer: "", scoringStatus: "DROPPED" },
      { id: "c1", subject: "Chemistry", correctAnswer: "", acceptedAnswers: ["A", "C"], scoringStatus: "MULTIPLE_CORRECT" },
      { id: "b1", subject: "Biology", correctAnswer: "", scoringStatus: "ALL_OPTIONS_CORRECT" }
    ],
    { p1: "A", c1: "C", b1: "B" }
  );

  assert.deepEqual(result.subjectBreakdown.map(item => ({
    subject: item.subject,
    total: item.total,
    correctCount: item.correctCount,
    wrongCount: item.wrongCount,
    unansweredCount: item.unansweredCount,
    bonusCount: item.bonusCount,
    bonusMarksEarned: item.bonusMarksEarned,
    score: item.score,
    maxScore: item.maxScore,
    accuracyPercent: item.accuracyPercent
  })), [
    { subject: "Physics", total: 2, correctCount: 1, wrongCount: 0, unansweredCount: 1, bonusCount: 1, bonusMarksEarned: 4, score: 8, maxScore: 8, accuracyPercent: 100 },
    { subject: "Chemistry", total: 1, correctCount: 1, wrongCount: 0, unansweredCount: 0, bonusCount: 0, bonusMarksEarned: 0, score: 4, maxScore: 4, accuracyPercent: 100 },
    { subject: "Biology", total: 1, correctCount: 0, wrongCount: 0, unansweredCount: 0, bonusCount: 1, bonusMarksEarned: 4, score: 4, maxScore: 4, accuracyPercent: 0 }
  ]);
});


test("Private answer-key validation rejects malformed IDs, extra IDs, and duplicate source question IDs", () => {
  const testData = { isOfficial: true, isPublic: true };
  assert.throws(
    () => validateAndMergeAnswerKeys(testData, [{ id: "q1", correctAnswer: "A" }], {
      questions: [{ correctAnswer: "A" }]
    }),
    error => error.code === "failed-precondition"
  );
  assert.throws(
    () => validateAndMergeAnswerKeys(testData, [{ id: "q1", correctAnswer: "A" }], {
      questions: [{ id: "q1", correctAnswer: "A" }, { id: "unexpected", correctAnswer: "B" }]
    }),
    error => error.code === "failed-precondition"
  );
  assert.throws(
    () => validateAndMergeAnswerKeys(testData, [
      { id: "q1", correctAnswer: "A" },
      { id: "q1", correctAnswer: "B" }
    ], {
      questions: [{ id: "q1", correctAnswer: "A" }]
    }),
    error => error.code === "failed-precondition"
  );
});


test("Public question payload cannot inject trusted NEET exception grading metadata", () => {
  const publicQuestion = {
    id: "q1",
    correctAnswer: "A",
    scoringStatus: "DROPPED",
    acceptedAnswers: ["A", "B"]
  };
  const merged = validateAndMergeAnswerKeys(
    { isOfficial: false, isPublic: false },
    [publicQuestion],
    null
  );
  assert.equal(merged.questions[0].scoringStatus, "NORMAL");
  assert.equal(Object.hasOwn(merged.questions[0], "acceptedAnswers"), false);
});


test("Validated answer-key fingerprint is deterministic and changes when trusted grading changes", () => {
  const first = [
    { id: "q2", scoringStatus: "DROPPED", correctAnswer: "" },
    { id: "q1", scoringStatus: "MULTIPLE_CORRECT", acceptedAnswers: ["C", "A"], correctAnswer: "" }
  ];
  const reordered = [
    { id: "q1", scoringStatus: "MULTIPLE_CORRECT", acceptedAnswers: ["A", "C"], correctAnswer: "" },
    { id: "q2", scoringStatus: "DROPPED", correctAnswer: "" }
  ];
  const changed = [
    { id: "q1", scoringStatus: "MULTIPLE_CORRECT", acceptedAnswers: ["A", "B"], correctAnswer: "" },
    { id: "q2", scoringStatus: "DROPPED", correctAnswer: "" }
  ];
  assert.equal(createAnswerKeyFingerprint(first), createAnswerKeyFingerprint(reordered));
  assert.notEqual(createAnswerKeyFingerprint(first), createAnswerKeyFingerprint(changed));
  assert.match(createAnswerKeyFingerprint(first), /^[a-f0-9]{64}$/);
});

test("Official ranking tests reject empty or malformed NORMAL private answer keys", () => {
  const testData = { isOfficial: true, isPublic: true };
  const rawQuestions = [{ id: "q1", correctAnswer: "A" }];

  for (const correctAnswer of ["", "   ", "NOT_AN_OPTION"]) {
    assert.throws(
      () => validateAndMergeAnswerKeys(testData, rawQuestions, {
        questions: [{ id: "q1", correctAnswer }]
      }),
      error => error.code === "failed-precondition"
    );
  }
});

test("Answer-key verification rejects non-finite numeric values", () => {
  assert.equal(isAnswerKeyVerified("Infinity"), false);
  assert.equal(isAnswerKeyVerified("-Infinity"), false);
  assert.equal(isAnswerKeyVerified("1e309"), false);
});

test("Numeric zero is a valid verified numerical answer key", () => {
  assert.equal(isAnswerKeyVerified("0"), true);
  assert.equal(isAnswerKeyVerified(0), true);
});
