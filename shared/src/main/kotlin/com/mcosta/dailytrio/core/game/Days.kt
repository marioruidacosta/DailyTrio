package com.mcosta.dailytrio.core.game

import java.time.DayOfWeek
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneOffset
import java.time.format.TextStyle
import java.util.Locale

/** Day maths. The day always changes at 00:00 UTC, whatever the phone's zone. */
object Days {
    const val FIRST_DAY = "2026-12-12"

    fun todayUtc(now: Instant): String = now.atOffset(ZoneOffset.UTC).toLocalDate().toString()

    fun nextTrioAt(now: Instant): Instant =
        now.atOffset(ZoneOffset.UTC).toLocalDate().plusDays(1).atStartOfDay(ZoneOffset.UTC).toInstant()

    /** Yesterday back to [FIRST_DAY], newest first. */
    fun pastDays(today: String): List<String> {
        val first = LocalDate.parse(FIRST_DAY)
        val days = ArrayList<String>()
        var d = LocalDate.parse(today).minusDays(1)
        while (!d.isBefore(first)) {
            days.add(d.toString())
            d = d.minusDays(1)
        }
        return days
    }

    /** When a give-up answer appears: 00:10 UTC the day after [date]. */
    fun revealAt(date: String): Instant =
        LocalDate.parse(date).plusDays(1).atStartOfDay(ZoneOffset.UTC).toInstant().plusSeconds(10 * 60)

    fun weekdayLabel(date: String): String {
        val dow: DayOfWeek = LocalDate.parse(date).dayOfWeek
        return dow.getDisplayName(TextStyle.FULL, Locale.ENGLISH)
    }
}
