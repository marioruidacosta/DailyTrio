package com.mcosta.dailytrio.core.model

import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertIs
import kotlin.test.assertNull
import kotlin.test.assertTrue

class PlayJsonTest {
    private fun fixture(name: String): String =
        javaClass.getResource("/fixtures/$name")!!.readText()

    @Test fun `decodes today into three typed puzzles`() {
        val d = PlayJson.day(fixture("today.json"))
        assertEquals(3, d.puzzles.size)
        assertTrue(d.puzzles[0] is PuzzleView.SecretRule)
        assertTrue(d.puzzles[1] is PuzzleView.Glyph)
        assertTrue(d.puzzles[2] is PuzzleView.Bridge)
        val rule = d.puzzles[0] as PuzzleView.SecretRule
        assertEquals(5, rule.public.checkItems.size)
        assertEquals(0, rule.attempt.tests!!.size)
        assertEquals(0, (d.puzzles[1] as PuzzleView.Glyph).attempt.wrongTries)
        assertEquals(4, (d.puzzles[2] as PuzzleView.Bridge).public.maxLinks)
        assertEquals(Status.PLAYING, d.puzzles[2].attempt.status)
    }

    @Test fun `glyph hint is an object, rule hint is text`() {
        val g = PlayJson.action(fixture("hint_glyph.json"), Kind.GLYPH, "hint")
        assertEquals(Hint.GlyphHint(8385, "lion"), g.attempt.hint)
        assertNull(g.verdict)
        val t = PlayJson.action(fixture("hint_text.json"), Kind.SECRET_RULE, "hint")
        assertEquals(Hint.Text("Think about the letters."), t.attempt.hint)
    }

    @Test fun `bridge chain rejection keeps reason and at`() {
        val r = PlayJson.action(fixture("bridge_chain_rejected.json"), Kind.BRIDGE, "bridge_submit")
        assertEquals(Verdict.Chain(ok = false, links = null, reason = "broken_link", at = 2), r.verdict)
        val s = PlayJson.action(fixture("bridge_solved.json"), Kind.BRIDGE, "bridge_submit")
        assertEquals(Verdict.Chain(ok = true, links = 3, reason = null, at = null), s.verdict)
        assertIs<Explanation.Bridge>(s.attempt.explanation)
    }

    @Test fun `verdict follows the request action`() {
        assertEquals(Verdict.RuleTested("moss", true),
            PlayJson.action(fixture("rule_test.json"), Kind.SECRET_RULE, "rule_test").verdict)
        assertEquals(Verdict.Correct(true),
            PlayJson.action(fixture("classify.json"), Kind.SECRET_RULE, "rule_classify").verdict)
        assertEquals(Verdict.Correct(false),
            PlayJson.action(fixture("glyph_wrong.json"), Kind.GLYPH, "glyph_submit").verdict)
        assertEquals(Verdict.Link("unknown_word"),
            PlayJson.action(fixture("bridge_link.json"), Kind.BRIDGE, "bridge_link").verdict)
    }

    @Test fun `revealed give up carries the explanation`() {
        val r = PlayJson.action(fixture("gave_up_revealed.json"), Kind.SECRET_RULE, "give_up")
        assertEquals(Status.GAVE_UP, r.attempt.status)
        val e = r.attempt.explanation
        assertIs<Explanation.Rule>(e)
        assertEquals(5, e.answers.size)
    }

    @Test fun `glyph explanation decodes the dictionary`() {
        val text = """{"attempt":{"status":"failed","practice":true,"score":0,"hintUsed":false,"wrongTries":3,
            "explanation":{"kind":"glyph","answer":["a","b"],"dictionary":{"a":1,"b":2},"order":"svo"}}}"""
        val e = PlayJson.action(text, Kind.GLYPH, "glyph_submit").attempt.explanation
        assertEquals(Explanation.Glyph(listOf("a", "b"), mapOf("a" to 1, "b" to 2), "svo"), e)
    }

    @Test fun `unknown fields are ignored`() {
        val obj = Json.parseToJsonElement(fixture("today.json")).jsonObject
        val extended = JsonObject(obj + ("future" to JsonPrimitive("x"))).toString()
        assertEquals(3, PlayJson.day(extended).puzzles.size)
    }

    @Test fun `malformed verdicts throw SerializationException`() {
        val head = """{"attempt":{"status":"playing","practice":false,"score":0,"hintUsed":false}"""
        for ((action, verdict) in listOf(
            "rule_test" to """{"item":"x"}""",
            "rule_test" to """{"item":"x","fits":"yes"}""",
            "rule_classify" to """{}""",
            "bridge_link" to """{}""",
            "bridge_submit" to """{"links":2}""",
        )) {
            assertFailsWith<kotlinx.serialization.SerializationException>("$action $verdict") {
                PlayJson.action("$head,\"verdict\":$verdict}", Kind.BRIDGE, action)
            }
        }
        assertFailsWith<kotlinx.serialization.SerializationException> { PlayJson.action("{}", Kind.BRIDGE, "hint") }
        assertFailsWith<kotlinx.serialization.SerializationException> { PlayJson.action("[]", Kind.BRIDGE, "hint") }
    }
}
