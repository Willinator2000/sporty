package de.sporty.app

import android.app.Activity
import android.content.Context
import android.content.res.Configuration
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.view.WindowInsetsController
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView

data class SportyColors(
    val isDark: Boolean,
    val paper: Int,
    val white: Int,
    val ink: Int,
    val muted: Int,
    val deep: Int,
    val deepInk: Int,
    val soft: Int,
    val line: Int,
    val location: Int,
    val tennis: Int,
    val bjj: Int,
    val inputBg: Int,
    val inputBorder: Int,
    val posBg: Int,
    val posBorder: Int,
    val posInk: Int,
    val waitBg: Int,
    val waitBorder: Int,
    val waitInk: Int,
    val negBg: Int,
    val negBorder: Int,
    val negInk: Int,
    val alertBg: Int,
    val alertBorder: Int,
    val alertInk: Int,
) {
    fun sportColor(sport: String): Int = when (sport.lowercase()) {
        "tennis" -> tennis
        "bjj" -> bjj
        else -> location
    }

    fun statusColors(tone: StatusTone): Triple<Int, Int, Int> = when (tone) {
        StatusTone.POSITIVE -> Triple(posBg, posBorder, posInk)
        StatusTone.WAITING -> Triple(waitBg, waitBorder, waitInk)
        StatusTone.NEGATIVE -> Triple(negBg, negBorder, negInk)
        StatusTone.NEUTRAL -> Triple(soft, line, ink)
    }
}

object SportyTheme {
    private val LIGHT = SportyColors(
        isDark = false,
        paper = Color.parseColor("#F4F6F1"),
        white = Color.parseColor("#FFFFFF"),
        ink = Color.parseColor("#172620"),
        muted = Color.parseColor("#52635A"),
        deep = Color.parseColor("#122B24"),
        deepInk = Color.parseColor("#FFFFFF"),
        soft = Color.parseColor("#EEF3EB"),
        line = Color.parseColor("#D7E1D7"),
        location = Color.parseColor("#476D57"),
        tennis = Color.parseColor("#9A451E"),
        bjj = Color.parseColor("#2D4775"),
        inputBg = Color.parseColor("#FBFCFA"),
        inputBorder = Color.parseColor("#B9C9BD"),
        posBg = Color.parseColor("#E8F4E3"),
        posBorder = Color.parseColor("#B4DCAB"),
        posInk = Color.parseColor("#175035"),
        waitBg = Color.parseColor("#F7F0DB"),
        waitBorder = Color.parseColor("#DEC896"),
        waitInk = Color.parseColor("#5A410F"),
        negBg = Color.parseColor("#FAE4E0"),
        negBorder = Color.parseColor("#E5B7B0"),
        negInk = Color.parseColor("#782421"),
        alertBg = Color.parseColor("#FFF0EF"),
        alertBorder = Color.parseColor("#FFD1CF"),
        alertInk = Color.parseColor("#7E2928"),
    )

    private val DARK = SportyColors(
        isDark = true,
        paper = Color.parseColor("#121614"),
        white = Color.parseColor("#1A211E"),
        ink = Color.parseColor("#EEF3EF"),
        muted = Color.parseColor("#B0C0B7"),
        deep = Color.parseColor("#E6EFE8"),
        deepInk = Color.parseColor("#10211B"),
        soft = Color.parseColor("#232D28"),
        line = Color.parseColor("#313F38"),
        location = Color.parseColor("#9BC4AD"),
        tennis = Color.parseColor("#F0AD92"),
        bjj = Color.parseColor("#9DB8E8"),
        inputBg = Color.parseColor("#151B18"),
        inputBorder = Color.parseColor("#3D4D45"),
        posBg = Color.parseColor("#1A3024"),
        posBorder = Color.parseColor("#355E47"),
        posInk = Color.parseColor("#CDECD8"),
        waitBg = Color.parseColor("#332A17"),
        waitBorder = Color.parseColor("#635128"),
        waitInk = Color.parseColor("#F3D796"),
        negBg = Color.parseColor("#351C1B"),
        negBorder = Color.parseColor("#6D3735"),
        negInk = Color.parseColor("#FFD5D1"),
        alertBg = Color.parseColor("#361C1B"),
        alertBorder = Color.parseColor("#6D3432"),
        alertInk = Color.parseColor("#FFD1CE"),
    )

    fun colors(context: Context): SportyColors {
        val nightMode = context.resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK
        return if (nightMode == Configuration.UI_MODE_NIGHT_YES) DARK else LIGHT
    }

    fun configureSystemBars(activity: Activity, colors: SportyColors) {
        if (Build.VERSION.SDK_INT >= 30) {
            activity.window.decorView.post {
                val mask = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS or
                    WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS
                val value = if (colors.isDark) 0 else mask
                activity.window.insetsController?.setSystemBarsAppearance(value, mask)
            }
        }
    }

    fun dp(context: Context, value: Int): Int = (value * context.resources.displayMetrics.density).toInt()

    fun cardBackground(context: Context, fillColor: Int, strokeColor: Int, radiusDp: Int = 18): GradientDrawable =
        GradientDrawable().apply {
            setColor(fillColor)
            setStroke(dp(context, 1), strokeColor)
            cornerRadius = dp(context, radiusDp).toFloat()
        }

    fun marginParams(context: Context, top: Int = 0, bottom: Int = 0): LinearLayout.LayoutParams =
        LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT,
            LinearLayout.LayoutParams.WRAP_CONTENT,
        ).apply {
            topMargin = dp(context, top)
            bottomMargin = dp(context, bottom)
        }

    fun makePrimaryButton(context: Context, colors: SportyColors, label: String): Button = Button(context).apply {
        text = label
        isAllCaps = false
        textSize = 16f
        setTypeface(typeface, Typeface.BOLD)
        setTextColor(colors.deepInk)
        background = cardBackground(context, colors.deep, colors.deep, radiusDp = 13)
        minHeight = dp(context, 48)
        setPadding(dp(context, 16), dp(context, 10), dp(context, 16), dp(context, 10))
    }

    fun makeSecondaryButton(context: Context, colors: SportyColors, label: String): Button = Button(context).apply {
        text = label
        isAllCaps = false
        textSize = 14.5f
        setTypeface(typeface, Typeface.BOLD)
        setTextColor(colors.deep)
        background = cardBackground(context, colors.soft, colors.line, radiusDp = 12)
        minHeight = dp(context, 44)
        setPadding(dp(context, 14), dp(context, 8), dp(context, 14), dp(context, 8))
    }

    fun makeStatusBadge(context: Context, colors: SportyColors, label: String, tone: StatusTone): TextView {
        val (bg, border, ink) = if (tone == StatusTone.NEUTRAL) {
            Triple(colors.white, colors.line, colors.muted)
        } else {
            colors.statusColors(tone)
        }
        return TextView(context).apply {
            text = label
            textSize = 12.5f
            setTypeface(typeface, Typeface.BOLD)
            setTextColor(ink)
            background = cardBackground(context, bg, border, radiusDp = 99)
            setPadding(dp(context, 10), dp(context, 4), dp(context, 10), dp(context, 4))
        }
    }
}
