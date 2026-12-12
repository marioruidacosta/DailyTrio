package com.mcosta.dailytrio.core.model

import kotlinx.serialization.ExperimentalSerializationApi
import kotlinx.serialization.KSerializer
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.SerializationException
import kotlinx.serialization.descriptors.SerialDescriptor
import kotlinx.serialization.encoding.Decoder
import kotlinx.serialization.encoding.Encoder
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonClassDiscriminator
import kotlinx.serialization.json.JsonDecoder
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.int
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive

@Serializable
enum class Kind {
    @SerialName("secret_rule") SECRET_RULE,
    @SerialName("glyph") GLYPH,
    @SerialName("bridge") BRIDGE,
}

@Serializable
enum class Status {
    @SerialName("playing") PLAYING,
    @SerialName("solved") SOLVED,
    @SerialName("failed") FAILED,
    @SerialName("gave_up") GAVE_UP,
}

@Serializable
data class RuleTest(val item: String, val fits: Boolean)

@Serializable
data class SecretRulePublic(val domain: String, val examples: List<RuleTest>, val checkItems: List<String>)

@Serializable
data class GlyphExample(val glyphs: List<Int>, val english: List<String>)

@Serializable
data class GlyphPublic(val examples: List<GlyphExample>, val target: List<Int>, val tiles: List<String>)

@Serializable
data class BridgePublic(val start: String, val target: String, val maxLinks: Int)

/** A hint is a plain sentence (Secret Rule, Bridge) or a glyph with its meaning (Glyph). */
@Serializable(with = HintSerializer::class)
sealed interface Hint {
    data class Text(val text: String) : Hint
    data class GlyphHint(val glyph: Int, val meaning: String) : Hint
}

@OptIn(ExperimentalSerializationApi::class)
@Serializable
@JsonClassDiscriminator("kind")
sealed interface Explanation {
    @Serializable @SerialName("secret_rule")
    data class Rule(val rule: String, val answers: List<Boolean>) : Explanation

    @Serializable @SerialName("glyph")
    data class Glyph(val answer: List<String>, val dictionary: Map<String, Int>, val order: String) : Explanation

    @Serializable @SerialName("bridge")
    data class Bridge(val examplePath: List<String>) : Explanation
}

@Serializable
data class AttemptView(
    val status: Status,
    val practice: Boolean,
    val score: Int,
    val hintUsed: Boolean,
    val hint: Hint? = null,
    val tests: List<RuleTest>? = null,
    val wrongTries: Int? = null,
    val explanation: Explanation? = null,
)

@Serializable(with = PuzzleViewSerializer::class)
sealed interface PuzzleView {
    val difficulty: Int
    val attempt: AttemptView

    data class SecretRule(
        override val difficulty: Int,
        val public: SecretRulePublic,
        override val attempt: AttemptView,
    ) : PuzzleView

    data class Glyph(
        override val difficulty: Int,
        val public: GlyphPublic,
        override val attempt: AttemptView,
    ) : PuzzleView

    data class Bridge(
        override val difficulty: Int,
        val public: BridgePublic,
        override val attempt: AttemptView,
    ) : PuzzleView
}

@Serializable
data class DayView(val date: String, val puzzles: List<PuzzleView>)

sealed interface Verdict {
    data class RuleTested(val item: String, val fits: Boolean) : Verdict
    data class Correct(val correct: Boolean) : Verdict
    data class Link(val result: String) : Verdict
    data class Chain(val ok: Boolean, val links: Int?, val reason: String?, val at: Int?) : Verdict
}

data class ActionResult(val attempt: AttemptView, val verdict: Verdict?)

object HintSerializer : KSerializer<Hint> {
    override val descriptor: SerialDescriptor = JsonObject.serializer().descriptor

    override fun deserialize(decoder: Decoder): Hint {
        val el = (decoder as JsonDecoder).decodeJsonElement()
        if (el is JsonPrimitive) return Hint.Text(el.content)
        val o = el.jsonObject
        return Hint.GlyphHint(o.getValue("glyph").jsonPrimitive.int, o.getValue("meaning").jsonPrimitive.content)
    }

    override fun serialize(encoder: Encoder, value: Hint) = throw SerializationException("Hint is decode-only")
}

object PuzzleViewSerializer : KSerializer<PuzzleView> {
    override val descriptor: SerialDescriptor = JsonObject.serializer().descriptor

    override fun deserialize(decoder: Decoder): PuzzleView {
        val jd = decoder as JsonDecoder
        val o = jd.decodeJsonElement().jsonObject
        val json = jd.json
        val difficulty = o.getValue("difficulty").jsonPrimitive.int
        val attempt = json.decodeFromJsonElement(AttemptView.serializer(), o.getValue("attempt"))
        val pub = o.getValue("public")
        return when (val kind = o.getValue("kind").jsonPrimitive.content) {
            "secret_rule" -> PuzzleView.SecretRule(difficulty, json.decodeFromJsonElement(SecretRulePublic.serializer(), pub), attempt)
            "glyph" -> PuzzleView.Glyph(difficulty, json.decodeFromJsonElement(GlyphPublic.serializer(), pub), attempt)
            "bridge" -> PuzzleView.Bridge(difficulty, json.decodeFromJsonElement(BridgePublic.serializer(), pub), attempt)
            else -> throw SerializationException("unknown puzzle kind: $kind")
        }
    }

    override fun serialize(encoder: Encoder, value: PuzzleView) = throw SerializationException("PuzzleView is decode-only")
}

object PlayJson {
    val json: Json = Json { ignoreUnknownKeys = true }

    fun day(text: String): DayView = json.decodeFromString(DayView.serializer(), text)

    /**
     * The reply carries no verdict tag, so the verdict shape follows the request [action].
     * Any malformed reply throws [SerializationException].
     */
    fun action(text: String, kind: Kind, action: String): ActionResult {
        val o = json.parseToJsonElement(text) as? JsonObject ?: throw SerializationException("reply is not an object")
        val attempt = json.decodeFromJsonElement(AttemptView.serializer(), o["attempt"] ?: throw SerializationException("missing attempt"))
        val v = o["verdict"] as? JsonObject ?: return ActionResult(attempt, null)
        val verdict: Verdict? = when (action) {
            "rule_test" -> Verdict.RuleTested(v.text("item"), v.bool("fits"))
            "rule_classify", "glyph_submit" -> Verdict.Correct(v.bool("correct"))
            "bridge_link" -> Verdict.Link(v.text("link"))
            "bridge_submit" -> Verdict.Chain(
                ok = v.bool("ok"),
                links = (v["links"] as? JsonPrimitive)?.intOrNull,
                reason = (v["reason"] as? JsonPrimitive)?.contentOrNull,
                at = (v["at"] as? JsonPrimitive)?.intOrNull,
            )
            else -> null
        }
        return ActionResult(attempt, verdict)
    }

    private fun JsonObject.text(key: String): String =
        (this[key] as? JsonPrimitive)?.contentOrNull ?: throw SerializationException("missing $key")

    private fun JsonObject.bool(key: String): Boolean =
        (this[key] as? JsonPrimitive)?.booleanOrNull ?: throw SerializationException("missing $key")
}
