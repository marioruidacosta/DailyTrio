package com.mcosta.dailytrio.board

import com.mcosta.dailytrio.core.model.BoardRow

private const val PODIUM_SIZE = 3

data class BoardSplit(val podium: List<BoardRow>, val rest: List<BoardRow>)

/** The first three rows (the server's order, its rank values kept, ties included) form the podium. */
fun splitPodium(rows: List<BoardRow>): BoardSplit =
    BoardSplit(rows.take(PODIUM_SIZE), rows.drop(PODIUM_SIZE))

/** 2nd, 1st, 3rd from left to right; fewer rows simply leave out the missing places. */
fun podiumVisualOrder(podium: List<BoardRow>): List<BoardRow> = when (podium.size) {
    0, 1 -> podium
    2 -> listOf(podium[1], podium[0])
    else -> listOf(podium[1], podium[0], podium[2])
}

/**
 * The own row to pin at the bottom: it exists but its lazy-list item is not among [visibleItems].
 * The list holds the podium as item 0, then one item per remaining row. Before the list has been
 * measured [visibleItems] is empty and nothing is pinned.
 */
fun pinnedOwnRow(rows: List<BoardRow>, visibleItems: List<Int>): BoardRow? {
    if (visibleItems.isEmpty()) return null
    val index = rows.indexOfFirst { it.isMe }
    if (index < 0) return null
    val item = if (index < PODIUM_SIZE) 0 else index - PODIUM_SIZE + 1
    return if (item in visibleItems) null else rows[index]
}
