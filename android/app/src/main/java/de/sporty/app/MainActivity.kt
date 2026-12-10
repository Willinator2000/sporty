package de.sporty.app

import android.app.Activity
import android.app.AlertDialog
import android.content.ActivityNotFoundException
import android.content.Intent
import android.content.pm.ApplicationInfo
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.text.Editable
import android.text.InputType
import android.text.TextWatcher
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
import org.json.JSONObject
import java.util.concurrent.Executors

class MainActivity : Activity() {
    private data class Sport(val label: String, val category: String, val aliases: String) {
        val searchText = listOf(label, category, aliases).joinToString(" ")
    }

    private val executor = Executors.newSingleThreadExecutor()
    private lateinit var apiClient: SportyApiClient
    private var baseUrl: String = SportyApiClient.PRODUCTION_BASE_URL

    private var currentDashboard: MyRoundsDashboard? = null
    private var hasLoadedOnce = false
    private var loadingDashboard = false

    private lateinit var refreshButton: Button
    private lateinit var dashboardLoadingRow: LinearLayout
    private lateinit var dashboardErrorCard: LinearLayout
    private lateinit var dashboardErrorText: TextView
    private lateinit var dashboardContent: LinearLayout
    private lateinit var hostedListContainer: LinearLayout
    private lateinit var requestsListContainer: LinearLayout

    private lateinit var sportsResultsText: TextView
    private lateinit var sportsListContainer: LinearLayout
    private lateinit var allSports: List<Sport>

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        configureLightStatusBar()

        baseUrl = resolveBaseUrl(intent)
        apiClient = SportyApiClient(SharedPreferencesCookieStore(this), baseUrl)
        allSports = readSports()

        buildUi()
        showSports("")
        loadDashboard(showSpinner = true)
    }

    override fun onResume() {
        super.onResume()
        if (hasLoadedOnce && !loadingDashboard) {
            loadDashboard(showSpinner = false)
        }
    }

    override fun onDestroy() {
        super.onDestroy()
        executor.shutdownNow()
    }

    private fun resolveBaseUrl(intent: Intent): String {
        val isDebuggable = (applicationInfo.flags and ApplicationInfo.FLAG_DEBUGGABLE) != 0
        if (!isDebuggable) return SportyApiClient.PRODUCTION_BASE_URL

        return RoundDetailActivity.debugLoopbackOrigin(intent) ?: SportyApiClient.PRODUCTION_BASE_URL
    }

    private fun configureLightStatusBar() {
        if (Build.VERSION.SDK_INT >= 30) {
            window.decorView.post {
                window.insetsController?.setSystemBarsAppearance(
                    WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS,
                    WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS,
                )
            }
        }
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
                    view.setPadding(gutter + bars.left, dp(16) + bars.top, gutter + bars.right, dp(28) + bars.bottom)
                } else {
                    @Suppress("DEPRECATION")
                    view.setPadding(
                        gutter + insets.systemWindowInsetLeft,
                        dp(16) + insets.systemWindowInsetTop,
                        gutter + insets.systemWindowInsetRight,
                        dp(28) + insets.systemWindowInsetBottom,
                    )
                }
                insets
            }
        }

        // Top header
        val header = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
        }
        val title = TextView(this).apply {
            text = "Sporty"
            textSize = 30f
            setTypeface(typeface, Typeface.BOLD)
            setTextColor(COLOR_INK)
            accessibilityHeadingIfSupported()
        }
        refreshButton = makeSecondaryButton("Aktualisieren").apply {
            id = R.id.refresh_dashboard_button
            setOnClickListener { loadDashboard(showSpinner = currentDashboard == null) }
        }
        header.addView(title)
        header.addView(View(this), LinearLayout.LayoutParams(0, 1, 1f))
        header.addView(refreshButton)
        root.addView(header, marginParams(bottom = 14))

        // Invite CTA
        val openInvite = makePrimaryButton("Einladung öffnen").apply {
            id = R.id.open_invite_button
            setOnClickListener { promptForInviteLink() }
        }
        root.addView(openInvite, marginParams(bottom = 16))

        // "Meine Runden" card
        val myRoundsCard = LinearLayout(this).apply {
            id = R.id.my_rounds_section
            orientation = LinearLayout.VERTICAL
            background = cardBackground(COLOR_WHITE, COLOR_LINE)
            setPadding(dp(18), dp(18), dp(18), dp(18))
        }
        val myRoundsHeading = TextView(this).apply {
            text = "Meine Runden"
            textSize = 21f
            setTypeface(typeface, Typeface.BOLD)
            setTextColor(COLOR_INK)
            accessibilityHeadingIfSupported()
        }
        myRoundsCard.addView(myRoundsHeading)

        dashboardLoadingRow = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setPadding(0, dp(14), 0, dp(6))
            addView(ProgressBar(this@MainActivity))
            addView(
                TextView(this@MainActivity).apply {
                    text = "Deine Runden werden geladen …"
                    textSize = 15f
                    setTextColor(COLOR_MUTED)
                    setPadding(dp(12), 0, 0, 0)
                },
            )
        }
        myRoundsCard.addView(dashboardLoadingRow)

        dashboardErrorCard = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            visibility = View.GONE
            background = cardBackground(COLOR_ALERT_BG, COLOR_ALERT_BORDER, radiusDp = 14)
            setPadding(dp(14), dp(14), dp(14), dp(14))
        }
        dashboardErrorText = TextView(this).apply {
            textSize = 14.5f
            setTextColor(COLOR_ALERT_INK)
            accessibilityLiveRegion = View.ACCESSIBILITY_LIVE_REGION_POLITE
        }
        val retryButton = makeSecondaryButton("Erneut versuchen").apply {
            id = R.id.dashboard_retry_button
            setOnClickListener { loadDashboard(showSpinner = true) }
        }
        dashboardErrorCard.addView(dashboardErrorText)
        dashboardErrorCard.addView(retryButton, marginParams(top = 10))
        myRoundsCard.addView(dashboardErrorCard, marginParams(top = 12))

        dashboardContent = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            visibility = View.GONE
        }

        val hostedTitle = TextView(this).apply {
            text = "Ich organisiere"
            textSize = 16.5f
            setTypeface(typeface, Typeface.BOLD)
            setTextColor(COLOR_DEEP)
            accessibilityHeadingIfSupported()
        }
        hostedListContainer = LinearLayout(this).apply {
            id = R.id.hosted_rounds_list
            orientation = LinearLayout.VERTICAL
        }
        dashboardContent.addView(hostedTitle, marginParams(top = 14))
        dashboardContent.addView(hostedListContainer, marginParams(top = 8))

        val divider = View(this).apply {
            setBackgroundColor(COLOR_LINE)
        }
        dashboardContent.addView(
            divider,
            LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, dp(1)).apply {
                topMargin = dp(16)
                bottomMargin = dp(14)
            },
        )

        val requestsTitle = TextView(this).apply {
            text = "Meine Anfragen"
            textSize = 16.5f
            setTypeface(typeface, Typeface.BOLD)
            setTextColor(COLOR_DEEP)
            accessibilityHeadingIfSupported()
        }
        requestsListContainer = LinearLayout(this).apply {
            id = R.id.guest_requests_list
            orientation = LinearLayout.VERTICAL
        }
        dashboardContent.addView(requestsTitle)
        dashboardContent.addView(requestsListContainer, marginParams(top = 8))

        myRoundsCard.addView(dashboardContent)
        root.addView(myRoundsCard, marginParams(bottom = 16))

        // Sportarten catalog card
        val catalogCard = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            background = cardBackground(COLOR_WHITE, COLOR_LINE)
            setPadding(dp(18), dp(18), dp(18), dp(18))
        }
        val catalogHeading = TextView(this).apply {
            text = "Sportarten entdecken"
            textSize = 19f
            setTypeface(typeface, Typeface.BOLD)
            setTextColor(COLOR_INK)
            accessibilityHeadingIfSupported()
        }
        val search = EditText(this).apply {
            id = R.id.sport_search
            hint = "Sportart suchen"
            isSingleLine = true
            textSize = 15.5f
            setTextColor(COLOR_INK)
            setHintTextColor(COLOR_MUTED)
            background = cardBackground(COLOR_INPUT_BG, COLOR_INPUT_BORDER, radiusDp = 10)
            setPadding(dp(12), dp(10), dp(12), dp(10))
            minHeight = dp(46)
        }
        sportsResultsText = TextView(this).apply {
            textSize = 13.5f
            setTextColor(COLOR_MUTED)
            accessibilityLiveRegion = View.ACCESSIBILITY_LIVE_REGION_POLITE
        }
        sportsListContainer = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
        }
        search.addTextChangedListener(object : TextWatcher {
            override fun beforeTextChanged(s: CharSequence?, start: Int, count: Int, after: Int) = Unit
            override fun onTextChanged(s: CharSequence?, start: Int, before: Int, count: Int) {
                showSports(s.toString())
            }
            override fun afterTextChanged(s: Editable?) = Unit
        })
        val website = makeSecondaryButton("Sporty im Browser öffnen").apply {
            setOnClickListener {
                try {
                    startActivity(Intent(Intent.ACTION_VIEW, Uri.parse("https://sporty-app.de/")))
                } catch (_: ActivityNotFoundException) {
                    Toast.makeText(this@MainActivity, "Kein Browser verfügbar.", Toast.LENGTH_SHORT).show()
                }
            }
        }
        catalogCard.addView(catalogHeading)
        catalogCard.addView(search, marginParams(top = 10))
        catalogCard.addView(sportsResultsText, marginParams(top = 6))
        catalogCard.addView(sportsListContainer, marginParams(top = 8))
        catalogCard.addView(website, marginParams(top = 12))
        root.addView(catalogCard)

        scroll.addView(root)
        setContentView(scroll)
        root.requestApplyInsets()
    }

    private fun loadDashboard(showSpinner: Boolean) {
        if (loadingDashboard) return
        loadingDashboard = true
        refreshButton.isEnabled = false
        if (showSpinner) {
            dashboardLoadingRow.visibility = View.VISIBLE
            dashboardErrorCard.visibility = View.GONE
            if (currentDashboard == null) {
                dashboardContent.visibility = View.GONE
            }
        }

        executor.execute {
            try {
                val dashboard = apiClient.fetchDashboard()
                runOnUiThread {
                    if (isFinishing || isDestroyed) return@runOnUiThread
                    loadingDashboard = false
                    hasLoadedOnce = true
                    currentDashboard = dashboard
                    refreshButton.isEnabled = true
                    dashboardLoadingRow.visibility = View.GONE
                    dashboardErrorCard.visibility = View.GONE
                    dashboardContent.visibility = View.VISIBLE
                    renderDashboard(dashboard)
                }
            } catch (error: SportyApiException) {
                runOnUiThread {
                    if (isFinishing || isDestroyed) return@runOnUiThread
                    loadingDashboard = false
                    refreshButton.isEnabled = true
                    dashboardLoadingRow.visibility = View.GONE
                    dashboardErrorText.text = error.message
                    dashboardErrorCard.visibility = View.VISIBLE
                    if (currentDashboard == null) {
                        dashboardContent.visibility = View.GONE
                    }
                }
            }
        }
    }

    private fun renderDashboard(dashboard: MyRoundsDashboard) {
        hostedListContainer.removeAllViews()
        if (dashboard.groups.isEmpty()) {
            hostedListContainer.addView(makeEmptyText("Noch keine eigenen Runden."))
        } else {
            for ((index, group) in dashboard.groups.withIndex()) {
                hostedListContainer.addView(
                    makeHostedRow(group),
                    marginParams(top = if (index == 0) 0 else 8),
                )
            }
        }

        requestsListContainer.removeAllViews()
        if (dashboard.requests.isEmpty()) {
            requestsListContainer.addView(
                makeEmptyText("Noch keine Platzanfragen. Öffne einen Sporty-Einladungslink, um mitzuspielen."),
            )
        } else {
            for ((index, request) in dashboard.requests.withIndex()) {
                requestsListContainer.addView(
                    makeRequestRow(request),
                    marginParams(top = if (index == 0) 0 else 8),
                )
            }
        }
    }

    private fun makeHostedRow(group: HostedGroupItem): View {
        val next = group.nextRound
        val badgeText = when {
            next == null -> "Kein Termin"
            next.pendingCount == 1 -> "1 offen"
            next.pendingCount > 1 -> "${next.pendingCount} offen"
            next.capacity > 0 -> "${next.confirmedCount}/${next.capacity} dabei"
            else -> "Geplant"
        }
        val badgeTone = when {
            next == null -> StatusTone.NEUTRAL
            next.pendingCount > 0 -> StatusTone.WAITING
            else -> StatusTone.POSITIVE
        }
        val subtitle = if (next != null) {
            "${RoundFormatter.shortDateAndTime(next.startsAt)} · ${next.venue}"
        } else {
            "Derzeit kein kommender Termin geplant"
        }

        return makeRoundItemCard(
            sport = group.sport,
            sportLabel = group.sportLabel,
            title = group.title,
            subtitle = subtitle,
            badgeLabel = badgeText,
            badgeTone = badgeTone,
        ) {
            if (next != null) {
                openRound(next.id)
            } else {
                Toast.makeText(this, "Für diese Gruppe ist aktuell kein Termin geplant.", Toast.LENGTH_SHORT).show()
            }
        }
    }

    private fun makeRequestRow(request: GuestRequestItem): View {
        val badge = DashboardBadgeResolver.resolve(request)
        val subtitle = "${RoundFormatter.shortDateAndTime(request.startsAt)} · ${request.venue}"
        return makeRoundItemCard(
            sport = request.sport,
            sportLabel = request.sportLabel,
            title = request.groupTitle,
            subtitle = subtitle,
            badgeLabel = badge.label,
            badgeTone = badge.tone,
        ) {
            openRound(request.roundId)
        }
    }

    private fun makeRoundItemCard(
        sport: String,
        sportLabel: String,
        title: String,
        subtitle: String,
        badgeLabel: String,
        badgeTone: StatusTone,
        onClick: () -> Unit,
    ): LinearLayout {
        val card = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            isClickable = true
            isFocusable = true
            background = cardBackground(COLOR_SOFT, COLOR_LINE, radiusDp = 14)
            setPadding(dp(14), dp(12), dp(14), dp(12))
            setOnClickListener { onClick() }
        }

        val topRow = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
        }
        val sportView = TextView(this).apply {
            text = sportLabel
            textSize = 12.5f
            setTypeface(typeface, Typeface.BOLD)
            setTextColor(
                when (sport.lowercase()) {
                    "tennis" -> COLOR_TENNIS
                    "bjj" -> COLOR_BJJ
                    else -> COLOR_LOCATION
                },
            )
        }
        val badgeView = makeStatusBadge(badgeLabel, badgeTone)
        topRow.addView(sportView)
        topRow.addView(View(this), LinearLayout.LayoutParams(0, 1, 1f))
        topRow.addView(badgeView)

        val titleView = TextView(this).apply {
            text = title
            textSize = 16.5f
            setTypeface(typeface, Typeface.BOLD)
            setTextColor(COLOR_INK)
        }
        val subtitleView = TextView(this).apply {
            text = subtitle
            textSize = 13.5f
            setTextColor(COLOR_MUTED)
        }

        card.addView(topRow)
        card.addView(titleView, marginParams(top = 4))
        card.addView(subtitleView, marginParams(top = 2))
        return card
    }

    private fun makeStatusBadge(label: String, tone: StatusTone): TextView {
        val (bg, border, ink) = when (tone) {
            StatusTone.POSITIVE -> Triple(COLOR_POS_BG, COLOR_POS_BORDER, COLOR_POS_INK)
            StatusTone.WAITING -> Triple(COLOR_WAIT_BG, COLOR_WAIT_BORDER, COLOR_WAIT_INK)
            StatusTone.NEGATIVE -> Triple(COLOR_NEG_BG, COLOR_NEG_BORDER, COLOR_NEG_INK)
            StatusTone.NEUTRAL -> Triple(COLOR_WHITE, COLOR_LINE, COLOR_MUTED)
        }
        return TextView(this).apply {
            text = label
            textSize = 12.5f
            setTypeface(typeface, Typeface.BOLD)
            setTextColor(ink)
            background = cardBackground(bg, border, radiusDp = 99)
            setPadding(dp(10), dp(4), dp(10), dp(4))
        }
    }

    private fun makeEmptyText(copy: String): TextView = TextView(this).apply {
        text = copy
        textSize = 14f
        setTextColor(COLOR_MUTED)
    }

    private fun openRound(roundId: String) {
        val override = if (baseUrl != SportyApiClient.PRODUCTION_BASE_URL) baseUrl else null
        startActivity(RoundDetailActivity.createIntent(this, roundId, override))
    }

    private fun promptForInviteLink() {
        val input = EditText(this).apply {
            hint = "https://sporty-app.de/r/…"
            isSingleLine = true
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_URI
        }
        AlertDialog.Builder(this)
            .setTitle("Einladung öffnen")
            .setMessage("Füge einen Sporty-Einladungslink ein.")
            .setView(input)
            .setNegativeButton("Abbrechen", null)
            .setPositiveButton("Öffnen") { _, _ ->
                val roundId = RoundLinkParser.parseRoundId(input.text.toString())
                if (roundId != null) {
                    openRound(roundId)
                } else {
                    Toast.makeText(this, "Bitte einen gültigen Sporty-Einladungslink einfügen.", Toast.LENGTH_LONG).show()
                }
            }
            .show()
    }

    private fun showSports(query: String) {
        val visibleSports = allSports.filter { SportSearch.matches(it.searchText, query) }
        sportsResultsText.text = when (visibleSports.size) {
            0 -> "Keine Sportart gefunden"
            1 -> "1 Sportart"
            else -> "${visibleSports.size} Sportarten"
        }
        sportsListContainer.removeAllViews()
        val limit = if (query.isBlank()) 8 else 20
        for ((index, sport) in visibleSports.take(limit).withIndex()) {
            val row = TextView(this).apply {
                text = "${sport.label} · ${sport.category}"
                textSize = 14.5f
                setTextColor(COLOR_INK)
                background = cardBackground(COLOR_INPUT_BG, COLOR_LINE, radiusDp = 10)
                setPadding(dp(12), dp(10), dp(12), dp(10))
                setOnClickListener {
                    AlertDialog.Builder(this@MainActivity)
                        .setTitle(sport.label)
                        .setMessage(sport.category)
                        .setPositiveButton("OK", null)
                        .show()
                }
            }
            sportsListContainer.addView(row, marginParams(top = if (index == 0) 0 else 6))
        }
        if (visibleSports.size > limit) {
            sportsListContainer.addView(
                makeEmptyText("Suche oben, um alle ${visibleSports.size} Sportarten zu filtern."),
                marginParams(top = 8),
            )
        }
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

    private fun readSports(): List<Sport> {
        val groups = assets.open("sport-groups.json").bufferedReader().use { JSONObject(it.readText()) }
        return buildList {
            for (category in groups.keys()) {
                val group = groups.getJSONObject(category)
                for (id in group.keys()) {
                    val sport = group.getJSONObject(id)
                    add(Sport(sport.getString("label"), category, sport.optString("aliases")))
                }
            }
        }
    }

    companion object {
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

    }
}
