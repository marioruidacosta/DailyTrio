package com.mcosta.dailytrio.about

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import com.mcosta.dailytrio.BuildConfig
import com.mcosta.dailytrio.R
import com.mcosta.dailytrio.ui.common.BackHeader

object Links {
    private const val BASE = "https://marioruidacosta.github.io/DailyTrio"
    const val TERMS = "$BASE/terms.html"
    const val PRIVACY = "$BASE/privacy.html"
    const val DELETE_ACCOUNT = "$BASE/delete-account.html"
}

@Composable
fun AboutScreen(onBack: () -> Unit, modifier: Modifier = Modifier) {
    val uri = LocalUriHandler.current
    Column(
        modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        BackHeader(stringResource(R.string.about_title), onBack)
        Text(stringResource(R.string.about_version, BuildConfig.VERSION_NAME))
        Section(R.string.about_how_title, R.string.about_how_rule_title, R.string.about_how_rule)
        Section(null, R.string.about_how_glyph_title, R.string.about_how_glyph)
        Section(null, R.string.about_how_bridge_title, R.string.about_how_bridge)
        Section(null, R.string.about_how_first_line_title, R.string.about_how_first_line)
        Section(null, R.string.about_how_shelf_title, R.string.about_how_shelf)
        Text(stringResource(R.string.about_scoring))
        Text(stringResource(R.string.about_attribution_title), style = MaterialTheme.typography.titleLarge)
        Text(stringResource(R.string.about_attr_conceptnet))
        Text(stringResource(R.string.about_attr_wordfreq))
        Text(stringResource(R.string.about_attr_ldnoobw))
        Text(stringResource(R.string.about_attr_nsfw))
        Text(stringResource(R.string.about_attr_wikidata))
        Text(stringResource(R.string.about_attr_gutenberg))
        TextButton(onClick = { uri.openUri(Links.PRIVACY) }) { Text(stringResource(R.string.about_privacy)) }
        TextButton(onClick = { uri.openUri(Links.TERMS) }) { Text(stringResource(R.string.about_terms)) }
        TextButton(onClick = { uri.openUri(Links.DELETE_ACCOUNT) }) { Text(stringResource(R.string.about_delete_page)) }
    }
}

@Composable
private fun Section(heading: Int?, title: Int, body: Int) {
    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
        heading?.let { Text(stringResource(it), style = MaterialTheme.typography.titleLarge) }
        Text(stringResource(title), style = MaterialTheme.typography.titleMedium)
        Text(stringResource(body))
    }
}
