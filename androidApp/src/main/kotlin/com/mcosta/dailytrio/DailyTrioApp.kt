package com.mcosta.dailytrio

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Home
import androidx.compose.material.icons.filled.Person
import androidx.compose.material.icons.filled.Star
import androidx.compose.material3.Icon
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.lifecycle.createSavedStateHandle
import androidx.lifecycle.viewmodel.initializer
import androidx.lifecycle.viewmodel.viewModelFactory
import androidx.navigation.NavBackStackEntry
import androidx.navigation.NavController
import androidx.navigation.NavDestination.Companion.hierarchy
import androidx.navigation.NavGraph.Companion.findStartDestination
import androidx.navigation.NavHostController
import androidx.navigation.NavType
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.currentBackStackEntryAsState
import androidx.navigation.compose.rememberNavController
import androidx.navigation.navArgument
import com.mcosta.dailytrio.core.account.AccountApi
import com.mcosta.dailytrio.board.BoardScreen
import com.mcosta.dailytrio.board.BoardViewModel
import com.mcosta.dailytrio.bridge.BridgeScreen
import com.mcosta.dailytrio.bridge.BridgeViewModel
import com.mcosta.dailytrio.core.game.WordIndex
import com.mcosta.dailytrio.core.model.Kind
import com.mcosta.dailytrio.core.play.PlayApi
import com.mcosta.dailytrio.glyph.GlyphScreen
import com.mcosta.dailytrio.glyph.GlyphViewModel
import com.mcosta.dailytrio.rule.RuleScreen
import com.mcosta.dailytrio.rule.RuleViewModel
import com.mcosta.dailytrio.today.PracticeScreen
import com.mcosta.dailytrio.today.TodayScreen
import com.mcosta.dailytrio.today.TodayViewModel
import com.mcosta.dailytrio.ui.common.kindFromWire
import com.mcosta.dailytrio.ui.common.titleRes
import com.mcosta.dailytrio.ui.common.wire
import java.time.Instant

object Routes {
    const val TODAY = "today"
    const val BOARD = "board"
    const val PROFILE = "profile"
    const val PRACTICE = "practice"
    const val ABOUT = "about"
    const val PUZZLE = "puzzle/{date}/{kind}"

    fun puzzle(date: String, kind: Kind) = "puzzle/$date/${kind.wire}"
}

private class BottomItem(val route: String, val label: Int, val icon: ImageVector)

private val bottomItems = listOf(
    BottomItem(Routes.TODAY, R.string.nav_today, Icons.Filled.Home),
    BottomItem(Routes.BOARD, R.string.nav_board, Icons.Filled.Star),
    BottomItem(Routes.PROFILE, R.string.nav_profile, Icons.Filled.Person),
)

@Composable
fun DailyTrioApp(
    play: PlayApi,
    account: AccountApi,
    clock: () -> Instant,
    navController: NavHostController = rememberNavController(),
    words: suspend () -> WordIndex = { WordIndex(emptyList(), emptySet()) },
) {
    val backStack by navController.currentBackStackEntryAsState()
    val showBottomBar = bottomItems.any { item -> backStack?.destination?.hierarchy?.any { it.route == item.route } == true }

    Scaffold(
        bottomBar = { if (showBottomBar) BottomBar(navController, backStack) },
    ) { padding ->
        NavHost(navController, startDestination = Routes.TODAY, modifier = Modifier.padding(padding)) {
            composable(Routes.TODAY) {
                val viewModel: TodayViewModel = viewModel(
                    factory = viewModelFactory { initializer { TodayViewModel(play, account, clock) } },
                )
                TodayScreen(
                    viewModel,
                    clock,
                    onOpenPuzzle = { date, kind -> navController.navigate(Routes.puzzle(date, kind)) },
                    onPractice = { navController.navigate(Routes.PRACTICE) },
                )
            }
            composable(Routes.BOARD) {
                val viewModel: BoardViewModel = viewModel(
                    factory = viewModelFactory { initializer { BoardViewModel(account) } },
                )
                BoardScreen(viewModel)
            }
            composable(Routes.PROFILE) { Placeholder(stringResource(R.string.nav_profile)) }
            composable(Routes.ABOUT) { Placeholder(stringResource(R.string.about_title)) }
            composable(Routes.PRACTICE) {
                PracticeScreen(
                    clock,
                    onOpenPuzzle = { date, kind -> navController.navigate(Routes.puzzle(date, kind)) },
                    onBack = { navController.popBackStack() },
                )
            }
            composable(
                Routes.PUZZLE,
                arguments = listOf(navArgument("date") { type = NavType.StringType }, navArgument("kind") { type = NavType.StringType }),
            ) { entry ->
                val date = entry.arguments?.getString("date").orEmpty()
                when (kindFromWire(entry.arguments?.getString("kind"))) {
                    Kind.SECRET_RULE -> {
                        val viewModel: RuleViewModel = viewModel(
                            factory = viewModelFactory { initializer { RuleViewModel(play, date, createSavedStateHandle()) } },
                        )
                        RuleScreen(viewModel)
                    }
                    Kind.GLYPH -> {
                        val viewModel: GlyphViewModel = viewModel(
                            factory = viewModelFactory { initializer { GlyphViewModel(play, date, createSavedStateHandle()) } },
                        )
                        GlyphScreen(viewModel)
                    }
                    Kind.BRIDGE -> {
                        val viewModel: BridgeViewModel = viewModel(
                            factory = viewModelFactory { initializer { BridgeViewModel(play, words, date, createSavedStateHandle()) } },
                        )
                        BridgeScreen(viewModel)
                    }
                    null -> PuzzlePlaceholder(entry)
                }
            }
        }
    }
}

@Composable
private fun BottomBar(navController: NavController, backStack: NavBackStackEntry?) {
    NavigationBar {
        bottomItems.forEach { item ->
            NavigationBarItem(
                selected = backStack?.destination?.hierarchy?.any { it.route == item.route } == true,
                onClick = {
                    navController.navigate(item.route) {
                        popUpTo(navController.graph.findStartDestination().id) { saveState = true }
                        launchSingleTop = true
                        restoreState = true
                    }
                },
                icon = { Icon(item.icon, contentDescription = null) },
                label = { Text(stringResource(item.label)) },
            )
        }
    }
}

@Composable
private fun Placeholder(title: String) {
    Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) { Text(title) }
}

@Composable
private fun PuzzlePlaceholder(entry: NavBackStackEntry) {
    val date = entry.arguments?.getString("date").orEmpty()
    val kind = kindFromWire(entry.arguments?.getString("kind"))
    Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
        Text(stringResource(R.string.puzzle_placeholder, kind?.let { stringResource(it.titleRes) }.orEmpty(), date))
    }
}
