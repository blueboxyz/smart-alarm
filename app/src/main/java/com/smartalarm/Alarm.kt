package com.smartalarm

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import org.json.JSONArray
import org.json.JSONObject
import java.util.Calendar
import java.util.Locale

data class Alarm(
    val id: Int,
    var hour: Int,
    var minute: Int,
    var enabled: Boolean = true,
    var task: Int = TASK_MATH,
    var taskCount: Int = 3,
    var checkMinutes: Int = 5,
) {
    fun timeLabel(): String = String.format(Locale.getDefault(), "%02d:%02d", hour, minute)

    fun summary(): String {
        val name = when (task) {
            TASK_SHAKE -> "Shake"
            TASK_TYPING -> "Typing"
            else -> "Math"
        }
        val check = if (checkMinutes > 0) "wake-up check after $checkMinutes min" else "no wake-up check"
        return "$name x$taskCount, $check"
    }

    fun toJson(): JSONObject = JSONObject()
        .put("id", id)
        .put("hour", hour)
        .put("minute", minute)
        .put("enabled", enabled)
        .put("task", task)
        .put("taskCount", taskCount)
        .put("checkMinutes", checkMinutes)

    companion object {
        const val TASK_MATH = 0
        const val TASK_SHAKE = 1
        const val TASK_TYPING = 2

        fun fromJson(o: JSONObject) = Alarm(
            o.getInt("id"),
            o.getInt("hour"),
            o.getInt("minute"),
            o.getBoolean("enabled"),
            o.getInt("task"),
            o.getInt("taskCount"),
            o.getInt("checkMinutes"),
        )
    }
}

object AlarmStore {
    private fun prefs(ctx: Context) = ctx.getSharedPreferences("alarms", Context.MODE_PRIVATE)

    fun load(ctx: Context): MutableList<Alarm> {
        val raw = prefs(ctx).getString("list", "[]") ?: "[]"
        val arr = JSONArray(raw)
        return MutableList(arr.length()) { Alarm.fromJson(arr.getJSONObject(it)) }
    }

    fun save(ctx: Context, list: List<Alarm>) {
        val arr = JSONArray()
        list.forEach { arr.put(it.toJson()) }
        prefs(ctx).edit().putString("list", arr.toString()).apply()
    }

    fun find(ctx: Context, id: Int): Alarm? = load(ctx).firstOrNull { it.id == id }

    fun nextId(list: List<Alarm>): Int = (list.maxOfOrNull { it.id } ?: 0) + 1
}

object Scheduler {
    const val EXTRA_ID = "alarm_id"
    const val EXTRA_KIND = "kind"
    const val EXTRA_MODE = "mode"

    /** The daily alarm. */
    const val KIND_MAIN = 0

    /** The wake-up check that follows a completed alarm. */
    const val KIND_CHECK = 1

    /** A one-off ring: the escalation after a missed check, or a test. */
    const val KIND_ONCE = 2

    const val MODE_RING = 0
    const val MODE_CHECK = 1

    /** How long the user has to answer a wake-up check before the full alarm rings again. */
    const val ESCALATE_MS = 90_000L

    private fun receiverPi(ctx: Context, id: Int, kind: Int, flags: Int): PendingIntent? {
        val intent = Intent(ctx, AlarmReceiver::class.java)
            .putExtra(EXTRA_ID, id)
            .putExtra(EXTRA_KIND, kind)
        return PendingIntent.getBroadcast(ctx, id * 10 + kind, intent, flags or PendingIntent.FLAG_IMMUTABLE)
    }

    fun set(ctx: Context, id: Int, kind: Int, whenMs: Long) {
        val am = ctx.getSystemService(Context.ALARM_SERVICE) as AlarmManager
        val show = PendingIntent.getActivity(
            ctx, 0, Intent(ctx, MainActivity::class.java), PendingIntent.FLAG_IMMUTABLE
        )
        val pi = receiverPi(ctx, id, kind, PendingIntent.FLAG_UPDATE_CURRENT)!!
        am.setAlarmClock(AlarmManager.AlarmClockInfo(whenMs, show), pi)
    }

    fun cancel(ctx: Context, id: Int, kind: Int) {
        val am = ctx.getSystemService(Context.ALARM_SERVICE) as AlarmManager
        receiverPi(ctx, id, kind, PendingIntent.FLAG_NO_CREATE)?.let {
            am.cancel(it)
            it.cancel()
        }
    }

    fun cancelAll(ctx: Context, id: Int) {
        cancel(ctx, id, KIND_MAIN)
        cancel(ctx, id, KIND_CHECK)
        cancel(ctx, id, KIND_ONCE)
    }

    fun scheduleMain(ctx: Context, a: Alarm) {
        if (a.enabled) set(ctx, a.id, KIND_MAIN, nextTrigger(a.hour, a.minute))
        else cancel(ctx, a.id, KIND_MAIN)
    }

    fun rescheduleAll(ctx: Context) {
        AlarmStore.load(ctx).forEach { scheduleMain(ctx, it) }
    }

    fun nextTrigger(hour: Int, minute: Int): Long {
        val c = Calendar.getInstance().apply {
            set(Calendar.HOUR_OF_DAY, hour)
            set(Calendar.MINUTE, minute)
            set(Calendar.SECOND, 0)
            set(Calendar.MILLISECOND, 0)
        }
        if (c.timeInMillis <= System.currentTimeMillis()) c.add(Calendar.DAY_OF_YEAR, 1)
        return c.timeInMillis
    }
}
