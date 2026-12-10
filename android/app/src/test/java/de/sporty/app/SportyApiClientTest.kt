package de.sporty.app

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.BufferedReader
import java.io.InputStreamReader
import java.net.InetAddress
import java.net.ServerSocket
import java.nio.charset.StandardCharsets
import java.time.Instant
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicReference

class SportyApiClientTest {
    @Test
    fun persistsGuestSessionAcrossReloadsAndTracksStatusTransitions() {
        val futureIso = Instant.now().plusSeconds(86_400).toString()
        val roundState = AtomicReference("scheduled")
        val guestStatus = AtomicReference<String?>(null)
        val guestName = AtomicReference("")
        val lastOrigin = AtomicReference<String?>(null)
        val issuedCookie = "sporty_guest=token-xyz-123"

        val serverSocket = ServerSocket(0, 16, InetAddress.getByName("127.0.0.1"))
        val pool = Executors.newCachedThreadPool()

        pool.execute {
            while (!serverSocket.isClosed) {
                val socket = try {
                    serverSocket.accept()
                } catch (_: Exception) {
                    break
                }
                pool.execute {
                    socket.use { client ->
                        val reader = BufferedReader(InputStreamReader(client.getInputStream(), StandardCharsets.UTF_8))
                        val requestLine = reader.readLine() ?: return@use
                        val parts = requestLine.split(" ")
                        val method = parts.getOrNull(0).orEmpty()
                        val path = parts.getOrNull(1).orEmpty()

                        val headers = LinkedHashMap<String, String>()
                        while (true) {
                            val line = reader.readLine() ?: break
                            if (line.isEmpty()) break
                            val idx = line.indexOf(':')
                            if (idx > 0) {
                                headers[line.substring(0, idx).trim().lowercase()] = line.substring(idx + 1).trim()
                            }
                        }

                        val contentLength = headers["content-length"]?.toIntOrNull() ?: 0
                        val bodyChars = CharArray(contentLength)
                        var read = 0
                        while (read < contentLength) {
                            val n = reader.read(bodyChars, read, contentLength - read)
                            if (n < 0) break
                            read += n
                        }
                        val body = String(bodyChars, 0, read)
                        val hasSession = headers["cookie"].orEmpty().contains(issuedCookie)

                        val (statusLine, extraHeaders, responseBody) = when {
                            method == "POST" && path == "/api/rounds/rnd-42/requests" -> {
                                lastOrigin.set(headers["origin"])
                                assertTrue(body.contains("Hannah"))
                                guestName.set("Hannah")
                                guestStatus.set("pending")
                                Triple(
                                    "HTTP/1.1 201 Created",
                                    listOf("Set-Cookie: $issuedCookie; Path=/; HttpOnly; SameSite=Lax"),
                                    """{"request":{"id":"req-1","name":"Hannah","status":"pending"}}""",
                                )
                            }
                            method == "GET" && path == "/api/me" -> {
                                val currentStatus = guestStatus.get()
                                val requestsJson = if (hasSession && currentStatus != null) {
                                    """
                                    [{
                                      "id":"req-1","name":"${guestName.get()}","status":"$currentStatus",
                                      "roundId":"rnd-42","groupTitle":"Tennisrunde Tiergarten",
                                      "startsAt":"$futureIso","roundState":"${roundState.get()}",
                                      "sport":"tennis","venue":"TC Tiergarten"
                                    }]
                                    """.trimIndent()
                                } else {
                                    "[]"
                                }
                                Triple("HTTP/1.1 200 OK", emptyList(), """{"groups":[],"requests":$requestsJson}""")
                            }
                            method == "GET" && path == "/api/rounds/rnd-42" -> {
                                val currentStatus = guestStatus.get()
                                val myReqJson = if (hasSession && currentStatus != null) {
                                    """{"id":"req-1","name":"${guestName.get()}","status":"$currentStatus"}"""
                                } else {
                                    "null"
                                }
                                val openSpots = if (currentStatus == "accepted") 1 else 2
                                Triple(
                                    "HTTP/1.1 200 OK",
                                    emptyList(),
                                    """
                                    {
                                      "group":{"id":"grp-1","title":"Tennisrunde Tiergarten","hostName":"Willem","sport":"tennis"},
                                      "round":{
                                        "id":"rnd-42","groupId":"grp-1","startsAt":"$futureIso","durationMinutes":90,
                                        "venue":"TC Tiergarten","address":"Straße des 17. Juni 100, Berlin",
                                        "level":"LK 18–23","capacity":2,"costCents":0,"openSpots":$openSpots,"state":"${roundState.get()}"
                                      },
                                      "isHost":false,
                                      "myRequest":$myReqJson,
                                      "requests":[]
                                    }
                                    """.trimIndent(),
                                )
                            }
                            else -> Triple("HTTP/1.1 404 Not Found", emptyList(), """{"error":"Nicht gefunden."}""")
                        }

                        val bytes = responseBody.toByteArray(StandardCharsets.UTF_8)
                        val responseHeaders = buildString {
                            append(statusLine).append("\r\n")
                            append("Content-Type: application/json; charset=utf-8\r\n")
                            append("Content-Length: ").append(bytes.size).append("\r\n")
                            append("Connection: close\r\n")
                            for (h in extraHeaders) append(h).append("\r\n")
                            append("\r\n")
                        }
                        client.getOutputStream().apply {
                            write(responseHeaders.toByteArray(StandardCharsets.UTF_8))
                            write(bytes)
                            flush()
                        }
                    }
                }
            }
        }

        try {
            val baseUrl = "http://127.0.0.1:${serverSocket.localPort}"
            val store = InMemoryCookieStore()
            val firstSession = SportyApiClient(store, baseUrl)

            // 1. Initial load: no request yet
            val initial = firstSession.fetchRound("rnd-42")
            assertEquals("Tennisrunde Tiergarten", initial.group.title)
            assertNull(initial.myRequest)
            assertTrue(GuestStatusResolver.resolve(initial).canRequest)

            // 2. Guest requests spot -> receives persistent session cookie
            firstSession.requestSpot("rnd-42", "Hannah")
            assertEquals(baseUrl, lastOrigin.get())
            assertNotNull(store.cookieHeaderFor("127.0.0.1"))

            // 3. Simulate app restart with a fresh client using the persisted cookie store
            val restartedClient = SportyApiClient(store, baseUrl)
            val dashboardPending = restartedClient.fetchDashboard()
            assertEquals(1, dashboardPending.requests.size)
            assertEquals("Anfrage offen", DashboardBadgeResolver.resolve(dashboardPending.requests[0]).label)

            val afterRequest = restartedClient.fetchRound("rnd-42")
            assertEquals(RequestStatus.PENDING, afterRequest.myRequest?.status)
            assertEquals("Anfrage offen", GuestStatusResolver.resolve(afterRequest).title)

            // 4. Host accepts on server -> guest reloads and sees "Platz bestätigt" & "Dabei" in Meine Runden
            guestStatus.set("accepted")
            val dashboardAccepted = restartedClient.fetchDashboard()
            assertEquals("Dabei", DashboardBadgeResolver.resolve(dashboardAccepted.requests[0]).label)
            val afterAccept = restartedClient.fetchRound("rnd-42")
            assertEquals(RequestStatus.ACCEPTED, afterAccept.myRequest?.status)
            assertEquals("Platz bestätigt", GuestStatusResolver.resolve(afterAccept).title)

            // 5. Host cancels on server -> guest reloads and sees "Runde abgesagt" & "Abgesagt" in Meine Runden
            roundState.set("cancelled")
            val dashboardCancelled = restartedClient.fetchDashboard()
            assertEquals("Abgesagt", DashboardBadgeResolver.resolve(dashboardCancelled.requests[0]).label)
            val afterCancel = restartedClient.fetchRound("rnd-42")
            val cancelledState = GuestStatusResolver.resolve(afterCancel)
            assertEquals("Runde abgesagt", cancelledState.title)
            assertTrue(cancelledState.showTopCancelledBanner)
            assertFalse(cancelledState.canRequest)
            assertFalse(cancelledState.canWithdraw)
        } finally {
            serverSocket.close()
            pool.shutdownNow()
        }
    }
}
