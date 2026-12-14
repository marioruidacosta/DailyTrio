package com.mcosta.dailytrio.ui.common

import androidx.compose.foundation.layout.Column
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import com.mcosta.dailytrio.R
import java.time.Duration
import java.time.Instant
import java.util.Locale
import kotlinx.coroutines.delay

/** "Next puzzles in" with the time left as a large number, ticking once a second until [target]. */
@Composable
fun Countdown(target: Instant, clock: () -> Instant, modifier: Modifier = Modifier) {
    var remaining by remember(target) { mutableLongStateOf(secondsUntil(target, clock())) }
    LaunchedEffect(target) {
        while (remaining > 0) {
            delay(1_000)
            remaining = secondsUntil(target, clock())
        }
    }
    Column(modifier) {
        Text(
            stringResource(R.string.next_trio_label),
            style = MaterialTheme.typography.bodyMedium,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        Text(
            formatCountdown(remaining),
            style = MaterialTheme.typography.displaySmall.copy(fontFeatureSettings = "tnum"), // steady digits
        )
    }
}

private fun secondsUntil(target: Instant, now: Instant): Long = Duration.between(now, target).seconds.coerceAtLeast(0)

internal fun formatCountdown(seconds: Long): String =
    "%02d:%02d:%02d".format(Locale.ROOT, seconds / 3600, seconds % 3600 / 60, seconds % 60)
