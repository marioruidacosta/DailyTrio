package com.mcosta.dailytrio.ui.common

import androidx.test.core.app.ApplicationProvider
import com.mcosta.dailytrio.R
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.xmlpull.v1.XmlPullParser

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35])
class LauncherIconTest {
    private fun pathNames(resId: Int): List<String> {
        val context = ApplicationProvider.getApplicationContext<android.content.Context>()
        val parser = context.resources.getXml(resId)
        val names = mutableListOf<String>()
        while (parser.next() != XmlPullParser.END_DOCUMENT) {
            if (parser.eventType == XmlPullParser.START_TAG && parser.name == "path") {
                val name = parser.getAttributeValue("http://schemas.android.com/apk/res/android", "name")
                if (name != null) names += name
            }
        }
        parser.close()
        return names
    }

    @Test
    fun `foreground is the brain`() {
        assertTrue(pathNames(R.drawable.ic_launcher_foreground).contains("brain"))
    }

    @Test
    fun `monochrome is the brain`() {
        assertTrue(pathNames(R.drawable.ic_launcher_monochrome).contains("brain"))
    }
}
