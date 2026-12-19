package com.mcosta.dailytrio.today

import android.content.Context
import androidx.test.core.app.ApplicationProvider
import com.mcosta.dailytrio.R
import org.junit.Assert.assertEquals
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35])
class BrandStringsTest {
    private val context = ApplicationProvider.getApplicationContext<Context>()

    @Test
    fun `share title is Brainshelf with the number`() {
        assertEquals("Brainshelf #7", context.getString(R.string.share_title, 7))
    }

    @Test
    fun `share link points at the web app`() {
        assertEquals("https://marioruidacosta.github.io/DailyTrio/app/", context.getString(R.string.share_link))
    }

    @Test
    fun `app name is Brainshelf`() {
        assertEquals("Brainshelf", context.getString(R.string.app_name))
    }
}
