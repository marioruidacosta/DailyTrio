package com.mcosta.dailytrio.ui.common

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.Dp
import coil3.compose.AsyncImage
import com.mcosta.dailytrio.core.avatar.AvatarSpec
import com.mcosta.dailytrio.core.avatar.BUILTIN_AVATARS
import com.mcosta.dailytrio.core.avatar.Extra
import com.mcosta.dailytrio.core.avatar.Eyes
import com.mcosta.dailytrio.core.avatar.FaceShape
import com.mcosta.dailytrio.core.avatar.Mouth

/**
 * A player's picture. The built-in drawing is always underneath; a photo is laid over it, so a photo that
 * is loading, missing or fails to load simply leaves the built-in showing. [photoUrl] must be absolute.
 */
@Composable
fun AvatarImage(
    builtin: Int,
    photoUrl: String?,
    size: Dp,
    modifier: Modifier = Modifier,
    contentDescription: String? = null,
) {
    val described = if (contentDescription != null) Modifier.semantics { this.contentDescription = contentDescription } else Modifier
    Box(modifier.size(size).clip(CircleShape).then(described)) {
        Canvas(Modifier.size(size)) { drawAvatar(BUILTIN_AVATARS.firstOrNull { it.id == builtin } ?: BUILTIN_AVATARS.first()) }
        if (photoUrl != null) {
            AsyncImage(model = photoUrl, contentDescription = null, modifier = Modifier.size(size), contentScale = ContentScale.Crop)
        }
    }
}

private fun DrawScope.drawAvatar(spec: AvatarSpec) {
    val w = size.width
    val ink = Color(0xFF2B2B2B)
    drawRect(Color(spec.background))

    val face = Color(spec.face)
    val center = Offset(w / 2, w * 0.54f)
    when (spec.shape) {
        FaceShape.ROUND -> drawCircle(face, radius = w * 0.34f, center = center)
        FaceShape.SQUARE -> drawRoundRect(
            face, Offset(w * 0.17f, w * 0.2f), Size(w * 0.66f, w * 0.68f), CornerRadius(w * 0.14f),
        )
        FaceShape.OVAL -> drawOval(face, Offset(w * 0.2f, w * 0.18f), Size(w * 0.6f, w * 0.72f))
    }

    val eyeY = w * 0.47f
    val left = Offset(w * 0.38f, eyeY)
    val right = Offset(w * 0.62f, eyeY)
    val stroke = Stroke(width = w * 0.025f)
    when (spec.eyes) {
        Eyes.DOTS -> { drawCircle(ink, w * 0.03f, left); drawCircle(ink, w * 0.03f, right) }
        Eyes.WIDE -> { drawCircle(ink, w * 0.05f, left); drawCircle(ink, w * 0.05f, right) }
        Eyes.HAPPY -> for (c in listOf(left, right)) {
            drawArc(ink, 180f, 180f, false, Offset(c.x - w * 0.05f, c.y - w * 0.03f), Size(w * 0.1f, w * 0.08f), style = stroke)
        }
        Eyes.SLEEPY -> for (c in listOf(left, right)) {
            drawLine(ink, Offset(c.x - w * 0.045f, c.y), Offset(c.x + w * 0.045f, c.y), strokeWidth = w * 0.025f)
        }
    }

    val mouthTop = w * 0.62f
    when (spec.mouth) {
        Mouth.SMILE -> drawArc(ink, 0f, 180f, false, Offset(w * 0.4f, mouthTop - w * 0.04f), Size(w * 0.2f, w * 0.12f), style = stroke)
        Mouth.GRIN -> drawArc(ink, 0f, 180f, true, Offset(w * 0.38f, mouthTop - w * 0.04f), Size(w * 0.24f, w * 0.14f))
        Mouth.FLAT -> drawLine(ink, Offset(w * 0.42f, mouthTop + w * 0.03f), Offset(w * 0.58f, mouthTop + w * 0.03f), strokeWidth = w * 0.025f)
        Mouth.OPEN -> drawOval(ink, Offset(w * 0.45f, mouthTop), Size(w * 0.1f, w * 0.1f))
    }

    when (spec.extra) {
        Extra.NONE -> Unit
        Extra.GLASSES -> {
            val r = w * 0.075f
            drawCircle(ink, r, left, style = stroke)
            drawCircle(ink, r, right, style = stroke)
            drawLine(ink, Offset(left.x + r, eyeY), Offset(right.x - r, eyeY), strokeWidth = w * 0.02f)
        }
        Extra.HAT -> drawRoundRect(ink, Offset(w * 0.22f, w * 0.12f), Size(w * 0.56f, w * 0.12f), CornerRadius(w * 0.05f))
        Extra.BLUSH -> {
            val pink = Color(0x66FF5C7A)
            drawCircle(pink, w * 0.05f, Offset(w * 0.31f, w * 0.57f))
            drawCircle(pink, w * 0.05f, Offset(w * 0.69f, w * 0.57f))
        }
    }
}
