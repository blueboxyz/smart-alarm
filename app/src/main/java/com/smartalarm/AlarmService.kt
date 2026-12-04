package com.smartalarm

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Intent
import android.content.pm.ServiceInfo
import android.graphics.drawable.Icon
import android.media.AudioManager
import android.media.RingtoneManager
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.VibrationEffect
import android.os.Vibrator

/** Shared between the ringing service and the ringing screen (same process). */
object RingState {
    const val INACTIVE_MS = 20_000L
    const val CHECK_SECONDS = 90

    @Volatile var alarmId = -1
    @Volatile var mode = -1
    @Volatile var inTask = false
    @Volatile var lastInteraction = 0L
    @Volatile var countdown = CHECK_SECONDS
    @Volatile var ringStart = 0L

    fun touch() {
        val n = System.currentTimeMillis()
        if (n > lastInteraction) lastInteraction = n
    }

    /** Counts as active for a while, e.g. while the QR scanner is open. */
    fun touchFor(ms: Long) {
        lastInteraction = System.currentTimeMillis() + ms
    }

    fun working() = inTask && System.currentTimeMillis() - lastInteraction < INACTIVE_MS
}

class AlarmService : Service() {

    private val handler = Handler(Looper.getMainLooper())
    private var player: SoundPlayer? = null
    private var vibrating = false
    private var alarm: Alarm = Alarm(id = -1)
    private var savedVolume = -1
    private var ticks = 0
    private lateinit var audio: AudioManager
    private lateinit var nm: NotificationManager
    private lateinit var vibrator: Vibrator

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        audio = getSystemService(AudioManager::class.java)
        nm = getSystemService(NotificationManager::class.java)
        vibrator = getSystemService(Vibrator::class.java)
        nm.deleteNotificationChannel("alarms")
        listOf(CH_RING to "Alarms", CH_CHECK to "Wake-up checks").forEach { (id, name) ->
            nm.createNotificationChannel(
                NotificationChannel(id, name, NotificationManager.IMPORTANCE_HIGH).apply {
                    setSound(null, null)
                    enableVibration(false)
                    lockscreenVisibility = Notification.VISIBILITY_PUBLIC
                }
            )
        }
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == ACTION_STOP) {
            stopRinging()
            return START_NOT_STICKY
        }
        val id = intent?.getIntExtra(Scheduler.EXTRA_ID, -1) ?: RingState.alarmId
        val mode = intent?.getIntExtra(Scheduler.EXTRA_MODE, Scheduler.MODE_RING) ?: Scheduler.MODE_RING
        begin(id, mode)
        return START_REDELIVER_INTENT
    }

    private fun begin(id: Int, mode: Int) {
        val now = System.currentTimeMillis()
        if (mode == Scheduler.MODE_RING) DawnService.stop(this)
        alarm = AlarmStore.find(this, id) ?: Alarm(id = id)
        RingState.alarmId = id
        RingState.mode = mode
        RingState.inTask = false
        RingState.lastInteraction = 0L
        RingState.countdown = RingState.CHECK_SECONDS
        RingState.ringStart = now
        ticks = 0

        if (savedVolume < 0) savedVolume = audio.getStreamVolume(AudioManager.STREAM_ALARM)
        enforceVolume()
        post(mode)

        player?.release()
        stopVibration()
        if (mode == Scheduler.MODE_CHECK) {
            playPing()
            player = SoundPlayer(this, "builtin:3").also { it.setGain(0f) }
            Scheduler.set(this, id, Scheduler.KIND_ESCALATE, now + (RingState.CHECK_SECONDS + 60) * 1000L)
        } else {
            player = SoundPlayer(this, alarm.sound).also { it.setGain(if (alarm.ramp) 0.25f else 1f) }
            startVibration()
        }
        handler.removeCallbacks(tick)
        handler.postDelayed(tick, 1000)
    }

    private val tick = object : Runnable {
        override fun run() {
            ticks++
            enforceVolume()
            val working = RingState.working()
            val elapsed = (System.currentTimeMillis() - RingState.ringStart) / 1000f

            if (RingState.mode == Scheduler.MODE_CHECK) {
                if (working) {
                    // Paused while the task is being done; keep the backup alarm pushed back.
                    if (ticks % 10 == 0) {
                        Scheduler.set(
                            this@AlarmService, RingState.alarmId, Scheduler.KIND_ESCALATE,
                            System.currentTimeMillis() + (RingState.countdown + 60) * 1000L
                        )
                    }
                } else {
                    RingState.countdown -= 1
                    buzz()
                }
                val left = RingState.countdown
                val ramp = (0.1f + 0.9f * (1f - left.toFloat() / RingState.CHECK_SECONDS)).coerceIn(0.1f, 1f)
                player?.setGain(if (working) 0.12f else if (elapsed < 2f) 0f else ramp)
                nm.notify(ID_CHECK, buildNotification(Scheduler.MODE_CHECK))
                if (left <= 0) {
                    escalate()
                    return
                }
            } else {
                val base = if (alarm.ramp) (0.25f + 0.75f * elapsed / 30f).coerceAtMost(1f) else 1f
                player?.setGain(if (working) minOf(base, 0.2f) else base)
                if (working) stopVibration() else startVibration()
                if (ticks % 5 == 0) nm.notify(ID_RING, buildNotification(Scheduler.MODE_RING))
            }
            handler.postDelayed(this, 1000)
        }
    }

    /** The wake-up check went unanswered: back to the full alarm, with one extra task. */
    private fun escalate() {
        Scheduler.cancel(this, RingState.alarmId, Scheduler.KIND_ESCALATE)
        Session.markMissed(this)
        RingState.mode = Scheduler.MODE_RING
        RingState.inTask = false
        RingState.ringStart = System.currentTimeMillis() - 30_000L
        post(Scheduler.MODE_RING)
        player?.release()
        player = SoundPlayer(this, alarm.sound).also { it.setGain(1f) }
        startVibration()
        handler.removeCallbacks(tick)
        handler.postDelayed(tick, 1000)
    }

    private fun post(mode: Int) {
        val id = if (mode == Scheduler.MODE_CHECK) ID_CHECK else ID_RING
        val n = buildNotification(mode)
        if (Build.VERSION.SDK_INT >= 29) {
            startForeground(id, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK)
        } else {
            startForeground(id, n)
        }
        nm.cancel(if (id == ID_CHECK) ID_RING else ID_CHECK)
    }

    private fun buildNotification(mode: Int): Notification {
        val open = PendingIntent.getActivity(
            this, 1,
            Intent(this, RingActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        val icon = Icon.createWithResource(this, R.drawable.ic_stat_alarm)
        val b = Notification.Builder(this, if (mode == Scheduler.MODE_CHECK) CH_CHECK else CH_RING)
            .setSmallIcon(R.drawable.ic_stat_alarm)
            .setColor(0xFFFFB05C.toInt())
            .setCategory(Notification.CATEGORY_ALARM)
            .setVisibility(Notification.VISIBILITY_PUBLIC)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setContentIntent(open)
            .setFullScreenIntent(open, true)

        val time = clock(this, alarm.hour, alarm.minute)
        if (mode == Scheduler.MODE_CHECK) {
            val left = RingState.countdown.coerceAtLeast(0)
            val leftText = "%d:%02d".format(left / 60, left % 60)
            val number = Session.checkIndex(this) + 1
            val total = alarm.checks.size.coerceAtLeast(number)
            val text = if (RingState.working()) "Countdown paused while you do the task"
            else "Tap I'm awake within $leftText or the full alarm comes back with 1 extra task"
            b.setContentTitle("Wake-up check $number of $total")
                .setContentText(text)
                .setStyle(Notification.BigTextStyle().bigText(text))
                .setProgress(RingState.CHECK_SECONDS, left, false)
                .addAction(Notification.Action.Builder(icon, "I'm awake", open).build())
        } else {
            val tasks = alarm.taskCount + Session.extra(this)
            val title = if (alarm.label.isBlank()) "Alarm  $time" else "$time  ${alarm.label}"
            b.setContentTitle(title)
                .setContentText("Finish $tasks ${if (tasks == 1) "task" else "tasks"} to turn it off")
                .setWhen(RingState.ringStart)
                .setShowWhen(true)
                .setUsesChronometer(true)
                .addAction(Notification.Action.Builder(icon, "Start task", open).build())
        }
        return b.build()
    }

    private fun enforceVolume() {
        val max = audio.getStreamMaxVolume(AudioManager.STREAM_ALARM)
        val target = (max * alarm.volume / 100).coerceIn(1, max)
        if (audio.getStreamVolume(AudioManager.STREAM_ALARM) < target) {
            try {
                audio.setStreamVolume(AudioManager.STREAM_ALARM, target, 0)
            } catch (_: SecurityException) {
            }
        }
    }

    private fun playPing() {
        try {
            val r = RingtoneManager.getRingtone(this, RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION))
            r?.audioAttributes = ALARM_ATTRS
            r?.play()
        } catch (_: Exception) {
        }
    }

    private fun pattern(): LongArray? = when (alarm.vibration) {
        0 -> null
        2 -> longArrayOf(0, 200, 150, 200, 700)
        3 -> longArrayOf(0, 120, 100, 120, 900)
        else -> longArrayOf(0, 800, 500)
    }

    @Suppress("DEPRECATION")
    private fun startVibration() {
        if (vibrating) return
        val p = pattern() ?: return
        vibrator.vibrate(VibrationEffect.createWaveform(p, 0), ALARM_ATTRS)
        vibrating = true
    }

    private fun stopVibration() {
        if (!vibrating) return
        vibrator.cancel()
        vibrating = false
    }

    @Suppress("DEPRECATION")
    private fun buzz() {
        vibrator.vibrate(VibrationEffect.createOneShot(140, VibrationEffect.DEFAULT_AMPLITUDE), ALARM_ATTRS)
    }

    private fun cleanup() {
        handler.removeCallbacks(tick)
        player?.release()
        player = null
        stopVibration()
        vibrator.cancel()
        if (savedVolume >= 0) {
            try {
                audio.setStreamVolume(AudioManager.STREAM_ALARM, savedVolume, 0)
            } catch (_: SecurityException) {
            }
            savedVolume = -1
        }
        RingState.mode = -1
        RingState.inTask = false
    }

    private fun stopRinging() {
        cleanup()
        stopForeground(STOP_FOREGROUND_REMOVE)
        nm.cancel(ID_RING)
        nm.cancel(ID_CHECK)
        stopSelf()
    }

    override fun onDestroy() {
        cleanup()
        super.onDestroy()
    }

    companion object {
        const val ACTION_STOP = "com.smartalarm.STOP"
        private const val CH_RING = "ring"
        private const val CH_CHECK = "check"
        private const val ID_RING = 42
        private const val ID_CHECK = 43
    }
}
