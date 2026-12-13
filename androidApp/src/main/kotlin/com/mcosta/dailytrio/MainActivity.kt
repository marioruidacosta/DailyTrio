package com.mcosta.dailytrio

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        installSplashScreen()
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        val container = (application as DailyTrioApplication).container
        setContent {
            com.mcosta.dailytrio.ui.theme.DailyTrioTheme {
                DailyTrioApp(container.play, container.account, container.clock, nudityCheck = container.nudityCheck, words = container::words)
            }
        }
    }
}
