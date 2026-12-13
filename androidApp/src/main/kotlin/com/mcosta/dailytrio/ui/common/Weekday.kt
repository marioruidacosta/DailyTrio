package com.mcosta.dailytrio.ui.common

import androidx.compose.runtime.Composable
import androidx.compose.ui.res.stringArrayResource
import com.mcosta.dailytrio.R
import java.time.LocalDate

/** Weekday name of an ISO date, from strings.xml (Monday first). */
@Composable
fun weekdayName(date: String): String =
    stringArrayResource(R.array.weekdays)[LocalDate.parse(date).dayOfWeek.ordinal]
