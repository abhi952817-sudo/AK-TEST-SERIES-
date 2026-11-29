package Com.ak.testseries

import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.test.ext.junit.runners.AndroidJUnit4
import org.robolectric.annotation.Config
import Com.ak.testseries.ui.LoginScreen
import Com.ak.testseries.ui.ExamVerificationBadge
import androidx.compose.material3.MaterialTheme
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
@Config(sdk = [28])
class MainActivityTest {

    @get:Rule
    val composeTestRule = createComposeRule()

    @Test
    fun examVerificationBadgeShowsCorrectHindiAndEnglishStates() {
        composeTestRule.setContent {
            MaterialTheme {
                androidx.compose.foundation.layout.Column {
                    ExamVerificationBadge(isVerified = true, isHindi = true)
                    ExamVerificationBadge(isVerified = false, isHindi = true)
                    ExamVerificationBadge(isVerified = true, isHindi = false)
                    ExamVerificationBadge(isVerified = false, isHindi = false)
                }
            }
        }

        composeTestRule.onNodeWithText("2026 स्रोत-सत्यापित").assertIsDisplayed()
        composeTestRule.onNodeWithText("सत्यापन लंबित • आँकड़े ड्राफ्ट हैं").assertIsDisplayed()
        composeTestRule.onNodeWithText("2026 source-verified").assertIsDisplayed()
        composeTestRule.onNodeWithText("Verification pending • draft values").assertIsDisplayed()
    }

    @Test
    fun testRealSignInFlowRenderAndInteraction() {
        var googleSignInClicked = false
        var magicLinkClicked = false

        composeTestRule.setContent {
            LoginScreen(
                onGoogleSignInClick = { googleSignInClicked = true },
                onSignInClick = { _, _ -> },
                onSignUpClick = { _, _, _ -> },
                onMagicLinkClick = { magicLinkClicked = true }
            )
        }

        // Verify Real Google Auth button is rendered and clickable
        composeTestRule.onNodeWithText("Continue with Google").performScrollTo().performClick()
        assertTrue("Google sign in should be triggered", googleSignInClicked)

        // Verify Magic Link button is rendered
        composeTestRule.onNodeWithText("Send Magic Link").performScrollTo().assertIsDisplayed()
    }
}
