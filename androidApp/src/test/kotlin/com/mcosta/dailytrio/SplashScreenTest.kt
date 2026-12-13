package com.mcosta.dailytrio

import android.content.ComponentName
import androidx.startup.AppInitializer
import androidx.test.core.app.ApplicationProvider
import com.russhwolf.settings.SettingsInitializer
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35])
class SplashScreenTest {
    @Test
    fun `main activity starts with the splash theme and launches without crashing`() {
        val context = ApplicationProvider.getApplicationContext<DailyTrioApplication>()
        val info = context.packageManager.getActivityInfo(ComponentName(context, MainActivity::class.java), 0)
        assertEquals(R.style.Theme_DailyTrio_Starting, info.theme)

        // Robolectric does not run the androidx.startup provider that supabase-kt's default session store needs.
        AppInitializer.getInstance(context).initializeComponent(SettingsInitializer::class.java)

        val activity = Robolectric.buildActivity(MainActivity::class.java).create().start().resume().get()
        assertNotNull(activity)
    }
}
