package com.mcosta.dailytrio

import android.net.Uri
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
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.createSavedStateHandle
import androidx.lifecycle.viewmodel.compose.viewModel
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
import androidx.navigation.compose.navigation
import androidx.navigation.compose.rememberNavController
import androidx.navigation.navArgument
import com.mcosta.dailytrio.about.AboutScreen
import com.mcosta.dailytrio.board.BoardScreen
import com.mcosta.dailytrio.board.BoardViewModel
import com.mcosta.dailytrio.bridge.BridgeScreen
import com.mcosta.dailytrio.bridge.BridgeViewModel
import com.mcosta.dailytrio.core.account.AccountApi
import com.mcosta.dailytrio.core.game.WordIndex
import com.mcosta.dailytrio.core.model.Kind
import com.mcosta.dailytrio.core.play.PlayApi
import com.mcosta.dailytrio.firstline.FirstLineScreen
import com.mcosta.dailytrio.firstline.FirstLineViewModel
import com.mcosta.dailytrio.glyph.GlyphScreen
import com.mcosta.dailytrio.glyph.GlyphViewModel
import com.mcosta.dailytrio.photo.NudityCheck
import com.mcosta.dailytrio.photo.PhotoScreen
import com.mcosta.dailytrio.photo.PhotoViewModel
import com.mcosta.dailytrio.photo.decodeUpright
import com.mcosta.dailytrio.profile.AvatarPickerScreen
import com.mcosta.dailytrio.profile.BlockedScreen
import com.mcosta.dailytrio.profile.ProfileScreen
import com.mcosta.dailytrio.profile.ProfileViewModel
import com.mcosta.dailytrio.rule.RuleScreen
import com.mcosta.dailytrio.rule.RuleViewModel
import com.mcosta.dailytrio.shelf.ShelfScreen
import com.mcosta.dailytrio.shelf.ShelfViewModel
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
    const val PROFILE_GRAPH = "profile_graph"
    const val AVATAR = "profile/avatar"
    const val BLOCKED = "profile/blocked"
    const val PHOTO = "profile/photo"
    const val PUZZLE = "puzzle/{date}/{kind}"

    fun puzzle(date: String, kind: Kind) = "puzzle/$date/${kind.wire}"
}

private class BottomItem(val route: String, val label: Int, val icon: ImageVector, val graph: String = route)

private val bottomItems = listOf(
    BottomItem(Routes.TODAY, R.string.nav_today, Icons.Filled.Home),
    BottomItem(Routes.BOARD, R.string.nav_board, Icons.Filled.Star),
    BottomItem(Routes.PROFILE, R.string.nav_profile, Icons.Filled.Person, Routes.PROFILE_GRAPH),
)

@Composable
fun DailyTrioApp(
    play: PlayApi,
    account: AccountApi,
    clock: () -> Instant,
    navController: NavHostController = rememberNavController(),
    words: suspend () -> WordIndex = { WordIndex(emptyList(), emptySet()) },
    nudityCheck: NudityCheck,
) {
    val backStack by navController.currentBackStackEntryAsState()
    val showBottomBar = bottomItems.any { item -> backStack.isIn(item) }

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
                    factory = viewModelFactory { initializer { BoardViewModel(account, clock) } },
                )
                BoardScreen(viewModel, onSignIn = { navController.navigateToTab(Routes.PROFILE) })
            }
            // One ProfileViewModel serves the profile, avatar and blocked screens (scoped to this graph).
            navigation(startDestination = Routes.PROFILE, route = Routes.PROFILE_GRAPH) {
                composable(Routes.PROFILE) { entry ->
                    val viewModel = profileViewModel(navController, entry, account)
                    ProfileScreen(
                        viewModel,
                        onChangeAvatar = { navController.navigate(Routes.AVATAR) },
                        onBlocked = { navController.navigate(Routes.BLOCKED) },
                        onAbout = { navController.navigate(Routes.ABOUT) },
                    )
                }
                composable(Routes.AVATAR) { entry ->
                    val viewModel = profileViewModel(navController, entry, account)
                    val state by viewModel.state.collectAsStateWithLifecycle()
                    AvatarPickerScreen(
                        state, viewModel,
                        onUsePhoto = { navController.navigate(Routes.PHOTO) },
                        onBack = { navController.popBackStack() },
                    )
                }
                composable(Routes.PHOTO) { entry ->
                    val profile = profileViewModel(navController, entry, account)
                    val profileState by profile.state.collectAsStateWithLifecycle()
                    val resolver = LocalContext.current.contentResolver
                    val viewModel: PhotoViewModel = viewModel(
                        factory = viewModelFactory {
                            initializer {
                                PhotoViewModel(
                                    account, nudityCheck,
                                    load = { uri -> decodeUpright(resolver, Uri.parse(uri)) },
                                    savedState = createSavedStateHandle(),
                                )
                            }
                        },
                    )
                    PhotoScreen(
                        viewModel,
                        currentBuiltin = profileState.profile?.avatarBuiltin ?: 1,
                        onBack = { navController.popBackStack() },
                        onUploaded = {
                            profile.reload()
                            // Back to the profile, past the avatar picker.
                            navController.popBackStack(Routes.PROFILE, inclusive = false)
                        },
                    )
                }
                composable(Routes.BLOCKED) { entry ->
                    val viewModel = profileViewModel(navController, entry, account)
                    val state by viewModel.state.collectAsStateWithLifecycle()
                    BlockedScreen(state, viewModel, onBack = { navController.popBackStack() })
                }
            }
            composable(Routes.ABOUT) { AboutScreen(onBack = { navController.popBackStack() }) }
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
                    Kind.FIRST_LINE -> {
                        val viewModel: FirstLineViewModel = viewModel(
                            factory = viewModelFactory { initializer { FirstLineViewModel(play, date, createSavedStateHandle()) } },
                        )
                        FirstLineScreen(viewModel)
                    }
                    Kind.SHELF_ORDER -> {
                        val viewModel: ShelfViewModel = viewModel(
                            factory = viewModelFactory { initializer { ShelfViewModel(play, date, createSavedStateHandle()) } },
                        )
                        ShelfScreen(viewModel)
                    }
                    null -> PuzzlePlaceholder(entry)
                }
            }
        }
    }
}

private fun NavController.navigateToTab(route: String) = navigate(route) {
    popUpTo(graph.findStartDestination().id) { saveState = true }
    launchSingleTop = true
    restoreState = true
}

@Composable
private fun profileViewModel(navController: NavController, entry: NavBackStackEntry, account: AccountApi): ProfileViewModel {
    val owner = remember(entry) { navController.getBackStackEntry(Routes.PROFILE_GRAPH) }
    return viewModel(
        viewModelStoreOwner = owner,
        factory = viewModelFactory { initializer { ProfileViewModel(account, createSavedStateHandle()) } },
    )
}

@Composable
private fun BottomBar(navController: NavController, backStack: NavBackStackEntry?) {
    NavigationBar {
        bottomItems.forEach { item ->
            NavigationBarItem(
                selected = backStack.isIn(item),
                onClick = { navController.navigateToTab(item.route) },
                icon = { Icon(item.icon, contentDescription = null) },
                label = { Text(stringResource(item.label)) },
            )
        }
    }
}

@Composable
private fun PuzzlePlaceholder(entry: NavBackStackEntry) {
    val date = entry.arguments?.getString("date").orEmpty()
    val kind = kindFromWire(entry.arguments?.getString("kind"))
    Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
        Text(stringResource(R.string.puzzle_placeholder, kind?.let { stringResource(it.titleRes) }.orEmpty(), date))
    }
}

/** True on the item's own screen and on the screens of its nested graph (profile/avatar, profile/blocked). */
private fun NavBackStackEntry?.isIn(item: BottomItem): Boolean =
    this?.destination?.hierarchy?.any { it.route == item.route || it.route == item.graph } == true
