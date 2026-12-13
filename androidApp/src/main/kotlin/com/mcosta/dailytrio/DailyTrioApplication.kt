package com.mcosta.dailytrio

import android.app.Application

class DailyTrioApplication : Application() {
    val container: AppContainer by lazy { AppContainer(this) }
}
