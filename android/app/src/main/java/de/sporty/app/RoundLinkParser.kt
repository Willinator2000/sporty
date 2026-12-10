package de.sporty.app

import java.net.URI

object RoundLinkParser {
    private val allowedHosts = setOf(
        "sporty-app.de",
        "www.sporty-app.de",
        "sporty-spielrunden.willem-anhuth.chatgpt.site",
    )

    private val roundIdRegex = Regex("^[A-Za-z0-9_-]{3,128}$")

    fun parseRoundId(raw: String?): String? {
        val trimmed = raw?.trim().orEmpty()
        if (trimmed.isEmpty()) return null

        val uri = try {
            URI(trimmed)
        } catch (_: Exception) {
            return null
        }

        val scheme = uri.scheme?.lowercase() ?: return null
        val host = uri.host?.lowercase() ?: return null
        val segments = uri.path.orEmpty().split('/').filter { it.isNotEmpty() }

        val candidate = when {
            scheme == "sporty" && host == "runde" && segments.size == 1 -> segments[0]
            scheme == "https" && host in allowedHosts && segments.size == 2 && segments[0] == "r" -> segments[1]
            else -> return null
        }

        return validRoundId(candidate)
    }

    internal fun validRoundId(id: String): String? = id.takeIf(roundIdRegex::matches)

    fun invitationUrl(roundId: String, baseUrl: String = SportyApiClient.PRODUCTION_BASE_URL): String {
        val cleanBase = baseUrl.trimEnd('/')
        return "$cleanBase/r/$roundId"
    }
}
