package com.mcosta.dailytrio.ui.theme

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable

private val Light = lightColorScheme(
    primary = Teal,
    secondary = Plum,
    tertiary = Amber,
    background = Paper,
    onBackground = Ink,
    surface = Paper,
    onSurface = Ink,
    surfaceVariant = PaperCard,
    onSurfaceVariant = InkSoft,
    error = ErrorRed,
)

private val Dark = darkColorScheme(
    primary = TealLight,
    secondary = PlumLight,
    tertiary = AmberLight,
    background = InkNight,
    onBackground = PaperText,
    surface = InkNight,
    onSurface = PaperText,
    surfaceVariant = NightCard,
    onSurfaceVariant = PaperSoft,
    error = ErrorRedLight,
)

@Composable
fun DailyTrioTheme(darkTheme: Boolean = isSystemInDarkTheme(), content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = if (darkTheme) Dark else Light,
        typography = DailyTrioTypography,
        content = content,
    )
}
