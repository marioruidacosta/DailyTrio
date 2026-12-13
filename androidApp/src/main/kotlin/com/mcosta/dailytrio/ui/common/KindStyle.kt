package com.mcosta.dailytrio.ui.common

import androidx.annotation.StringRes
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.automirrored.filled.ArrowForward
import androidx.compose.material.icons.filled.Create
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import com.mcosta.dailytrio.R
import com.mcosta.dailytrio.core.model.Kind
import com.mcosta.dailytrio.core.model.PuzzleView
import com.mcosta.dailytrio.ui.theme.Amber
import com.mcosta.dailytrio.ui.theme.AmberLight
import com.mcosta.dailytrio.ui.theme.Plum
import com.mcosta.dailytrio.ui.theme.PlumLight
import com.mcosta.dailytrio.ui.theme.Teal
import com.mcosta.dailytrio.ui.theme.TealLight

val PuzzleView.kind: Kind
    get() = when (this) {
        is PuzzleView.SecretRule -> Kind.SECRET_RULE
        is PuzzleView.Glyph -> Kind.GLYPH
        is PuzzleView.Bridge -> Kind.BRIDGE
    }

/** The value used for the kind in routes and on the wire. */
val Kind.wire: String
    get() = when (this) {
        Kind.SECRET_RULE -> "secret_rule"
        Kind.GLYPH -> "glyph"
        Kind.BRIDGE -> "bridge"
    }

fun kindFromWire(value: String?): Kind? = Kind.entries.firstOrNull { it.wire == value }

@get:StringRes
val Kind.titleRes: Int
    get() = when (this) {
        Kind.SECRET_RULE -> R.string.kind_secret_rule
        Kind.GLYPH -> R.string.kind_glyph
        Kind.BRIDGE -> R.string.kind_bridge
    }

val Kind.icon: ImageVector
    get() = when (this) {
        Kind.SECRET_RULE -> Icons.Filled.Search
        Kind.GLYPH -> Icons.Filled.Create
        Kind.BRIDGE -> Icons.AutoMirrored.Filled.ArrowForward
    }

/** One accent per kind; the lighter variant keeps contrast on the dark background. */
@Composable
fun Kind.accent(): Color {
    val dark = isSystemInDarkTheme()
    return when (this) {
        Kind.SECRET_RULE -> if (dark) TealLight else Teal
        Kind.GLYPH -> if (dark) PlumLight else Plum
        Kind.BRIDGE -> if (dark) AmberLight else Amber
    }
}
