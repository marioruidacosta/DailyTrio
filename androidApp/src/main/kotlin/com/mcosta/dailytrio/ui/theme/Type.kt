package com.mcosta.dailytrio.ui.theme

import androidx.compose.material3.Typography
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.googlefonts.Font
import androidx.compose.ui.text.googlefonts.GoogleFont
import androidx.compose.ui.unit.sp
import com.mcosta.dailytrio.R

private val fontProvider = GoogleFont.Provider(
    providerAuthority = "com.google.android.gms.fonts",
    providerPackage = "com.google.android.gms",
    certificates = R.array.com_google_android_gms_fonts_certs,
)

/**
 * Space Grotesk, downloaded through Google Play services. Loading is asynchronous and falls back to the
 * system font while it loads or when the provider is missing, so nothing here can crash the app.
 */
val DisplayFont = FontFamily(
    listOf(FontWeight.Normal, FontWeight.Medium, FontWeight.SemiBold, FontWeight.Bold).map { weight ->
        Font(googleFont = GoogleFont("Space Grotesk"), fontProvider = fontProvider, weight = weight)
    },
)

private fun display(weight: FontWeight, size: Int, line: Int) =
    TextStyle(fontFamily = DisplayFont, fontWeight = weight, fontSize = size.sp, lineHeight = line.sp)

/** Display font for titles, headlines and numbers; body and label styles keep the system font. */
val AppTypography = Typography(
    displayLarge = display(FontWeight.Bold, 57, 64),
    displayMedium = display(FontWeight.Bold, 45, 52),
    displaySmall = display(FontWeight.Bold, 36, 44),
    headlineLarge = display(FontWeight.Bold, 32, 40),
    headlineMedium = display(FontWeight.Bold, 28, 34),
    headlineSmall = display(FontWeight.SemiBold, 24, 32),
    titleLarge = display(FontWeight.SemiBold, 22, 28),
    titleMedium = display(FontWeight.SemiBold, 18, 24),
    titleSmall = display(FontWeight.Medium, 14, 20),
)
