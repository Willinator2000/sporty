package de.sporty.app

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class RoundLinkParserTest {
    @Test
    fun parsesSupportedHttpsAndCustomSchemeLinks() {
        assertEquals(
            "550e8400-e29b-41d4-a716-446655440000",
            RoundLinkParser.parseRoundId("https://sporty-app.de/r/550e8400-e29b-41d4-a716-446655440000"),
        )
        assertEquals(
            "rnd-102",
            RoundLinkParser.parseRoundId("https://www.sporty-app.de/r/rnd-102/?von=runden&rundensport=tennis"),
        )
        assertEquals(
            "rnd_abc123",
            RoundLinkParser.parseRoundId("https://sporty-spielrunden.willem-anhuth.chatgpt.site/r/rnd_abc123"),
        )
        assertEquals(
            "550e8400-e29b-41d4-a716-446655440000",
            RoundLinkParser.parseRoundId("sporty://runde/550e8400-e29b-41d4-a716-446655440000"),
        )
    }

    @Test
    fun rejectsUnknownHostsAndMalformedPaths() {
        assertNull(RoundLinkParser.parseRoundId(""))
        assertNull(RoundLinkParser.parseRoundId("http://sporty-app.de/r/rnd-102"))
        assertNull(RoundLinkParser.parseRoundId("https://example.com/r/rnd-102"))
        assertNull(RoundLinkParser.parseRoundId("https://sporty-app.de/g/grp-101"))
        assertNull(RoundLinkParser.parseRoundId("https://sporty-app.de/r/"))
        assertNull(RoundLinkParser.parseRoundId("https://sporty-app.de/r/rnd-102/extra"))
        assertNull(RoundLinkParser.parseRoundId("https://sporty-app.de/r/a"))
    }
}
