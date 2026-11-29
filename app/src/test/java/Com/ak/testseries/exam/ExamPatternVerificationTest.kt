package Com.ak.testseries.exam

import Com.ak.testseries.data.SyllabusData
import org.junit.Assert.*
import org.junit.Test

/**
 * Rigorous Verification Test for all 23 registered competitive exams.
 * Verifies each exam against its actual configured pattern:
 * - sections
 * - question count (total and compulsory)
 * - question types
 * - options (e.g., 5 for Banking, 4 for NEET/JEE/UPSC/SSC, 0 for NVQ/NAT/TITA)
 * - compulsory/optional rules
 * - marks (sum of compulsory * positiveMarks == totalMarks)
 * - negative marking
 * - duration (minutes)
 * - language
 * Ensures no generic defaults are assumed.
 */
class ExamPatternVerificationTest {

    @Test
    fun verifyAllRegisteredExamsPatternIntegrity() {
        val allExams = UniversalExamRegistry.getAllExams()
        assertEquals("All registered competitive exams should match registry size", 25, allExams.size)

        val auditReports = ExamPatternValidator.auditAllRegisteredExams()
        assertEquals(25, auditReports.size)

        val verifiedExamIds = allExams.filter { it.verified }.map { it.examId }.toSet()
        val failedVerifiedExams = auditReports.filter { it.examId in verifiedExamIds && !it.isPatternValid }
        if (failedVerifiedExams.isNotEmpty()) {
            val failureMessages = failedVerifiedExams.joinToString("\n") {
                "${it.examName} (${it.examId}): ${it.errors.joinToString("; ")}"
            }
            fail("Source-verified exams failed pattern audit:\n$failureMessages")
        }

        // Only source-verified entries are held to official marks/pattern consistency.
        // Other registry entries are drafts and must remain explicitly unverified.
        auditReports.forEach { report ->
            val hasYearSpecificSource = report.examId == "neet_ug" || report.examId == "jee_main"
            assertEquals(
                "Only source-backed 2026 NEET/JEE entries may be verified; ${report.examId} must not inherit verification",
                hasYearSpecificSource,
                report.verified
            )
            assertTrue("Exam ${report.examName} must have language configured", report.language.isNotBlank())
            assertTrue("Exam ${report.examName} must have at least 1 paper", report.papers.isNotEmpty())
            if (report.examId in verifiedExamIds) {
                assertTrue("Verified exam ${report.examName} must have a valid pattern", report.isPatternValid)
                report.papers.forEach { paper ->
                    assertTrue("Paper ${paper.paperName} marks must be consistent", paper.isMarkingConsistent)
                    assertTrue("Paper ${paper.paperName} duration must be > 0", paper.durationMinutes > 0)
                    assertTrue("Paper ${paper.paperName} total questions must be > 0", paper.totalQuestions > 0)
                    assertTrue("Paper ${paper.paperName} compulsory questions must be <= total", paper.compulsoryQuestions <= paper.totalQuestions)
                }
            } else {
                assertFalse("Unverified draft exam ${report.examName} must not be promoted as verified", report.verified)
            }
        }
    }

    @Test
    fun verifyNeetUgConfiguredPattern() {
        val neet = UniversalExamRegistry.getExamById("neet_ug")
        assertNotNull("NEET UG must exist", neet)
        neet!!

        assertEquals("NEET UG", neet.examName)
        assertEquals(4, neet.defaultOptionCount)
        assertEquals("Bilingual (English & Hindi)", neet.language)
        assertTrue(neet.verified)

        val paper = neet.stages.first().papers.first()
        assertEquals(180, paper.durationMinutes)
        assertEquals(720.0, paper.totalMarks, 0.001)
        assertEquals(4, paper.subjects.size) // Physics, Chemistry, Botany, Zoology

        // NEET UG 2026: 45 compulsory questions per subject; no optional Section B.
        paper.subjects.forEach { subj ->
            assertEquals(1, subj.sections.size)
            val section = subj.sections.single()
            assertEquals(45, section.totalQuestions)
            assertEquals(45, section.compulsoryQuestions)
            assertEquals(4.0, section.positiveMarks, 0.001)
            assertEquals(1.0, section.negativeMarks, 0.001)
            assertEquals(QuestionType.MCQ_SINGLE, section.questionType)
        }

        val totalAttempted = paper.subjects.sumOf { s -> s.sections.sumOf { it.compulsoryQuestions } }
        assertEquals(180, totalAttempted)
        assertEquals(720.0, totalAttempted * 4.0, 0.001)
    }

    @Test
    fun verifyJeeMainConfiguredPattern() {
        val jee = UniversalExamRegistry.getExamById("jee_main")
        assertNotNull("JEE Main must exist", jee)
        jee!!

        assertEquals("JEE Main", jee.examName)
        assertEquals(4, jee.defaultOptionCount)
        assertEquals("Bilingual (English & Hindi)", jee.language)
        assertTrue(jee.verified)

        val paper = jee.stages.first().papers.first()
        assertEquals(180, paper.durationMinutes)
        assertEquals(300.0, paper.totalMarks, 0.001)
        assertEquals(3, paper.subjects.size) // Physics, Chemistry, Mathematics

        // Section A (20 compulsory MCQs) and Section B (5 compulsory numerical questions).
        paper.subjects.forEach { subj ->
            assertEquals(2, subj.sections.size)
            val secA = subj.sections[0]
            val secB = subj.sections[1]

            assertEquals(20, secA.totalQuestions)
            assertEquals(20, secA.compulsoryQuestions)
            assertEquals(4, secA.optionsCount)
            assertEquals(QuestionType.MCQ_SINGLE, secA.questionType)

            assertEquals(5, secB.totalQuestions)
            assertEquals(5, secB.compulsoryQuestions)
            assertEquals(0, secB.optionsCount)
            assertEquals(QuestionType.NUMERICAL_VALUE, secB.questionType)
        }

        val totalAttempted = paper.subjects.sumOf { s -> s.sections.sumOf { it.compulsoryQuestions } }
        assertEquals(75, totalAttempted)
        assertEquals(300.0, totalAttempted * 4.0, 0.001)
    }

    @Test
    fun verifyBankingExams5OptionsPattern() {
        val bankingIds = listOf("ibps_po", "ibps_clerk", "sbi_clerk", "sbi_po")
        bankingIds.forEach { examId ->
            val exam = UniversalExamRegistry.getExamById(examId)
            assertNotNull("Banking exam $examId must exist", exam)
            exam!!

            assertEquals("Banking exam $examId must have defaultOptionCount = 5", 5, exam.defaultOptionCount)
            assertEquals("Banking", exam.category)
            // Keep structural pattern checks independent from year-specific source verification, which is enforced by verifyAllRegisteredExamsPatternIntegrity.

            val paper = exam.stages.first().papers.first()
            assertEquals(60, paper.durationMinutes)
            assertEquals(100.0, paper.totalMarks, 0.001)

            paper.subjects.forEach { subj ->
                subj.sections.forEach { sec ->
                    assertEquals("Banking section ${sec.sectionName} in $examId must have optionsCount = 5", 5, sec.optionsCount)
                    assertEquals(1.0, sec.positiveMarks, 0.001)
                    assertEquals(0.25, sec.negativeMarks, 0.001)
                }
            }
        }
    }

    @Test
    fun verifyEnglishMediumExams() {
        val cat = UniversalExamRegistry.getExamById("cat")
        assertNotNull(cat)
        assertEquals("English", cat!!.language)
        assertEquals(120, cat.stages.first().papers.first().durationMinutes)
        assertEquals(198.0, cat.stages.first().papers.first().totalMarks, 0.001)

        val gate = UniversalExamRegistry.getExamById("gate")
        assertNotNull(gate)
        assertEquals("English", gate!!.language)
        assertEquals(180, gate.stages.first().papers.first().durationMinutes)
        assertEquals(100.0, gate.stages.first().papers.first().totalMarks, 0.001)
    }

    @Test
    fun verifyZeroNegativeMarkingExams() {
        val ctet = UniversalExamRegistry.getExamById("ctet")
        assertNotNull(ctet)
        ctet!!.stages.first().papers.first().subjects.forEach { s ->
            s.sections.forEach { sec ->
                assertEquals("CTET section ${sec.sectionName} must have 0.0 negative marks", 0.0, sec.negativeMarks, 0.001)
            }
        }

        val ugcNet = UniversalExamRegistry.getExamById("ugc_net")
        assertNotNull(ugcNet)
        ugcNet!!.stages.first().papers.first().subjects.forEach { s ->
            s.sections.forEach { sec ->
                assertEquals("UGC NET section ${sec.sectionName} must have 0.0 negative marks", 0.0, sec.negativeMarks, 0.001)
            }
        }

        val sscMts = UniversalExamRegistry.getExamById("ssc_mts")
        assertNotNull(sscMts)
        val mtsSubjects = sscMts!!.stages.first().papers.first().subjects
        // Session 1 Math & Reasoning must have 0.0 negative marks
        val session1Math = mtsSubjects.find { it.subjectId == "session_1_math" }!!
        assertEquals(0.0, session1Math.sections.first().negativeMarks, 0.001)
        val session1Reason = mtsSubjects.find { it.subjectId == "session_1_reasoning" }!!
        assertEquals(0.0, session1Reason.sections.first().negativeMarks, 0.001)
        // Session 2 GA & English must have 1.0 negative mark
        val session2Ga = mtsSubjects.find { it.subjectId == "session_2_ga" }!!
        assertEquals(1.0, session2Ga.sections.first().negativeMarks, 0.001)
    }

    @Test
    fun verifyDynamicPatternSubtitleGenerationForAllExams() {
        val allExams = UniversalExamRegistry.getAllExams()
        assertEquals(25, allExams.size)

        allExams.forEach { exam ->
            val subtitle = UniversalExamRegistry.getExamDisplaySubtitle(exam)
            assertTrue("Subtitle for ${exam.examName} must not be blank", subtitle.isNotBlank())
            assertTrue("Subtitle for ${exam.examName} must contain Qs", subtitle.contains("Qs"))
            assertTrue("Subtitle for ${exam.examName} must contain Marks", subtitle.contains("Marks"))
            assertTrue("Subtitle for ${exam.examName} must contain Mins", subtitle.contains("Mins"))
            if (exam.verified) {
                assertTrue("Verified exam ${exam.examName} must show its configured marking pattern: $subtitle", subtitle.contains("(+"))
            } else {
                assertTrue(
                    "Unverified exam ${exam.examName} must not claim an unverified marking policy: $subtitle",
                    subtitle.contains("Marking policy pending verification")
                )
            }
        }

        // Verify specific calculated subtitles come directly from registry
        val neetSub = UniversalExamRegistry.getExamDisplaySubtitleByName("NEET UG")
        assertTrue("NEET subtitle should show its verified 2026 pattern: $neetSub", neetSub.contains("180 Qs • 720 Marks • 180 Mins (+4, -1)"))

        val jeeSub = UniversalExamRegistry.getExamDisplaySubtitleByName("JEE Main")
        assertTrue("JEE subtitle should show its verified 2026 pattern: $jeeSub", jeeSub.contains("75 Qs • 300 Marks • 180 Mins (+4, -1)"))

        listOf("CUET UG", "GATE", "CTET").forEach { examName ->
            val subtitle = UniversalExamRegistry.getExamDisplaySubtitleByName(examName)
            assertTrue(
                "$examName must not publish unverified marking values: $subtitle",
                subtitle.contains("Marking policy pending verification")
            )
        }
    }

    @Test
    fun verifySyllabusDataPullsRegistrySubjectsForSpecialExams() {
        val upscSubjects = SyllabusData.getSubjectsForExam("UPSC CSE")
        assertTrue("UPSC CSE must include Indian Polity: $upscSubjects", upscSubjects.any { it.contains("Polity") })
        assertFalse("UPSC CSE must not fall back to generic Biology: $upscSubjects", upscSubjects.contains("Biology"))

        val gateSubjects = SyllabusData.getSubjectsForExam("GATE")
        assertTrue("GATE must include Engineering / Aptitude: $gateSubjects", gateSubjects.any { it.contains("General Aptitude") || it.contains("Technical") })
        assertFalse("GATE must not fall back to generic Biology: $gateSubjects", gateSubjects.contains("Biology"))
    }

    @Test
    fun verifyRuntimeGenerationMetadataDoesNotDefaultToGemini() {
        val model = UniversalQuestionModel(
            questionId = "test_q1",
            examId = "neet_ug",
            subjectId = "physics",
            questionText = "Sample Question",
            options = listOf("A", "B", "C", "D"),
            correctAnswer = "A"
        )
        // Default model MUST NOT falsely report gemini-3.5-flash when no AI was called
        assertEquals("Default generationModel must be empty to avoid false attribution", "", model.generationModel)
        assertFalse("Must never default to gemini model", model.generationModel.contains("gemini"))

        // When unprovided/missing, pipeline must fall back to UNAVAILABLE, never guessing a model name
        val unavailableModel = UniversalQuestionModel(
            questionId = "test_q2",
            examId = "neet_ug",
            subjectId = "physics",
            questionText = "Sample Question 2",
            options = listOf("A", "B", "C", "D"),
            correctAnswer = "B",
            generationModel = "UNAVAILABLE"
        )
        assertEquals("UNAVAILABLE", unavailableModel.generationModel)
    }

    @Test
    fun verifyBatchDifficultyValidationDetectsDeficienciesAndFlagsNonCompliance() {
        val targetRatio = DifficultyRatio(easyPercent = 40, mediumPercent = 40, hardPercent = 20)

        // 1. Compliant batch (4 Easy, 4 Medium, 2 Hard out of 10)
        val compliantQuestions = (1..10).map { i ->
            UniversalQuestionModel(
                questionId = "cq_$i",
                examId = "neet_ug",
                subjectId = "physics",
                questionText = "Question $i",
                options = listOf("A", "B", "C", "D"),
                correctAnswer = "A",
                difficulty = when {
                    i <= 4 -> DifficultyLevel.EASY
                    i <= 8 -> DifficultyLevel.MEDIUM
                    else -> DifficultyLevel.HARD
                }
            )
        }
        val compliantResult = QuestionValidationEngine.validateBatchDifficulty(compliantQuestions, targetRatio)
        assertTrue("Batch with 4 Easy, 4 Med, 2 Hard should be compliant with 40/40/20", compliantResult.isCompliant)
        assertTrue("Deficient list should be empty", compliantResult.deficientLevels.isEmpty())

        // 2. Non-compliant batch (10 Easy, 0 Medium, 0 Hard)
        val nonCompliantQuestions = (1..10).map { i ->
            UniversalQuestionModel(
                questionId = "ncq_$i",
                examId = "neet_ug",
                subjectId = "physics",
                questionText = "Question $i",
                options = listOf("A", "B", "C", "D"),
                correctAnswer = "A",
                difficulty = DifficultyLevel.EASY
            )
        }
        val nonCompliantResult = QuestionValidationEngine.validateBatchDifficulty(nonCompliantQuestions, targetRatio)
        assertFalse("Batch with 10 Easy and 0 Hard/Medium must NOT be compliant", nonCompliantResult.isCompliant)
        assertTrue("Must detect MEDIUM deficiency", nonCompliantResult.deficientLevels.contains(DifficultyLevel.MEDIUM))
        assertTrue("Must detect HARD deficiency", nonCompliantResult.deficientLevels.contains(DifficultyLevel.HARD))
        assertNotNull("Issue description must be provided", nonCompliantResult.issueDescription)
    }

    @Test
    fun verifyNumericalNatQuestionsAreOptionFreeAndPreserveFullDecimals() {
        // Valid NAT Question with Decimal Answer and empty options
        val natValidation = QuestionValidationEngine.validateQuestion(
            questionText = "Calculate the current flowing through the circuit in Amperes when V = 24.5V and R = 2.0 ohms.",
            options = emptyList(), // Option-free by design
            correctAnswer = "12.25", // Full decimal answer
            explanation = "Using Ohm's Law, I = V / R = 24.5 / 2.0 = 12.25 A.",
            questionType = QuestionType.NUMERICAL_VALUE
        )

        assertEquals("Option-free NAT must maintain 100% option integrity", 100, natValidation.qualityMetrics.optionIntegrity)
        assertEquals("Valid decimal answer must have 100% answer confidence", 100, natValidation.qualityMetrics.answerConfidence)
        assertEquals("Valid NAT question should be APPROVED", ValidationStatus.APPROVED, natValidation.status)
        assertTrue("No hard failure issues should be raised for NAT empty options", natValidation.issues.none { it.contains("Fewer than 4 options") })

        // Invalid NAT Question with non-numeric string answer
        val invalidNat = QuestionValidationEngine.validateQuestion(
            questionText = "Find the acceleration of the projectile at highest point.",
            options = emptyList(),
            correctAnswer = "Option B", // Invalid non-numeric answer for NAT
            explanation = "Acceleration is due to gravity downwards.",
            questionType = QuestionType.NUMERICAL
        )
        assertEquals("Invalid numeric answer must have 0% confidence", 0, invalidNat.qualityMetrics.answerConfidence)
        assertTrue("Must flag non-numeric answer for NAT", invalidNat.issues.any { it.contains("Numerical question expects a valid numeric value") })
    }

    @Test
    fun verifyFiveOptionExamsSupportOptionEWithoutFalseConflicts() {
        // 5-Option Banking Exam Question with Option E
        val fiveOptValidation = QuestionValidationEngine.validateQuestion(
            questionText = "Which of the following monetary policy tools is used to absorb excess liquidity from the market?",
            options = listOf(
                "Cash Reserve Ratio (CRR)",
                "Statutory Liquidity Ratio (SLR)",
                "Marginal Standing Facility (MSF)",
                "Bank Rate",
                "Standing Deposit Facility (SDF)"
            ),
            correctAnswer = "E", // Option E
            explanation = "Standing Deposit Facility allows RBI to absorb liquidity without providing collateral.",
            expectedOptionCount = 5
        )

        assertEquals("5 options provided must have 100% option integrity", 100, fiveOptValidation.qualityMetrics.optionIntegrity)
        assertEquals("Option E must be recognized with 100% confidence", 100, fiveOptValidation.qualityMetrics.answerConfidence)
        assertEquals("Valid 5-option question must be APPROVED", ValidationStatus.APPROVED, fiveOptValidation.status)
        assertTrue("No answer conflict issue should be present", fiveOptValidation.issues.none { it.contains("Answer conflict detected") })

        // 5-Option Exam with only 4 options provided should be flagged
        val missingFifthOption = QuestionValidationEngine.validateQuestion(
            questionText = "Sample banking question with missing fifth option.",
            options = listOf("Opt A", "Opt B", "Opt C", "Opt D"),
            correctAnswer = "A",
            explanation = "Sample explanation for test verification.",
            expectedOptionCount = 5
        )
        assertEquals("Fewer than 5 options must drop option integrity", 0, missingFifthOption.qualityMetrics.optionIntegrity)
        assertTrue("Must flag missing 5th option", missingFifthOption.issues.any { it.contains("Fewer than 5 options provided") })
    }
}
