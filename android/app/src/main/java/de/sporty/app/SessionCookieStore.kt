package de.sporty.app

import android.content.Context
import org.json.JSONObject

interface CookieStore {
    fun cookieHeaderFor(host: String): String?
    fun saveFromHeaders(host: String, setCookieHeaders: List<String>)
    fun clear()
}

class InMemoryCookieStore : CookieStore {
    private val byHost = LinkedHashMap<String, LinkedHashMap<String, String>>()

    @Synchronized
    override fun cookieHeaderFor(host: String): String? {
        val cookies = byHost[host.lowercase()] ?: return null
        if (cookies.isEmpty()) return null
        return cookies.entries.joinToString("; ") { "${it.key}=${it.value}" }
    }

    @Synchronized
    override fun saveFromHeaders(host: String, setCookieHeaders: List<String>) {
        if (setCookieHeaders.isEmpty()) return
        val key = host.lowercase()
        val cookies = byHost.getOrPut(key) { LinkedHashMap() }
        applySetCookies(cookies, setCookieHeaders)
    }

    @Synchronized
    override fun clear() {
        byHost.clear()
    }
}

/**
 * Persists Sporty guest session cookies in app-private SharedPreferences,
 * isolated from the system browser and preserved across app restarts.
 */
class SharedPreferencesCookieStore(context: Context) : CookieStore {
    private val prefs = context.applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

    @Synchronized
    override fun cookieHeaderFor(host: String): String? {
        val cookies = readHostCookies(host.lowercase())
        if (cookies.isEmpty()) return null
        return cookies.entries.joinToString("; ") { "${it.key}=${it.value}" }
    }

    @Synchronized
    override fun saveFromHeaders(host: String, setCookieHeaders: List<String>) {
        if (setCookieHeaders.isEmpty()) return
        val key = host.lowercase()
        val cookies = readHostCookies(key)
        applySetCookies(cookies, setCookieHeaders)
        val json = JSONObject()
        for ((name, value) in cookies) {
            json.put(name, value)
        }
        prefs.edit().putString(KEY_PREFIX + key, json.toString()).apply()
    }

    @Synchronized
    override fun clear() {
        prefs.edit().clear().apply()
    }

    private fun readHostCookies(host: String): LinkedHashMap<String, String> {
        val result = LinkedHashMap<String, String>()
        val raw = prefs.getString(KEY_PREFIX + host, null) ?: return result
        try {
            val json = JSONObject(raw)
            val keys = json.keys()
            while (keys.hasNext()) {
                val name = keys.next()
                result[name] = json.optString(name)
            }
        } catch (_: Exception) {
            // Ignore malformed persisted cookie data and start fresh.
        }
        return result
    }

    companion object {
        private const val PREFS_NAME = "sporty_guest_session"
        private const val KEY_PREFIX = "cookies_"
    }
}

internal fun applySetCookies(target: MutableMap<String, String>, headers: List<String>) {
    for (header in headers) {
        val parts = header.split(';')
        val pair = parts.firstOrNull()?.trim().orEmpty()
        val separator = pair.indexOf('=')
        if (separator <= 0) continue
        val name = pair.substring(0, separator).trim()
        val value = pair.substring(separator + 1).trim()
        val isExpired = parts.drop(1).any { attr ->
            val normalized = attr.trim().lowercase()
            normalized == "max-age=0" || normalized.startsWith("max-age=-")
        }
        if (isExpired || value.isEmpty()) {
            target.remove(name)
        } else {
            target[name] = value
        }
    }
}
