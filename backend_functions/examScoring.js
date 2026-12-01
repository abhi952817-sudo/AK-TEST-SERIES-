/**
 * Authoritative Server-Side Exam Scoring Engine
 * Strictly mirrors UniversalExamRegistry.kt and ExamScoringEngine.kt.
 */

const crypto = require("node:crypto");

const VALID_ANSWER_OPTIONS = new Set(["A", "B", "C", "D", "E", "1", "2", "3", "4", "5"]);
const STRICT_NUMBER_REGEX = /^[+-]?(\d+(\.\d+)?|\.\d+)$/;

function isVerifiedAnswerPart(value) {
  const clean = String(value).trim().toUpperCase();
  return VALID_ANSWER_OPTIONS.has(clean) ||
    (STRICT_NUMBER_REGEX.test(clean) && Number.isFinite(Number(clean)));
}

function isAnswerKeyVerified(key) {
  if (key === null || key === undefined) return false;
  const clean = String(key).trim().toUpperCase();
  if (clean.length === 0) return false;
  if (clean.includes(",")) {
    const parts = clean.split(",").map(part => part.trim());
    return parts.length > 0 && parts.every(isVerifiedAnswerPart);
  }
  return isVerifiedAnswerPart(clean);
}
function parseStrictFiniteNumber(value) {
  if (value === null || value === undefined) return NaN;
  const trimmed = String(value).trim();
  if (!STRICT_NUMBER_REGEX.test(trimmed)) return NaN;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : NaN;
}

function areOptionsEquivalent(ans1, ans2, isNumerical = false) {
  if (!ans1 || !ans2) return false;
  const a = String(ans1).trim().toUpperCase();
  const b = String(ans2).trim().toUpperCase();
  // Numerical answers must be finite, strictly formatted numbers even when the
  // input strings are identical (for example, "NaN" must never equal "NaN").
  if (isNumerical) {
    const num1 = parseStrictFiniteNumber(a);
    const num2 = parseStrictFiniteNumber(b);
    return !Number.isNaN(num1)
      && !Number.isNaN(num2)
      && Math.abs(num1 - num2) < 0.0001;
  }

  if (a === b) return true;

  const mapIndex = { "1": "A", "2": "B", "3": "C", "4": "D", "5": "E" };
  if (mapIndex[a] === b || mapIndex[b] === a) return true;

  const num1 = parseStrictFiniteNumber(a);
  const num2 = parseStrictFiniteNumber(b);
  if (!Number.isNaN(num1) && !Number.isNaN(num2)) {
    return Math.abs(num1 - num2) < 0.0001;
  }
  return false;
}

function isUserAnswerCorrect(userAns, correctAns, isNumerical = false) {
  if (!userAns || !correctAns) return false;
  const u = String(userAns).trim().toUpperCase();
  const c = String(correctAns).trim().toUpperCase();
  if (u.length === 0 || c.length === 0) return false;
  if (areOptionsEquivalent(u, c, isNumerical)) return true;

  if (c.includes(",")) {
    const acceptedKeys = c.split(",").map(k => k.trim());
    const userParts = u.split(",").map(k => k.trim()).sort();
    const correctParts = acceptedKeys.slice().sort();

    if (userParts.join(",") === correctParts.join(",")) return true;
    if (acceptedKeys.some(k => areOptionsEquivalent(u, k, isNumerical))) return true;
  }
  return false;
}

/**
 * Normalizes exam titles to canonical group identifiers.
 * Strictly preserves the distinct identities of all Railway exams (RRB NTPC, RRB Group D,
 * RRB ALP, RRB Technician, RRB JE) and other canonical exam IDs without loss.
 */
function normalizeExamKey(examName) {
  if (!examName || typeof examName !== "string" || examName.trim().length === 0) {
    return "UNKNOWN";
  }
  const name = examName.trim().toLowerCase();
  if (name === "all") return "ALL";

  // Medical
  if (name.includes("neet")) return "NEET";

  // Engineering
  if (name.includes("jee adv") || name === "jee_advanced") return "JEE_ADVANCED";
  if (name.includes("jee main") || name === "jee_main" || name.includes("jee")) return "JEE_MAIN";
  if (name.includes("gate")) return "GATE";

  // University
  if (name.includes("cuet")) return "CUET";

  // Civil Services & Defence
  if (name.includes("upsc") || name.includes("civil services")) return "UPSC";
  if (name.includes("nda")) return "NDA";
  if (name.includes("cds")) return "CDS";

  // SSC
  if (name.includes("cgl") || name.includes("ssc_cgl")) return "SSC_CGL";
  if (name.includes("chsl") || name.includes("ssc_chsl")) return "SSC_CHSL";
  if (name.includes("mts") || name.includes("ssc_mts")) return "SSC_MTS";
  if (name.includes("cpo") || name.includes("ssc_cpo")) return "SSC_CPO";
  if (name.includes("ssc_gd") || name.includes("ssc gd") || name === "gd") return "SSC_GD";

  // Banking
  if (name.includes("ibps_po") || name.includes("ibps po")) return "IBPS_PO";
  if (name.includes("ibps_clerk") || name.includes("ibps clerk")) return "IBPS_CLERK";
  if (name.includes("sbi_po") || name.includes("sbi po")) return "SBI_PO";
  if (name.includes("sbi_clerk") || name.includes("sbi clerk")) return "SBI_CLERK";

  // Teaching
  if (name.includes("ctet") || name.includes("uptet")) return "CTET";
  if (name.includes("ugc_net") || name.includes("ugc net") || name === "ugc" || (name.includes("net") && !name.includes("neet"))) return "UGC_NET";

  // Management
  if (name.includes("cat")) return "CAT";

  // Railways - DISTINCT CANONICAL IDENTITIES (Do not collapse!)
  if (name.includes("group_d") || name.includes("group d") || name.includes("level 1")) return "RRB_GROUP_D";
  if (name.includes("alp") || name.includes("loco pilot")) return "RRB_ALP";
  if (name.includes("technician") || name.includes("rrb_tech")) return "RRB_TECHNICIAN";
  if (name.includes("rrb_je") || name.includes("rrb je") || name.includes("junior engineer")) return "RRB_JE";
  if (name.includes("ntpc") || name.includes("rrb_ntpc")) return "RRB_NTPC";
  if (name === "rrb" || name === "railways" || name === "railway") return "RRB_NTPC"; // Legacy fallback only for bare generic string

  // Preserve canonical string format without collapsing into NEET or RRB NTPC
  return examName.trim().toUpperCase().replace(/\s+/g, "_");
}

function getMarkingSchemeForExam(examName) {
  const name = String(examName || "").trim().toLowerCase();
  if (!name) {
    const err = new Error("Exam name cannot be empty");
    err.code = "invalid-argument";
    throw err;
  }

  // Medical
  if (name.includes("neet")) return { pos: 4.0, neg: 1.0 };

  // Engineering
  if (name.includes("jee adv") || name === "jee_advanced") return { pos: 4.0, neg: 2.0 };
  if (name.includes("jee main") || name === "jee_main" || name === "jee") return { pos: 4.0, neg: 1.0 };
  if (name.includes("gate")) return { pos: 1.0, neg: 0.33 };

  // University
  if (name.includes("cuet")) return { pos: 5.0, neg: 1.0 };

  // Civil Services & Defence
  if (name.includes("upsc") || name.includes("civil services")) return { pos: 2.0, neg: 0.66 };
  if (name.includes("nda")) return { pos: 4.0, neg: 1.33 };
  if (name.includes("cds")) return { pos: 1.0, neg: 0.33 };

  // SSC
  if (name.includes("cgl") || name.includes("ssc_cgl")) return { pos: 2.0, neg: 0.50 };
  if (name.includes("chsl") || name.includes("ssc_chsl")) return { pos: 2.0, neg: 0.50 };
  if (name.includes("mts") || name.includes("ssc_mts")) return { pos: 3.0, neg: 1.0 };
  if (name.includes("cpo") || name.includes("ssc_cpo")) return { pos: 1.0, neg: 0.25 };
  if (name.includes("ssc_gd") || name.includes("ssc gd") || name === "gd") return { pos: 2.0, neg: 0.25 };

  // Banking (Confirmed from UniversalExamRegistry.kt: +1.0 / -0.25)
  if (name.includes("ibps_po") || name.includes("ibps po")) return { pos: 1.0, neg: 0.25 };
  if (name.includes("ibps_clerk") || name.includes("ibps clerk")) return { pos: 1.0, neg: 0.25 };
  if (name.includes("sbi_po") || name.includes("sbi po")) return { pos: 1.0, neg: 0.25 };
  if (name.includes("sbi_clerk") || name.includes("sbi clerk")) return { pos: 1.0, neg: 0.25 };
  if (name.includes("ibps") || name.includes("sbi") || name.includes("banking")) return { pos: 1.0, neg: 0.25 };

  // Teaching
  if (name.includes("ctet") || name.includes("uptet")) return { pos: 1.0, neg: 0.0 };
  if (name.includes("ugc_net") || name.includes("ugc net") || name === "ugc" || (name.includes("net") && !name.includes("neet"))) return { pos: 2.0, neg: 0.0 };

  // Management
  if (name.includes("cat")) return { pos: 3.0, neg: 1.0 };

  // Railways
  if (name.includes("alp") || name.includes("loco pilot")) return { pos: 1.0, neg: 0.33 };
  if (name.includes("technician")) return { pos: 1.0, neg: 0.33 };
  if (name.includes("group_d") || name.includes("group d")) return { pos: 1.0, neg: 0.33 };
  if (name.includes("rrb_je") || name.includes("rrb je") || name.includes("junior engineer")) return { pos: 1.0, neg: 0.33 };
  if (name.includes("rrb") || name.includes("ntpc")) return { pos: 1.0, neg: 0.33 };

  // Controlled error for unsupported/unrecognized exams (DO NOT SILENTLY RETURN NEET!)
  const err = new Error(`Unsupported or unrecognized exam scheme: "${examName}"`);
  err.code = "invalid-argument";
  throw err;
}

function getMarkingSchemeForQuestion(examName, sectionIdOrName = "", subjectName = "", questionType = "") {
  const name = String(examName || "").trim().toLowerCase();
  const sec = String(sectionIdOrName || "").trim().toLowerCase();
  const sub = String(subjectName || "").trim().toLowerCase();
  const type = String(questionType || "").trim().toUpperCase();

  // CAT
  if (name.includes("cat")) {
    const isTitaOrNumerical = type === "TITA" || type === "NUMERICAL" || type === "NUMERICAL_VALUE";
    if (isTitaOrNumerical) return { pos: 3.0, neg: 0.0 };
    return { pos: 3.0, neg: 1.0 };
  }

  // JEE Advanced
  if (name.includes("jee adv") || name === "jee_advanced") {
    const isMulti = sec.includes("multi") || type === "MCQ_MULTIPLE" || type === "MULTIPLE";
    const isNum = sec.includes("num") || sec.includes("nvq") || type === "NUMERICAL" || type === "NUMERICAL_VALUE" || type === "TITA";
    const isSingle = sec.includes("single") || type === "MCQ_SINGLE" || type === "MCQ";
    if (isMulti) return { pos: 4.0, neg: 2.0 };
    if (isNum) return { pos: 3.0, neg: 0.0 };
    if (isSingle) return { pos: 3.0, neg: 1.0 };
  }

  // NDA
  if (name.includes("nda")) {
    const isMath = sec.includes("math") || sub.includes("math");
    const isGat = sec.includes("gat") || sec.includes("eng") || sec.includes("gk") || sub.includes("gat") || sub.includes("eng") || sub.includes("gk") || sub.includes("science");
    if (isMath && !isGat) return { pos: 2.5, neg: 0.83 };
    if (isGat) return { pos: 4.0, neg: 1.33 };
  }

  // CDS
  if (name.includes("cds")) {
    const isMath = sec.includes("math") || sub.includes("math");
    if (isMath) return { pos: 1.0, neg: 0.33 };
    return { pos: 0.83, neg: 0.27 };
  }

  // GATE
  if (name.includes("gate")) {
    const is2Mark = sec.includes("2m") || sec.includes("2-mark") || sec.includes("2_mark") || sec.includes("2 mark") || sub.includes("2m");
    const isTechOrNum = sec.includes("tech") || type === "NUMERICAL_VALUE" || type === "NUMERICAL" || type === "TITA" || sub.includes("tech") || sub.includes("engineering");
    if (isTechOrNum) {
      return is2Mark ? { pos: 2.0, neg: 0.0 } : { pos: 1.0, neg: 0.0 };
    } else {
      return is2Mark ? { pos: 2.0, neg: 0.66 } : { pos: 1.0, neg: 0.33 };
    }
  }

  // SSC MTS
  if (name.includes("mts") || name.includes("ssc_mts")) {
    const isSession1 = sec.includes("session_1") || sec.includes("math") || sec.includes("reason") || sub.includes("session_1") || sub.includes("math") || sub.includes("reason");
    const isSession2 = sec.includes("session_2") || sec.includes("ga") || sec.includes("eng") || sub.includes("session_2") || sub.includes("awareness") || sub.includes("english");
    if (isSession2 && !isSession1) return { pos: 3.0, neg: 1.0 };
    if (isSession1) return { pos: 3.0, neg: 0.0 };
  }

  return getMarkingSchemeForExam(examName);
}

function hasMultipleMarkingSchemes(examName) {
  const name = String(examName || "").trim().toLowerCase();
  return name.includes("nda") || name.includes("cds") || name.includes("gate") || name.includes("mts") || name.includes("jee adv") || name === "jee_advanced" || name.includes("cat");
}

/**
 * Authoritative Evaluation of Test Attempt
 */
function evaluateTestAttempt(targetExam, questions, userAnswers, timeSpentSeconds = 0) {
  if (typeof targetExam !== "string" || targetExam.trim().length === 0) {
    const error = new Error("A canonical targetExam is required; refusing to assume NEET.");
    error.code = "invalid-argument";
    throw error;
  }
  const exam = targetExam.trim();
  const baseScheme = getMarkingSchemeForExam(exam);
  const isMultiScheme = hasMultipleMarkingSchemes(exam);
  const isCat = exam.toLowerCase().includes("cat");

  let correctCount = 0;
  let wrongCount = 0;
  let unansweredCount = 0;
  let attemptedCount = 0;
  let bonusCount = 0;
  let positiveMarksEarned = 0.0;
  let negativeMarksPenalty = 0.0;
  let bonusMarksEarned = 0.0;
  let maxPossible = 0.0;
  const subjectGroups = new Map();

  const allowedStatuses = NEET_UG_2026_SCORING_STATUSES;
  for (const q of questions) {
    const qId = q.id;
    const rawUserOpt = userAnswers[qId] ? (typeof userAnswers[qId] === "object" ? userAnswers[qId].ans : userAnswers[qId]) : null;
    const userOpt = rawUserOpt ? String(rawUserOpt).trim().toUpperCase() : "";
    const correctOpt = q.correctAnswer ? String(q.correctAnswer).trim().toUpperCase() : "";
    const status = String(q.scoringStatus || "NORMAL").trim().toUpperCase();
    if (!allowedStatuses.has(status)) {
      const error = new Error("Unsupported or unverified question scoring status: " + status + ".");
      error.code = "failed-precondition";
      throw error;
    }

    const scheme = isMultiScheme
      ? getMarkingSchemeForQuestion(exam, q.section, q.subject, q.questionType)
      : baseScheme;
    maxPossible += scheme.pos;

    const subject = String(q.subject || q.subjectName || q.subjectId || "Unspecified").trim() || "Unspecified";
    if (!subjectGroups.has(subject)) {
      subjectGroups.set(subject, {
        subject, total: 0, attemptedCount: 0, correctCount: 0, wrongCount: 0,
        unansweredCount: 0, bonusCount: 0, positiveMarksEarned: 0,
        negativeMarksPenalty: 0, bonusMarksEarned: 0, maxScore: 0
      });
    }
    const group = subjectGroups.get(subject);
    group.total++;
    group.maxScore += scheme.pos;

    const isTitaOrNumerical = (q.questionType || "").toUpperCase() === "TITA" ||
      (q.questionType || "").toUpperCase() === "NUMERICAL" ||
      (q.questionType || "").toUpperCase() === "NUMERICAL_VALUE";
    const effectiveNegMark = (isCat && isTitaOrNumerical) ? 0.0 : scheme.neg;
    const isAnswered = Boolean(userOpt && userOpt !== "SKIPPED");

    if (!isAnswered) {
      unansweredCount++;
      group.unansweredCount++;
    } else {
      attemptedCount++;
      group.attemptedCount++;
    }

    if (status === "DROPPED" || status === "NO_VALID_OPTION" || status === "INVALID_QUESTION") {
      bonusCount++;
      bonusMarksEarned += scheme.pos;
      group.bonusCount++;
      group.bonusMarksEarned += scheme.pos;
      continue;
    }

    if (status === "ALL_OPTIONS_CORRECT") {
      if (isAnswered) {
        bonusCount++;
        bonusMarksEarned += scheme.pos;
        group.bonusCount++;
        group.bonusMarksEarned += scheme.pos;
      }
      continue;
    }

    if (!isAnswered) continue;

    let isCorrect = false;
    if (status === "MULTIPLE_CORRECT") {
      const acceptedAnswers = Array.isArray(q.acceptedAnswers)
        ? q.acceptedAnswers.map(value => String(value).trim().toUpperCase())
        : (correctOpt ? correctOpt.split(",").map(value => value.trim()) : []);
      if (acceptedAnswers.length < 2 ||
          acceptedAnswers.some(value => !NEET_UG_2026_VALID_OPTIONS.has(value)) ||
          new Set(acceptedAnswers).size !== acceptedAnswers.length) {
        const error = new Error("MULTIPLE_CORRECT requires at least two unique, valid accepted answers.");
        error.code = "failed-precondition";
        throw error;
      }
      isCorrect = isUserAnswerCorrect(userOpt, acceptedAnswers.join(", "), isTitaOrNumerical);
    } else {
      const isKeyVerified = isAnswerKeyVerified(correctOpt);
      if (!isKeyVerified) continue;
      isCorrect = isUserAnswerCorrect(userOpt, correctOpt, isTitaOrNumerical);
    }

    if (isCorrect) {
      correctCount++;
      positiveMarksEarned += scheme.pos;
      group.correctCount++;
      group.positiveMarksEarned += scheme.pos;
    } else {
      wrongCount++;
      negativeMarksPenalty += effectiveNegMark;
      group.wrongCount++;
      group.negativeMarksPenalty += effectiveNegMark;
    }
  }

  const round = value => Math.round(value * 100) / 100;
  const rawScore = positiveMarksEarned + bonusMarksEarned - negativeMarksPenalty;
  const finalScore = Math.max(0.0, rawScore);
  const accuracyDenominator = correctCount + wrongCount;
  const accuracyPercent = accuracyDenominator > 0
    ? round((correctCount / accuracyDenominator) * 100)
    : 0.0;
  const subjectBreakdown = Array.from(subjectGroups.values()).map(group => {
    const subjectRawScore = group.positiveMarksEarned + group.bonusMarksEarned - group.negativeMarksPenalty;
    const subjectAccuracyDenominator = group.correctCount + group.wrongCount;
    return {
      subject: group.subject,
      total: group.total,
      attemptedCount: group.attemptedCount,
      correctCount: group.correctCount,
      wrongCount: group.wrongCount,
      unansweredCount: group.unansweredCount,
      bonusCount: group.bonusCount,
      positiveMarksEarned: round(group.positiveMarksEarned),
      negativeMarksPenalty: round(group.negativeMarksPenalty),
      bonusMarksEarned: round(group.bonusMarksEarned),
      rawScore: round(subjectRawScore),
      score: round(Math.max(0.0, subjectRawScore)),
      maxScore: round(group.maxScore),
      accuracyPercent: subjectAccuracyDenominator > 0
        ? round((group.correctCount / subjectAccuracyDenominator) * 100)
        : 0.0
    };
  });

  return {
    totalQuestions: questions.length,
    attemptedCount,
    correctCount,
    wrongCount,
    unansweredCount,
    bonusCount,
    positiveMarksEarned: round(positiveMarksEarned),
    negativeMarksPenalty: round(negativeMarksPenalty),
    bonusMarksEarned: round(bonusMarksEarned),
    rawScore: round(rawScore),
    finalScore: round(finalScore),
    maxScore: round(maxPossible),
    accuracyPercent,
    subjectBreakdown,
    percentile: 0.0,
    timeSpentSeconds,
    correctMarksPerQuestion: baseScheme.pos,
    negativeMarksPerQuestion: baseScheme.neg,
  };
}

/**
 * Calculates genuine population-based percentile rank:
 * P = ((totalEligible - rank + 1) / totalEligible) * 100
 * Handles all boundary conditions deterministically.
 */
function calculatePopulationPercentile(rank, totalEligible) {
  const n = Number(totalEligible);
  const r = Number(rank);
  if (isNaN(n) || n <= 0) return 0.0;
  if (isNaN(r) || r <= 0) return 0.0;
  if (n === 1) return 100.0;
  if (r > n) return Math.round((1.0 / n) * 10000) / 100;

  const raw = ((n - r + 1) / n) * 100.0;
  const rounded = Math.round(raw * 100) / 100;
  return r === 1 ? 100.0 : Math.min(99.99, Math.max(0.01, rounded));
}

/**
 * Standard NTA/testing score-based percentile:
 * P = 100 * (Number of candidates with score <= candidate's score) / totalCandidates
 */
function calculateScorePercentileFromCounts(countBelow, countEqual, totalCount) {
  const n = Number(totalCount);
  if (isNaN(n) || n <= 0) return 0.0;
  const below = Math.max(0, Number(countBelow) || 0);
  const equal = Math.max(1, Number(countEqual) || 1);
  const raw = ((below + equal) / n) * 100.0;
  const rounded = Math.round(raw * 100) / 100;
  return Math.min(100.0, Math.max(0.01, rounded));
}

/**
 * Single source of truth for whether a test participates in competitive ranking.
 * Official tests are ranking-eligible by default unless explicitly disabled;
 * explicitly opted-in public tests may also qualify.
 */
function isRankingEligibleTest(testData = {}) {
  return (testData.countsTowardRanking === true ||
          (testData.countsTowardRanking !== false && testData.isOfficial === true)) &&
         (testData.isOfficial === true || testData.isPublic === true);
}

/**
 * Merges trusted private answer keys into questions in a fail-closed manner.
 * 
 * Rules:
 * 1. Ranking-eligible tests:
 *    - privateKeyData must be non-null and contain a non-empty list of keys.
 *    - EVERY question in rawQuestions must have a matching trusted answer key.
 *    - Never falls back to public question.correctAnswer.
 *    - Missing or incomplete private key throws failed-precondition error.
 * 2. Non-ranking / practice tests:
 *    - Merges private key if present.
 *    - Falls back to public question properties if private key is absent.
 */
const NEET_UG_2026_POLICY_IDENTITY = Object.freeze({
  examId: "neet_ug",
  examYear: "2026",
  scoringVersion: "neet-ug-2026-v1",
  stageId: "neet_main",
  paperId: "neet_paper_1"
});
const NEET_UG_2026_SCORING_STATUSES = new Set([
  "NORMAL",
  "MULTIPLE_CORRECT",
  "ALL_OPTIONS_CORRECT",
  "DROPPED",
  "NO_VALID_OPTION",
  "INVALID_QUESTION"
]);
const NEET_UG_2026_VALID_OPTIONS = new Set(["A", "B", "C", "D", "1", "2", "3", "4"]);

function validatePrivateScoringMetadata(testData, trustedKey) {
  const hasScoringMetadata =
    Object.prototype.hasOwnProperty.call(trustedKey, "scoringStatus") ||
    Object.prototype.hasOwnProperty.call(trustedKey, "acceptedAnswers");
  if (!hasScoringMetadata) {
    if (!isAnswerKeyVerified(trustedKey.correctAnswer)) {
      const err = new Error("NORMAL grading requires a verified correctAnswer.");
      err.code = "failed-precondition";
      throw err;
    }
    return { scoringStatus: "NORMAL" };
  }

  const versionMatches =
    testData &&
    testData.examId === NEET_UG_2026_POLICY_IDENTITY.examId &&
    String(testData.examYear) === NEET_UG_2026_POLICY_IDENTITY.examYear &&
    (testData.scoringVersion === NEET_UG_2026_POLICY_IDENTITY.scoringVersion ||
      testData.scoringVersion === 1) &&
    testData.stageId === NEET_UG_2026_POLICY_IDENTITY.stageId &&
    testData.paperId === NEET_UG_2026_POLICY_IDENTITY.paperId;
  if (!versionMatches) {
    const err = new Error("NEET special grading metadata requires the exact NEET UG 2026 exam/year/version/stage/paper identity.");
    err.code = "failed-precondition";
    throw err;
  }

  const status = String(trustedKey.scoringStatus || "NORMAL").trim().toUpperCase();
  if (!NEET_UG_2026_SCORING_STATUSES.has(status)) {
    const err = new Error("Private answer key contains an unknown NEET scoring status.");
    err.code = "failed-precondition";
    throw err;
  }

  if (status === "MULTIPLE_CORRECT") {
    let answers = trustedKey.acceptedAnswers;
    if (answers == null && typeof trustedKey.correctAnswer === "string") {
      answers = trustedKey.correctAnswer.split(",");
    }
    if (!Array.isArray(answers)) {
      const err = new Error("MULTIPLE_CORRECT requires acceptedAnswers or a comma-separated correctAnswer.");
      err.code = "failed-precondition";
      throw err;
    }
    const normalized = answers.map(value => String(value).trim().toUpperCase());
    if (normalized.length < 2 ||
        normalized.some(value => !NEET_UG_2026_VALID_OPTIONS.has(value)) ||
        new Set(normalized).size !== normalized.length) {
      const err = new Error("MULTIPLE_CORRECT acceptedAnswers must contain at least two unique valid NEET options.");
      err.code = "failed-precondition";
      throw err;
    }
    return { scoringStatus: status, acceptedAnswers: normalized };
  }

  if (Object.prototype.hasOwnProperty.call(trustedKey, "acceptedAnswers")) {
    const err = new Error("acceptedAnswers is only valid with MULTIPLE_CORRECT status.");
    err.code = "failed-precondition";
    throw err;
  }

  if (status === "NORMAL") {
    if (!isAnswerKeyVerified(trustedKey.correctAnswer)) {
      const err = new Error("NORMAL NEET grading requires a verified correctAnswer.");
      err.code = "failed-precondition";
      throw err;
    }
  } else if (trustedKey.correctAnswer != null && String(trustedKey.correctAnswer).trim() !== "") {
    const err = new Error(status + " must not include a correctAnswer.");
    err.code = "failed-precondition";
    throw err;
  }

  return { scoringStatus: status };
}

function validateAndMergeAnswerKeys(testData, rawQuestions, privateKeyData) {
  const countsTowardRanking = isRankingEligibleTest(testData);
  if (!Array.isArray(rawQuestions)) {
    const err = new Error("Source questions must be an array.");
    err.code = "failed-precondition";
    throw err;
  }

  const rawQuestionIds = new Set();
  for (const question of rawQuestions) {
    const questionId = question && typeof question.id === "string" ? question.id.trim() : "";
    if (!questionId || rawQuestionIds.has(questionId)) {
      const err = new Error("Source test contains a missing or duplicate question ID.");
      err.code = "failed-precondition";
      throw err;
    }
    rawQuestionIds.add(questionId);
  }

  const keyMap = new Map();
  if (privateKeyData) {
    const keyList = privateKeyData.questions ?? privateKeyData.keys ?? [];
    if (!Array.isArray(keyList)) {
      const err = new Error("Private answer-key questions must be an array.");
      err.code = "failed-precondition";
      throw err;
    }
    for (const item of keyList) {
      const questionId = item && typeof item.id === "string" ? item.id.trim() : "";
      if (!questionId) {
        const err = new Error("Private answer key contains an entry with a missing or invalid question ID.");
        err.code = "failed-precondition";
        throw err;
      }
      if (keyMap.has(questionId)) {
        const err = new Error("Private answer key contains duplicate question ID: " + questionId);
        err.code = "failed-precondition";
        throw err;
      }
      if (!rawQuestionIds.has(questionId)) {
        const err = new Error("Private answer key contains an unexpected question ID: " + questionId);
        err.code = "failed-precondition";
        throw err;
      }
      keyMap.set(questionId, item);
    }
  }

  if (countsTowardRanking && (!privateKeyData || keyMap.size === 0)) {
    const err = new Error("Official ranking-eligible test requires verified server-side answer keys. None found in private storage.");
    err.code = "failed-precondition";
    throw err;
  }

  const mergedQuestions = rawQuestions.map(q => {
    const qId = q.id.trim();
    const publicQuestion = { ...q };
    delete publicQuestion.scoringStatus;
    delete publicQuestion.acceptedAnswers;

    if (keyMap.has(qId)) {
      const trusted = keyMap.get(qId);
      const scoringMetadata = validatePrivateScoringMetadata(testData, trusted);
      return {
        ...publicQuestion,
        correctAnswer: trusted.correctAnswer || "",
        explanation: trusted.explanation || q.explanation || "",
        ...scoringMetadata
      };
    }
    if (countsTowardRanking) {
      const err = new Error("Official ranking-eligible test is missing trusted grading key for question ID: " + qId);
      err.code = "failed-precondition";
      throw err;
    }
    return {
      ...publicQuestion,
      correctAnswer: q.correctAnswer || "",
      explanation: q.explanation || "",
      scoringStatus: "NORMAL"
    };
  });

  const solutionKeys = {};
  for (const q of mergedQuestions) {
    const qId = q.id.trim();
    const trusted = keyMap.get(qId);
    solutionKeys[qId] = {
      correctAnswer: trusted
        ? (trusted.correctAnswer || (Array.isArray(trusted.acceptedAnswers) ? trusted.acceptedAnswers.join(", ") : ""))
        : (countsTowardRanking ? "" : (q.correctAnswer || "")),
      explanation: trusted ? (trusted.explanation || "") : (countsTowardRanking ? "" : (q.explanation || ""))
    };
  }

  return { questions: mergedQuestions, solutionKeys };
}

/**
 * Calculates exam-specific eligibility and qualifying test counts.
 * Strictly guarantees that qualifying tests in one exam (e.g. NEET) do not unlock
 * eligibility or count towards another exam (e.g. JEE Main).
 */
function getExamEligibility(userData, canonicalExam) {
  if (!userData) {
    return {
      qualifyingCount: 0,
      isEligible: false,
      competitiveScore: 0,
      minQualifyingTests: 2
    };
  }

  const examQCountKey = `qualifyingTestsCount_${canonicalExam}`;
  const qualifyingCount = typeof userData[examQCountKey] === "number" ? userData[examQCountKey] : 0;
  const examScoreKey = `cumulativeScore_${canonicalExam}`;
  const competitiveScore = typeof userData[examScoreKey] === "number" ? userData[examScoreKey] : 0;
  const isEligible = qualifyingCount >= 2;

  return {
    qualifyingCount,
    isEligible,
    competitiveScore,
    minQualifyingTests: 2
  };
}


function createAnswerKeyFingerprint(questions) {
  if (!Array.isArray(questions) || questions.length === 0) {
    const err = new Error("A non-empty validated question list is required for answer-key fingerprinting.");
    err.code = "failed-precondition";
    throw err;
  }
  const canonical = questions.map(question => {
    const id = question && typeof question.id === "string" ? question.id.trim() : "";
    if (!id) {
      const err = new Error("Answer-key fingerprinting requires a question ID for every question.");
      err.code = "failed-precondition";
      throw err;
    }
    return {
      id,
      scoringStatus: String(question.scoringStatus || "NORMAL").trim().toUpperCase(),
      correctAnswer: String(question.correctAnswer || "").trim().toUpperCase(),
      acceptedAnswers: Array.isArray(question.acceptedAnswers)
        ? question.acceptedAnswers.map(value => String(value).trim().toUpperCase()).sort()
        : []
    };
  }).sort((a, b) => a.id.localeCompare(b.id));
  return crypto.createHash("sha256").update(JSON.stringify(canonical)).digest("hex");
}

module.exports = {
  VALID_ANSWER_OPTIONS,
  isAnswerKeyVerified,
  areOptionsEquivalent,
  isUserAnswerCorrect,
  getMarkingSchemeForExam,
  getMarkingSchemeForQuestion,
  hasMultipleMarkingSchemes,
  evaluateTestAttempt,
  calculatePopulationPercentile,
  calculateScorePercentileFromCounts,
  validateAndMergeAnswerKeys,
  createAnswerKeyFingerprint,
  isRankingEligibleTest,
  getExamEligibility,
  normalizeExamKey,
};
