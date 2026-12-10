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

class SportyApiClient(
    private val cookieStore: CookieStore,
    baseUrl: String = PRODUCTION_BASE_URL,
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
        val encodedRound = encodeSegment(roundId)
        val encodedReq = encodeSegment(requestId)
        val payload = JSONObject().put("action", "withdraw").toString()
        request("PATCH", "/api/rounds/$encodedRound/requests/$encodedReq", payload)
    }

    private fun request(method: String, path: String, jsonBody: String?): String {
        val url = URL(normalizedBaseUrl + path)
        val connection = (url.openConnection() as HttpURLConnection).apply {
            requestMethod = method
            connectTimeout = TIMEOUT_MS
            readTimeout = TIMEOUT_MS
            useCaches = false
            instanceFollowRedirects = false
            setRequestProperty("Accept", "application/json")
            setRequestProperty("Cache-Control", "no-store")
            cookieStore.cookieHeaderFor(originHost)?.let { cookie ->
                setRequestProperty("Cookie", cookie)
            }
            if (method != "GET") {
                setRequestProperty("Origin", normalizedBaseUrl)
            }
            if (jsonBody != null) {
                doOutput = true
                setRequestProperty("Content-Type", "application/json; charset=utf-8")
            }
        }

        return try {
            if (jsonBody != null) {
                connection.outputStream.use { output ->
                    output.write(jsonBody.toByteArray(StandardCharsets.UTF_8))
                }
            }

            val status = connection.responseCode
            val setCookies = extractSetCookieHeaders(connection)
            cookieStore.saveFromHeaders(originHost, setCookies)

            val stream = if (status in 200..299) connection.inputStream else connection.errorStream
            val text = stream?.bufferedReader(StandardCharsets.UTF_8)?.use { it.readText() }.orEmpty()

            if (status !in 200..299) {
                val serverError = try {
                    JSONObject(text).optString("error").takeIf { it.isNotBlank() }
                } catch (_: Exception) {
                    null
                }
                throw SportyApiException(
                    serverError ?: "Sporty ist gerade nicht erreichbar. Bitte versuche es erneut.",
                    statusCode = status,
                )
            }
            text
        } catch (e: SportyApiException) {
            throw e
        } catch (_: IOException) {
            throw SportyApiException("Die Verbindung ist gerade unterbrochen. Bitte versuche es gleich erneut.")
        } finally {
            connection.disconnect()
        }
    }

    private fun extractSetCookieHeaders(connection: HttpURLConnection): List<String> {
        val result = mutableListOf<String>()
        for ((name, values) in connection.headerFields) {
            if (name != null && name.equals("Set-Cookie", ignoreCase = true)) {
                result.addAll(values)
            }
        }
        return result
    }

    private fun encodeSegment(segment: String): String =
        URLEncoder.encode(segment, StandardCharsets.UTF_8.name()).replace("+", "%20")

    companion object {
        const val PRODUCTION_BASE_URL = "https://sporty-app.de"
        private const val TIMEOUT_MS = 15_000
    }
}
