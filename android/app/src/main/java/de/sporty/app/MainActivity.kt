package de.sporty.app

import android.app.Activity
import android.app.AlertDialog
import android.content.ActivityNotFoundException
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.text.Editable
import android.text.TextWatcher
import android.view.WindowInsets
import android.widget.ArrayAdapter
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.ListView
import android.widget.TextView
import android.widget.Toast
import org.json.JSONObject

class MainActivity : Activity() {
    private data class Sport(val label: String, val category: String, val aliases: String) {
        val searchText = listOf(label, category, aliases).joinToString(" ")
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val sports = readSports()
        val content = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            val gutter = (20 * resources.displayMetrics.density).toInt()
            setOnApplyWindowInsetsListener { view, insets ->
                if (android.os.Build.VERSION.SDK_INT >= 30) {
                    val bars = insets.getInsets(WindowInsets.Type.systemBars())
                    view.setPadding(gutter + bars.left, gutter + bars.top, gutter + bars.right, bars.bottom)
                } else {
                    @Suppress("DEPRECATION")
                    view.setPadding(
                        gutter + insets.systemWindowInsetLeft, gutter + insets.systemWindowInsetTop,
                        gutter + insets.systemWindowInsetRight, insets.systemWindowInsetBottom,
                    )
                }
                insets
            }
        }
        val title = TextView(this).apply {
            text = "Sporty"
            textSize = 32f
            accessibilityHeadingIfSupported()
        }
        val search = EditText(this).apply {
            hint = "Sportart suchen"
            isSingleLine = true
            id = R.id.sport_search
        }
        val results = TextView(this).apply {
            accessibilityLiveRegion = TextView.ACCESSIBILITY_LIVE_REGION_POLITE
        }
        val list = ListView(this)
        val adapter = ArrayAdapter<String>(this, android.R.layout.simple_list_item_1)
        list.adapter = adapter
        var visibleSports = sports

        fun showSports(query: String) {
            visibleSports = sports.filter { SportSearch.matches(it.searchText, query) }
            adapter.setNotifyOnChange(false)
            adapter.clear()
            adapter.addAll(visibleSports.map { it.label })
            adapter.notifyDataSetChanged()
            results.text = when (visibleSports.size) {
                0 -> "Keine Sportart gefunden"
                1 -> "1 Sportart"
                else -> "${visibleSports.size} Sportarten"
            }
        }

        search.addTextChangedListener(object : TextWatcher {
            override fun beforeTextChanged(s: CharSequence?, start: Int, count: Int, after: Int) = Unit
            override fun onTextChanged(s: CharSequence?, start: Int, before: Int, count: Int) {
                showSports(s.toString())
            }
            override fun afterTextChanged(s: Editable?) = Unit
        })
        list.setOnItemClickListener { _, _, position, _ ->
            val sport = visibleSports[position]
            AlertDialog.Builder(this)
                .setTitle(sport.label)
                .setMessage(sport.category)
                .setPositiveButton("OK", null)
                .show()
        }
        val openInvite = Button(this).apply {
            id = R.id.open_invite_button
            text = "Einladung öffnen"
            setOnClickListener { promptForInviteLink() }
        }
        val lastRoundButton = Button(this).apply {
            id = R.id.last_round_button
            text = "Letzte Runde öffnen"
            setOnClickListener {
                val lastId = RoundDetailActivity.getLastRoundId(this@MainActivity)
                if (lastId != null) {
                    startActivity(RoundDetailActivity.createIntent(this@MainActivity, lastId))
                }
            }
        }
        val website = Button(this).apply {
            text = "Sporty im Browser öffnen"
            setOnClickListener {
                try {
                    startActivity(Intent(Intent.ACTION_VIEW, Uri.parse("https://sporty-app.de/")))
                } catch (_: ActivityNotFoundException) {
                    Toast.makeText(this@MainActivity, "Kein Browser verfügbar.", Toast.LENGTH_SHORT).show()
                }
            }
        }
        content.addView(title)
        content.addView(openInvite)
        content.addView(lastRoundButton)
        content.addView(search)
        content.addView(results)
        content.addView(list, LinearLayout.LayoutParams(-1, 0, 1f))
        content.addView(website)
        setContentView(content)
        content.requestApplyInsets()
        updateLastRoundButton(lastRoundButton)
        showSports("")
    }

    override fun onResume() {
        super.onResume()
        findViewById<Button>(R.id.last_round_button)?.let { updateLastRoundButton(it) }
    }

    private fun updateLastRoundButton(button: Button) {
        val lastId = RoundDetailActivity.getLastRoundId(this)
        button.visibility = if (lastId != null) android.view.View.VISIBLE else android.view.View.GONE
    }

    private fun promptForInviteLink() {
        val input = EditText(this).apply {
            hint = "https://sporty-app.de/r/…"
            isSingleLine = true
            inputType = android.text.InputType.TYPE_CLASS_TEXT or android.text.InputType.TYPE_TEXT_VARIATION_URI
        }
        AlertDialog.Builder(this)
            .setTitle("Einladung öffnen")
            .setMessage("Füge einen Sporty-Einladungslink ein.")
            .setView(input)
            .setNegativeButton("Abbrechen", null)
            .setPositiveButton("Öffnen") { _, _ ->
                val roundId = RoundLinkParser.parseRoundId(input.text.toString())
                if (roundId != null) {
                    startActivity(RoundDetailActivity.createIntent(this, roundId))
                } else {
                    Toast.makeText(this, "Bitte einen gültigen Sporty-Einladungslink einfügen.", Toast.LENGTH_LONG).show()
                }
            }
            .show()
    }

    private fun TextView.accessibilityHeadingIfSupported() {
        if (android.os.Build.VERSION.SDK_INT >= 28) isAccessibilityHeading = true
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
