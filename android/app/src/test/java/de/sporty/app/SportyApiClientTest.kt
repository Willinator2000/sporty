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

    @Test
    fun hostCanAcceptDeclineAndCancelRoundViaApi() {
        val futureIso = Instant.now().plusSeconds(86_400).toString()
        val roundState = AtomicReference("scheduled")
        val hannahStatus = AtomicReference("pending")
        val milaStatus = AtomicReference("pending")
        val lastPatchAction = AtomicReference<String?>(null)

        val serverSocket = ServerSocket(0, 16, InetAddress.getByName("127.0.0.1"))
        val pool = Executors.newCachedThreadPool()

        pool.execute {
            while (!serverSocket.isClosed) {
                val socket = try { serverSocket.accept() } catch (_: Exception) { break }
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
                            if (idx > 0) headers[line.substring(0, idx).trim().lowercase()] = line.substring(idx + 1).trim()
                        }
                        val len = headers["content-length"]?.toIntOrNull() ?: 0
                        val buf = CharArray(len)
                        var read = 0
                        while (read < len) {
                            val n = reader.read(buf, read, len - read)
                            if (n < 0) break
                            read += n
                        }
                        val body = String(buf, 0, read)

                        val (statusLine, responseBody) = when {
                            method == "PATCH" && path == "/api/rounds/rnd-host/requests/req-hannah" -> {
                                lastPatchAction.set(body)
                                hannahStatus.set("accepted")
                                "HTTP/1.1 200 OK" to """{"ok":true}"""
                            }
                            method == "PATCH" && path == "/api/rounds/rnd-host/requests/req-mila" -> {
                                lastPatchAction.set(body)
                                milaStatus.set("declined")
                                "HTTP/1.1 200 OK" to """{"ok":true}"""
                            }
                            method == "POST" && path == "/api/rounds/rnd-host/cancel" -> {
                                roundState.set("cancelled")
                                "HTTP/1.1 200 OK" to """{"ok":true}"""
                            }
                            method == "GET" && path == "/api/rounds/rnd-host" -> {
                                val open = if (hannahStatus.get() == "accepted") 1 else 2
                                "HTTP/1.1 200 OK" to """
                                {
                                  "group":{"id":"grp-h","title":"Tennisrunde Gastgeber","hostName":"Willem","sport":"tennis"},
                                  "round":{
                                    "id":"rnd-host","groupId":"grp-h","startsAt":"$futureIso","durationMinutes":90,
                                    "venue":"TC Tiergarten","address":"Straße des 17. Juni 100, Berlin",
                                    "level":"LK 18–23","capacity":2,"costCents":0,"openSpots":$open,"state":"${roundState.get()}"
                                  },
                                  "isHost":true,
                                  "myRequest":null,
                                  "requests":[
                                    {"id":"req-hannah","name":"Hannah","status":"${hannahStatus.get()}"},
                                    {"id":"req-mila","name":"Mila","status":"${milaStatus.get()}"}
                                  ]
                                }
                                """.trimIndent()
                            }
                            else -> "HTTP/1.1 404 Not Found" to """{"error":"Nicht gefunden."}"""
                        }

                        val bytes = responseBody.toByteArray(StandardCharsets.UTF_8)
                        val resp = "$statusLine\r\nContent-Type: application/json\r\nContent-Length: ${bytes.size}\r\nConnection: close\r\n\r\n"
                        client.getOutputStream().apply {
                            write(resp.toByteArray(StandardCharsets.UTF_8))
                            write(bytes)
                            flush()
                        }
                    }
                }
            }
        }

        try {
            val baseUrl = "http://127.0.0.1:${serverSocket.localPort}"
            val rawSocketTransport = ApiTransport { method, url, headers, jsonBody ->
                val uri = java.net.URI(url)
                java.net.Socket(uri.host, uri.port).use { sock ->
                    val payloadBytes = jsonBody?.toByteArray(StandardCharsets.UTF_8) ?: ByteArray(0)
                    val req = buildString {
                        append("$method ${uri.rawPath} HTTP/1.1\r\n")
                        append("Host: ${uri.host}:${uri.port}\r\n")
                        for ((k, v) in headers) append("$k: $v\r\n")
                        if (jsonBody != null) append("Content-Length: ${payloadBytes.size}\r\n")
                        append("Connection: close\r\n\r\n")
                    }
                    sock.getOutputStream().apply {
                        write(req.toByteArray(StandardCharsets.UTF_8))
                        if (payloadBytes.isNotEmpty()) write(payloadBytes)
                        flush()
                    }
                    val reader = BufferedReader(InputStreamReader(sock.getInputStream(), StandardCharsets.UTF_8))
                    val statusLine = reader.readLine().orEmpty()
                    val code = statusLine.split(" ").getOrNull(1)?.toIntOrNull() ?: 500
                    val setCookies = mutableListOf<String>()
                    while (true) {
                        val line = reader.readLine() ?: break
                        if (line.isEmpty()) break
                        if (line.lowercase().startsWith("set-cookie:")) {
                            setCookies.add(line.substringAfter(':').trim())
                        }
                    }
                    val respBody = reader.readText()
                    ApiHttpResponse(code, respBody, setCookies)
                }
            }
            val client = SportyApiClient(InMemoryCookieStore(), baseUrl, rawSocketTransport)
            val before = client.fetchRound("rnd-host")
            assertTrue(before.isHost)
            assertEquals(2, before.requests.size)

            client.acceptRequest("rnd-host", "req-hannah")
            assertTrue(lastPatchAction.get().orEmpty().contains("accept"))
            val afterAccept = client.fetchRound("rnd-host")
            assertEquals(1, afterAccept.round.openSpots)
            assertEquals(RequestStatus.ACCEPTED, afterAccept.requests.first { it.id == "req-hannah" }.status)

            client.declineRequest("rnd-host", "req-mila")
            assertTrue(lastPatchAction.get().orEmpty().contains("decline"))
            val afterDecline = client.fetchRound("rnd-host")
            assertEquals(RequestStatus.DECLINED, afterDecline.requests.first { it.id == "req-mila" }.status)

            client.cancelRound("rnd-host")
            val afterCancel = client.fetchRound("rnd-host")
            assertEquals(RoundState.CANCELLED, afterCancel.round.state)
            assertFalse(HostStatusResolver.resolve(afterCancel).canCancel)
        } finally {
            serverSocket.close()
            pool.shutdownNow()
        }
    }

    @Test
    fun fetchesFeedWithOptionalSportFilterAndCreatesFollowUpRound() {
        val seenUrls = mutableListOf<String>()
        val seenCookies = mutableListOf<String>()
        val transport = ApiTransport { method, url, headers, _ ->
            seenUrls.add("$method $url")
            headers["Cookie"]?.let { seenCookies.add(it) }
            when {
                method == "POST" && url.endsWith("/api/groups") -> ApiHttpResponse(
                    statusCode = 201,
                    body = """{"roundId":"rnd-new-1"}""",
                    setCookies = listOf("sporty_session=host-abc; Path=/; HttpOnly"),
                )
                method == "POST" && url.endsWith("/api/groups/grp-1/rounds") -> ApiHttpResponse(
                    statusCode = 201,
                    body = """{"roundId":"rnd-next-2"}""",
                    setCookies = emptyList(),
                )
                method == "GET" && url.contains("/api/community/feed") -> ApiHttpResponse(
                    statusCode = 200,
                    body = """
                        {
                          "posts":[
                            {
                              "id":"post-1","author":"Willem","sport":"tennis","text":"Wer hat Lust auf Doppel?",
                              "createdAt":"2026-12-10T10:00:00Z",
                              "round":{"id":"rnd-new-1","title":"Tennisrunde","startsAt":"2026-12-12T17:00:00Z","venue":"TC Tiergarten","state":"scheduled"}
                            }
                          ]
                        }
                    """.trimIndent(),
                    setCookies = emptyList(),
                )
                else -> ApiHttpResponse(404, """{"error":"Not found"}""", emptyList())
            }
        }

        val store = InMemoryCookieStore()
        val client = SportyApiClient(store, "https://sporty-app.de", transport)

        val createdId = client.createGroupAndRound(org.json.JSONObject().put("title", "Tennisrunde"))
        assertEquals("rnd-new-1", createdId)

        val nextId = client.createFollowUpRound("grp-1", org.json.JSONObject().put("venue", "TC Tiergarten"))
        assertEquals("rnd-next-2", nextId)
        assertTrue(seenCookies.any { it.contains("sporty_session=host-abc") })

        val allPosts = client.fetchFeed(null)
        assertEquals(1, allPosts.size)
        assertEquals("rnd-new-1", allPosts[0].round?.id)
        assertTrue(seenUrls.contains("GET https://sporty-app.de/api/community/feed"))

        client.fetchFeed("tennis")
        assertTrue(seenUrls.contains("GET https://sporty-app.de/api/community/feed?sport=tennis"))

        client.fetchFeed("bjj")
        assertTrue(seenUrls.contains("GET https://sporty-app.de/api/community/feed?sport=bjj"))
    }
}
