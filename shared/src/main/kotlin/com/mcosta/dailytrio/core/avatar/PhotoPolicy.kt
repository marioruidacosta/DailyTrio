package com.mcosta.dailytrio.core.avatar

/** Rules for a photo avatar. The server enforces the size; the phone enforces the content check. */
object PhotoPolicy {
    const val SIZE = 256
    const val MAX_BYTES = 204_800

    private const val EXPLICIT_LIMIT = 0.5f
    private const val SEXY_LIMIT = 0.7f

    /**
     * [scores] are the nudity model's class probabilities by name (drawings, hentai, neutral, porn, sexy).
     * Refused when porn + hentai reach 0.5, or sexy reaches 0.7 (the builder's call; the model is not perfect).
     */
    fun refused(scores: Map<String, Float>): Boolean {
        val explicit = (scores["porn"] ?: 0f) + (scores["hentai"] ?: 0f)
        return explicit >= EXPLICIT_LIMIT || (scores["sexy"] ?: 0f) >= SEXY_LIMIT
    }
}
