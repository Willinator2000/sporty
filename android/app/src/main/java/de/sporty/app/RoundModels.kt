package de.sporty.app

import org.json.JSONObject
import java.text.NumberFormat
import java.time.Instant
import java.time.LocalDate
import java.time.LocalTime
import java.time.ZoneId
import java.time.ZonedDateTime
import java.time.format.DateTimeFormatter
import java.util.Currency
import java.util.Locale
import kotlin.math.roundToInt

enum class RoundState {
    SCHEDULED,
    CANCELLED;

    companion object {
        fun fromWire(value: String?): RoundState =
            if (value == "cancelled") CANCELLED else SCHEDULED
    }
}

enum class RequestStatus {
    PENDING,
    ACCEPTED,
    DECLINED,
    WITHDRAWN;

    companion object {
        fun fromWire(value: String?): RequestStatus? = when (value) {
            "pending" -> PENDING
            "accepted" -> ACCEPTED
            "declined" -> DECLINED
            "withdrawn" -> WITHDRAWN
            else -> null
        }
    }
}

enum class StatusTone {
    NEUTRAL,
    WAITING,
    POSITIVE,
    NEGATIVE,
}

data class RoundGroup(
    val id: String,
    val title: String,
    val hostName: String,
    val sport: String,
) {
    val sportLabel: String
        get() = when (sport.lowercase(Locale.ROOT)) {
            "tennis" -> "Tennis"
            "bjj" -> "Brazilian Jiu-Jitsu"
            else -> sport.replaceFirstChar { it.uppercase(Locale.GERMAN) }
        }
}

data class RoundInfo(
    val id: String,
    val groupId: String,
    val startsAt: String,
    val durationMinutes: Int,
    val venue: String,
    val address: String,
    val level: String,
    val capacity: Int,
    val costCents: Int,
    val openSpots: Int,
    val state: RoundState,
) {
    fun isUpcoming(nowMillis: Long = System.currentTimeMillis()): Boolean {
        if (state != RoundState.SCHEDULED) return false
        val startMillis = parseStartMillis() ?: return false
        return startMillis > nowMillis
    }

    fun parseStartMillis(): Long? = try {
        Instant.parse(startsAt).toEpochMilli()
    } catch (_: Exception) {
        null
    }
}

data class Participation(
    val id: String,
    val name: String,
    val status: RequestStatus,
)

data class RoundDetail(
    val group: RoundGroup,
    val round: RoundInfo,
    val isHost: Boolean,
    val myRequest: Participation?,
    val requests: List<Participation> = emptyList(),
)

enum class HostDecision {
    ACCEPT,
    DECLINE,
}

data class HostDecisionFeedback(
    val requestId: String,
    val name: String,
    val decision: HostDecision,
    val openSpots: Int,
) {
    val openSpotsLabel: String
        get() = when (openSpots) {
            0 -> "Ausgebucht"
            1 -> "noch 1 Platz frei"
            else -> "noch $openSpots Plätze frei"
        }

    val message: String
        get() = when (decision) {
            HostDecision.ACCEPT -> "Zusage gespeichert · $openSpotsLabel"
            HostDecision.DECLINE -> "Absage gespeichert · $openSpotsLabel"
        }
}

data class HostSummaryState(
    val tone: StatusTone,
    val title: String,
    val subtitle: String,
    val upcoming: Boolean,
    val cancelled: Boolean,
    val pending: List<Participation>,
    val accepted: List<Participation>,
    val closed: List<Participation>,
    val fullWithPending: Boolean,
    val canShareInvite: Boolean,
    val canCancel: Boolean,
)

object HostStatusResolver {
    fun resolve(detail: RoundDetail, nowMillis: Long = System.currentTimeMillis()): HostSummaryState {
        val round = detail.round
        val upcoming = round.isUpcoming(nowMillis)
        val cancelled = round.state == RoundState.CANCELLED
        val pending = detail.requests.filter { it.status == RequestStatus.PENDING }
        val accepted = detail.requests.filter { it.status == RequestStatus.ACCEPTED }
        val closed = detail.requests.filter {
            it.status == RequestStatus.DECLINED || it.status == RequestStatus.WITHDRAWN
        }
        val confirmedCopy = "${accepted.size} von ${round.capacity} ${if (round.capacity == 1) "Platz" else "Plätzen"} bestätigt"
        val spotsCopy = when {
            round.openSpots <= 0 -> "Ausgebucht"
            round.openSpots == 1 -> "1 Platz frei"
            else -> "${round.openSpots} Plätze frei"
        }

        val title = when {
            cancelled -> "Runde abgesagt"
            !upcoming -> "Termin vergangen"
            else -> confirmedCopy
        }
        val subtitle = if (upcoming) spotsCopy else confirmedCopy
        val tone = if (cancelled) StatusTone.NEGATIVE else StatusTone.NEUTRAL

        return HostSummaryState(
            tone = tone,
            title = title,
            subtitle = subtitle,
            upcoming = upcoming,
            cancelled = cancelled,
            pending = pending,
            accepted = accepted,
            closed = closed,
            fullWithPending = upcoming && round.openSpots <= 0 && pending.isNotEmpty(),
            canShareInvite = upcoming,
            canCancel = upcoming,
        )
    }
}

data class HostedNextRound(
    val id: String,
    val startsAt: String,
    val venue: String,
    val openSpots: Int,
    val capacity: Int,
    val pendingCount: Int,
    val confirmedCount: Int,
    val state: RoundState,
)

data class HostedGroupItem(
    val id: String,
    val title: String,
    val hostName: String,
    val sport: String,
    val nextRound: HostedNextRound?,
) {
    val sportLabel: String
        get() = formatSportLabel(sport)
}

data class GuestRequestItem(
    val id: String,
    val roundId: String,
    val groupTitle: String,
    val sport: String,
    val venue: String,
    val startsAt: String,
    val roundState: RoundState,
    val status: RequestStatus,
    val name: String,
) {
    val sportLabel: String
        get() = formatSportLabel(sport)
}

data class MyRoundsDashboard(
    val groups: List<HostedGroupItem>,
    val requests: List<GuestRequestItem>,
)

data class FeedRoundPreview(
    val id: String,
    val title: String,
    val startsAt: String,
    val venue: String,
    val state: RoundState,
)

data class FeedPost(
    val id: String,
    val author: String,
    val sport: String,
    val text: String,
    val createdAt: String,
    val round: FeedRoundPreview?,
) {
    val sportLabel: String
        get() = formatSportLabel(sport)
}

data class CreateRoundInput(
    val sport: String,
    val date: LocalDate,
    val time: LocalTime,
    val venue: String,
    val address: String,
    val hostName: String = "",
    val capacityText: String = "2",
    val title: String = "",
    val level: String = "",
    val durationText: String = "90",
    val costEuroText: String = "0",
    val isFollowUp: Boolean = false,
)

object CreateRoundPayloadBuilder {
    private val berlinZone: ZoneId = ZoneId.of("Europe/Berlin")

    fun berlinToUtcIso(date: LocalDate, time: LocalTime): String =
        ZonedDateTime.of(date, time, berlinZone).toInstant().toString()

    fun parseCostCents(raw: String): Int? {
        val normalized = raw.trim().replace(',', '.')
        if (normalized.isEmpty()) return 0
        val euros = normalized.toDoubleOrNull() ?: return null
        if (!euros.isFinite() || euros < 0.0 || euros > 1000.0) return null
        return (euros * 100.0).roundToInt()
    }

    fun build(input: CreateRoundInput, nowMillis: Long = System.currentTimeMillis()): Result<JSONObject> {
        val venue = input.venue.trim()
        if (venue.length !in 2..120) {
            return Result.failure(IllegalArgumentException("Bitte gib eine Sportstätte ein (mindestens 2 Zeichen)."))
        }
        val address = input.address.trim()
        if (address.length !in 3..160) {
            return Result.failure(IllegalArgumentException("Bitte gib die Adresse ein (mindestens 3 Zeichen)."))
        }
        val hostName = input.hostName.trim()
        if (!input.isFollowUp && hostName.length !in 2..40) {
            return Result.failure(IllegalArgumentException("Bitte gib deinen Anzeigenamen ein (mindestens 2 Zeichen)."))
        }
        val capacity = input.capacityText.trim().toIntOrNull()
        if (capacity == null || capacity !in 1..40) {
            return Result.failure(IllegalArgumentException("Plätze für Gäste müssen zwischen 1 und 40 liegen."))
        }
        val duration = if (input.durationText.trim().isEmpty()) 90 else input.durationText.trim().toIntOrNull()
        if (duration == null || duration !in 15..360) {
            return Result.failure(IllegalArgumentException("Die Dauer muss zwischen 15 und 360 Minuten liegen."))
        }
        val costCents = parseCostCents(input.costEuroText)
            ?: return Result.failure(IllegalArgumentException("Bitte gib gültige Kosten in Euro ein (z. B. 0 oder 12,50)."))

        val instant = ZonedDateTime.of(input.date, input.time, berlinZone).toInstant()
        if (instant.toEpochMilli() <= nowMillis) {
            return Result.failure(IllegalArgumentException("Wähle einen Termin in der Zukunft."))
        }

        val defaultTitle = if (input.sport == "bjj") "BJJ-Runde" else "Tennisrunde"
        val resolvedTitle = input.title.trim().ifEmpty { defaultTitle }
        if (resolvedTitle.length !in 3..80) {
            return Result.failure(IllegalArgumentException("Der Titel muss zwischen 3 und 80 Zeichen lang sein."))
        }
        val resolvedLevel = input.level.trim().ifEmpty { "Niveau nach Absprache" }
        if (resolvedLevel.length !in 2..60) {
            return Result.failure(IllegalArgumentException("Das Niveau muss zwischen 2 und 60 Zeichen lang sein."))
        }

        val payload = JSONObject()
            .put("venue", venue)
            .put("address", address)
            .put("level", resolvedLevel)
            .put("startsAt", instant.toString())
            .put("durationMinutes", duration)
            .put("capacity", capacity)
            .put("costCents", costCents)

        if (!input.isFollowUp) {
            payload
                .put("title", resolvedTitle)
                .put("hostName", hostName)
                .put("sport", if (input.sport == "bjj") "bjj" else "tennis")
        }

        return Result.success(payload)
    }
}

data class DashboardRequestBadge(
    val label: String,
    val tone: StatusTone,
)

internal fun formatSportLabel(sport: String): String = when (sport.lowercase(Locale.ROOT)) {
    "tennis" -> "Tennis"
    "bjj" -> "Brazilian Jiu-Jitsu"
    else -> sport.replaceFirstChar { it.uppercase(Locale.GERMAN) }
}

object DashboardBadgeResolver {
    fun resolve(request: GuestRequestItem): DashboardRequestBadge {
        if (request.roundState == RoundState.CANCELLED) {
            return DashboardRequestBadge("Abgesagt", StatusTone.NEGATIVE)
        }
        return when (request.status) {
            RequestStatus.ACCEPTED -> DashboardRequestBadge("Dabei", StatusTone.POSITIVE)
            RequestStatus.PENDING -> DashboardRequestBadge("Anfrage offen", StatusTone.WAITING)
            RequestStatus.DECLINED -> DashboardRequestBadge("Abgelehnt", StatusTone.NEGATIVE)
            RequestStatus.WITHDRAWN -> DashboardRequestBadge("Zurückgezogen", StatusTone.NEUTRAL)
        }
    }
}

data class GuestBannerState(
    val tone: StatusTone,
    val title: String,
    val subtitle: String,
    val canRequest: Boolean,
    val canWithdraw: Boolean,
    val showTopCancelledBanner: Boolean,
)

object GuestStatusResolver {
    fun resolve(detail: RoundDetail, nowMillis: Long = System.currentTimeMillis()): GuestBannerState {
        val round = detail.round
        val request = detail.myRequest
        val upcoming = round.isUpcoming(nowMillis)

        if (round.state == RoundState.CANCELLED) {
            return GuestBannerState(
                tone = StatusTone.NEGATIVE,
                title = "Runde abgesagt",
                subtitle = "Der Gastgeber hat diesen Termin abgesagt. Eine Teilnahme ist nicht mehr möglich.",
                canRequest = false,
                canWithdraw = false,
                showTopCancelledBanner = true,
            )
        }

        if (!upcoming) {
            return GuestBannerState(
                tone = StatusTone.NEUTRAL,
                title = "Termin vergangen",
                subtitle = if (request?.status == RequestStatus.ACCEPTED) {
                    "Dein Platz war bestätigt."
                } else {
                    "Dieser Termin liegt in der Vergangenheit."
                },
                canRequest = false,
                canWithdraw = false,
                showTopCancelledBanner = false,
            )
        }

        if (request != null) {
            return when (request.status) {
                RequestStatus.PENDING -> GuestBannerState(
                    tone = StatusTone.WAITING,
                    title = "Anfrage offen",
                    subtitle = "Als ${request.name} angefragt · Wartet auf Zusage vom Gastgeber.",
                    canRequest = false,
                    canWithdraw = true,
                    showTopCancelledBanner = false,
                )
                RequestStatus.ACCEPTED -> GuestBannerState(
                    tone = StatusTone.POSITIVE,
                    title = "Platz bestätigt",
                    subtitle = "Als ${request.name} dabei · Dein Platz ist fest reserviert.",
                    canRequest = false,
                    canWithdraw = true,
                    showTopCancelledBanner = false,
                )
                RequestStatus.DECLINED -> GuestBannerState(
                    tone = StatusTone.NEGATIVE,
                    title = "Anfrage abgelehnt",
                    subtitle = "Der Gastgeber hat deine Anfrage abgelehnt.",
                    canRequest = false,
                    canWithdraw = false,
                    showTopCancelledBanner = false,
                )
                RequestStatus.WITHDRAWN -> GuestBannerState(
                    tone = StatusTone.NEUTRAL,
                    title = "Teilnahme zurückgezogen",
                    subtitle = if (round.openSpots > 0) {
                        "Du kannst erneut einen Platz anfragen."
                    } else {
                        "Aktuell sind alle Plätze belegt."
                    },
                    canRequest = round.openSpots > 0,
                    canWithdraw = false,
                    showTopCancelledBanner = false,
                )
            }
        }

        if (round.openSpots <= 0) {
            return GuestBannerState(
                tone = StatusTone.NEUTRAL,
                title = "Runde voll",
                subtitle = "Alle Plätze sind derzeit vergeben.",
                canRequest = false,
                canWithdraw = false,
                showTopCancelledBanner = false,
            )
        }

        val spotsTitle = if (round.openSpots == 1) "1 Platz frei" else "${round.openSpots} Plätze frei"
        return GuestBannerState(
            tone = StatusTone.NEUTRAL,
            title = spotsTitle,
            subtitle = "Der Gastgeber entscheidet über deine Anfrage.",
            canRequest = true,
            canWithdraw = false,
            showTopCancelledBanner = false,
        )
    }
}

object RoundJsonParser {
    fun parseRoundDetail(jsonText: String): RoundDetail {
        val root = JSONObject(jsonText)
        val groupObj = root.getJSONObject("group")
        val roundObj = root.getJSONObject("round")
        val myRequestObj = root.optJSONObject("myRequest")

        val group = RoundGroup(
            id = groupObj.optString("id"),
            title = groupObj.getString("title"),
            hostName = groupObj.getString("hostName"),
            sport = groupObj.getString("sport"),
        )

        val round = RoundInfo(
            id = roundObj.getString("id"),
            groupId = roundObj.optString("groupId", group.id),
            startsAt = roundObj.getString("startsAt"),
            durationMinutes = roundObj.optInt("durationMinutes", 90),
            venue = roundObj.getString("venue"),
            address = roundObj.optString("address"),
            level = roundObj.optString("level", "Niveau nach Absprache"),
            capacity = roundObj.optInt("capacity", 0),
            costCents = roundObj.optInt("costCents", 0),
            openSpots = roundObj.optInt("openSpots", 0),
            state = RoundState.fromWire(roundObj.optString("state")),
        )

        val myRequest = myRequestObj?.let { req ->
            val status = RequestStatus.fromWire(req.optString("status"))
            if (status != null) {
                Participation(
                    id = req.getString("id"),
                    name = req.getString("name"),
                    status = status,
                )
            } else {
                null
            }
        }

        val requestsArray = root.optJSONArray("requests")
        val requests = buildList {
            if (requestsArray != null) {
                for (i in 0 until requestsArray.length()) {
                    val req = requestsArray.optJSONObject(i) ?: continue
                    val status = RequestStatus.fromWire(req.optString("status")) ?: continue
                    add(
                        Participation(
                            id = req.getString("id"),
                            name = req.getString("name"),
                            status = status,
                        ),
                    )
                }
            }
        }

        return RoundDetail(
            group = group,
            round = round,
            isHost = root.optBoolean("isHost", false),
            myRequest = myRequest,
            requests = requests,
        )
    }

    fun parseDashboard(jsonText: String): MyRoundsDashboard {
        val root = JSONObject(jsonText)
        val groupsArray = root.getJSONArray("groups")
        val requestsArray = root.getJSONArray("requests")

        val groups = buildList {
            for (i in 0 until groupsArray.length()) {
                val obj = groupsArray.optJSONObject(i) ?: continue
                val nextObj = obj.optJSONObject("nextRound")
                val nextRound = nextObj?.let { nr ->
                    HostedNextRound(
                        id = nr.getString("id"),
                        startsAt = nr.getString("startsAt"),
                        venue = nr.optString("venue"),
                        openSpots = nr.optInt("openSpots", 0),
                        capacity = nr.optInt("capacity", 0),
                        pendingCount = nr.optInt("pendingCount", 0),
                        confirmedCount = nr.optInt("confirmedCount", 0),
                        state = RoundState.fromWire(nr.optString("state")),
                    )
                }
                add(
                    HostedGroupItem(
                        id = obj.getString("id"),
                        title = obj.getString("title"),
                        hostName = obj.optString("hostName"),
                        sport = obj.optString("sport"),
                        nextRound = nextRound,
                    ),
                )
            }
        }

        val requests = buildList {
            for (i in 0 until requestsArray.length()) {
                val obj = requestsArray.optJSONObject(i) ?: continue
                val status = RequestStatus.fromWire(obj.optString("status")) ?: continue
                add(
                    GuestRequestItem(
                        id = obj.getString("id"),
                        roundId = obj.getString("roundId"),
                        groupTitle = obj.getString("groupTitle"),
                        sport = obj.optString("sport"),
                        venue = obj.optString("venue"),
                        startsAt = obj.getString("startsAt"),
                        roundState = RoundState.fromWire(obj.optString("roundState")),
                        status = status,
                        name = obj.optString("name"),
                    ),
                )
            }
        }

        return MyRoundsDashboard(groups = groups, requests = requests)
    }

    fun parseFeed(jsonText: String): List<FeedPost> {
        val root = JSONObject(jsonText)
        val postsArray = root.getJSONArray("posts")
        return buildList {
            for (i in 0 until postsArray.length()) {
                val obj = postsArray.optJSONObject(i) ?: continue
                val roundObj = obj.optJSONObject("round")
                val round = roundObj?.let { r ->
                    FeedRoundPreview(
                        id = r.getString("id"),
                        title = r.optString("title"),
                        startsAt = r.optString("startsAt"),
                        venue = r.optString("venue"),
                        state = RoundState.fromWire(r.optString("state")),
                    )
                }
                add(
                    FeedPost(
                        id = obj.getString("id"),
                        author = obj.optString("author"),
                        sport = obj.optString("sport"),
                        text = obj.optString("text"),
                        createdAt = obj.optString("createdAt"),
                        round = round,
                    ),
                )
            }
        }
    }
}

object RoundFormatter {
    private val berlinZone: ZoneId = ZoneId.of("Europe/Berlin")
    private val dateFormatter: DateTimeFormatter =
        DateTimeFormatter.ofPattern("EEEE, d. MMMM", Locale.GERMANY).withZone(berlinZone)
    private val shortDateFormatter: DateTimeFormatter =
        DateTimeFormatter.ofPattern("d. MMM", Locale.GERMANY).withZone(berlinZone)
    private val timeFormatter: DateTimeFormatter =
        DateTimeFormatter.ofPattern("HH:mm", Locale.GERMANY).withZone(berlinZone)

    fun dateAndTime(isoInstant: String): String {
        return try {
            val instant = Instant.parse(isoInstant)
            "${dateFormatter.format(instant)} · ${timeFormatter.format(instant)} Uhr"
        } catch (_: Exception) {
            isoInstant
        }
    }

    fun shortDateAndTime(isoInstant: String): String {
        return try {
            val instant = Instant.parse(isoInstant)
            "${shortDateFormatter.format(instant)} · ${timeFormatter.format(instant)} Uhr"
        } catch (_: Exception) {
            isoInstant
        }
    }

    fun cost(costCents: Int): String {
        if (costCents <= 0) return "Kostenlos"
        val format = NumberFormat.getCurrencyInstance(Locale.GERMANY)
        format.currency = Currency.getInstance("EUR")
        return format.format(costCents / 100.0)
    }
}
