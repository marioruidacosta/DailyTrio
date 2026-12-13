package com.mcosta.dailytrio.today

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material3.AssistChip
import androidx.compose.material3.AssistChipDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import com.mcosta.dailytrio.R
import com.mcosta.dailytrio.core.game.Days
import com.mcosta.dailytrio.core.model.Kind
import com.mcosta.dailytrio.ui.common.accent
import com.mcosta.dailytrio.ui.common.icon
import com.mcosta.dailytrio.ui.common.titleRes
import com.mcosta.dailytrio.ui.common.weekdayName
import java.time.Instant

/** Every past day since the first trio, newest first; a past day's puzzles score nothing. */
@Composable
fun PracticeScreen(
    clock: () -> Instant,
    onOpenPuzzle: (date: String, kind: Kind) -> Unit,
    onBack: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val days = Days.pastDays(Days.todayUtc(clock()))
    LazyColumn(
        modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        item {
            Row(verticalAlignment = Alignment.CenterVertically) {
                IconButton(onClick = onBack) {
                    Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = stringResource(R.string.back))
                }
                Text(stringResource(R.string.practice_title), style = MaterialTheme.typography.headlineMedium)
            }
            Text(
                stringResource(R.string.practice_intro),
                Modifier.padding(top = 8.dp),
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
        if (days.isEmpty()) {
            item { Text(stringResource(R.string.practice_empty)) }
        }
        items(days, key = { it }) { date ->
            Card(
                Modifier.fillMaxWidth(),
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant),
            ) {
                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(
                        stringResource(R.string.practice_day, weekdayName(date), date),
                        style = MaterialTheme.typography.titleMedium,
                    )
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Kind.entries.forEach { kind ->
                            AssistChip(
                                onClick = { onOpenPuzzle(date, kind) },
                                label = { Text(stringResource(kind.titleRes)) },
                                leadingIcon = {
                                    Icon(kind.icon, contentDescription = null, Modifier.size(AssistChipDefaults.IconSize), tint = kind.accent())
                                },
                            )
                        }
                    }
                }
            }
        }
    }
}
