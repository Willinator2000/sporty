package de.sporty.app

import android.app.Activity
import android.app.DatePickerDialog
import android.app.TimePickerDialog
import android.content.Context
import android.content.Intent
import android.content.pm.ApplicationInfo
import android.graphics.Typeface
import android.os.Build
import android.os.Bundle
import android.text.InputType
import android.view.Gravity
import android.view.View
import android.view.WindowInsets
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import java.time.LocalDate
import java.time.LocalTime
import java.time.ZoneId
import java.time.ZonedDateTime
import java.time.format.DateTimeFormatter
import java.util.Locale
import java.util.concurrent.Executors

class CreateRoundActivity : Activity() {
    private val executor = Executors.newSingleThreadExecutor()
    private val berlinZone: ZoneId = ZoneId.of("Europe/Berlin")
    private val dateDisplayFmt = DateTimeFormatter.ofPattern("EEE, d. MMM yyyy", Locale.GERMANY)
    private val timeDisplayFmt = DateTimeFormatter.ofPattern("HH:mm", Locale.GERMANY)

    private lateinit var colors: SportyColors
    private lateinit var apiClient: SportyApiClient
    private var baseUrl: String = SportyApiClient.PRODUCTION_BASE_URL

    private var followUpGroupId: String? = null
    private var followUpGroupTitle: String? = null
    private var selectedSport: String = "tennis"
    private var selectedDate: LocalDate = LocalDate.now(berlinZone).plusDays(1)
    private var selectedTime: LocalTime = LocalTime.of(18, 0)
    private var optionsExpanded = false
    private var busy = false

    private lateinit var tennisButton: Button
    private lateinit var bjjButton: Button
    private lateinit var dateButton: Button
    private lateinit var timeButton: Button
    private lateinit var venueInput: EditText
    private lateinit var addressInput: EditText
    private lateinit var hostNameInput: EditText
    private lateinit var capacityInput: EditText

    private lateinit var optionsToggle: Button
    private lateinit var optionsContainer: LinearLayout
    private lateinit var titleInput: EditText
    private lateinit var levelInput: EditText
    private lateinit var durationInput: EditText
    private lateinit var costInput: EditText

    private lateinit var errorText: TextView
    private lateinit var submitButton: Button

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        colors = SportyTheme.colors(this)
        SportyTheme.configureSystemBars(this, colors)

        baseUrl = resolveBaseUrl(intent)
        apiClient = SportyApiClient(SharedPreferencesCookieStore(this), baseUrl)

        followUpGroupId = intent.getStringExtra(EXTRA_GROUP_ID)?.takeIf { it.isNotBlank() }
        followUpGroupTitle = intent.getStringExtra(EXTRA_GROUP_TITLE)?.takeIf { it.isNotBlank() }
        selectedSport = if (intent.getStringExtra(EXTRA_SPORT) == "bjj") "bjj" else "tennis"

        val defaultStart = ZonedDateTime.now(berlinZone).plusDays(1).withHour(18).withMinute(0)
        selectedDate = defaultStart.toLocalDate()
        selectedTime = defaultStart.toLocalTime()

        buildUi()
        prefillFromIntent()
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
        val isFollowUp = followUpGroupId != null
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
        val backButton = SportyTheme.makeSecondaryButton(this, colors, "← Zurück").apply {
            setOnClickListener { finish() }
        }
        topBar.addView(backButton)
        root.addView(topBar, margin(bottom = 14))

        val heading = TextView(this).apply {
            text = if (isFollowUp) "Nächsten Termin planen" else "Runde erstellen"
            textSize = 26f
            setTypeface(typeface, Typeface.BOLD)
            setTextColor(colors.ink)
            if (Build.VERSION.SDK_INT >= 28) isAccessibilityHeading = true
        }
        val subtitle = TextView(this).apply {
            text = if (isFollowUp) {
                "Neuer Termin für „${followUpGroupTitle ?: "deine Gruppe"}“ (${formatSportLabel(selectedSport)})."
            } else {
                "Trag den vereinbarten Termin ein und teile danach direkt den Einladungslink."
            }
            textSize = 14.5f
            setTextColor(colors.muted)
        }
        root.addView(heading)
        root.addView(subtitle, margin(top = 4, bottom = 14))

        // Main form card (required fields first)
        val formCard = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            background = SportyTheme.cardBackground(this@CreateRoundActivity, colors.white, colors.line)
            setPadding(dp(18), dp(18), dp(18), dp(18))
        }

        if (!isFollowUp) {
            formCard.addView(makeFieldLabel("Sportart"))
            val sportRow = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL }
            tennisButton = SportyTheme.makeSecondaryButton(this, colors, "Tennis").apply {
                id = R.id.create_sport_tennis
                setOnClickListener { selectSport("tennis") }
            }
            bjjButton = SportyTheme.makeSecondaryButton(this, colors, "Brazilian Jiu-Jitsu").apply {
                id = R.id.create_sport_bjj
                setOnClickListener { selectSport("bjj") }
            }
            sportRow.addView(
                tennisButton,
                LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f).apply { marginEnd = dp(8) },
            )
            sportRow.addView(
                bjjButton,
                LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f),
            )
            formCard.addView(sportRow, margin(top = 6, bottom = 12))
            updateSportButtons()
        }

        formCard.addView(makeFieldLabel("Start in Berliner Zeit"))
        val dateTimeRow = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL }
        dateButton = SportyTheme.makeSecondaryButton(this, colors, dateDisplayFmt.format(selectedDate)).apply {
            id = R.id.create_date_button
            setOnClickListener { openDatePicker() }
        }
        timeButton = SportyTheme.makeSecondaryButton(this, colors, "${timeDisplayFmt.format(selectedTime)} Uhr").apply {
            id = R.id.create_time_button
            setOnClickListener { openTimePicker() }
        }
        dateTimeRow.addView(
            dateButton,
            LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1.3f).apply { marginEnd = dp(8) },
        )
        dateTimeRow.addView(
            timeButton,
            LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 0.9f),
        )
        formCard.addView(dateTimeRow, margin(top = 6, bottom = 12))

        formCard.addView(makeFieldLabel("Sportstätte"))
        venueInput = makeTextInput("z. B. TC Tiergarten", InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_CAP_WORDS).apply {
            id = R.id.create_venue_input
        }
        formCard.addView(venueInput, margin(top = 6, bottom = 12))

        formCard.addView(makeFieldLabel("Adresse der Sportstätte"))
        addressInput = makeTextInput("Straße, Hausnummer, Berlin", InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_CAP_WORDS).apply {
            id = R.id.create_address_input
        }
        formCard.addView(addressInput, margin(top = 6, bottom = 12))

        if (!isFollowUp) {
            formCard.addView(makeFieldLabel("Dein Anzeigename"))
            hostNameInput = makeTextInput("z. B. Willem", InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_CAP_WORDS).apply {
                id = R.id.create_host_name_input
            }
            formCard.addView(hostNameInput, margin(top = 6, bottom = 12))
        } else {
            hostNameInput = EditText(this)
        }

        formCard.addView(makeFieldLabel("Plätze für Gäste"))
        capacityInput = makeTextInput("2", InputType.TYPE_CLASS_NUMBER).apply {
            id = R.id.create_capacity_input
            setText("2")
        }
        formCard.addView(capacityInput, margin(top = 6, bottom = 14))

        // Collapsed optional section
        optionsToggle = SportyTheme.makeSecondaryButton(this, colors, "Weitere Angaben (Optional) ▾").apply {
            id = R.id.create_options_toggle
            setOnClickListener { toggleOptions() }
        }
        formCard.addView(optionsToggle, margin(bottom = 10))

        optionsContainer = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            visibility = View.GONE
            background = SportyTheme.cardBackground(this@CreateRoundActivity, colors.soft, colors.line, radiusDp = 14)
            setPadding(dp(14), dp(12), dp(14), dp(14))
        }

        titleInput = makeTextInput("Standard: Tennisrunde", InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_CAP_SENTENCES).apply {
            id = R.id.create_title_input
        }
        if (!isFollowUp) {
            optionsContainer.addView(makeFieldLabel("Titel der Runde"))
            optionsContainer.addView(titleInput, margin(top = 6, bottom = 12))
        }

        optionsContainer.addView(makeFieldLabel("Spielniveau oder Gürtel"))
        levelInput = makeTextInput("z. B. Anfänger oder LK 18–23", InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_CAP_SENTENCES).apply {
            id = R.id.create_level_input
        }
        optionsContainer.addView(levelInput, margin(top = 6, bottom = 12))

        optionsContainer.addView(makeFieldLabel("Dauer in Minuten"))
        durationInput = makeTextInput("90", InputType.TYPE_CLASS_NUMBER).apply {
            id = R.id.create_duration_input
            setText("90")
        }
        optionsContainer.addView(durationInput, margin(top = 6, bottom = 12))

        optionsContainer.addView(makeFieldLabel("Kosten pro Person in €"))
        costInput = makeTextInput("0", InputType.TYPE_CLASS_NUMBER or InputType.TYPE_NUMBER_FLAG_DECIMAL).apply {
            id = R.id.create_cost_input
            setText("0")
        }
        optionsContainer.addView(costInput, margin(top = 6))
        formCard.addView(optionsContainer, margin(bottom = 12))

        errorText = TextView(this).apply {
            visibility = View.GONE
            textSize = 14f
            setTextColor(colors.alertInk)
            background = SportyTheme.cardBackground(this@CreateRoundActivity, colors.alertBg, colors.alertBorder, radiusDp = 12)
            setPadding(dp(12), dp(10), dp(12), dp(10))
            accessibilityLiveRegion = View.ACCESSIBILITY_LIVE_REGION_POLITE
        }
        formCard.addView(errorText, margin(bottom = 12))

        submitButton = SportyTheme.makePrimaryButton(
            this,
            colors,
            if (isFollowUp) "Termin einstellen" else "Runde erstellen",
        ).apply {
            id = R.id.create_submit_button
            setOnClickListener { submit() }
        }
        formCard.addView(submitButton)

        val hint = TextView(this).apply {
            text = "Nach dem Speichern kannst du direkt den Einladungslink teilen."
            textSize = 13f
            setTextColor(colors.muted)
        }
        formCard.addView(hint, margin(top = 10))

        root.addView(formCard)
        scroll.addView(root)
        setContentView(scroll)
        root.requestApplyInsets()
    }

    private fun prefillFromIntent() {
        intent.getStringExtra(EXTRA_VENUE)?.let { if (it.isNotBlank()) venueInput.setText(it) }
        intent.getStringExtra(EXTRA_ADDRESS)?.let { if (it.isNotBlank()) addressInput.setText(it) }
        intent.getStringExtra(EXTRA_LEVEL)?.let { if (it.isNotBlank()) levelInput.setText(it) }
        val cap = intent.getIntExtra(EXTRA_CAPACITY, 0)
        if (cap in 1..40) capacityInput.setText(cap.toString())
        val dur = intent.getIntExtra(EXTRA_DURATION, 0)
        if (dur in 15..360) durationInput.setText(dur.toString())
        val costCents = intent.getIntExtra(EXTRA_COST_CENTS, -1)
        if (costCents >= 0) {
            costInput.setText(if (costCents == 0) "0" else String.format(Locale.GERMANY, "%.2f", costCents / 100.0))
        }
        updatePlaceholders()
    }

    private fun selectSport(sport: String) {
        selectedSport = sport
        updateSportButtons()
        updatePlaceholders()
    }

    private fun updateSportButtons() {
        if (!::tennisButton.isInitialized) return
        val tennisSelected = selectedSport == "tennis"
        styleSportToggle(tennisButton, tennisSelected, colors.tennis)
        styleSportToggle(bjjButton, !tennisSelected, colors.bjj)
    }

    private fun styleSportToggle(button: Button, selected: Boolean, accentColor: Int) {
        if (selected) {
            button.setTextColor(colors.deepInk)
            button.background = SportyTheme.cardBackground(this, colors.deep, accentColor, radiusDp = 12)
        } else {
            button.setTextColor(colors.ink)
            button.background = SportyTheme.cardBackground(this, colors.soft, colors.line, radiusDp = 12)
        }
    }

    private fun updatePlaceholders() {
        val isBjj = selectedSport == "bjj"
        venueInput.hint = if (isBjj) "Name des Gyms oder Dojos" else "Name des Vereins oder Tennisplatzes"
        titleInput.hint = if (isBjj) "Standard: BJJ-Runde" else "Standard: Tennisrunde"
        levelInput.hint = if (isBjj) "z. B. Weiß- und Blaugurt" else "z. B. Anfänger oder LK 18–23"
    }

    private fun toggleOptions() {
        optionsExpanded = !optionsExpanded
        optionsContainer.visibility = if (optionsExpanded) View.VISIBLE else View.GONE
        optionsToggle.text = if (optionsExpanded) "Weitere Angaben (Optional) ▴" else "Weitere Angaben (Optional) ▾"
    }

    private fun openDatePicker() {
        DatePickerDialog(
            this,
            { _, year, month, dayOfMonth ->
                selectedDate = LocalDate.of(year, month + 1, dayOfMonth)
                dateButton.text = dateDisplayFmt.format(selectedDate)
            },
            selectedDate.year,
            selectedDate.monthValue - 1,
            selectedDate.dayOfMonth,
        ).show()
    }

    private fun openTimePicker() {
        TimePickerDialog(
            this,
            { _, hourOfDay, minute ->
                selectedTime = LocalTime.of(hourOfDay, minute)
                timeButton.text = "${timeDisplayFmt.format(selectedTime)} Uhr"
            },
            selectedTime.hour,
            selectedTime.minute,
            true,
        ).show()
    }

    private fun submit() {
        if (busy) return
        val isFollowUp = followUpGroupId != null
        val input = CreateRoundInput(
            sport = selectedSport,
            date = selectedDate,
            time = selectedTime,
            venue = venueInput.text.toString(),
            address = addressInput.text.toString(),
            hostName = hostNameInput.text.toString(),
            capacityText = capacityInput.text.toString(),
            title = titleInput.text.toString(),
            level = levelInput.text.toString(),
            durationText = durationInput.text.toString(),
            costEuroText = costInput.text.toString(),
            isFollowUp = isFollowUp,
        )
        val built = CreateRoundPayloadBuilder.build(input)
        val payload = built.getOrElse { err ->
            showError(err.message ?: "Bitte prüfe deine Eingaben.")
            return
        }

        clearError()
        setBusy(true)
        val groupId = followUpGroupId

        executor.execute {
            try {
                val roundId = if (groupId != null) {
                    apiClient.createFollowUpRound(groupId, payload)
                } else {
                    apiClient.createGroupAndRound(payload)
                }
                runOnUiThread {
                    if (isFinishing || isDestroyed) return@runOnUiThread
                    val override = if (baseUrl != SportyApiClient.PRODUCTION_BASE_URL) baseUrl else null
                    val detailIntent = RoundDetailActivity.createIntent(
                        context = this,
                        roundId = roundId,
                        baseUrlOverride = override,
                        justCreated = true,
                    )
                    startActivity(detailIntent)
                    finish()
                }
            } catch (error: SportyApiException) {
                runOnUiThread {
                    if (isFinishing || isDestroyed) return@runOnUiThread
                    setBusy(false)
                    showError(error.message)
                }
            }
        }
    }

    private fun setBusy(isBusy: Boolean) {
        busy = isBusy
        submitButton.isEnabled = !isBusy
        submitButton.text = when {
            isBusy -> "Wird gespeichert …"
            followUpGroupId != null -> "Termin einstellen"
            else -> "Runde erstellen"
        }
    }

    private fun showError(message: String) {
        errorText.text = message
        errorText.visibility = View.VISIBLE
    }

    private fun clearError() {
        errorText.text = ""
        errorText.visibility = View.GONE
    }

    private fun makeFieldLabel(label: String): TextView = TextView(this).apply {
        text = label
        textSize = 14.5f
        setTypeface(typeface, Typeface.BOLD)
        setTextColor(colors.ink)
    }

    private fun makeTextInput(placeholder: String, type: Int): EditText = EditText(this).apply {
        hint = placeholder
        isSingleLine = true
        inputType = type
        textSize = 16f
        setTextColor(colors.ink)
        setHintTextColor(colors.muted)
        background = SportyTheme.cardBackground(this@CreateRoundActivity, colors.inputBg, colors.inputBorder, radiusDp = 10)
        setPadding(dp(12), dp(12), dp(12), dp(12))
        minHeight = dp(48)
    }

    private fun dp(value: Int): Int = SportyTheme.dp(this, value)
    private fun margin(top: Int = 0, bottom: Int = 0) = SportyTheme.marginParams(this, top, bottom)

    companion object {
        private const val EXTRA_GROUP_ID = "de.sporty.app.EXTRA_GROUP_ID"
        private const val EXTRA_GROUP_TITLE = "de.sporty.app.EXTRA_GROUP_TITLE"
        private const val EXTRA_SPORT = "de.sporty.app.EXTRA_SPORT"
        private const val EXTRA_VENUE = "de.sporty.app.EXTRA_VENUE"
        private const val EXTRA_ADDRESS = "de.sporty.app.EXTRA_ADDRESS"
        private const val EXTRA_LEVEL = "de.sporty.app.EXTRA_LEVEL"
        private const val EXTRA_CAPACITY = "de.sporty.app.EXTRA_CAPACITY"
        private const val EXTRA_DURATION = "de.sporty.app.EXTRA_DURATION"
        private const val EXTRA_COST_CENTS = "de.sporty.app.EXTRA_COST_CENTS"

        fun createNewIntent(context: Context, baseUrlOverride: String? = null): Intent =
            Intent(context, CreateRoundActivity::class.java).apply {
                if (!baseUrlOverride.isNullOrBlank()) {
                    putExtra(RoundDetailActivity.EXTRA_BASE_URL, baseUrlOverride)
                }
            }

        fun createFollowUpIntent(context: Context, detail: RoundDetail, baseUrlOverride: String? = null): Intent =
            Intent(context, CreateRoundActivity::class.java).apply {
                putExtra(EXTRA_GROUP_ID, detail.group.id)
                putExtra(EXTRA_GROUP_TITLE, detail.group.title)
                putExtra(EXTRA_SPORT, detail.group.sport)
                putExtra(EXTRA_VENUE, detail.round.venue)
                putExtra(EXTRA_ADDRESS, detail.round.address)
                putExtra(EXTRA_LEVEL, detail.round.level)
                putExtra(EXTRA_CAPACITY, detail.round.capacity)
                putExtra(EXTRA_DURATION, detail.round.durationMinutes)
                putExtra(EXTRA_COST_CENTS, detail.round.costCents)
                if (!baseUrlOverride.isNullOrBlank()) {
                    putExtra(RoundDetailActivity.EXTRA_BASE_URL, baseUrlOverride)
                }
            }
    }
}
