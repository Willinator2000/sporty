package de.sporty.app

import android.app.Activity
import android.app.AlertDialog
import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.content.pm.ApplicationInfo
import android.graphics.Typeface
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.CalendarContract
import android.text.InputType
import android.view.Gravity
import android.view.View
import android.view.WindowInsets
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
    private lateinit var colors: SportyColors
    private lateinit var apiClient: SportyApiClient
    private lateinit var roundId: String
    private var baseUrl: String = SportyApiClient.PRODUCTION_BASE_URL
    private var justCreated = false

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

    private lateinit var createdBanner: LinearLayout
    private lateinit var createdBannerSummary: TextView
    private lateinit var createdBannerShareButton: Button

    private lateinit var topCancelledBanner: LinearLayout
    private lateinit var topCancelledHeading: TextView
    private lateinit var topCancelledSubtitle: TextView
    private lateinit var topPlanNextButton: Button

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
    private lateinit var openMapsButton: Button
    private lateinit var detailLevelValue: TextView
    private lateinit var detailCostValue: TextView
    private lateinit var calendarButton: Button

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        colors = SportyTheme.colors(this)
        SportyTheme.configureSystemBars(this, colors)

        val resolvedId = resolveRoundId(intent)
        if (resolvedId == null) {
            Toast.makeText(this, "Ungültiger Sporty-Einladungslink.", Toast.LENGTH_LONG).show()
            finish()
            return
        }
        roundId = resolvedId
        justCreated = intent.getBooleanExtra(EXTRA_JUST_CREATED, false)
        baseUrl = resolveBaseUrl(intent)
        apiClient = SportyApiClient(SharedPreferencesCookieStore(this), baseUrl)
        saveLastRoundId(this, roundId)

        buildUi()
        loadRound(showSpinner = true)
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        val newId = resolveRoundId(intent) ?: return
        roundId = newId
        justCreated = intent.getBooleanExtra(EXTRA_JUST_CREATED, false)
        baseUrl = resolveBaseUrl(intent)
        apiClient = SportyApiClient(SharedPreferencesCookieStore(this), baseUrl)
        saveLastRoundId(this, roundId)
        currentDetail = null
        savedDecision = null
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
            setBackgroundColor(colors.paper)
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

        // Top bar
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
            background = cardBackground(colors.white, colors.line)
            setPadding(dp(18), dp(18), dp(18), dp(18))
            addView(ProgressBar(this@RoundDetailActivity))
            addView(
                TextView(this@RoundDetailActivity).apply {
                    text = "Runde wird geladen …"
                    textSize = 15f
                    setTextColor(colors.muted)
                    setPadding(dp(14), 0, 0, 0)
                },
            )
        }
        root.addView(loadingContainer, marginParams(bottom = 14))

        // Load error card
        errorCard = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            visibility = View.GONE
            background = cardBackground(colors.alertBg, colors.alertBorder)
            setPadding(dp(16), dp(16), dp(16), dp(16))
        }
        errorText = TextView(this).apply {
            textSize = 15f
            setTextColor(colors.alertInk)
            accessibilityLiveRegion = View.ACCESSIBILITY_LIVE_REGION_POLITE
        }
        retryButton = makeSecondaryButton("Erneut versuchen").apply {
            setOnClickListener { loadRound(showSpinner = true) }
        }
        errorCard.addView(errorText)
        errorCard.addView(retryButton, marginParams(top = 12))
        root.addView(errorCard, marginParams(bottom = 14))

        // Main content container
        contentContainer = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            visibility = View.GONE
        }

        // Intro header
        sportText = TextView(this).apply {
            textSize = 13.5f
            setTypeface(typeface, Typeface.BOLD)
            setTextColor(colors.location)
        }
        titleText = TextView(this).apply {
            id = R.id.round_title
            textSize = 28f
            setTypeface(typeface, Typeface.BOLD)
            setTextColor(colors.ink)
            accessibilityHeadingIfSupported()
        }
        dateTimeText = TextView(this).apply {
            textSize = 15.5f
            setTypeface(typeface, Typeface.BOLD)
            setTextColor(colors.deep)
        }
        hostVenueText = TextView(this).apply {
            textSize = 14.5f
            setTextColor(colors.muted)
        }
        contentContainer.addView(sportText)
        contentContainer.addView(titleText, marginParams(top = 4))
        contentContainer.addView(dateTimeText, marginParams(top = 8))
        contentContainer.addView(hostVenueText, marginParams(top = 4, bottom = 14))

        // Just-created banner
        createdBanner = LinearLayout(this).apply {
            id = R.id.round_created_banner
            orientation = LinearLayout.VERTICAL
            visibility = View.GONE
            background = cardBackground(colors.posBg, colors.posBorder)
            setPadding(dp(16), dp(14), dp(16), dp(14))
            accessibilityLiveRegion = View.ACCESSIBILITY_LIVE_REGION_POLITE
        }
        createdBanner.addView(
            TextView(this).apply {
                text = "Runde gespeichert"
                textSize = 17f
                setTypeface(typeface, Typeface.BOLD)
                setTextColor(colors.posInk)
            },
        )
        createdBannerSummary = TextView(this).apply {
            textSize = 14f
            setTextColor(colors.posInk)
        }
        createdBannerShareButton = makePrimaryButton("Einladung teilen").apply {
            setOnClickListener { currentDetail?.let { shareInvitation(it) } }
        }
        createdBanner.addView(createdBannerSummary, marginParams(top = 4))
        createdBanner.addView(createdBannerShareButton, marginParams(top = 12))
        contentContainer.addView(createdBanner, marginParams(bottom = 14))

        // Prominent upper status banner (cancelled or past host)
        topCancelledBanner = LinearLayout(this).apply {
            id = R.id.round_cancelled_banner
            orientation = LinearLayout.VERTICAL
            visibility = View.GONE
            background = cardBackground(colors.negBg, colors.negBorder)
            setPadding(dp(16), dp(14), dp(16), dp(14))
            accessibilityLiveRegion = View.ACCESSIBILITY_LIVE_REGION_POLITE
        }
        topCancelledHeading = TextView(this).apply {
            text = "Runde abgesagt"
            textSize = 17f
            setTypeface(typeface, Typeface.BOLD)
            setTextColor(colors.negInk)
        }
        topCancelledSubtitle = TextView(this).apply {
            textSize = 14.5f
            setTextColor(colors.negInk)
        }
        topPlanNextButton = makePrimaryButton("Nächsten Termin planen").apply {
            id = R.id.plan_next_round_button
            visibility = View.GONE
            setOnClickListener { currentDetail?.let { openFollowUpCreator(it) } }
        }
        topCancelledBanner.addView(topCancelledHeading)
        topCancelledBanner.addView(topCancelledSubtitle, marginParams(top = 4))
        topCancelledBanner.addView(topPlanNextButton, marginParams(top = 12))
        contentContainer.addView(topCancelledBanner, marginParams(bottom = 14))

        // Participation card
        val participationCard = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            background = cardBackground(colors.white, colors.line)
            setPadding(dp(18), dp(18), dp(18), dp(18))
        }
        participationHeading = TextView(this).apply {
            text = "Deine Teilnahme"
            textSize = 20f
            setTypeface(typeface, Typeface.BOLD)
            setTextColor(colors.ink)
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
            setTextColor(colors.alertInk)
            background = cardBackground(colors.alertBg, colors.alertBorder, radiusDp = 12)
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
            setTextColor(colors.ink)
        }
        guestNameInput = EditText(this).apply {
            id = R.id.guest_name_input
            hint = "z. B. Alex"
            isSingleLine = true
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_CAP_WORDS
            textSize = 16f
            setTextColor(colors.ink)
            setHintTextColor(colors.muted)
            background = cardBackground(colors.inputBg, colors.inputBorder, radiusDp = 10)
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
            setTextColor(colors.muted)
        }
        joinFormContainer.addView(nameLabel, marginParams(top = 14))
        joinFormContainer.addView(guestNameInput, marginParams(top = 6))
        joinFormContainer.addView(requestSpotButton, marginParams(top = 12))
        joinFormContainer.addView(joinHint, marginParams(top = 8))
        participationCard.addView(joinFormContainer)

        withdrawButton = makeSecondaryButton("Teilnahme zurückziehen").apply {
            id = R.id.withdraw_button
            visibility = View.GONE
            setTextColor(colors.negInk)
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
            background = cardBackground(colors.white, colors.line)
            setPadding(dp(18), dp(18), dp(18), dp(18))
        }
        val detailsHeading = TextView(this).apply {
            text = "Zur Runde"
            textSize = 20f
            setTypeface(typeface, Typeface.BOLD)
            setTextColor(colors.ink)
            accessibilityHeadingIfSupported()
        }
        detailsCard.addView(detailsHeading)

        detailWhenValue = addDetailRow(detailsCard, "Termin")
        detailWhereValue = addDetailRow(detailsCard, "Treffpunkt")
        openMapsButton = makeSecondaryButton("In Karte öffnen").apply {
            id = R.id.open_maps_button
            setOnClickListener { currentDetail?.let { openInMaps(it) } }
        }
        detailsCard.addView(openMapsButton, marginParams(top = 8))

        detailLevelValue = addDetailRow(detailsCard, "Niveau & Plätze")
        detailCostValue = addDetailRow(detailsCard, "Pro Person")

        calendarButton = makeSecondaryButton("In Kalender eintragen").apply {
            id = R.id.calendar_export_button
            visibility = View.GONE
            setOnClickListener { currentDetail?.let { exportToCalendar(it) } }
        }
        detailsCard.addView(calendarButton, marginParams(top = 14))

        val openInBrowser = makeSecondaryButton("Im Browser öffnen").apply {
            setOnClickListener {
                try {
                    startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(RoundLinkParser.invitationUrl(roundId, baseUrl))))
                } catch (_: ActivityNotFoundException) {
                    Toast.makeText(this@RoundDetailActivity, "Kein Browser verfügbar.", Toast.LENGTH_SHORT).show()
                }
            }
        }
        detailsCard.addView(openInBrowser, marginParams(top = 10))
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

    private fun openFollowUpCreator(detail: RoundDetail) {
        val override = if (baseUrl != SportyApiClient.PRODUCTION_BASE_URL) baseUrl else null
        startActivity(CreateRoundActivity.createFollowUpIntent(this, detail, override))
    }

    private fun exportToCalendar(detail: RoundDetail) {
        val startMillis = detail.round.parseStartMillis() ?: return
        val endMillis = startMillis + detail.round.durationMinutes * 60_000L
        val location = listOf(detail.round.venue, detail.round.address).filter { it.isNotBlank() }.joinToString(", ")
        val intent = Intent(Intent.ACTION_INSERT).apply {
            data = CalendarContract.Events.CONTENT_URI
            putExtra(CalendarContract.EXTRA_EVENT_BEGIN_TIME, startMillis)
            putExtra(CalendarContract.EXTRA_EVENT_END_TIME, endMillis)
            putExtra(CalendarContract.Events.TITLE, detail.group.title)
            putExtra(CalendarContract.Events.EVENT_LOCATION, location)
            putExtra(CalendarContract.Events.DESCRIPTION, RoundLinkParser.invitationUrl(detail.round.id, baseUrl))
        }
        try {
            startActivity(intent)
        } catch (_: ActivityNotFoundException) {
            Toast.makeText(this, "Keine Kalender-App verfügbar.", Toast.LENGTH_SHORT).show()
        }
    }

    private fun openInMaps(detail: RoundDetail) {
        val query = detail.round.address.ifBlank { detail.round.venue }
        val uri = Uri.parse("geo:0,0?q=${Uri.encode(query)}")
        try {
            startActivity(Intent(Intent.ACTION_VIEW, uri))
        } catch (_: ActivityNotFoundException) {
            val webUri = Uri.parse("https://www.google.com/maps/search/?api=1&query=${Uri.encode(query)}")
            try {
                startActivity(Intent(Intent.ACTION_VIEW, webUri))
            } catch (_: ActivityNotFoundException) {
                Toast.makeText(this, "Keine Karten-App verfügbar.", Toast.LENGTH_SHORT).show()
            }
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
                    justCreated = false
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
        val upcoming = round.isUpcoming()

        sportText.text = "${group.sportLabel} · Berlin"
        sportText.setTextColor(colors.sportColor(group.sport))
        titleText.text = group.title
        dateTimeText.text = RoundFormatter.dateAndTime(round.startsAt)
        hostVenueText.text = "${round.venue} · organisiert von ${group.hostName}"

        val showCreated = justCreated && detail.isHost && upcoming
        createdBanner.visibility = if (showCreated) View.VISIBLE else View.GONE
        createdBannerSummary.text = "${group.sportLabel} · ${RoundFormatter.shortDateAndTime(round.startsAt)} · ${round.venue}\nTeile jetzt die Einladung mit deiner Gruppe."

        if (detail.isHost) {
            val host = HostStatusResolver.resolve(detail)
            participationHeading.text = "Teilnehmende"
            val showTopStatus = host.cancelled || !host.upcoming
            topCancelledBanner.visibility = if (showTopStatus) View.VISIBLE else View.GONE
            if (host.cancelled) {
                topCancelledBanner.background = cardBackground(colors.negBg, colors.negBorder)
                topCancelledHeading.text = "Runde abgesagt"
                topCancelledHeading.setTextColor(colors.negInk)
                topCancelledSubtitle.text = "Dieser Termin wurde abgesagt. Gäste können keinen Platz mehr anfragen."
                topCancelledSubtitle.setTextColor(colors.negInk)
            } else if (!host.upcoming) {
                topCancelledBanner.background = cardBackground(colors.soft, colors.line)
                topCancelledHeading.text = "Termin vergangen"
                topCancelledHeading.setTextColor(colors.ink)
                topCancelledSubtitle.text = "Plane direkt den nächsten Termin für „${group.title}“."
                topCancelledSubtitle.setTextColor(colors.muted)
            }
            topPlanNextButton.visibility = if (showTopStatus && group.id.isNotBlank()) View.VISIBLE else View.GONE

            applyStatusTone(host.tone)
            statusTitle.text = host.title
            statusSubtitle.text = host.subtitle

            joinFormContainer.visibility = View.GONE
            withdrawButton.visibility = View.GONE
            hostContainer.visibility = View.VISIBLE
            renderHostControls(detail, host)
            calendarButton.visibility = if (host.upcoming) View.VISIBLE else View.GONE
        } else {
            val banner = GuestStatusResolver.resolve(detail)
            participationHeading.text = "Deine Teilnahme"
            topCancelledBanner.visibility = if (banner.showTopCancelledBanner) View.VISIBLE else View.GONE
            topCancelledBanner.background = cardBackground(colors.negBg, colors.negBorder)
            topCancelledHeading.text = "Runde abgesagt"
            topCancelledHeading.setTextColor(colors.negInk)
            topCancelledSubtitle.text = banner.subtitle
            topCancelledSubtitle.setTextColor(colors.negInk)
            topPlanNextButton.visibility = View.GONE

            applyStatusTone(banner.tone)
            statusTitle.text = banner.title
            statusSubtitle.text = banner.subtitle

            hostContainer.visibility = View.GONE
            joinFormContainer.visibility = if (banner.canRequest) View.VISIBLE else View.GONE
            withdrawButton.visibility = if (banner.canWithdraw) View.VISIBLE else View.GONE

            if (detail.myRequest != null && guestNameInput.text.isNullOrBlank()) {
                guestNameInput.setText(detail.myRequest.name)
            }
            calendarButton.visibility = if (upcoming && detail.myRequest?.status == RequestStatus.ACCEPTED) View.VISIBLE else View.GONE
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
            setTextColor(colors.deep)
            accessibilityHeadingIfSupported()
        }
        hostContainer.addView(pendingHeading, marginParams(top = 12))

        if (host.fullWithPending) {
            val fullNote = TextView(this).apply {
                text = "Alle Plätze sind vergeben. Zusagen ist erst wieder möglich, wenn ein Platz frei wird."
                textSize = 13.5f
                setTextColor(colors.muted)
                background = cardBackground(colors.soft, colors.line, radiusDp = 12)
                setPadding(dp(12), dp(9), dp(12), dp(9))
            }
            hostContainer.addView(fullNote, marginParams(top = 8))
        }

        if (host.pending.isEmpty() && declinedInline == null) {
            hostContainer.addView(
                TextView(this).apply {
                    text = "Keine offenen Anfragen."
                    textSize = 14f
                    setTextColor(colors.muted)
                },
                marginParams(top = 6),
            )
        } else {
            for (req in host.pending) {
                val card = LinearLayout(this).apply {
                    orientation = LinearLayout.VERTICAL
                    background = cardBackground(colors.inputBg, colors.line, radiusDp = 12)
                    setPadding(dp(12), dp(10), dp(12), dp(10))
                }
                card.addView(
                    TextView(this).apply {
                        text = req.name
                        textSize = 15.5f
                        setTypeface(typeface, Typeface.BOLD)
                        setTextColor(colors.ink)
                    },
                )

                if (host.upcoming) {
                    val actions = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL }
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
                        LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f).apply { marginEnd = dp(8) },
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
                    background = cardBackground(colors.negBg, colors.negBorder, radiusDp = 12)
                    setPadding(dp(12), dp(10), dp(12), dp(10))
                    accessibilityLiveRegion = View.ACCESSIBILITY_LIVE_REGION_POLITE
                }
                feedbackCard.addView(
                    TextView(this).apply {
                        text = declinedInline.name
                        textSize = 15.5f
                        setTypeface(typeface, Typeface.BOLD)
                        setTextColor(colors.ink)
                    },
                )
                feedbackCard.addView(
                    TextView(this).apply {
                        text = declinedInline.message
                        textSize = 13.5f
                        setTypeface(typeface, Typeface.BOLD)
                        setTextColor(colors.negInk)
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
            setTextColor(colors.deep)
            accessibilityHeadingIfSupported()
        }
        hostContainer.addView(acceptedHeading, marginParams(top = 16))

        if (host.accepted.isEmpty()) {
            hostContainer.addView(
                TextView(this).apply {
                    text = if (host.upcoming) "Noch keine Zusagen." else "Keine Zusagen."
                    textSize = 14f
                    setTextColor(colors.muted)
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
                        cardBackground(colors.posBg, colors.posBorder, radiusDp = 12)
                    } else {
                        cardBackground(colors.soft, colors.line, radiusDp = 12)
                    }
                    setPadding(dp(12), dp(10), dp(12), dp(10))
                }
                card.addView(
                    TextView(this).apply {
                        text = req.name
                        textSize = 15.5f
                        setTypeface(typeface, Typeface.BOLD)
                        setTextColor(colors.ink)
                    },
                )
                if (justAccepted != null) {
                    card.addView(
                        TextView(this).apply {
                            text = justAccepted.message
                            textSize = 13.5f
                            setTypeface(typeface, Typeface.BOLD)
                            setTextColor(colors.posInk)
                            accessibilityLiveRegion = View.ACCESSIBILITY_LIVE_REGION_POLITE
                        },
                        marginParams(top = 2),
                    )
                }
                hostContainer.addView(card, marginParams(top = 8))
            }
        }

        if (prioritizePending) addShareButton()

        // Management section
        if (host.canCancel) {
            val divider = View(this).apply { setBackgroundColor(colors.line) }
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
                    setTextColor(colors.deep)
                    accessibilityHeadingIfSupported()
                },
            )
            if (detail.group.id.isNotBlank()) {
                val nextButton = makeSecondaryButton("Nächsten Termin planen").apply {
                    isEnabled = !busy
                    setOnClickListener { openFollowUpCreator(detail) }
                }
                hostContainer.addView(nextButton, marginParams(top = 10))
            }
            val cancelButton = makeSecondaryButton(if (cancelling) "Wird abgesagt …" else "Runde absagen").apply {
                id = R.id.cancel_round_button
                isEnabled = !busy
                setTextColor(colors.negInk)
                background = cardBackground(colors.negBg, colors.negBorder, radiusDp = 12)
                setOnClickListener { confirmCancelRound(detail) }
            }
            hostContainer.addView(cancelButton, marginParams(top = 10))
        }
    }

    private fun applyStatusTone(tone: StatusTone) {
        val (bg, border, ink) = colors.statusColors(tone)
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
            setTextColor(colors.muted)
        }
        val valueView = TextView(this).apply {
            textSize = 15.5f
            setTypeface(typeface, Typeface.BOLD)
            setTextColor(colors.ink)
        }
        parent.addView(labelView, marginParams(top = 12))
        parent.addView(valueView, marginParams(top = 2))
        return valueView
    }

    private fun makePrimaryButton(label: String): Button = SportyTheme.makePrimaryButton(this, colors, label)
    private fun makeSecondaryButton(label: String): Button = SportyTheme.makeSecondaryButton(this, colors, label)
    private fun cardBackground(fillColor: Int, strokeColor: Int, radiusDp: Int = 18) =
        SportyTheme.cardBackground(this, fillColor, strokeColor, radiusDp)
    private fun marginParams(top: Int = 0, bottom: Int = 0) = SportyTheme.marginParams(this, top, bottom)
    private fun dp(value: Int): Int = SportyTheme.dp(this, value)

    private fun TextView.accessibilityHeadingIfSupported() {
        if (Build.VERSION.SDK_INT >= 28) isAccessibilityHeading = true
    }

    companion object {
        const val EXTRA_ROUND_ID = "de.sporty.app.EXTRA_ROUND_ID"
        const val EXTRA_BASE_URL = "de.sporty.app.EXTRA_BASE_URL"
        const val EXTRA_JUST_CREATED = "de.sporty.app.EXTRA_JUST_CREATED"

        private val LOOPBACK_ORIGIN = Regex("http://127[.]0[.]0[.]1:[0-9]{1,5}")

        internal fun debugLoopbackOrigin(intent: Intent): String? =
            intent.getStringExtra(EXTRA_BASE_URL)?.trim()?.takeIf(LOOPBACK_ORIGIN::matches)

        private const val PREFS_UI = "sporty_round_ui"
        private const val KEY_LAST_ROUND_ID = "last_round_id"
        private const val KEY_GUEST_NAME = "guest_name"

        fun createIntent(
            context: Context,
            roundId: String,
            baseUrlOverride: String? = null,
            justCreated: Boolean = false,
        ): Intent =
            Intent(context, RoundDetailActivity::class.java).apply {
                putExtra(EXTRA_ROUND_ID, roundId)
                if (justCreated) putExtra(EXTRA_JUST_CREATED, true)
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
