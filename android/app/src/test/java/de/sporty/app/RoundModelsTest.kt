package de.sporty.app

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.Instant
import java.time.LocalDate
import java.time.LocalTime

class RoundModelsTest {
    private val futureIso = Instant.now().plusSeconds(86_400).toString()
    private val pastIso = Instant.now().minusSeconds(86_400).toString()

    private fun sampleDetail(
        state: RoundState = RoundState.SCHEDULED,
        startsAt: String = futureIso,
        openSpots: Int = 2,
        myRequest: Participation? = null,
    ) = RoundDetail(
        group = RoundGroup(id = "grp-1", title = "Tennisrunde", hostName = "Willem", sport = "tennis"),
        round = RoundInfo(
            id = "rnd-1",
            groupId = "grp-1",
            startsAt = startsAt,
            durationMinutes = 90,
            venue = "TC Tiergarten",
            address = "Straße des 17. Juni 100, Berlin",
            level = "LK 18–23",
            capacity = 2,
            costCents = 0,
            openSpots = openSpots,
            state = state,
        ),
        isHost = false,
        myRequest = myRequest,
    )

    @Test
    fun resolvesPendingConfirmedAndCancelledGuestStates() {
        val open = GuestStatusResolver.resolve(sampleDetail())
        assertEquals("2 Plätze frei", open.title)
        assertTrue(open.canRequest)
        assertFalse(open.showTopCancelledBanner)

        val pending = GuestStatusResolver.resolve(
            sampleDetail(myRequest = Participation("req-1", "Hannah", RequestStatus.PENDING)),
        )
        assertEquals("Anfrage offen", pending.title)
        assertEquals(StatusTone.WAITING, pending.tone)
        assertFalse(pending.canRequest)
        assertTrue(pending.canWithdraw)

        val accepted = GuestStatusResolver.resolve(
            sampleDetail(myRequest = Participation("req-1", "Hannah", RequestStatus.ACCEPTED)),
        )
        assertEquals("Platz bestätigt", accepted.title)
        assertEquals(StatusTone.POSITIVE, accepted.tone)
        assertFalse(accepted.canRequest)
        assertTrue(accepted.canWithdraw)

        val cancelled = GuestStatusResolver.resolve(
            sampleDetail(
                state = RoundState.CANCELLED,
                myRequest = Participation("req-1", "Hannah", RequestStatus.ACCEPTED),
            ),
        )
        assertEquals("Runde abgesagt", cancelled.title)
        assertEquals(StatusTone.NEGATIVE, cancelled.tone)
        assertFalse(cancelled.canRequest)
        assertFalse(cancelled.canWithdraw)
        assertTrue(cancelled.showTopCancelledBanner)
    }

    @Test
    fun resolvesFullAndPastStates() {
        val full = GuestStatusResolver.resolve(sampleDetail(openSpots = 0))
        assertEquals("Runde voll", full.title)
        assertFalse(full.canRequest)

        val past = GuestStatusResolver.resolve(sampleDetail(startsAt = pastIso))
        assertEquals("Termin vergangen", past.title)
        assertFalse(past.canRequest)
    }

    @Test
    fun formatsCostInGerman() {
        assertEquals("Kostenlos", RoundFormatter.cost(0))
        assertTrue(RoundFormatter.cost(1250).contains("12,50"))
    }

    @Test
    fun resolvesDashboardRequestBadgesFromServerData() {
        fun req(status: RequestStatus, state: RoundState = RoundState.SCHEDULED) = GuestRequestItem(
            id = "req-1",
            roundId = "rnd-1",
            groupTitle = "Tennisrunde",
            sport = "tennis",
            venue = "TC Tiergarten",
            startsAt = futureIso,
            roundState = state,
            status = status,
            name = "Hannah",
        )

        val pending = DashboardBadgeResolver.resolve(req(RequestStatus.PENDING))
        assertEquals("Anfrage offen", pending.label)
        assertEquals(StatusTone.WAITING, pending.tone)

        val accepted = DashboardBadgeResolver.resolve(req(RequestStatus.ACCEPTED))
        assertEquals("Dabei", accepted.label)
        assertEquals(StatusTone.POSITIVE, accepted.tone)

        val cancelled = DashboardBadgeResolver.resolve(req(RequestStatus.ACCEPTED, RoundState.CANCELLED))
        assertEquals("Abgesagt", cancelled.label)
        assertEquals(StatusTone.NEGATIVE, cancelled.tone)
    }

    @Test
    fun resolvesHostSummaryAndDecisionFeedback() {
        val fullHost = sampleDetail(openSpots = 0).copy(
            isHost = true,
            requests = listOf(
                Participation("req-1", "Jonas", RequestStatus.ACCEPTED),
                Participation("req-2", "Mila", RequestStatus.PENDING),
            ),
        )
        val state = HostStatusResolver.resolve(fullHost)
        assertEquals("1 von 2 Plätzen bestätigt", state.title)
        assertEquals("Ausgebucht", state.subtitle)
        assertTrue(state.fullWithPending)
        assertTrue(state.canShareInvite)
        assertTrue(state.canCancel)

        val acceptFb = HostDecisionFeedback("req-2", "Mila", HostDecision.ACCEPT, 1)
        assertEquals("Zusage gespeichert · noch 1 Platz frei", acceptFb.message)

        val declineFb = HostDecisionFeedback("req-2", "Mila", HostDecision.DECLINE, 0)
        assertEquals("Absage gespeichert · Ausgebucht", declineFb.message)

        val cancelledHost = HostStatusResolver.resolve(fullHost.copy(round = fullHost.round.copy(state = RoundState.CANCELLED)))
        assertEquals("Runde abgesagt", cancelledHost.title)
        assertTrue(cancelledHost.cancelled)
        assertFalse(cancelledHost.canShareInvite)
        assertFalse(cancelledHost.canCancel)
    }

    @Test
    fun convertsBerlinDstAndAppliesCreateRoundDefaults() {
        // Summer time (CEST = UTC+2) and Winter time (CET = UTC+1)
        assertEquals(
            "2026-07-15T16:00:00Z",
            CreateRoundPayloadBuilder.berlinToUtcIso(LocalDate.of(2026, 7, 15), LocalTime.of(18, 0)),
        )
        assertEquals(
            "2026-12-15T17:00:00Z",
            CreateRoundPayloadBuilder.berlinToUtcIso(LocalDate.of(2026, 12, 15), LocalTime.of(18, 0)),
        )
        assertEquals(1250, CreateRoundPayloadBuilder.parseCostCents("12,50"))
        assertEquals(0, CreateRoundPayloadBuilder.parseCostCents(""))

        val futureDate = LocalDate.of(2027, 7, 15)
        val built = CreateRoundPayloadBuilder.build(
            CreateRoundInput(
                sport = "bjj",
                date = futureDate,
                time = LocalTime.of(19, 30),
                venue = "Spitfire Gym",
                address = "Potsdamer Str. 98, Berlin",
                hostName = "Willem",
                capacityText = "3",
                title = "",
                level = "",
                durationText = "",
                costEuroText = "7,50",
            ),
            nowMillis = Instant.parse("2026-01-01T00:00:00Z").toEpochMilli(),
        )
        assertTrue(built.isSuccess)
        val json = built.getOrThrow()
        assertEquals("BJJ-Runde", json.getString("title"))
        assertEquals("Niveau nach Absprache", json.getString("level"))
        assertEquals(90, json.getInt("durationMinutes"))
        assertEquals(750, json.getInt("costCents"))
        assertEquals("2027-07-15T17:30:00Z", json.getString("startsAt"))
        assertEquals("bjj", json.getString("sport"))
    }
}
