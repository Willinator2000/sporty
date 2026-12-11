package de.sporty.app

import android.app.Activity
import android.app.AlertDialog
import android.content.ActivityNotFoundException
import android.content.Intent
import android.content.pm.ApplicationInfo
import android.graphics.Typeface
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.text.Editable
import android.text.InputType
import android.text.TextWatcher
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
import org.json.JSONObject
import java.util.concurrent.Executors

class MainActivity : Activity() {
    private enum class HomeTab { ROUNDS, FEED, DISCOVER }

    private data class Sport(val label: String, val category: String, val aliases: String) {
        val searchText = listOf(label, category, aliases).joinToString(" ")
    }

    private val executor = Executors.newSingleThreadExecutor()
    private lateinit var colors: SportyColors
    private lateinit var apiClient: SportyApiClient
    private var baseUrl: String = SportyApiClient.PRODUCTION_BASE_URL

    private var activeTab: HomeTab = HomeTab.ROUNDS
    private var currentDashboard: MyRoundsDashboard? = null
    private var hasLoadedDashboard = false
    private var loadingDashboard = false

    private var feedSportFilter: String? = null
    private var currentFeed: List<FeedPost>? = null
    private var loadingFeed = false

    private lateinit var refreshButton: Button
    private lateinit var roundsTabView: LinearLayout
    private lateinit var feedTabView: LinearLayout
    private lateinit var discoverTabView: LinearLayout

    private lateinit var tabRoundsButton: Button
    private lateinit var tabFeedButton: Button
    private lateinit var tabDiscoverButton: Button

    // Rounds tab views
    private lateinit var dashboardLoadingRow: LinearLayout
    private lateinit var dashboardErrorCard: LinearLayout
    private lateinit var dashboardErrorText: TextView
    private lateinit var dashboardContent: LinearLayout
    private lateinit var hostedListContainer: LinearLayout
    private lateinit var requestsListContainer: LinearLayout

    // Feed tab views
    private lateinit var feedFilterAll: Button
    private lateinit var feedFilterTennis: Button
    private lateinit var feedFilterBjj: Button
    private lateinit var feedLoadingRow: LinearLayout
    private lateinit var feedErrorCard: LinearLayout
    private lateinit var feedErrorText: TextView
    private lateinit var feedListContainer: LinearLayout

    // Discover tab views
    private lateinit var sportsResultsText: TextView
    private lateinit var sportsListContainer: LinearLayout
    private lateinit var allSports: List<Sport>

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        colors = SportyTheme.colors(this)
        SportyTheme.configureSystemBars(this, colors)

        baseUrl = resolveBaseUrl(intent)
        apiClient = SportyApiClient(SharedPreferencesCookieStore(this), baseUrl)
        allSports = readSports()

        buildUi()
        showSports("")
        selectTab(HomeTab.ROUNDS)
        loadDashboard(showSpinner = true)
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        baseUrl = resolveBaseUrl(intent)
        apiClient = SportyApiClient(SharedPreferencesCookieStore(this), baseUrl)
        loadDashboard(showSpinner = currentDashboard == null)
    }

    override fun onResume() {
        super.onResume()
        if (hasLoadedDashboard && !loadingDashboard) {
            loadDashboard(showSpinner = false)
        }
        if (activeTab == HomeTab.FEED && !loadingFeed) {
            loadFeed(showSpinner = currentFeed == null)
        }
    }

    override fun onDestroy() {
        super.onDestroy()
        executor.shutdownNow()
    }

    private fun resolveBaseUrl(intent: Intent): String {
        val isDebuggable = (applicationInfo.flags and ApplicationInfo.FLAG_DEBUGGABLE) != 0
        if (isDebuggable) {
            RoundDetailActivity.debugLoopbackOrigin(intent)?.let { return it }
        }
        return SportyApiClient.PRODUCTION_BASE_URL
    }

    private fun buildUi() {
        val shell = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(colors.paper)
        }

        val scroll = ScrollView(this).apply {
            setBackgroundColor(colors.paper)
            isFillViewport = true
        }

        val content = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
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
            setTextColor(colors.ink)
            accessibilityHeadingIfSupported()
        }
        refreshButton = SportyTheme.makeSecondaryButton(this, colors, "Aktualisieren").apply {
            id = R.id.refresh_dashboard_button
            setOnClickListener {
                when (activeTab) {
                    HomeTab.ROUNDS -> loadDashboard(showSpinner = currentDashboard == null)
                    HomeTab.FEED -> loadFeed(showSpinner = currentFeed == null)
                    HomeTab.DISCOVER -> Unit
                }
            }
        }
        header.addView(title)
        header.addView(View(this), LinearLayout.LayoutParams(0, 1, 1f))
        header.addView(refreshButton)
        content.addView(header, marginParams(bottom = 14))

        roundsTabView = buildRoundsTab()
        feedTabView = buildFeedTab()
        discoverTabView = buildDiscoverTab()

        content.addView(roundsTabView)
        content.addView(feedTabView)
        content.addView(discoverTabView)
        scroll.addView(content)

        // Bottom 3-tab navigation bar
        val bottomBar = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            setBackgroundColor(colors.white)
            setPadding(dp(12), dp(8), dp(12), dp(10))
        }
        val barDivider = View(this).apply { setBackgroundColor(colors.line) }

        tabRoundsButton = makeNavButton("Runden", R.id.tab_rounds_button) { selectTab(HomeTab.ROUNDS) }
        tabFeedButton = makeNavButton("Feed", R.id.tab_feed_button) { selectTab(HomeTab.FEED) }
        tabDiscoverButton = makeNavButton("Entdecken", R.id.tab_discover_button) { selectTab(HomeTab.DISCOVER) }

        bottomBar.addView(tabRoundsButton, LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f).apply { marginEnd = dp(6) })
        bottomBar.addView(tabFeedButton, LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f).apply { marginEnd = dp(6) })
        bottomBar.addView(tabDiscoverButton, LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f))

        shell.addView(scroll, LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, 0, 1f))
        shell.addView(barDivider, LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, dp(1)))
        shell.addView(bottomBar, LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT))

        val gutter = dp(18)
        shell.setOnApplyWindowInsetsListener { _, insets ->
            if (Build.VERSION.SDK_INT >= 30) {
                val bars = insets.getInsets(WindowInsets.Type.systemBars())
                content.setPadding(gutter + bars.left, dp(16) + bars.top, gutter + bars.right, dp(22))
                bottomBar.setPadding(dp(12) + bars.left, dp(8), dp(12) + bars.right, dp(10) + bars.bottom)
            } else {
                @Suppress("DEPRECATION")
                content.setPadding(
                    gutter + insets.systemWindowInsetLeft,
                    dp(16) + insets.systemWindowInsetTop,
                    gutter + insets.systemWindowInsetRight,
                    dp(22),
                )
                @Suppress("DEPRECATION")
                bottomBar.setPadding(
                    dp(12) + insets.systemWindowInsetLeft,
                    dp(8),
                    dp(12) + insets.systemWindowInsetRight,
                    dp(10) + insets.systemWindowInsetBottom,
                )
            }
            insets
        }

        setContentView(shell)
        shell.requestApplyInsets()
    }

    private fun buildRoundsTab(): LinearLayout {
        val container = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }

        val actionRow = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL }
        val createButton = SportyTheme.makePrimaryButton(this, colors, "Runde erstellen").apply {
            id = R.id.create_round_button
            textSize = 15f
            setOnClickListener {
                val override = if (baseUrl != SportyApiClient.PRODUCTION_BASE_URL) baseUrl else null
                startActivity(CreateRoundActivity.createNewIntent(this@MainActivity, override))
            }
        }
        val openInvite = SportyTheme.makeSecondaryButton(this, colors, "Einladung öffnen").apply {
            id = R.id.open_invite_button
            minHeight = dp(48)
            setOnClickListener { promptForInviteLink() }
        }
        actionRow.addView(
            createButton,
            LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1.15f).apply { marginEnd = dp(8) },
        )
        actionRow.addView(
            openInvite,
            LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f),
        )
        container.addView(actionRow, marginParams(bottom = 16))

        // "Meine Runden" card
        val myRoundsCard = LinearLayout(this).apply {
            id = R.id.my_rounds_section
            orientation = LinearLayout.VERTICAL
            background = SportyTheme.cardBackground(this@MainActivity, colors.white, colors.line)
            setPadding(dp(18), dp(18), dp(18), dp(18))
        }
        myRoundsCard.addView(
            TextView(this).apply {
                text = "Meine Runden"
                textSize = 21f
                setTypeface(typeface, Typeface.BOLD)
                setTextColor(colors.ink)
                accessibilityHeadingIfSupported()
            },
        )

        dashboardLoadingRow = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setPadding(0, dp(14), 0, dp(6))
            addView(ProgressBar(this@MainActivity))
            addView(
                TextView(this@MainActivity).apply {
                    text = "Deine Runden werden geladen …"
                    textSize = 15f
                    setTextColor(colors.muted)
                    setPadding(dp(12), 0, 0, 0)
                },
            )
        }
        myRoundsCard.addView(dashboardLoadingRow)

        dashboardErrorCard = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            visibility = View.GONE
            background = SportyTheme.cardBackground(this@MainActivity, colors.alertBg, colors.alertBorder, radiusDp = 14)
            setPadding(dp(14), dp(14), dp(14), dp(14))
        }
        dashboardErrorText = TextView(this).apply {
            textSize = 14.5f
            setTextColor(colors.alertInk)
            accessibilityLiveRegion = View.ACCESSIBILITY_LIVE_REGION_POLITE
        }
        val retryButton = SportyTheme.makeSecondaryButton(this, colors, "Erneut versuchen").apply {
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

        dashboardContent.addView(
            TextView(this).apply {
                text = "Ich organisiere"
                textSize = 16.5f
                setTypeface(typeface, Typeface.BOLD)
                setTextColor(colors.deep)
                accessibilityHeadingIfSupported()
            },
            marginParams(top = 14),
        )
        hostedListContainer = LinearLayout(this).apply {
            id = R.id.hosted_rounds_list
            orientation = LinearLayout.VERTICAL
        }
        dashboardContent.addView(hostedListContainer, marginParams(top = 8))

        val divider = View(this).apply { setBackgroundColor(colors.line) }
        dashboardContent.addView(
            divider,
            LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, dp(1)).apply {
                topMargin = dp(16)
                bottomMargin = dp(14)
            },
        )

        dashboardContent.addView(
            TextView(this).apply {
                text = "Meine Anfragen"
                textSize = 16.5f
                setTypeface(typeface, Typeface.BOLD)
                setTextColor(colors.deep)
                accessibilityHeadingIfSupported()
            },
        )
        requestsListContainer = LinearLayout(this).apply {
            id = R.id.guest_requests_list
            orientation = LinearLayout.VERTICAL
        }
        dashboardContent.addView(requestsListContainer, marginParams(top = 8))

        myRoundsCard.addView(dashboardContent)
        container.addView(myRoundsCard)
        return container
    }

    private fun buildFeedTab(): LinearLayout {
        val container = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            visibility = View.GONE
        }

        // Sport filter row: Alle / Tennis / BJJ
        val filterRow = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL }
        feedFilterAll = SportyTheme.makeSecondaryButton(this, colors, "Alle").apply {
            id = R.id.feed_filter_all
            setOnClickListener { setFeedFilter(null) }
        }
        feedFilterTennis = SportyTheme.makeSecondaryButton(this, colors, "Tennis").apply {
            id = R.id.feed_filter_tennis
            setOnClickListener { setFeedFilter("tennis") }
        }
        feedFilterBjj = SportyTheme.makeSecondaryButton(this, colors, "BJJ").apply {
            id = R.id.feed_filter_bjj
            setOnClickListener { setFeedFilter("bjj") }
        }
        filterRow.addView(feedFilterAll, LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f).apply { marginEnd = dp(8) })
        filterRow.addView(feedFilterTennis, LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f).apply { marginEnd = dp(8) })
        filterRow.addView(feedFilterBjj, LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f))
        container.addView(filterRow, marginParams(bottom = 14))
        updateFeedFilterButtons()

        feedLoadingRow = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            visibility = View.GONE
            background = SportyTheme.cardBackground(this@MainActivity, colors.white, colors.line)
            setPadding(dp(18), dp(16), dp(18), dp(16))
            addView(ProgressBar(this@MainActivity))
            addView(
                TextView(this@MainActivity).apply {
                    text = "Feed wird geladen …"
                    textSize = 15f
                    setTextColor(colors.muted)
                    setPadding(dp(12), 0, 0, 0)
                },
            )
        }
        container.addView(feedLoadingRow, marginParams(bottom = 12))

        feedErrorCard = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            visibility = View.GONE
            background = SportyTheme.cardBackground(this@MainActivity, colors.alertBg, colors.alertBorder, radiusDp = 14)
            setPadding(dp(14), dp(14), dp(14), dp(14))
        }
        feedErrorText = TextView(this).apply {
            textSize = 14.5f
            setTextColor(colors.alertInk)
            accessibilityLiveRegion = View.ACCESSIBILITY_LIVE_REGION_POLITE
        }
        val feedRetry = SportyTheme.makeSecondaryButton(this, colors, "Erneut versuchen").apply {
            setOnClickListener { loadFeed(showSpinner = true) }
        }
        feedErrorCard.addView(feedErrorText)
        feedErrorCard.addView(feedRetry, marginParams(top = 10))
        container.addView(feedErrorCard, marginParams(bottom = 12))

        feedListContainer = LinearLayout(this).apply {
            id = R.id.feed_list_container
            orientation = LinearLayout.VERTICAL
        }
        container.addView(feedListContainer)
        return container
    }

    private fun buildDiscoverTab(): LinearLayout {
        val container = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            visibility = View.GONE
        }
        val catalogCard = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            background = SportyTheme.cardBackground(this@MainActivity, colors.white, colors.line)
            setPadding(dp(18), dp(18), dp(18), dp(18))
        }
        catalogCard.addView(
            TextView(this).apply {
                text = "Sportarten entdecken"
                textSize = 20f
                setTypeface(typeface, Typeface.BOLD)
                setTextColor(colors.ink)
                accessibilityHeadingIfSupported()
            },
        )
        val search = EditText(this).apply {
            id = R.id.sport_search
            hint = "Sportart suchen"
            isSingleLine = true
            textSize = 15.5f
            setTextColor(colors.ink)
            setHintTextColor(colors.muted)
            background = SportyTheme.cardBackground(this@MainActivity, colors.inputBg, colors.inputBorder, radiusDp = 10)
            setPadding(dp(12), dp(10), dp(12), dp(10))
            minHeight = dp(46)
        }
        sportsResultsText = TextView(this).apply {
            textSize = 13.5f
            setTextColor(colors.muted)
            accessibilityLiveRegion = View.ACCESSIBILITY_LIVE_REGION_POLITE
        }
        sportsListContainer = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        search.addTextChangedListener(object : TextWatcher {
            override fun beforeTextChanged(s: CharSequence?, start: Int, count: Int, after: Int) = Unit
            override fun onTextChanged(s: CharSequence?, start: Int, before: Int, count: Int) {
                showSports(s.toString())
            }
            override fun afterTextChanged(s: Editable?) = Unit
        })
        val website = SportyTheme.makeSecondaryButton(this, colors, "Sporty im Browser öffnen").apply {
            setOnClickListener {
                try {
                    startActivity(Intent(Intent.ACTION_VIEW, Uri.parse("https://sporty-app.de/")))
                } catch (_: ActivityNotFoundException) {
                    Toast.makeText(this@MainActivity, "Kein Browser verfügbar.", Toast.LENGTH_SHORT).show()
                }
            }
        }
        catalogCard.addView(search, marginParams(top = 10))
        catalogCard.addView(sportsResultsText, marginParams(top = 6))
        catalogCard.addView(sportsListContainer, marginParams(top = 8))
        catalogCard.addView(website, marginParams(top = 14))
        container.addView(catalogCard)
        return container
    }

    private fun selectTab(tab: HomeTab) {
        activeTab = tab
        roundsTabView.visibility = if (tab == HomeTab.ROUNDS) View.VISIBLE else View.GONE
        feedTabView.visibility = if (tab == HomeTab.FEED) View.VISIBLE else View.GONE
        discoverTabView.visibility = if (tab == HomeTab.DISCOVER) View.VISIBLE else View.GONE
        refreshButton.visibility = if (tab == HomeTab.DISCOVER) View.INVISIBLE else View.VISIBLE

        styleNavButton(tabRoundsButton, tab == HomeTab.ROUNDS)
        styleNavButton(tabFeedButton, tab == HomeTab.FEED)
        styleNavButton(tabDiscoverButton, tab == HomeTab.DISCOVER)

        if (tab == HomeTab.FEED && currentFeed == null && !loadingFeed) {
            loadFeed(showSpinner = true)
        }
    }

    private fun makeNavButton(label: String, idRes: Int, onClick: () -> Unit): Button = Button(this).apply {
        id = idRes
        text = label
        isAllCaps = false
        textSize = 14f
        setTypeface(typeface, Typeface.BOLD)
        minHeight = dp(44)
        setPadding(dp(8), dp(8), dp(8), dp(8))
        setOnClickListener { onClick() }
    }

    private fun styleNavButton(button: Button, selected: Boolean) {
        if (selected) {
            button.setTextColor(colors.deepInk)
            button.background = SportyTheme.cardBackground(this, colors.deep, colors.deep, radiusDp = 99)
        } else {
            button.setTextColor(colors.muted)
            button.background = SportyTheme.cardBackground(this, colors.white, colors.white, radiusDp = 99)
        }
    }

    private fun setFeedFilter(sport: String?) {
        feedSportFilter = sport
        updateFeedFilterButtons()
        loadFeed(showSpinner = true)
    }

    private fun updateFeedFilterButtons() {
        styleFilterButton(feedFilterAll, feedSportFilter == null)
        styleFilterButton(feedFilterTennis, feedSportFilter == "tennis")
        styleFilterButton(feedFilterBjj, feedSportFilter == "bjj")
    }

    private fun styleFilterButton(button: Button, selected: Boolean) {
        if (selected) {
            button.setTextColor(colors.deepInk)
            button.background = SportyTheme.cardBackground(this, colors.deep, colors.deep, radiusDp = 99)
        } else {
            button.setTextColor(colors.ink)
            button.background = SportyTheme.cardBackground(this, colors.white, colors.line, radiusDp = 99)
        }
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
                    hasLoadedDashboard = true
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

    private fun loadFeed(showSpinner: Boolean) {
        if (loadingFeed) return
        loadingFeed = true
        refreshButton.isEnabled = false
        if (showSpinner) {
            feedLoadingRow.visibility = View.VISIBLE
            feedErrorCard.visibility = View.GONE
        }
        val filter = feedSportFilter

        executor.execute {
            try {
                val posts = apiClient.fetchFeed(filter)
                runOnUiThread {
                    if (isFinishing || isDestroyed) return@runOnUiThread
                    loadingFeed = false
                    currentFeed = posts
                    refreshButton.isEnabled = true
                    feedLoadingRow.visibility = View.GONE
                    feedErrorCard.visibility = View.GONE
                    renderFeed(posts)
                }
            } catch (error: SportyApiException) {
                runOnUiThread {
                    if (isFinishing || isDestroyed) return@runOnUiThread
                    loadingFeed = false
                    refreshButton.isEnabled = true
                    feedLoadingRow.visibility = View.GONE
                    feedErrorText.text = error.message
                    feedErrorCard.visibility = View.VISIBLE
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
                hostedListContainer.addView(makeHostedRow(group), marginParams(top = if (index == 0) 0 else 8))
            }
        }

        requestsListContainer.removeAllViews()
        if (dashboard.requests.isEmpty()) {
            requestsListContainer.addView(
                makeEmptyText("Noch keine Platzanfragen. Öffne einen Sporty-Einladungslink, um mitzuspielen."),
            )
        } else {
            for ((index, request) in dashboard.requests.withIndex()) {
                requestsListContainer.addView(makeRequestRow(request), marginParams(top = if (index == 0) 0 else 8))
            }
        }
    }

    private fun renderFeed(posts: List<FeedPost>) {
        feedListContainer.removeAllViews()
        if (posts.isEmpty()) {
            val emptyCard = LinearLayout(this).apply {
                orientation = LinearLayout.VERTICAL
                background = SportyTheme.cardBackground(this@MainActivity, colors.white, colors.line)
                setPadding(dp(18), dp(18), dp(18), dp(18))
                addView(makeEmptyText("Noch keine Beiträge in diesem Sport-Feed."))
            }
            feedListContainer.addView(emptyCard)
            return
        }

        for ((index, post) in posts.withIndex()) {
            val card = LinearLayout(this).apply {
                orientation = LinearLayout.VERTICAL
                background = SportyTheme.cardBackground(this@MainActivity, colors.white, colors.line)
                setPadding(dp(16), dp(14), dp(16), dp(14))
            }

            val topRow = LinearLayout(this).apply {
                orientation = LinearLayout.HORIZONTAL
                gravity = Gravity.CENTER_VERTICAL
            }
            topRow.addView(
                TextView(this).apply {
                    text = post.author.ifBlank { "Sporty" }
                    textSize = 15f
                    setTypeface(typeface, Typeface.BOLD)
                    setTextColor(colors.ink)
                },
            )
            topRow.addView(View(this), LinearLayout.LayoutParams(0, 1, 1f))
            topRow.addView(
                TextView(this).apply {
                    text = post.sportLabel
                    textSize = 12.5f
                    setTypeface(typeface, Typeface.BOLD)
                    setTextColor(colors.sportColor(post.sport))
                },
            )
            card.addView(topRow)

            if (post.text.isNotBlank()) {
                card.addView(
                    TextView(this).apply {
                        text = post.text
                        textSize = 15f
                        setTextColor(colors.ink)
                    },
                    marginParams(top = 8),
                )
            }

            val round = post.round
            if (round != null) {
                val roundCard = LinearLayout(this).apply {
                    orientation = LinearLayout.VERTICAL
                    isClickable = true
                    isFocusable = true
                    background = SportyTheme.cardBackground(this@MainActivity, colors.soft, colors.line, radiusDp = 13)
                    setPadding(dp(12), dp(10), dp(12), dp(10))
                    setOnClickListener { openRound(round.id) }
                }
                val rTop = LinearLayout(this).apply {
                    orientation = LinearLayout.HORIZONTAL
                    gravity = Gravity.CENTER_VERTICAL
                }
                rTop.addView(
                    TextView(this).apply {
                        text = round.title.ifBlank { "Spielrunde" }
                        textSize = 15.5f
                        setTypeface(typeface, Typeface.BOLD)
                        setTextColor(colors.ink)
                    },
                )
                rTop.addView(View(this), LinearLayout.LayoutParams(0, 1, 1f))
                if (round.state == RoundState.CANCELLED) {
                    rTop.addView(SportyTheme.makeStatusBadge(this, colors, "Abgesagt", StatusTone.NEGATIVE))
                }
                roundCard.addView(rTop)
                roundCard.addView(
                    TextView(this).apply {
                        text = "${RoundFormatter.shortDateAndTime(round.startsAt)} · ${round.venue}"
                        textSize = 13.5f
                        setTextColor(colors.muted)
                    },
                    marginParams(top = 3),
                )
                roundCard.addView(
                    TextView(this).apply {
                        text = "Runde öffnen →"
                        textSize = 13.5f
                        setTypeface(typeface, Typeface.BOLD)
                        setTextColor(colors.deep)
                    },
                    marginParams(top = 6),
                )
                card.addView(roundCard, marginParams(top = 10))
            }

            feedListContainer.addView(card, marginParams(top = if (index == 0) 0 else 10))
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
            background = SportyTheme.cardBackground(this@MainActivity, colors.soft, colors.line, radiusDp = 14)
            setPadding(dp(14), dp(12), dp(14), dp(12))
            setOnClickListener { onClick() }
        }

        val topRow = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
        }
        topRow.addView(
            TextView(this).apply {
                text = sportLabel
                textSize = 12.5f
                setTypeface(typeface, Typeface.BOLD)
                setTextColor(colors.sportColor(sport))
            },
        )
        topRow.addView(View(this), LinearLayout.LayoutParams(0, 1, 1f))
        topRow.addView(SportyTheme.makeStatusBadge(this, colors, badgeLabel, badgeTone))

        card.addView(topRow)
        card.addView(
            TextView(this).apply {
                text = title
                textSize = 16.5f
                setTypeface(typeface, Typeface.BOLD)
                setTextColor(colors.ink)
            },
            marginParams(top = 4),
        )
        card.addView(
            TextView(this).apply {
                text = subtitle
                textSize = 13.5f
                setTextColor(colors.muted)
            },
            marginParams(top = 2),
        )
        return card
    }

    private fun makeEmptyText(copy: String): TextView = TextView(this).apply {
        text = copy
        textSize = 14f
        setTextColor(colors.muted)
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
        val limit = if (query.isBlank()) 12 else 25
        for ((index, sport) in visibleSports.take(limit).withIndex()) {
            val row = TextView(this).apply {
                text = "${sport.label} · ${sport.category}"
                textSize = 14.5f
                setTextColor(colors.ink)
                background = SportyTheme.cardBackground(this@MainActivity, colors.inputBg, colors.line, radiusDp = 10)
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

    private fun marginParams(top: Int = 0, bottom: Int = 0) = SportyTheme.marginParams(this, top, bottom)
    private fun dp(value: Int): Int = SportyTheme.dp(this, value)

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
}
