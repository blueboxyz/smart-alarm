package com.smartalarm

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import org.json.JSONArray
import org.json.JSONObject
import java.util.Calendar

object Task {
    const val MATH = 0
    const val SHAKE = 1
    const val TYPING = 2
    const val MEMORY = 3
    const val TAP = 4
    const val WALK = 5
    const val QR = 6
    const val JOURNAL = 7
    const val MIX = 8

    val all = listOf(MATH, SHAKE, TYPING, MEMORY, TAP, WALK, QR, JOURNAL, MIX)
    val checkChoices = listOf(MATH, TYPING, MEMORY, TAP, SHAKE)
    val mixPool = listOf(MATH, SHAKE, TYPING, MEMORY, TAP, WALK)
    val usesDifficulty = setOf(MATH, MEMORY, TAP, MIX)

    fun name(t: Int) = when (t) {
        MATH -> "Math"
        SHAKE -> "Shake"
        TYPING -> "Type a phrase"
        MEMORY -> "Memory"
        TAP -> "Tap targets"
        WALK -> "Walk"
        QR -> "Scan a code"
        JOURNAL -> "Dream journal"
        else -> "Mix"
    }

    fun blurb(t: Int) = when (t) {
        MATH -> "Solve math problems on a keypad."
        SHAKE -> "Shake your phone hard, again and again."
        TYPING -> "Type a phrase exactly."
        MEMORY -> "Watch tiles flash, then repeat the pattern."
        TAP -> "Hit the dot every time it jumps."
        WALK -> "Get up and take steps around the room."
        QR -> "Scan a code you put somewhere away from bed, like the bathroom."
        JOURNAL -> "Write down your dream before it fades."
        else -> "A random task each time."
    }
}

object Sounds {
    val builtins = listOf("Beacon", "Rising", "Pulse", "Chime", "Melody (science pick)")
    const val DEFAULT = "builtin:4"
    fun isBuiltin(spec: String) = spec.startsWith("builtin:")
    fun label(a: Alarm): String =
        if (isBuiltin(a.sound)) builtins.getOrElse(a.sound.removePrefix("builtin:").toIntOrNull() ?: 0) { "Beacon" }
        else a.soundName.ifBlank { "Phone tone" }
}

val VIBRATIONS = listOf("Off", "Steady", "Pulse", "Heartbeat")
val DIFFICULTIES = listOf("Easy", "Medium", "Hard")
val DAY_ORDER = listOf(
    Calendar.MONDAY, Calendar.TUESDAY, Calendar.WEDNESDAY, Calendar.THURSDAY,
    Calendar.FRIDAY, Calendar.SATURDAY, Calendar.SUNDAY,
)
val DAY_LETTER = mapOf(
    Calendar.MONDAY to "M", Calendar.TUESDAY to "T", Calendar.WEDNESDAY to "W", Calendar.THURSDAY to "T",
    Calendar.FRIDAY to "F", Calendar.SATURDAY to "S", Calendar.SUNDAY to "S",
)
val DAY_SHORT = mapOf(
    Calendar.MONDAY to "Mon", Calendar.TUESDAY to "Tue", Calendar.WEDNESDAY to "Wed", Calendar.THURSDAY to "Thu",
    Calendar.FRIDAY to "Fri", Calendar.SATURDAY to "Sat", Calendar.SUNDAY to "Sun",
)
val WEEKDAYS = setOf(Calendar.MONDAY, Calendar.TUESDAY, Calendar.WEDNESDAY, Calendar.THURSDAY, Calendar.FRIDAY)
val WEEKEND = setOf(Calendar.SATURDAY, Calendar.SUNDAY)
val EVERY_DAY = DAY_ORDER.toSet()

data class Alarm(
    val id: Int,
    val hour: Int = 7,
    val minute: Int = 0,
    val label: String = "",
    val enabled: Boolean = true,
    val days: Set<Int> = WEEKDAYS,
    val task: Int = Task.MATH,
    val taskCount: Int = 3,
    val difficulty: Int = 1,
    val shakeCount: Int = 30,
    val phrase: String = "",
    val journalChars: Int = 150,
    val steps: Int = 30,
    val qrCode: String = "",
    val checks: List<Int> = listOf(5),
    val checkTask: Int = Task.MATH,
    val sound: String = Sounds.DEFAULT,
    val soundName: String = "",
    val ramp: Boolean = true,
    val vibration: Int = 1,
    val volume: Int = 100,
    val snooze: Boolean = true,
    /** Minutes of simulated sunrise on the screen before the alarm (0 = off). */
    val sunrise: Int = 15,
    /** Minutes before the alarm in which movement (lighter sleep) triggers it early (0 = off). */
    val smartWindow: Int = 0,
) {
    /** How long before the set time the gentle pre-wake phase starts. */
    fun lead(): Int = maxOf(sunrise, smartWindow)

    fun daysLabel(): String = when {
        days.isEmpty() -> "Once"
        days.size == 7 -> "Every day"
        days == WEEKDAYS -> "Weekdays"
        days == WEEKEND -> "Weekends"
        else -> DAY_ORDER.filter { it in days }.joinToString(" ") { DAY_SHORT.getValue(it) }
    }

    fun taskLabel() = "${Task.name(task)} ×$taskCount"

    fun checksLabel() = when (checks.size) {
        0 -> "No checks"
        1 -> "1 check"
        else -> "${checks.size} checks"
    }

    fun toJson(): JSONObject = JSONObject().apply {
        put("id", id); put("hour", hour); put("minute", minute); put("label", label)
        put("enabled", enabled); put("days", JSONArray(days.toList())); put("task", task)
        put("taskCount", taskCount); put("difficulty", difficulty); put("shakeCount", shakeCount)
        put("phrase", phrase); put("journalChars", journalChars); put("steps", steps)
        put("qrCode", qrCode); put("checks", JSONArray(checks)); put("checkTask", checkTask)
        put("sound", sound); put("soundName", soundName); put("ramp", ramp)
        put("vibration", vibration); put("volume", volume); put("snooze", snooze)
        put("sunrise", sunrise); put("smartWindow", smartWindow)
    }

    companion object {
        private fun ints(arr: JSONArray) = (0 until arr.length()).map { arr.getInt(it) }

        fun fromJson(o: JSONObject): Alarm {
            val days = o.optJSONArray("days")?.let { ints(it).toSet() } ?: EVERY_DAY
            val checks = o.optJSONArray("checks")?.let { ints(it) }
                ?: o.optInt("checkMinutes", 5).let { if (it > 0) listOf(it) else emptyList() }
            return Alarm(
                id = o.getInt("id"),
                hour = o.optInt("hour", 7),
                minute = o.optInt("minute", 0),
                label = o.optString("label", ""),
                enabled = o.optBoolean("enabled", true),
                days = days,
                task = o.optInt("task", Task.MATH),
                taskCount = o.optInt("taskCount", 3),
                difficulty = o.optInt("difficulty", 1),
                shakeCount = o.optInt("shakeCount", 30),
                phrase = o.optString("phrase", ""),
                journalChars = o.optInt("journalChars", 150),
                steps = o.optInt("steps", 30),
                qrCode = o.optString("qrCode", ""),
                checks = checks,
                checkTask = o.optInt("checkTask", Task.MATH),
                sound = o.optString("sound", "builtin:0"),
                soundName = o.optString("soundName", ""),
                ramp = o.optBoolean("ramp", true),
                vibration = o.optInt("vibration", 1),
                volume = o.optInt("volume", 100),
                snooze = o.optBoolean("snooze", true),
                sunrise = o.optInt("sunrise", 0),
                smartWindow = o.optInt("smartWindow", 0),
            )
        }
    }
}

fun clock(ctx: Context, hour: Int, minute: Int): String {
    val c = Calendar.getInstance().apply {
        set(Calendar.HOUR_OF_DAY, hour)
        set(Calendar.MINUTE, minute)
    }
    return android.text.format.DateFormat.getTimeFormat(ctx).format(c.time)
}

fun untilText(target: Long, now: Long = System.currentTimeMillis()): String {
    val mins = ((target - now) / 60_000L).coerceAtLeast(0) + 1
    val d = mins / 1440
    val h = (mins % 1440) / 60
    val m = mins % 60
    return when {
        d > 0 -> "${d}d ${h}h"
        h > 0 -> "${h}h ${m}m"
        else -> "${m}m"
    }
}

object AlarmStore {
    private fun prefs(ctx: Context) = ctx.getSharedPreferences("alarms", Context.MODE_PRIVATE)

    fun load(ctx: Context): List<Alarm> {
        val arr = JSONArray(prefs(ctx).getString("list", "[]") ?: "[]")
        return (0 until arr.length()).map { Alarm.fromJson(arr.getJSONObject(it)) }
    }

    private fun save(ctx: Context, list: List<Alarm>) {
        val arr = JSONArray()
        list.forEach { arr.put(it.toJson()) }
        prefs(ctx).edit().putString("list", arr.toString()).commit()
    }

    fun find(ctx: Context, id: Int): Alarm? = load(ctx).firstOrNull { it.id == id }

    fun upsert(ctx: Context, a: Alarm) {
        val all = load(ctx).toMutableList()
        val i = all.indexOfFirst { it.id == a.id }
        if (i >= 0) all[i] = a else all.add(a)
        save(ctx, all)
    }

    fun delete(ctx: Context, id: Int) = save(ctx, load(ctx).filter { it.id != id })

    fun nextId(list: List<Alarm>): Int = (list.maxOfOrNull { it.id } ?: 0) + 1
}

/** One morning's progress: which wake-up check is next, misses, snoozes and the extra tasks they add. */
object Session {
    private fun p(c: Context) = c.getSharedPreferences("session", Context.MODE_PRIVATE)

    fun start(c: Context, id: Int, test: Boolean) {
        p(c).edit().clear().putInt("id", id).putInt("check", -1).putBoolean("test", test).commit()
    }

    fun checkIndex(c: Context) = p(c).getInt("check", -1)
    fun setCheckIndex(c: Context, i: Int) = p(c).edit().putInt("check", i).commit()
    fun extra(c: Context) = p(c).getInt("extra", 0)
    fun clearExtra(c: Context) = p(c).edit().putInt("extra", 0).commit()
    fun missed(c: Context) = p(c).getBoolean("missed", false)
    fun snoozed(c: Context) = p(c).getBoolean("snoozed", false)
    fun isTest(c: Context) = p(c).getBoolean("test", false)

    fun markMissed(c: Context) {
        p(c).edit().putBoolean("missed", true).putInt("extra", extra(c) + 1).commit()
        if (!isTest(c)) Stats.reset(c)
    }

    fun markSnoozed(c: Context) {
        p(c).edit().putBoolean("snoozed", true).putInt("extra", extra(c) + 1).commit()
    }

    fun markSmart(c: Context, minutesEarly: Int) = p(c).edit().putInt("smart", minutesEarly).commit()
    /** Minutes the smart window rang before the set time, or -1. */
    fun smartEarly(c: Context) = p(c).getInt("smart", -1)

    fun clear(c: Context) = p(c).edit().clear().commit()
}

object Stats {
    private fun p(c: Context) = c.getSharedPreferences("stats", Context.MODE_PRIVATE)
    private fun today(): Int {
        val c = Calendar.getInstance()
        return c.get(Calendar.YEAR) * 1000 + c.get(Calendar.DAY_OF_YEAR)
    }

    fun streak(c: Context) = p(c).getInt("streak", 0)
    fun best(c: Context) = p(c).getInt("best", 0)

    fun bump(c: Context) {
        if (p(c).getInt("last", 0) == today()) return
        val s = streak(c) + 1
        p(c).edit().putInt("streak", s).putInt("best", maxOf(s, best(c))).putInt("last", today()).commit()
    }

    fun reset(c: Context) = p(c).edit().putInt("streak", 0).commit()

    /** Logs the minute of day you got up (one per day) to measure how regular your wake time is. */
    fun logWake(c: Context) {
        val cal = Calendar.getInstance()
        val day = today()
        val arr = JSONArray(p(c).getString("wakes", "[]") ?: "[]")
        val keep = JSONArray()
        for (i in 0 until arr.length()) {
            val o = arr.getJSONObject(i)
            if (o.getInt("d") != day) keep.put(o)
        }
        keep.put(JSONObject().put("d", day).put("m", cal.get(Calendar.HOUR_OF_DAY) * 60 + cal.get(Calendar.MINUTE)))
        val trimmed = JSONArray()
        for (i in maxOf(0, keep.length() - 14) until keep.length()) trimmed.put(keep.get(i))
        p(c).edit().putString("wakes", trimmed.toString()).commit()
    }

    /** Wake minutes of day for the last [n] logged mornings. */
    fun wakes(c: Context, n: Int = 7): List<Int> {
        val arr = JSONArray(p(c).getString("wakes", "[]") ?: "[]")
        val all = (0 until arr.length()).map { arr.getJSONObject(it).getInt("m") }
        return all.takeLast(n)
    }

    /** Average distance (minutes) of each wake time from the mean, or null with fewer than 3 mornings. */
    fun wakeSpread(c: Context): Int? {
        val w = wakes(c)
        if (w.size < 3) return null
        val mean = w.average()
        return w.map { kotlin.math.abs(it - mean) }.average().toInt()
    }
}

data class JournalEntry(val time: Long, val label: String, val text: String)

object JournalStore {
    private fun p(c: Context) = c.getSharedPreferences("journal", Context.MODE_PRIVATE)

    fun load(c: Context): List<JournalEntry> {
        val arr = JSONArray(p(c).getString("entries", "[]") ?: "[]")
        return (0 until arr.length()).map {
            val o = arr.getJSONObject(it)
            JournalEntry(o.getLong("time"), o.optString("label"), o.optString("text"))
        }.sortedByDescending { it.time }
    }

    fun add(c: Context, label: String, text: String) {
        val arr = JSONArray(p(c).getString("entries", "[]") ?: "[]")
        arr.put(JSONObject().put("time", System.currentTimeMillis()).put("label", label).put("text", text))
        p(c).edit().putString("entries", arr.toString()).commit()
    }
}

object Scheduler {
    const val EXTRA_ID = "alarm_id"
    const val EXTRA_KIND = "kind"
    const val EXTRA_MODE = "mode"

    const val KIND_MAIN = 0
    const val KIND_CHECK = 1
    const val KIND_ESCALATE = 2
    const val KIND_SNOOZE = 3
    const val KIND_TEST = 4
    const val KIND_PREWAKE = 5
    const val KIND_BEDTIME = 6

    const val MODE_RING = 0
    const val MODE_CHECK = 1

    private fun pi(ctx: Context, id: Int, kind: Int, flags: Int): PendingIntent? {
        val intent = Intent(ctx, AlarmReceiver::class.java)
            .putExtra(EXTRA_ID, id)
            .putExtra(EXTRA_KIND, kind)
        return PendingIntent.getBroadcast(ctx, id * 10 + kind, intent, flags or PendingIntent.FLAG_IMMUTABLE)
    }

    fun set(ctx: Context, id: Int, kind: Int, whenMs: Long): Boolean {
        val am = ctx.getSystemService(AlarmManager::class.java)
        val show = PendingIntent.getActivity(
            ctx, 0, Intent(ctx, MainActivity::class.java), PendingIntent.FLAG_IMMUTABLE
        )
        return try {
            am.setAlarmClock(AlarmManager.AlarmClockInfo(whenMs, show), pi(ctx, id, kind, PendingIntent.FLAG_UPDATE_CURRENT)!!)
            true
        } catch (e: SecurityException) {
            false
        }
    }

    fun cancel(ctx: Context, id: Int, kind: Int) {
        val am = ctx.getSystemService(AlarmManager::class.java)
        pi(ctx, id, kind, PendingIntent.FLAG_NO_CREATE)?.let {
            am.cancel(it)
            it.cancel()
        }
    }

    fun cancelAll(ctx: Context, id: Int) {
        for (k in KIND_MAIN..KIND_PREWAKE) cancel(ctx, id, k)
    }

    /** Quiet exact alarm that does not show in the status bar (used for pre-wake and reminders). */
    fun setQuiet(ctx: Context, id: Int, kind: Int, whenMs: Long) {
        val am = ctx.getSystemService(AlarmManager::class.java)
        val p = pi(ctx, id, kind, PendingIntent.FLAG_UPDATE_CURRENT)!!
        try {
            am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, whenMs, p)
        } catch (e: SecurityException) {
            am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, whenMs, p)
        }
    }

    fun scheduleMain(ctx: Context, a: Alarm, from: Long = System.currentTimeMillis()) {
        if (a.enabled) {
            val t = nextTrigger(a, from)
            set(ctx, a.id, KIND_MAIN, t)
            val pre = t - a.lead() * 60_000L
            if (a.lead() > 0 && pre > System.currentTimeMillis()) setQuiet(ctx, a.id, KIND_PREWAKE, pre)
            else cancel(ctx, a.id, KIND_PREWAKE)
        } else {
            cancel(ctx, a.id, KIND_MAIN)
            cancel(ctx, a.id, KIND_PREWAKE)
        }
        Bedtime.schedule(ctx)
    }

    fun rescheduleAll(ctx: Context) = AlarmStore.load(ctx).forEach { scheduleMain(ctx, it) }

    fun nextTrigger(a: Alarm, from: Long = System.currentTimeMillis()): Long {
        val now = from
        for (d in 0..7) {
            val c = Calendar.getInstance().apply {
                add(Calendar.DAY_OF_YEAR, d)
                set(Calendar.HOUR_OF_DAY, a.hour)
                set(Calendar.MINUTE, a.minute)
                set(Calendar.SECOND, 0)
                set(Calendar.MILLISECOND, 0)
            }
            if (c.timeInMillis > now && (a.days.isEmpty() || c.get(Calendar.DAY_OF_WEEK) in a.days)) {
                return c.timeInMillis
            }
        }
        return now + 86_400_000L
    }
}

/** Sleep-cycle maths and the wind-down reminder. */
object Bedtime {
    const val CYCLE_MIN = 90
    const val FALL_ASLEEP_MIN = 15

    private fun p(c: Context) = c.getSharedPreferences("bedtime", Context.MODE_PRIVATE)
    fun reminderOn(c: Context) = p(c).getBoolean("on", false)
    fun cycles(c: Context) = p(c).getInt("cycles", 5)
    fun setReminder(c: Context, on: Boolean) { p(c).edit().putBoolean("on", on).commit(); schedule(c) }
    fun setCycles(c: Context, n: Int) { p(c).edit().putInt("cycles", n).commit(); schedule(c) }

    /** When to be in bed to get [cycles] full cycles before [wakeMs]. */
    fun bedFor(wakeMs: Long, cycles: Int) = wakeMs - (cycles * CYCLE_MIN + FALL_ASLEEP_MIN) * 60_000L

    /** Wake times that land at the end of a cycle if you go to bed at [bedMs]. */
    fun wakeFor(bedMs: Long, cycles: Int) = bedMs + (cycles * CYCLE_MIN + FALL_ASLEEP_MIN) * 60_000L

    fun nextAlarm(c: Context): Long? = AlarmStore.load(c).filter { it.enabled }.minOfOrNull { Scheduler.nextTrigger(it) }

    /** Reminder 30 minutes before the bedtime that fits the chosen cycles before the next alarm. */
    fun schedule(c: Context) {
        val next = nextAlarm(c)
        if (!reminderOn(c) || next == null) {
            Scheduler.cancel(c, 0, Scheduler.KIND_BEDTIME)
            return
        }
        val at = bedFor(next, cycles(c)) - 30 * 60_000L
        if (at > System.currentTimeMillis()) Scheduler.setQuiet(c, 0, Scheduler.KIND_BEDTIME, at)
        else Scheduler.cancel(c, 0, Scheduler.KIND_BEDTIME)
    }

    fun notify(c: Context) {
        val next = nextAlarm(c) ?: return
        val nm = c.getSystemService(android.app.NotificationManager::class.java)
        nm.createNotificationChannel(
            android.app.NotificationChannel("bedtime", "Bedtime reminders", android.app.NotificationManager.IMPORTANCE_DEFAULT)
        )
        val fmt = android.text.format.DateFormat.getTimeFormat(c)
        val n = cycles(c)
        val text = "Dim the lights and put screens away. In bed by ${fmt.format(java.util.Date(bedFor(next, n)))} " +
            "for $n full sleep cycles before your ${fmt.format(java.util.Date(next))} alarm."
        val open = PendingIntent.getActivity(c, 2, Intent(c, MainActivity::class.java), PendingIntent.FLAG_IMMUTABLE)
        nm.notify(
            46,
            android.app.Notification.Builder(c, "bedtime")
                .setSmallIcon(R.drawable.ic_stat_alarm)
                .setContentTitle("Time to wind down")
                .setContentText(text)
                .setStyle(android.app.Notification.BigTextStyle().bigText(text))
                .setContentIntent(open)
                .setAutoCancel(true)
                .build()
        )
    }
}

/** What happens after each task set is finished. Returns a short message for the user. */
object Flow {
    private fun now() = System.currentTimeMillis()

    fun finishRing(c: Context, a: Alarm): String {
        Scheduler.cancel(c, a.id, Scheduler.KIND_ESCALATE)
        Session.clearExtra(c)
        val idx = Session.checkIndex(c).coerceAtLeast(0)
        if (idx < a.checks.size) {
            Session.setCheckIndex(c, idx)
            Scheduler.set(c, a.id, Scheduler.KIND_CHECK, now() + a.checks[idx] * 60_000L)
            return "Alarm off. Wake-up check in ${a.checks[idx]} min."
        }
        return endSession(c)
    }

    fun finishCheck(c: Context, a: Alarm): String {
        Scheduler.cancel(c, a.id, Scheduler.KIND_ESCALATE)
        val idx = Session.checkIndex(c) + 1
        Session.setCheckIndex(c, idx)
        if (idx < a.checks.size) {
            Scheduler.set(c, a.id, Scheduler.KIND_CHECK, now() + a.checks[idx] * 60_000L)
            return "Check passed. Next one in ${a.checks[idx]} min."
        }
        return endSession(c)
    }

    fun snooze(c: Context, a: Alarm) {
        Session.markSnoozed(c)
        Scheduler.set(c, a.id, Scheduler.KIND_SNOOZE, now() + 9 * 60_000L)
    }

    private fun endSession(c: Context): String {
        val clean = !Session.missed(c) && !Session.isTest(c)
        if (clean) Stats.bump(c)
        if (!Session.isTest(c)) Stats.logWake(c)
        val streak = Stats.streak(c)
        Session.clear(c)
        return if (clean) "You're up. Streak: $streak ${if (streak == 1) "day" else "days"}." else "You're up. Have a good day."
    }
}
