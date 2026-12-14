package com.mcosta.dailytrio.ui.common

import androidx.annotation.StringRes
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowForward
import androidx.compose.material.icons.automirrored.filled.List
import androidx.compose.material.icons.filled.Create
import androidx.compose.material.icons.filled.Search
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.graphics.vector.path
import androidx.compose.ui.unit.dp
import com.mcosta.dailytrio.R
import com.mcosta.dailytrio.core.model.Kind
import com.mcosta.dailytrio.core.model.PuzzleView
import com.mcosta.dailytrio.ui.theme.Amber
import com.mcosta.dailytrio.ui.theme.AmberContainer
import com.mcosta.dailytrio.ui.theme.AmberContainerDark
import com.mcosta.dailytrio.ui.theme.AmberLight
import com.mcosta.dailytrio.ui.theme.Indigo
import com.mcosta.dailytrio.ui.theme.IndigoContainer
import com.mcosta.dailytrio.ui.theme.IndigoContainerDark
import com.mcosta.dailytrio.ui.theme.IndigoLight
import com.mcosta.dailytrio.ui.theme.Moss
import com.mcosta.dailytrio.ui.theme.MossContainer
import com.mcosta.dailytrio.ui.theme.MossContainerDark
import com.mcosta.dailytrio.ui.theme.MossLight
import com.mcosta.dailytrio.ui.theme.Plum
import com.mcosta.dailytrio.ui.theme.PlumContainer
import com.mcosta.dailytrio.ui.theme.PlumContainerDark
import com.mcosta.dailytrio.ui.theme.PlumLight
import com.mcosta.dailytrio.ui.theme.Teal
import com.mcosta.dailytrio.ui.theme.TealContainer
import com.mcosta.dailytrio.ui.theme.TealContainerDark
import com.mcosta.dailytrio.ui.theme.TealLight

val PuzzleView.kind: Kind
    get() = when (this) {
        is PuzzleView.SecretRule -> Kind.SECRET_RULE
        is PuzzleView.Glyph -> Kind.GLYPH
        is PuzzleView.Bridge -> Kind.BRIDGE
        is PuzzleView.FirstLine -> Kind.FIRST_LINE
        is PuzzleView.ShelfOrder -> Kind.SHELF_ORDER
    }

/** The value used for the kind in routes and on the wire. */
val Kind.wire: String
    get() = when (this) {
        Kind.SECRET_RULE -> "secret_rule"
        Kind.GLYPH -> "glyph"
        Kind.BRIDGE -> "bridge"
        Kind.FIRST_LINE -> "first_line"
        Kind.SHELF_ORDER -> "shelf_order"
    }

fun kindFromWire(value: String?): Kind? = Kind.entries.firstOrNull { it.wire == value }

@get:StringRes
val Kind.titleRes: Int
    get() = when (this) {
        Kind.SECRET_RULE -> R.string.kind_secret_rule
        Kind.GLYPH -> R.string.kind_glyph
        Kind.BRIDGE -> R.string.kind_bridge
        Kind.FIRST_LINE -> R.string.kind_first_line
        Kind.SHELF_ORDER -> R.string.kind_shelf_order
    }

/** Two bold quote marks; material-icons-core has no quote icon and the extended set is not a dependency. */
private val QuoteIcon: ImageVector by lazy {
    ImageVector.Builder(
        name = "Quote",
        defaultWidth = 24.dp,
        defaultHeight = 24.dp,
        viewportWidth = 24f,
        viewportHeight = 24f,
    ).path(fill = SolidColor(Color.Black)) {
        moveTo(6f, 17f)
        horizontalLineToRelative(3f)
        lineToRelative(2f, -4f)
        verticalLineTo(7f)
        horizontalLineTo(5f)
        verticalLineToRelative(6f)
        horizontalLineToRelative(3f)
        close()
        moveTo(14f, 17f)
        horizontalLineToRelative(3f)
        lineToRelative(2f, -4f)
        verticalLineTo(7f)
        horizontalLineToRelative(-6f)
        verticalLineToRelative(6f)
        horizontalLineToRelative(3f)
        close()
    }.build()
}

val Kind.icon: ImageVector
    get() = when (this) {
        Kind.SECRET_RULE -> Icons.Filled.Search
        Kind.GLYPH -> Icons.Filled.Create
        Kind.BRIDGE -> Icons.AutoMirrored.Filled.ArrowForward
        Kind.FIRST_LINE -> QuoteIcon
        Kind.SHELF_ORDER -> Icons.AutoMirrored.Filled.List
    }

/** One accent per kind; the lighter variant keeps contrast on the dark background. */
@Composable
fun Kind.accent(): Color {
    val dark = isSystemInDarkTheme()
    return when (this) {
        Kind.SECRET_RULE -> if (dark) TealLight else Teal
        Kind.GLYPH -> if (dark) PlumLight else Plum
        Kind.BRIDGE -> if (dark) AmberLight else Amber
        Kind.FIRST_LINE -> if (dark) IndigoLight else Indigo
        Kind.SHELF_ORDER -> if (dark) MossLight else Moss
    }
}

/** The light card tint of the kind, with a dark-mode variant. */
@Composable
fun Kind.container(): Color {
    val dark = isSystemInDarkTheme()
    return when (this) {
        Kind.SECRET_RULE -> if (dark) TealContainerDark else TealContainer
        Kind.GLYPH -> if (dark) PlumContainerDark else PlumContainer
        Kind.BRIDGE -> if (dark) AmberContainerDark else AmberContainer
        Kind.FIRST_LINE -> if (dark) IndigoContainerDark else IndigoContainer
        Kind.SHELF_ORDER -> if (dark) MossContainerDark else MossContainer
    }
}

@get:StringRes
val Kind.hintRes: Int
    get() = when (this) {
        Kind.SECRET_RULE -> R.string.kind_secret_rule_hint
        Kind.GLYPH -> R.string.kind_glyph_hint
        Kind.BRIDGE -> R.string.kind_bridge_hint
        Kind.FIRST_LINE -> R.string.kind_first_line_hint
        Kind.SHELF_ORDER -> R.string.kind_shelf_order_hint
    }
