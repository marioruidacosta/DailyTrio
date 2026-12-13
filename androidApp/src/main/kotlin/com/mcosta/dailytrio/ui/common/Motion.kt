package com.mcosta.dailytrio.ui.common

import android.provider.Settings
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.unit.dp
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.sin

const val SHAKE_MILLIS = 400
const val BURST_MILLIS = 700
private const val ENTER_MILLIS = 220
private const val PARTICLES = 18

/** True when the system "remove animations" setting (animator duration scale 0) is on. */
fun isReduceMotion(animatorDurationScale: Float): Boolean = animatorDurationScale == 0f

@Composable
fun rememberReduceMotion(): Boolean {
    val resolver = LocalContext.current.contentResolver
    return remember(resolver) {
        isReduceMotion(Settings.Global.getFloat(resolver, Settings.Global.ANIMATOR_DURATION_SCALE, 1f))
    }
}

/**
 * Progress 0..1 of a one-shot animation that starts whenever [trigger] changes; 1 while idle.
 * The value the screen starts with does not play, so a rotation or an already solved puzzle stays quiet.
 * With reduced motion it never leaves 1.
 */
@Composable
fun rememberPulse(trigger: Int, millis: Int): Float {
    val reduce = rememberReduceMotion()
    val seen = remember { mutableIntStateOf(trigger) }
    val progress = remember { Animatable(1f) }
    LaunchedEffect(trigger, reduce) {
        if (trigger == seen.intValue) return@LaunchedEffect
        seen.intValue = trigger
        if (reduce) return@LaunchedEffect
        progress.snapTo(0f)
        progress.animateTo(1f, tween(millis, easing = LinearEasing))
    }
    return progress.value
}

/** Same trigger rule as [rememberPulse], for a haptic buzz that still fires with reduced motion. */
@Composable
fun HapticOnChange(trigger: Int, type: HapticFeedbackType) {
    val haptics = LocalHapticFeedback.current
    val seen = remember { mutableIntStateOf(trigger) }
    LaunchedEffect(trigger) {
        if (trigger == seen.intValue) return@LaunchedEffect
        seen.intValue = trigger
        haptics.performHapticFeedback(type)
    }
}

/** A short left-right wobble each time [trigger] changes. */
@Composable
fun Modifier.shake(trigger: Int): Modifier {
    val progress = rememberPulse(trigger, SHAKE_MILLIS)
    val dx = sin(progress * 4 * PI).toFloat() * (1f - progress) * 12f
    return graphicsLayer { translationX = dx.dp.toPx() }
}

/** Wrong answer feedback for a screen: the shake offset and the haptic tick. */
@Composable
fun Modifier.wrongFeedback(wrongPulse: Int): Modifier {
    HapticOnChange(wrongPulse, HapticFeedbackType.TextHandleMove)
    return shake(wrongPulse)
}

/** Plays once as a new piece is placed: 0 to 1 over a moment, or straight at 1 with reduced motion. */
@Composable
private fun rememberEnter(): Float {
    val reduce = rememberReduceMotion()
    val progress = remember { Animatable(if (reduce) 1f else 0f) }
    LaunchedEffect(Unit) { if (progress.value < 1f) progress.animateTo(1f, tween(ENTER_MILLIS)) }
    return progress.value
}

/** A glyph tile turns in around its vertical axis. */
@Composable
fun Modifier.flipIn(): Modifier {
    val p = rememberEnter()
    return graphicsLayer {
        rotationY = (1f - p) * 90f
        cameraDistance = 12f * density
        alpha = p
    }
}

/** A chain link slides up a little while it fades in. */
@Composable
fun Modifier.slideFadeIn(): Modifier {
    val p = rememberEnter()
    return alpha(p).graphicsLayer { translationY = (1f - p) * 16.dp.toPx() }
}

/** Sparks flying outwards from the middle to just past the edge of the parent; draws nothing at progress 1. */
@Composable
fun SolveBurst(progress: Float, color: Color, modifier: Modifier = Modifier) {
    Canvas(modifier) {
        if (progress >= 1f) return@Canvas
        val eased = 1f - (1f - progress) * (1f - progress)
        val reachX = size.width / 2 + 28.dp.toPx()
        val reachY = size.height / 2 + 28.dp.toPx()
        val radius = 5.dp.toPx() * (1f - progress)
        for (i in 0 until PARTICLES) {
            val angle = i * 2 * PI / PARTICLES
            // Every other spark flies a little shorter so the ring looks ragged.
            val reach = if (i % 2 == 0) 1f else 0.75f
            val at = Offset(
                center.x + (cos(angle) * reachX * eased * reach).toFloat(),
                center.y + (sin(angle) * reachY * eased * reach).toFloat(),
            )
            drawCircle(color.copy(alpha = 1f - progress), radius, at)
        }
    }
}
