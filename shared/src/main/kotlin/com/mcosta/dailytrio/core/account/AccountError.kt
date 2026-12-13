package com.mcosta.dailytrio.core.account

/** Server exception names (and sign-in failures) mapped 1:1. */
enum class AccountError { NOT_SIGNED_IN, INVALID_USERNAME, USERNAME_BLOCKED, USERNAME_TAKEN, INVALID_AVATAR, NO_PHOTO, NO_PROFILE, BAD_REQUEST, EMAIL_TAKEN, BAD_CODE, NETWORK, UNKNOWN }

class AccountException(val error: AccountError, cause: Throwable? = null) : Exception(error.name, cause)
