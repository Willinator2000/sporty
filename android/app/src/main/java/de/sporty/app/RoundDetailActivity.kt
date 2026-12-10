package de.sporty.app

import android.app.Activity
import android.app.AlertDialog
import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.content.pm.ApplicationInfo
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.text.InputType
import android.view.Gravity
import android.view.View
import android.view.WindowInsets
import android.view.WindowInsetsController
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.ProgressBar
import android.widget.ScrollView
import android.widget.TextView
import android.widget.Toast
import java.util.concurrent.Executors

class RoundDetailActivity : Activity() {
    private val executor = Executors.newSingleThreadExecutor()
    private lateinit var apiClient: SportyApiClient
    private lateinit var roundId: String
    private var baseUrl: String = SportyApiClient.PRODUCTION_BASE_URL

    private var currentDetail: RoundDetail? = null
    private var savedDecision: HostDecisionFeedback? = null
    private var busy = false
    private var cancelling = false
    private var hasLoadedOnce = false

    private lateinit var refreshButton: Button
    private lateinit var loadingContainer: LinearLayout
    private lateinit var errorCard: LinearLayout
    private lateinit var errorText: TextView
    private lateinit var retryButton: Button
    private lateinit var contentContainer: LinearLayout

    private lateinit var sportText: TextView
    private lateinit var titleText: TextView
    private lateinit var dateTimeText: TextView
    private lateinit var hostVenueText: TextView

    private lateinit var topCancelledBanner: LinearLayout
    private lateinit var topCancelledSubtitle: TextView

    private lateinit var participationHeading: TextView
    private lateinit var statusBox: LinearLayout
    private lateinit var statusTitle: TextView
    private lateinit var statusSubtitle: TextView

    private lateinit var actionErrorText: TextView
    private lateinit var joinFormContainer: LinearLayout
    private lateinit var guestNameInput: EditText
    private lateinit var requestSpotButton: Button
    private lateinit var withdrawButton: Button
    private lateinit var hostContainer: LinearLayout

    private lateinit var detailWhenValue: TextView
    private lateinit var detailWhereValue: TextView
    private lateinit var detailLevelValue: TextView
    private lateinit var detailCostValue: TextView

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        if (Build.VERSION.SDK_INT >= 30) {
            window.decorView.post {
                window.insetsController?.setSystemBarsAppearance(
                    WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS,
                    WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS,
                )
            }
        }

        val resolvedId = resolveRoundId(intent)
        if (resolvedId == null) {
            Toast.makeText(this, "Ungültiger Sporty-Einladungslink.", Toast.LENGTH_LONG).show()
            finish()
            return
        }
        roundId = resolvedId
        baseUrl = resolveBaseUrl(intent)
        apiClient = SportyApiClient(SharedPreferencesCookieStore(this), baseUrl)
        saveLastRoundId(this, roundId)

        buildUi()
        loadRound(showSpinner = true)
    }

    override fun onResume() {
        super.onResume()
        if (hasLoadedOnce && !busy) {
            loadRound(showSpinner = false)
        }
    }

    override fun onDestroy() {
        super.onDestroy()
        executor.shutdownNow()
    }

    private fun resolveRoundId(intent: Intent): String? {
        intent.getStringExtra(EXTRA_ROUND_ID)?.let { return RoundLinkParser.validRoundId(it.trim()) }
        val data = intent.dataString ?: return null
        return RoundLinkParser.parseRoundId(data)
    }

    private fun resolveBaseUrl(intent: Intent): String {
        val isDebuggable = (applicationInfo.flags and ApplicationInfo.FLAG_DEBUGGABLE) != 0
        if (isDebuggable) {
            debugLoopbackOrigin(intent)?.let { return it }
        }
        return SportyApiClient.PRODUCTION_BASE_URL
    }

    private fun buildUi() {
        val scroll = ScrollView(this).apply {
            setBackgroundColor(COLOR_PAPER)
            isFillViewport = true
        }

        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            val gutter = dp(18)
            setOnApplyWindowInsetsListener { view, insets ->
                if (Build.VERSION.SDK_INT >= 30) {
                    val bars = insets.getInsets(WindowInsets.Type.systemBars())
                    view.setPadding(gutter + bars.left, dp(14) + bars.top, gutter + bars.right, dp(28) + bars.bottom)
                } else {
                    @Suppress("DEPRECATION")
                    view.setPadding(
                        gutter + insets.systemWindowInsetLeft,
                        dp(14) + insets.systemWindowInsetTop,
                        gutter + insets.systemWindowInsetRight,
                        dp(28) + insets.systemWindowInsetBottom,
                    )
                }
                insets
            }
        }

        // Top navigation bar
        val topBar = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
        }
        val backButton = makeSecondaryButton("← Sporty").apply {
            setOnClickListener {
                if (isTaskRoot) {
                    startActivity(Intent(this@RoundDetailActivity, MainActivity::class.java))
                }
                finish()
            }
        }
        refreshButton = makeSecondaryButton("Aktualisieren").apply {
            id = R.id.refresh_round_button
            setOnClickListener { loadRound(showSpinner = currentDetail == null) }
        }
        topBar.addView(backButton)
        topBar.addView(View(this), LinearLayout.LayoutParams(0, 1, 1f))
        topBar.addView(refreshButton)
        root.addView(topBar, marginParams(bottom = 14))

        // Loading view
        loadingContainer = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            background = cardBackground(COLOR_WHITE, COLOR_LINE)
            setPadding(dp(18), dp(18), dp(18), dp(18))
            addView(ProgressBar(this@RoundDetailActivity))
            addView(
                TextView(this@RoundDetailActivity).apply {
                    text = "Runde wird geladen …"
                    textSize = 15f
                    setTextColor(COLOR_MUTED)
                    setPadding(dp(14), 0, 0, 0)
                },
            )
        }
        root.addView(loadingContainer, marginParams(bottom = 14))

        // Load error card
        errorCard = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            visibility = View.GONE
            background = cardBackground(COLOR_ALERT_BG, COLOR_ALERT_BORDER)
            setPadding(dp(16), dp(16), dp(16), dp(16))
        }
        errorText = TextView(this).apply {
            textSize = 15f
            setTextColor(COLOR_ALERT_INK)
            accessibilityLiveRegion = View.ACCESSIBILITY_LIVE_REGION_POLITE
        }
        retryButton = makeSecondaryButton("Erneut versuchen").apply {
            setOnClickListener { loadRound(showSpinner = true) }
        }
        errorCard.addView(errorText)
        errorCard.addView(retryButton, marginParams(top = 12))
        root.addView(errorCard, marginParams(bottom = 14))

        // Main content container (shown once loaded)
        contentContainer = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            visibility = View.GONE
        }

        // Intro header
        sportText = TextView(this).apply {
            textSize = 13.5f
            setTypeface(typeface, Typeface.BOLD)
            setTextColor(COLOR_LOCATION)
        }
        titleText = TextView(this).apply {
            id = R.id.round_title
            textSize = 28f
            setTypeface(typeface, Typeface.BOLD)
            setTextColor(COLOR_INK)
            accessibilityHeadingIfSupported()
        }
        dateTimeText = TextView(this).apply {
            textSize = 15.5f
            setTypeface(typeface, Typeface.BOLD)
            setTextColor(COLOR_DEEP)
        }
        hostVenueText = TextView(this).apply {
            textSize = 14.5f
            setTextColor(COLOR_MUTED)
        }
        contentContainer.addView(sportText)
        contentContainer.addView(titleText, marginParams(top = 4))
        contentContainer.addView(dateTimeText, marginParams(top = 8))
        contentContainer.addView(hostVenueText, marginParams(top = 4, bottom = 14))

        // Prominent upper cancelled banner
        topCancelledBanner = LinearLayout(this).apply {
            id = R.id.round_cancelled_banner
            orientation = LinearLayout.VERTICAL
            visibility = View.GONE
            background = cardBackground(COLOR_NEG_BG, COLOR_NEG_BORDER)
            setPadding(dp(16), dp(14), dp(16), dp(14))
            accessibilityLiveRegion = View.ACCESSIBILITY_LIVE_REGION_POLITE
        }
        val cancelledHeading = TextView(this).apply {
            text = "Runde abgesagt"
            textSize = 17f
            setTypeface(typeface, Typeface.BOLD)
            setTextColor(COLOR_NEG_INK)
        }
        topCancelledSubtitle = TextView(this).apply {
            textSize = 14.5f
            setTextColor(COLOR_NEG_INK)
        }
        topCancelledBanner.addView(cancelledHeading)
        topCancelledBanner.addView(topCancelledSubtitle, marginParams(top = 4))
        contentContainer.addView(topCancelledBanner, marginParams(bottom = 14))

        // Participation card
        val participationCard = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            background = cardBackground(COLOR_WHITE, COLOR_LINE)
            setPadding(dp(18), dp(18), dp(18), dp(18))
        }
        participationHeading = TextView(this).apply {
            text = "Deine Teilnahme"
            textSize = 20f
            setTypeface(typeface, Typeface.BOLD)
            setTextColor(COLOR_INK)
            accessibilityHeadingIfSupported()
        }
        participationCard.addView(participationHeading)

        statusBox = LinearLayout(this).apply {
            id = R.id.round_status_box
            orientation = LinearLayout.VERTICAL
            setPadding(dp(14), dp(12), dp(14), dp(12))
            accessibilityLiveRegion = View.ACCESSIBILITY_LIVE_REGION_POLITE
        }
        statusTitle = TextView(this).apply {
            id = R.id.round_status_title
            textSize = 16.5f
            setTypeface(typeface, Typeface.BOLD)
        }
        statusSubtitle = TextView(this).apply {
            textSize = 14f
        }
        statusBox.addView(statusTitle)
        statusBox.addView(statusSubtitle, marginParams(top = 3))
        participationCard.addView(statusBox, marginParams(top = 12))

        actionErrorText = TextView(this).apply {
            visibility = View.GONE
            textSize = 14f
            setTextColor(COLOR_ALERT_INK)
            background = cardBackground(COLOR_ALERT_BG, COLOR_ALERT_BORDER, radiusDp = 12)
            setPadding(dp(12), dp(10), dp(12), dp(10))
            accessibilityLiveRegion = View.ACCESSIBILITY_LIVE_REGION_POLITE
        }
        participationCard.addView(actionErrorText, marginParams(top = 10))

        // Guest join form
        joinFormContainer = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            visibility = View.GONE
        }
        val nameLabel = TextView(this).apply {
            text = "Dein Anzeigename"
            textSize = 14.5f
            setTypeface(typeface, Typeface.BOLD)
            setTextColor(COLOR_INK)
        }
        guestNameInput = EditText(this).apply {
            id = R.id.guest_name_input
            hint = "z. B. Alex"
            isSingleLine = true
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_CAP_WORDS
            textSize = 16f
            setTextColor(COLOR_INK)
            setHintTextColor(COLOR_MUTED)
            background = cardBackground(COLOR_INPUT_BG, COLOR_INPUT_BORDER, radiusDp = 10)
            setPadding(dp(12), dp(12), dp(12), dp(12))
            minHeight = dp(48)
            setText(getSavedGuestName(this@RoundDetailActivity))
        }
        requestSpotButton = makePrimaryButton("Platz anfragen").apply {
            id = R.id.request_spot_button
            setOnClickListener { submitJoinRequest() }
        }
        val joinHint = TextView(this).apply {
            text = "Der Gastgeber sieht deinen Namen. Deine Gastsitzung bleibt in der Sporty-App gespeichert."
            textSize = 13f
            setTextColor(COLOR_MUTED)
        }
        joinFormContainer.addView(nameLabel, marginParams(top = 14))
        joinFormContainer.addView(guestNameInput, marginParams(top = 6))
        joinFormContainer.addView(requestSpotButton, marginParams(top = 12))
        joinFormContainer.addView(joinHint, marginParams(top = 8))
        participationCard.addView(joinFormContainer)

        withdrawButton = makeSecondaryButton("Teilnahme zurückziehen").apply {
            id = R.id.withdraw_button
            visibility = View.GONE
            setTextColor(COLOR_NEG_INK)
            setOnClickListener { withdrawSpot() }
        }
        participationCard.addView(withdrawButton, marginParams(top = 12))

        hostContainer = LinearLayout(this).apply {
            id = R.id.host_section_container
            orientation = LinearLayout.VERTICAL
            visibility = View.GONE
        }
        participationCard.addView(hostContainer, marginParams(top = 12))
        contentContainer.addView(participationCard, marginParams(bottom = 14))

        // Round details card
        val detailsCard = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            background = cardBackground(COLOR_WHITE, COLOR_LINE)
            setPadding(dp(18), dp(18), dp(18), dp(18))
        }
        val detailsHeading = TextView(this).apply {
            text = "Zur Runde"
            textSize = 20f
            setTypeface(typeface, Typeface.BOLD)
            setTextColor(COLOR_INK)
            accessibilityHeadingIfSupported()
        }
        detailsCard.addView(detailsHeading)

        detailWhenValue = addDetailRow(detailsCard, "Termin")
        detailWhereValue = addDetailRow(detailsCard, "Treffpunkt")
        detailLevelValue = addDetailRow(detailsCard, "Niveau & Plätze")
        detailCostValue = addDetailRow(detailsCard, "Pro Person")

        val openInBrowser = makeSecondaryButton("Im Browser öffnen").apply {
            setOnClickListener {
                try {
                    startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(RoundLinkParser.invitationUrl(roundId, baseUrl))))
                } catch (_: ActivityNotFoundException) {
                    Toast.makeText(this@RoundDetailActivity, "Kein Browser verfügbar.", Toast.LENGTH_SHORT).show()
                }
            }
        }
        detailsCard.addView(openInBrowser, marginParams(top = 14))
        contentContainer.addView(detailsCard)

        root.addView(contentContainer)
        scroll.addView(root)
        setContentView(scroll)
        root.requestApplyInsets()
    }

    private fun loadRound(showSpinner: Boolean) {
        if (showSpinner) {
            loadingContainer.visibility = View.VISIBLE
            errorCard.visibility = View.GONE
        }
        refreshButton.isEnabled = false
        val targetId = roundId

        executor.execute {
            try {
                val detail = apiClient.fetchRound(targetId)
                runOnUiThread {
                    if (isFinishing || isDestroyed) return@runOnUiThread
                    hasLoadedOnce = true
                    currentDetail = detail
                    loadingContainer.visibility = View.GONE
                    errorCard.visibility = View.GONE
                    contentContainer.visibility = View.VISIBLE
                    refreshButton.isEnabled = !busy
                    renderDetail(detail)
                }
            } catch (error: SportyApiException) {
                runOnUiThread {
                    if (isFinishing || isDestroyed) return@runOnUiThread
                    loadingContainer.visibility = View.GONE
                    refreshButton.isEnabled = !busy
                    if (currentDetail == null) {
                        contentContainer.visibility = View.GONE
                        errorText.text = error.message
                        errorCard.visibility = View.VISIBLE
                    } else {
                        showActionError(error.message)
                    }
                }
            }
        }
    }

    private fun submitJoinRequest() {
        if (busy) return
        val name = guestNameInput.text.toString().trim()
        if (name.length < 2) {
            showActionError("Bitte gib deinen Anzeigenamen ein (mindestens 2 Zeichen).")
            guestNameInput.requestFocus()
            return
        }
        saveGuestName(this, name)
        setBusy(true, "Wird angefragt …")
        clearActionError()
        val targetId = roundId

        executor.execute {
            try {
                apiClient.requestSpot(targetId, name)
                val updated = apiClient.fetchRound(targetId)
                runOnUiThread {
                    if (isFinishing || isDestroyed) return@runOnUiThread
                    currentDetail = updated
                    setBusy(false, "Platz anfragen")
                    renderDetail(updated)
                }
            } catch (error: SportyApiException) {
                runOnUiThread {
                    if (isFinishing || isDestroyed) return@runOnUiThread
                    setBusy(false, "Platz anfragen")
                    showActionError(error.message)
                }
            }
        }
    }

    private fun withdrawSpot() {
        val request = currentDetail?.myRequest ?: return
        if (busy) return
        setBusy(true, "Wird aktualisiert …")
        clearActionError()
        val targetId = roundId

        executor.execute {
            try {
                apiClient.withdrawRequest(targetId, request.id)
                val updated = apiClient.fetchRound(targetId)
                runOnUiThread {
                    if (isFinishing || isDestroyed) return@runOnUiThread
                    currentDetail = updated
                    setBusy(false, "Platz anfragen")
                    renderDetail(updated)
                }
            } catch (error: SportyApiException) {
                runOnUiThread {
                    if (isFinishing || isDestroyed) return@runOnUiThread
                    setBusy(false, "Platz anfragen")
                    showActionError(error.message)
                }
            }
        }
    }

    private fun decideHostRequest(request: Participation, decision: HostDecision) {
        if (busy) return
        setBusy(true, "Wird aktualisiert …")
        clearActionError()
        val targetId = roundId

        executor.execute {
            try {
                when (decision) {
                    HostDecision.ACCEPT -> apiClient.acceptRequest(targetId, request.id)
                    HostDecision.DECLINE -> apiClient.declineRequest(targetId, request.id)
                }
                val updated = apiClient.fetchRound(targetId)
                runOnUiThread {
                    if (isFinishing || isDestroyed) return@runOnUiThread
                    currentDetail = updated
                    savedDecision = HostDecisionFeedback(
                        requestId = request.id,
                        name = request.name,
                        decision = decision,
                        openSpots = updated.round.openSpots,
                    )
                    setBusy(false, "Platz anfragen")
                    renderDetail(updated)
                }
            } catch (error: SportyApiException) {
                runOnUiThread {
                    if (isFinishing || isDestroyed) return@runOnUiThread
                    setBusy(false, "Platz anfragen")
                    showActionError(error.message)
                    currentDetail?.let { renderDetail(it) }
                }
            }
        }
    }

    private fun shareInvitation(detail: RoundDetail) {
        val url = RoundLinkParser.invitationUrl(detail.round.id, baseUrl)
        val text = "${detail.group.title} · ${RoundFormatter.dateAndTime(detail.round.startsAt)}\n$url"
        val shareIntent = Intent(Intent.ACTION_SEND).apply {
            type = "text/plain"
            putExtra(Intent.EXTRA_SUBJECT, "${detail.group.title} · Sporty")
            putExtra(Intent.EXTRA_TEXT, text)
        }
        try {
            startActivity(Intent.createChooser(shareIntent, "Einladung teilen"))
        } catch (_: ActivityNotFoundException) {
            Toast.makeText(this, "Teilen ist auf diesem Gerät nicht verfügbar.", Toast.LENGTH_SHORT).show()
        }
    }

    private fun confirmCancelRound(detail: RoundDetail) {
        if (busy) return
        val message = buildString {
            append(detail.group.title).append("\n")
            append(RoundFormatter.dateAndTime(detail.round.startsAt)).append("\n")
            append(detail.round.venue).append("\n\n")
            append("Alle Teilnehmenden sehen danach den Status „Runde abgesagt“. Anfragen und Zusagen sind dann nicht mehr möglich.")
        }
        AlertDialog.Builder(this)
            .setTitle("Runde wirklich absagen?")
            .setMessage(message)
            .setNegativeButton("Zurück", null)
            .setPositiveButton("Runde endgültig absagen") { _, _ -> cancelCurrentRound() }
            .show()
    }

    private fun cancelCurrentRound() {
        if (busy) return
        cancelling = true
        setBusy(true, "Wird abgesagt …")
        clearActionError()
        currentDetail?.let { renderDetail(it) }
        val targetId = roundId

        executor.execute {
            try {
                apiClient.cancelRound(targetId)
                val updated = apiClient.fetchRound(targetId)
                runOnUiThread {
                    if (isFinishing || isDestroyed) return@runOnUiThread
                    cancelling = false
                    savedDecision = null
                    currentDetail = updated
                    setBusy(false, "Platz anfragen")
                    renderDetail(updated)
                }
            } catch (error: SportyApiException) {
                runOnUiThread {
                    if (isFinishing || isDestroyed) return@runOnUiThread
                    cancelling = false
                    setBusy(false, "Platz anfragen")
                    showActionError(error.message)
                    currentDetail?.let { renderDetail(it) }
                }
            }
        }
    }

    private fun renderDetail(detail: RoundDetail) {
        val group = detail.group
        val round = detail.round

        sportText.text = "${group.sportLabel} · Berlin"
        sportText.setTextColor(
            when (group.sport.lowercase()) {
                "tennis" -> COLOR_TENNIS
                "bjj" -> COLOR_BJJ
                else -> COLOR_LOCATION
            },
        )
        titleText.text = group.title
        dateTimeText.text = RoundFormatter.dateAndTime(round.startsAt)
        hostVenueText.text = "${round.venue} · organisiert von ${group.hostName}"

        if (detail.isHost) {
            val host = HostStatusResolver.resolve(detail)
            participationHeading.text = "Teilnehmende"
            topCancelledBanner.visibility = if (host.cancelled) View.VISIBLE else View.GONE
            topCancelledSubtitle.text = "Dieser Termin wurde abgesagt. Gäste können keinen Platz mehr anfragen."

            applyStatusTone(host.tone)
            statusTitle.text = host.title
            statusSubtitle.text = host.subtitle

            joinFormContainer.visibility = View.GONE
            withdrawButton.visibility = View.GONE
            hostContainer.visibility = View.VISIBLE
            renderHostControls(detail, host)
        } else {
            val banner = GuestStatusResolver.resolve(detail)
            participationHeading.text = "Deine Teilnahme"
            topCancelledBanner.visibility = if (banner.showTopCancelledBanner) View.VISIBLE else View.GONE
            topCancelledSubtitle.text = banner.subtitle

            applyStatusTone(banner.tone)
            statusTitle.text = banner.title
            statusSubtitle.text = banner.subtitle

            hostContainer.visibility = View.GONE
            joinFormContainer.visibility = if (banner.canRequest) View.VISIBLE else View.GONE
            withdrawButton.visibility = if (banner.canWithdraw) View.VISIBLE else View.GONE

            if (detail.myRequest != null && guestNameInput.text.isNullOrBlank()) {
                guestNameInput.setText(detail.myRequest.name)
            }
        }

        detailWhenValue.text = "${RoundFormatter.dateAndTime(round.startsAt)} · ${round.durationMinutes} Minuten"
        detailWhereValue.text = if (round.address.isNotBlank()) "${round.venue}\n${round.address}" else round.venue
        val spotsSummary = when {
            round.state == RoundState.CANCELLED -> "Abgesagt"
            round.capacity > 0 -> "${round.openSpots} von ${round.capacity} ${if (round.capacity == 1) "Platz" else "Plätzen"} frei"
            round.openSpots == 1 -> "1 Platz frei"
            else -> "${round.openSpots} Plätze frei"
        }
        detailLevelValue.text = "${round.level}\n$spotsSummary"
        detailCostValue.text = RoundFormatter.cost(round.costCents)
    }

    private fun renderHostControls(detail: RoundDetail, host: HostSummaryState) {
        hostContainer.removeAllViews()

        val declinedInline = savedDecision?.takeIf { fb ->
            fb.decision == HostDecision.DECLINE && host.closed.any { it.id == fb.requestId && it.status == RequestStatus.DECLINED }
        }
        val prioritizePending = host.upcoming && (host.pending.isNotEmpty() || declinedInline != null)

        fun addShareButton() {
            if (!host.canShareInvite) return
            val shareButton = if (prioritizePending) {
                makeSecondaryButton("Einladung teilen")
            } else {
                makePrimaryButton("Einladung teilen")
            }
            shareButton.apply {
                id = R.id.share_invite_button
                isEnabled = !busy
                setOnClickListener { shareInvitation(detail) }
            }
            hostContainer.addView(shareButton, marginParams(top = 12))
        }

        if (!prioritizePending) addShareButton()

        // Pending requests section
        val pendingHeading = TextView(this).apply {
            text = if (host.upcoming) {
                if (host.pending.isNotEmpty()) "Offene Anfragen (${host.pending.size})" else "Offene Anfragen"
            } else {
                "Unbeantwortete Anfragen"
            }
            textSize = 16.5f
            setTypeface(typeface, Typeface.BOLD)
            setTextColor(COLOR_DEEP)
            accessibilityHeadingIfSupported()
        }
        hostContainer.addView(pendingHeading, marginParams(top = 12))

        if (host.fullWithPending) {
            val fullNote = TextView(this).apply {
                text = "Alle Plätze sind vergeben. Zusagen ist erst wieder möglich, wenn ein Platz frei wird."
                textSize = 13.5f
                setTextColor(COLOR_MUTED)
                background = cardBackground(COLOR_SOFT, COLOR_LINE, radiusDp = 12)
                setPadding(dp(12), dp(9), dp(12), dp(9))
            }
            hostContainer.addView(fullNote, marginParams(top = 8))
        }

        if (host.pending.isEmpty() && declinedInline == null) {
            hostContainer.addView(
                TextView(this).apply {
                    text = "Keine offenen Anfragen."
                    textSize = 14f
                    setTextColor(COLOR_MUTED)
                },
                marginParams(top = 6),
            )
        } else {
            for (req in host.pending) {
                val card = LinearLayout(this).apply {
                    orientation = LinearLayout.VERTICAL
                    background = cardBackground(COLOR_INPUT_BG, COLOR_LINE, radiusDp = 12)
                    setPadding(dp(12), dp(10), dp(12), dp(10))
                }
                val nameView = TextView(this).apply {
                    text = req.name
                    textSize = 15.5f
                    setTypeface(typeface, Typeface.BOLD)
                    setTextColor(COLOR_INK)
                }
                card.addView(nameView)

                if (host.upcoming) {
                    val actions = LinearLayout(this).apply {
                        orientation = LinearLayout.HORIZONTAL
                    }
                    val acceptBtn = makePrimaryButton("Zusagen").apply {
                        textSize = 14f
                        minHeight = dp(44)
                        isEnabled = !busy && detail.round.openSpots > 0
                        alpha = if (isEnabled) 1f else 0.5f
                        setOnClickListener { decideHostRequest(req, HostDecision.ACCEPT) }
                    }
                    val declineBtn = makeSecondaryButton("Ablehnen").apply {
                        textSize = 14f
                        minHeight = dp(44)
                        isEnabled = !busy
                        setOnClickListener { decideHostRequest(req, HostDecision.DECLINE) }
                    }
                    actions.addView(
                        acceptBtn,
                        LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f).apply {
                            marginEnd = dp(8)
                        },
                    )
                    actions.addView(
                        declineBtn,
                        LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f),
                    )
                    card.addView(actions, marginParams(top = 8))
                }
                hostContainer.addView(card, marginParams(top = 8))
            }

            if (declinedInline != null) {
                val feedbackCard = LinearLayout(this).apply {
                    orientation = LinearLayout.VERTICAL
                    background = cardBackground(COLOR_NEG_BG, COLOR_NEG_BORDER, radiusDp = 12)
                    setPadding(dp(12), dp(10), dp(12), dp(10))
                    accessibilityLiveRegion = View.ACCESSIBILITY_LIVE_REGION_POLITE
                }
                feedbackCard.addView(
                    TextView(this).apply {
                        text = declinedInline.name
                        textSize = 15.5f
                        setTypeface(typeface, Typeface.BOLD)
                        setTextColor(COLOR_INK)
                    },
                )
                feedbackCard.addView(
                    TextView(this).apply {
                        text = declinedInline.message
                        textSize = 13.5f
                        setTypeface(typeface, Typeface.BOLD)
                        setTextColor(COLOR_NEG_INK)
                    },
                    marginParams(top = 2),
                )
                hostContainer.addView(feedbackCard, marginParams(top = 8))
            }
        }

        // Confirmed / Dabei section
        val acceptedHeading = TextView(this).apply {
            text = if (host.upcoming) "Dabei" else "Hatten zugesagt"
            textSize = 16.5f
            setTypeface(typeface, Typeface.BOLD)
            setTextColor(COLOR_DEEP)
            accessibilityHeadingIfSupported()
        }
        hostContainer.addView(acceptedHeading, marginParams(top = 16))

        if (host.accepted.isEmpty()) {
            hostContainer.addView(
                TextView(this).apply {
                    text = if (host.upcoming) "Noch keine Zusagen." else "Keine Zusagen."
                    textSize = 14f
                    setTextColor(COLOR_MUTED)
                },
                marginParams(top = 6),
            )
        } else {
            for (req in host.accepted) {
                val justAccepted = savedDecision?.takeIf {
                    it.decision == HostDecision.ACCEPT && it.requestId == req.id
                }
                val card = LinearLayout(this).apply {
                    orientation = LinearLayout.VERTICAL
                    background = if (justAccepted != null) {
                        cardBackground(COLOR_POS_BG, COLOR_POS_BORDER, radiusDp = 12)
                    } else {
                        cardBackground(COLOR_SOFT, COLOR_LINE, radiusDp = 12)
                    }
                    setPadding(dp(12), dp(10), dp(12), dp(10))
                }
                card.addView(
                    TextView(this).apply {
                        text = req.name
                        textSize = 15.5f
                        setTypeface(typeface, Typeface.BOLD)
                        setTextColor(COLOR_INK)
                    },
                )
                if (justAccepted != null) {
                    card.addView(
                        TextView(this).apply {
                            text = justAccepted.message
                            textSize = 13.5f
                            setTypeface(typeface, Typeface.BOLD)
                            setTextColor(COLOR_POS_INK)
                            accessibilityLiveRegion = View.ACCESSIBILITY_LIVE_REGION_POLITE
                        },
                        marginParams(top = 2),
                    )
                }
                hostContainer.addView(card, marginParams(top = 8))
            }
        }

        if (prioritizePending) addShareButton()

        // Management / Cancel section
        if (host.canCancel) {
            val divider = View(this).apply { setBackgroundColor(COLOR_LINE) }
            hostContainer.addView(
                divider,
                LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, dp(1)).apply {
                    topMargin = dp(18)
                    bottomMargin = dp(14)
                },
            )
            hostContainer.addView(
                TextView(this).apply {
                    text = "Verwaltung"
                    textSize = 16.5f
                    setTypeface(typeface, Typeface.BOLD)
                    setTextColor(COLOR_DEEP)
                    accessibilityHeadingIfSupported()
                },
            )
            val cancelButton = makeSecondaryButton(if (cancelling) "Wird abgesagt …" else "Runde absagen").apply {
                id = R.id.cancel_round_button
                isEnabled = !busy
                setTextColor(COLOR_NEG_INK)
                background = cardBackground(COLOR_NEG_BG, COLOR_NEG_BORDER, radiusDp = 12)
                setOnClickListener { confirmCancelRound(detail) }
            }
            hostContainer.addView(cancelButton, marginParams(top = 10))
        }
    }

    private fun applyStatusTone(tone: StatusTone) {
        val (bg, border, ink) = when (tone) {
            StatusTone.POSITIVE -> Triple(COLOR_POS_BG, COLOR_POS_BORDER, COLOR_POS_INK)
            StatusTone.WAITING -> Triple(COLOR_WAIT_BG, COLOR_WAIT_BORDER, COLOR_WAIT_INK)
            StatusTone.NEGATIVE -> Triple(COLOR_NEG_BG, COLOR_NEG_BORDER, COLOR_NEG_INK)
            StatusTone.NEUTRAL -> Triple(COLOR_SOFT, COLOR_LINE, COLOR_INK)
        }
        statusBox.background = cardBackground(bg, border, radiusDp = 14)
        statusTitle.setTextColor(ink)
        statusSubtitle.setTextColor(ink)
    }

    private fun setBusy(isBusy: Boolean, requestLabel: String) {
        busy = isBusy
        refreshButton.isEnabled = !isBusy
        guestNameInput.isEnabled = !isBusy
        requestSpotButton.isEnabled = !isBusy
        requestSpotButton.text = requestLabel
        withdrawButton.isEnabled = !isBusy
    }

    private fun showActionError(message: String) {
        actionErrorText.text = message
        actionErrorText.visibility = View.VISIBLE
    }

    private fun clearActionError() {
        actionErrorText.text = ""
        actionErrorText.visibility = View.GONE
    }

    private fun addDetailRow(parent: LinearLayout, label: String): TextView {
        val labelView = TextView(this).apply {
            text = label
            textSize = 13f
            setTextColor(COLOR_MUTED)
        }
        val valueView = TextView(this).apply {
            textSize = 15.5f
            setTypeface(typeface, Typeface.BOLD)
            setTextColor(COLOR_INK)
        }
        parent.addView(labelView, marginParams(top = 12))
        parent.addView(valueView, marginParams(top = 2))
        return valueView
    }

    private fun makePrimaryButton(label: String): Button = Button(this).apply {
        text = label
        isAllCaps = false
        textSize = 16f
        setTypeface(typeface, Typeface.BOLD)
        setTextColor(Color.WHITE)
        background = cardBackground(COLOR_DEEP, COLOR_DEEP, radiusDp = 13)
        minHeight = dp(48)
        setPadding(dp(16), dp(10), dp(16), dp(10))
    }

    private fun makeSecondaryButton(label: String): Button = Button(this).apply {
        text = label
        isAllCaps = false
        textSize = 14.5f
        setTypeface(typeface, Typeface.BOLD)
        setTextColor(COLOR_DEEP)
        background = cardBackground(COLOR_SOFT, COLOR_LINE, radiusDp = 12)
        minHeight = dp(44)
        setPadding(dp(14), dp(8), dp(14), dp(8))
    }

    private fun cardBackground(fillColor: Int, strokeColor: Int, radiusDp: Int = 18): GradientDrawable =
        GradientDrawable().apply {
            setColor(fillColor)
            setStroke(dp(1), strokeColor)
            cornerRadius = dp(radiusDp).toFloat()
        }

    private fun marginParams(top: Int = 0, bottom: Int = 0): LinearLayout.LayoutParams =
        LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT,
            LinearLayout.LayoutParams.WRAP_CONTENT,
        ).apply {
            topMargin = dp(top)
            bottomMargin = dp(bottom)
        }

    private fun dp(value: Int): Int = (value * resources.displayMetrics.density).toInt()

    private fun TextView.accessibilityHeadingIfSupported() {
        if (Build.VERSION.SDK_INT >= 28) isAccessibilityHeading = true
    }

    companion object {
        const val EXTRA_ROUND_ID = "de.sporty.app.EXTRA_ROUND_ID"
        const val EXTRA_BASE_URL = "de.sporty.app.EXTRA_BASE_URL"

        private val LOOPBACK_ORIGIN = Regex("http://127[.]0[.]0[.]1:[0-9]{1,5}")

        internal fun debugLoopbackOrigin(intent: Intent): String? =
            intent.getStringExtra(EXTRA_BASE_URL)?.trim()?.takeIf(LOOPBACK_ORIGIN::matches)

        private const val PREFS_UI = "sporty_round_ui"
        private const val KEY_LAST_ROUND_ID = "last_round_id"
        private const val KEY_GUEST_NAME = "guest_name"

        private val COLOR_PAPER = Color.parseColor("#F4F6F1")
        private val COLOR_WHITE = Color.parseColor("#FFFFFF")
        private val COLOR_INK = Color.parseColor("#172620")
        private val COLOR_MUTED = Color.parseColor("#52635A")
        private val COLOR_DEEP = Color.parseColor("#122B24")
        private val COLOR_SOFT = Color.parseColor("#EEF3EB")
        private val COLOR_LINE = Color.parseColor("#D7E1D7")
        private val COLOR_LOCATION = Color.parseColor("#476D57")
        private val COLOR_TENNIS = Color.parseColor("#9A451E")
        private val COLOR_BJJ = Color.parseColor("#2D4775")
        private val COLOR_INPUT_BG = Color.parseColor("#FBFCFA")
        private val COLOR_INPUT_BORDER = Color.parseColor("#B9C9BD")
        private val COLOR_POS_BG = Color.parseColor("#E8F4E3")
        private val COLOR_POS_BORDER = Color.parseColor("#B4DCAB")
        private val COLOR_POS_INK = Color.parseColor("#175035")
        private val COLOR_WAIT_BG = Color.parseColor("#F7F0DB")
        private val COLOR_WAIT_BORDER = Color.parseColor("#DEC896")
        private val COLOR_WAIT_INK = Color.parseColor("#5A410F")
        private val COLOR_NEG_BG = Color.parseColor("#FAE4E0")
        private val COLOR_NEG_BORDER = Color.parseColor("#E5B7B0")
        private val COLOR_NEG_INK = Color.parseColor("#782421")
        private val COLOR_ALERT_BG = Color.parseColor("#FFF0EF")
        private val COLOR_ALERT_BORDER = Color.parseColor("#FFD1CF")
        private val COLOR_ALERT_INK = Color.parseColor("#7E2928")

        fun createIntent(context: Context, roundId: String, baseUrlOverride: String? = null): Intent =
            Intent(context, RoundDetailActivity::class.java).apply {
                putExtra(EXTRA_ROUND_ID, roundId)
                if (!baseUrlOverride.isNullOrBlank()) {
                    putExtra(EXTRA_BASE_URL, baseUrlOverride)
                }
            }

        fun getLastRoundId(context: Context): String? =
            context.applicationContext.getSharedPreferences(PREFS_UI, Context.MODE_PRIVATE)
                .getString(KEY_LAST_ROUND_ID, null)
                ?.takeIf { it.isNotBlank() }

        private fun saveLastRoundId(context: Context, id: String) {
            context.applicationContext.getSharedPreferences(PREFS_UI, Context.MODE_PRIVATE)
                .edit()
                .putString(KEY_LAST_ROUND_ID, id)
                .apply()
        }

        private fun getSavedGuestName(context: Context): String =
            context.applicationContext.getSharedPreferences(PREFS_UI, Context.MODE_PRIVATE)
                .getString(KEY_GUEST_NAME, "")
                .orEmpty()

        private fun saveGuestName(context: Context, name: String) {
            context.applicationContext.getSharedPreferences(PREFS_UI, Context.MODE_PRIVATE)
                .edit()
                .putString(KEY_GUEST_NAME, name)
                .apply()
        }
    }
}
