package de.sporty.app

import org.json.JSONObject
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URI
import java.net.URL
import java.net.URLEncoder
import java.nio.charset.StandardCharsets

class SportyApiException(
    override val message: String,
    val statusCode: Int = 0,
) : Exception(message)

data class ApiHttpResponse(
    val statusCode: Int,
    val body: String,
    val setCookies: List<String>,
)

fun interface ApiTransport {
    fun execute(
        method: String,
        url: String,
        headers: Map<String, String>,
        jsonBody: String?,
    ): ApiHttpResponse
}

class SportyApiClient(
    private val cookieStore: CookieStore,
    baseUrl: String = PRODUCTION_BASE_URL,
    private val transport: ApiTransport = defaultTransport,
) {
    private val normalizedBaseUrl = baseUrl.trimEnd('/')
    private val originHost = URI(normalizedBaseUrl).host ?: "sporty-app.de"

    fun fetchDashboard(): MyRoundsDashboard {
        val body = request("GET", "/api/me", null)
        return try {
            RoundJsonParser.parseDashboard(body)
        } catch (_: Exception) {
            throw SportyApiException("Sporty konnte deine Runden nicht laden.")
        }
    }

    fun fetchFeed(sport: String? = null): List<FeedPost> {
        val path = if (sport.isNullOrBlank()) {
            "/api/community/feed"
        } else {
            "/api/community/feed?sport=${encodeSegment(sport)}"
        }
        val body = request("GET", path, null)
        return try {
            RoundJsonParser.parseFeed(body)
        } catch (_: Exception) {
            throw SportyApiException("Sporty konnte den Feed gerade nicht laden.")
        }
    }

    fun createGroupAndRound(payload: JSONObject): String {
        val body = request("POST", "/api/groups", payload.toString())
        return try {
            JSONObject(body).getString("roundId")
        } catch (_: Exception) {
            throw SportyApiException("Die neue Runde konnte nicht gelesen werden.")
        }
    }

    fun createFollowUpRound(groupId: String, payload: JSONObject): String {
        val encoded = encodeSegment(groupId)
        val body = request("POST", "/api/groups/$encoded/rounds", payload.toString())
        return try {
            JSONObject(body).getString("roundId")
        } catch (_: Exception) {
            throw SportyApiException("Der neue Termin konnte nicht gelesen werden.")
        }
    }

    fun fetchRound(roundId: String): RoundDetail {
        val encoded = encodeSegment(roundId)
        val body = request("GET", "/api/rounds/$encoded", null)
        return try {
            RoundJsonParser.parseRoundDetail(body)
        } catch (_: Exception) {
            throw SportyApiException("Sporty konnte die Rundendaten nicht lesen.")
        }
    }

    fun requestSpot(roundId: String, guestName: String) {
        val encoded = encodeSegment(roundId)
        val payload = JSONObject().put("name", guestName.trim()).toString()
        request("POST", "/api/rounds/$encoded/requests", payload)
    }

    fun withdrawRequest(roundId: String, requestId: String) {
        decideRequest(roundId, requestId, "withdraw")
    }

    fun acceptRequest(roundId: String, requestId: String) {
        decideRequest(roundId, requestId, "accept")
    }

    fun declineRequest(roundId: String, requestId: String) {
        decideRequest(roundId, requestId, "decline")
    }

    fun cancelRound(roundId: String) {
        val encoded = encodeSegment(roundId)
        request("POST", "/api/rounds/$encoded/cancel", "{}")
    }

    private fun decideRequest(roundId: String, requestId: String, action: String) {
        val encodedRound = encodeSegment(roundId)
        val encodedReq = encodeSegment(requestId)
        val payload = JSONObject().put("action", action).toString()
        request("PATCH", "/api/rounds/$encodedRound/requests/$encodedReq", payload)
    }

    private fun request(method: String, path: String, jsonBody: String?): String {
        val headers = LinkedHashMap<String, String>()
        headers["Accept"] = "application/json"
        headers["Cache-Control"] = "no-store"
        cookieStore.cookieHeaderFor(originHost)?.let { cookie ->
            headers["Cookie"] = cookie
        }
        if (method != "GET") {
            headers["Origin"] = normalizedBaseUrl
        }
        if (jsonBody != null) {
            headers["Content-Type"] = "application/json; charset=utf-8"
        }

        val response = try {
            transport.execute(method, normalizedBaseUrl + path, headers, jsonBody)
        } catch (_: IOException) {
            throw SportyApiException("Die Verbindung ist gerade unterbrochen. Bitte versuche es gleich erneut.")
        }

        cookieStore.saveFromHeaders(originHost, response.setCookies)

        if (response.statusCode !in 200..299) {
            val serverError = try {
                JSONObject(response.body).optString("error").takeIf { it.isNotBlank() }
            } catch (_: Exception) {
                null
            }
            throw SportyApiException(
                serverError ?: "Sporty ist gerade nicht erreichbar. Bitte versuche es erneut.",
                statusCode = response.statusCode,
            )
        }
        return response.body
    }

    private fun encodeSegment(segment: String): String =
        URLEncoder.encode(segment, StandardCharsets.UTF_8.name()).replace("+", "%20")

    companion object {
        const val PRODUCTION_BASE_URL = "https://sporty-app.de"
        private const val TIMEOUT_MS = 15_000

        private val defaultTransport = ApiTransport { method, url, headers, jsonBody ->
            val connection = (URL(url).openConnection() as HttpURLConnection).apply {
                requestMethod = method
                connectTimeout = TIMEOUT_MS
                readTimeout = TIMEOUT_MS
                useCaches = false
                instanceFollowRedirects = false
                for ((name, value) in headers) {
                    setRequestProperty(name, value)
                }
                if (jsonBody != null) {
                    doOutput = true
                }
            }
            try {
                if (jsonBody != null) {
                    connection.outputStream.use { output ->
                        output.write(jsonBody.toByteArray(StandardCharsets.UTF_8))
                    }
                }
                val status = connection.responseCode
                val setCookies = mutableListOf<String>()
                for ((name, values) in connection.headerFields) {
                    if (name != null && name.equals("Set-Cookie", ignoreCase = true)) {
                        setCookies.addAll(values)
                    }
                }
                val stream = if (status in 200..299) connection.inputStream else connection.errorStream
                val text = stream?.bufferedReader(StandardCharsets.UTF_8)?.use { it.readText() }.orEmpty()
                ApiHttpResponse(status, text, setCookies)
            } finally {
                connection.disconnect()
            }
        }
    }
}
