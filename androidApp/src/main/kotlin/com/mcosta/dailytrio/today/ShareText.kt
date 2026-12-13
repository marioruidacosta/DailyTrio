package com.mcosta.dailytrio.today

import com.mcosta.dailytrio.core.game.Days
import com.mcosta.dailytrio.core.model.DayView
import com.mcosta.dailytrio.core.model.PuzzleView
import com.mcosta.dailytrio.core.model.Status
import java.time.LocalDate
import java.time.temporal.ChronoUnit

/** The fixed pieces of the share text; the app fills them from strings.xml. */
interface ShareLabels {
    fun title(number: Int): String
    fun points(score: Int): String
    fun streak(days: Int): String
    val link: String
    fun mark(status: Status): String
}

/** Days since [Days.FIRST_DAY], counting it as 1, from the server's date. */
fun dayNumber(date: String): Int =
    ChronoUnit.DAYS.between(LocalDate.parse(Days.FIRST_DAY), LocalDate.parse(date)).toInt() + 1

/**
 * The text a player shares: number, one mark per puzzle, points, streak (signed-in only), link.
 * Marks are always in the order Secret Rule, Glyph, Bridge, whatever order the server sent.
 * Null unless all three puzzles are present and finished, and for practice days. Never carries answers or hints.
 */
fun shareText(day: DayView, streak: Int?, labels: ShareLabels): String? {
    val ordered = listOf(
        day.puzzles.filterIsInstance<PuzzleView.SecretRule>().firstOrNull(),
        day.puzzles.filterIsInstance<PuzzleView.Glyph>().firstOrNull(),
        day.puzzles.filterIsInstance<PuzzleView.Bridge>().firstOrNull(),
    )
    if (ordered.any { it == null || it.attempt.practice || it.attempt.status == Status.PLAYING }) return null
    val summary = todaySummary(day)
    val marks = ordered.joinToString("") { labels.mark(it!!.attempt.status) }
    val head = listOfNotNull(
        labels.title(dayNumber(day.date)),
        marks,
        labels.points(summary.score),
        streak?.let(labels::streak),
    ).joinToString(" ")
    return head + "\n" + labels.link
}
