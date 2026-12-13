package com.mcosta.dailytrio.core.model

data class Profile(
    val userId: String,
    val username: String,
    val avatarBuiltin: Int,
    val photoPath: String?,
    val photoHidden: Boolean,
    val usernameHidden: Boolean,
    /** Epoch seconds of `photo_set_at`; null when there is no photo or the server did not say. */
    val photoSetAt: Long? = null,
)

/** [photoUrl] is relative to the project URL (`/storage/v1/object/public/avatars/...`); the UI prefixes it. */
data class BoardRow(
    val rank: Int,
    val userId: String,
    val username: String,
    val avatarBuiltin: Int,
    val photoUrl: String?,
    val score: Int,
    val streak: Int,
    val isMe: Boolean,
)

data class MyStats(
    val todayScore: Int?,
    val total: Int,
    val currentStreak: Int,
    val bestStreak: Int,
    val todayRank: Int?,
    val allTimeRank: Int?,
)

data class BlockedPlayer(val userId: String, val username: String)

enum class ReportWhat(val wire: String) { PHOTO("photo"), USERNAME("username") }
