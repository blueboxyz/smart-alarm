package com.smartalarm

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.PowerManager
import android.text.format.DateFormat
import android.view.WindowManager
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.systemBarsPadding
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.delay
import kotlin.math.sqrt

/** Shared state of the pre-wake phase (sunrise light and smart wake window). */
object DawnState {
    @Volatile var active = false
    @Volatile var alarmId = -1
    @Volatile var target = 0L
    @Volatile var sunriseStart = 0L
    @Volatile var dismissed = false
}

/**
 * Runs from the start of the pre-wake phase until the alarm.
 * - Sunrise: opens [DawnActivity], which brightens the screen through warm colours (dawn simulation).
 * - Smart wake: watches the accelerometer; body movement is a sign of lighter sleep, so the alarm rings then
 *   instead of possibly pulling you out of deep sleep at the set time.
 */
class DawnService : Service(), SensorEventListener {
    private val handler = Handler(Looper.getMainLooper())
    private lateinit var nm: NotificationManager
    private var sensors: SensorManager? = null
    private var wake: PowerManager.WakeLock? = null
    private var alarm = Alarm(id = -1)

    private val gravity = FloatArray(3)
    private var samples = 0
    private var listenStart = 0L
    private val jolts = ArrayDeque<Long>()
    private val movements = ArrayDeque<Long>()
    private var lastMovement = 0L

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        nm = getSystemService(NotificationManager::class.java)
        nm.createNotificationChannel(
            NotificationChannel(CH_WATCH, "Smart wake", NotificationManager.IMPORTANCE_LOW).apply { setSound(null, null) }
        )
        nm.createNotificationChannel(
            NotificationChannel(CH_SUNRISE, "Sunrise", NotificationManager.IMPORTANCE_HIGH).apply {
                setSound(null, null)
                enableVibration(false)
                lockscreenVisibility = Notification.VISIBILITY_PUBLIC
            }
        )
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == ACTION_STOP) {
            finish()
            return START_NOT_STICKY
        }
        val id = intent?.getIntExtra(Scheduler.EXTRA_ID, -1) ?: -1
        val a = AlarmStore.find(this, id)
        val now = System.currentTimeMillis()
        val target = a?.let { Scheduler.nextTrigger(it, now) } ?: 0L
        if (a == null || !a.enabled || target - now > (a.lead() + 2) * 60_000L) {
            // Alarm deleted, switched off, or moved since this was scheduled.
            startAsForeground(watchNotification("Getting ready"))
            finish()
            return START_NOT_STICKY
        }
        alarm = a
        DawnState.active = true
        DawnState.dismissed = false
        DawnState.alarmId = id
        DawnState.target = target
        DawnState.sunriseStart = target - a.sunrise * 60_000L

        startAsForeground(watchNotification(statusText()))
        wake?.release()
        wake = getSystemService(PowerManager::class.java)
            .newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "smartalarm:dawn")
            .apply { acquire(target - now + 120_000L) }

        handler.removeCallbacksAndMessages(null)
        if (a.sunrise > 0) handler.postDelayed({ openSunrise() }, (DawnState.sunriseStart - now).coerceAtLeast(0))
        if (a.smartWindow > 0) {
            val windowStart = target - a.smartWindow * 60_000L
            handler.postDelayed({ startListening() }, (windowStart - now).coerceAtLeast(0))
        }
        // Safety net: never outlive the alarm.
        handler.postDelayed({ finish() }, target - now + 90_000L)
        return START_NOT_STICKY
    }

    private fun statusText(): String {
        val time = clock(this, alarm.hour, alarm.minute)
        return when {
            alarm.smartWindow > 0 && alarm.sunrise > 0 -> "Sunrise and smart wake before your $time alarm"
            alarm.smartWindow > 0 -> "Watching for light sleep before $time. Keep your phone on the mattress."
            else -> "Sunrise before your $time alarm"
        }
    }

    private fun startAsForeground(n: Notification) {
        if (Build.VERSION.SDK_INT >= 34) startForeground(ID_WATCH, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE)
        else startForeground(ID_WATCH, n)
    }

    private fun watchNotification(text: String): Notification {
        val stop = PendingIntent.getService(
            this, 7, Intent(this, DawnService::class.java).setAction(ACTION_STOP),
            PendingIntent.FLAG_IMMUTABLE,
        )
        return Notification.Builder(this, CH_WATCH)
            .setSmallIcon(R.drawable.ic_stat_alarm)
            .setColor(0xFFFFB05C.toInt())
            .setContentTitle("Gentle wake")
            .setContentText(text)
            .setOngoing(true)
            .addAction(Notification.Action.Builder(
                android.graphics.drawable.Icon.createWithResource(this, R.drawable.ic_stat_alarm), "Skip until alarm", stop,
            ).build())
            .build()
    }

    private fun openSunrise() {
        if (!DawnState.active || DawnState.dismissed) return
        val open = PendingIntent.getActivity(
            this, 8,
            Intent(this, DawnActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
        val n = Notification.Builder(this, CH_SUNRISE)
            .setSmallIcon(R.drawable.ic_stat_alarm)
            .setColor(0xFFFFB05C.toInt())
            .setContentTitle("Sunrise")
            .setContentText("Your screen is slowly brightening before the alarm.")
            .setCategory(Notification.CATEGORY_ALARM)
            .setContentIntent(open)
            .setFullScreenIntent(open, true)
            .build()
        nm.notify(ID_SUNRISE, n)
    }

    private fun startListening() {
        if (!DawnState.active) return
        val sm = getSystemService(SensorManager::class.java)
        val acc = sm.getDefaultSensor(Sensor.TYPE_ACCELEROMETER) ?: return
        sensors = sm
        listenStart = System.currentTimeMillis()
        samples = 0
        sm.registerListener(this, acc, SensorManager.SENSOR_DELAY_GAME, handler)
    }

    override fun onSensorChanged(e: SensorEvent) {
        val now = System.currentTimeMillis()
        // Low-pass filter estimates gravity; what remains is movement.
        for (i in 0..2) gravity[i] = if (samples == 0) e.values[i] else 0.92f * gravity[i] + 0.08f * e.values[i]
        samples++
        if (now - listenStart < 20_000L) return // let the filter settle
        val x = e.values[0] - gravity[0]
        val y = e.values[1] - gravity[1]
        val z = e.values[2] - gravity[2]
        val mag = sqrt(x * x + y * y + z * z)

        if (mag > 4f) { // phone picked up or knocked: you are clearly surfacing
            wakeNow()
            return
        }
        if (mag < JOLT) return
        jolts.addLast(now)
        while (jolts.isNotEmpty() && now - jolts.first() > 2_000L) jolts.removeFirst()
        // A movement = several jolts within 2 s (a turn or limb movement), counted at most every 10 s.
        if (jolts.size >= 4 && now - lastMovement > 10_000L) {
            lastMovement = now
            jolts.clear()
            movements.addLast(now)
            while (movements.isNotEmpty() && now - movements.first() > 4 * 60_000L) movements.removeFirst()
            if (movements.size >= 2) wakeNow()
        }
    }

    override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) {}

    /** Lighter sleep detected inside the window: ring now instead of at the set time. */
    private fun wakeNow() {
        if (!DawnState.active) return
        val target = DawnState.target
        val early = ((target - System.currentTimeMillis()) / 60_000L).toInt()
        DawnState.active = false
        sensors?.unregisterListener(this)
        Scheduler.cancel(this, alarm.id, Scheduler.KIND_MAIN)
        if (alarm.days.isEmpty()) AlarmStore.upsert(this, alarm.copy(enabled = false))
        else Scheduler.scheduleMain(this, alarm, from = target + 60_000L)
        Session.start(this, alarm.id, test = false)
        Session.markSmart(this, early)
        startForegroundService(
            Intent(this, AlarmService::class.java)
                .putExtra(Scheduler.EXTRA_ID, alarm.id)
                .putExtra(Scheduler.EXTRA_MODE, Scheduler.MODE_RING)
        )
        finish()
    }

    private fun finish() {
        handler.removeCallbacksAndMessages(null)
        sensors?.unregisterListener(this)
        sensors = null
        DawnState.active = false
        nm.cancel(ID_SUNRISE)
        wake?.let { if (it.isHeld) it.release() }
        wake = null
        stopForeground(STOP_FOREGROUND_REMOVE)
        stopSelf()
    }

    override fun onDestroy() {
        handler.removeCallbacksAndMessages(null)
        sensors?.unregisterListener(this)
        DawnState.active = false
        wake?.let { if (it.isHeld) it.release() }
        super.onDestroy()
    }

    companion object {
        const val ACTION_STOP = "com.smartalarm.DAWN_STOP"
        private const val JOLT = 0.35f
        private const val CH_WATCH = "dawn_watch"
        private const val CH_SUNRISE = "dawn_sunrise"
        private const val ID_WATCH = 44
        private const val ID_SUNRISE = 45

        fun stop(c: Context) {
            c.stopService(Intent(c, DawnService::class.java))
            DawnState.active = false
            c.getSystemService(NotificationManager::class.java).cancel(ID_SUNRISE)
        }
    }
}

/** Dawn simulation: the screen climbs from near-black red to warm white, and brightness rises with it. */
class DawnActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setShowWhenLocked(true)
        setTurnScreenOn(true)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        setBrightness(0.01f)
        setContent {
            SunriseScreen(
                onBrightness = { setBrightness(it) },
                onAlarm = {
                    startActivity(Intent(this, RingActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
                    finishAndRemoveTask()
                },
                onClose = { finishAndRemoveTask() },
            )
        }
    }

    private fun setBrightness(b: Float) {
        window.attributes = window.attributes.apply { screenBrightness = b.coerceIn(0.01f, 1f) }
    }
}

private val SKY = listOf(
    Color(0xFF000000), Color(0xFF2A0500), Color(0xFF7A1E00),
    Color(0xFFE0620F), Color(0xFFFFB04A), Color(0xFFFFE3B0), Color(0xFFFFF6E8),
)

private fun skyAt(p: Float): Color {
    val x = p.coerceIn(0f, 1f) * (SKY.size - 1)
    val i = x.toInt().coerceAtMost(SKY.size - 2)
    return lerp(SKY[i], SKY[i + 1], x - i)
}

@Composable
private fun SunriseScreen(onBrightness: (Float) -> Unit, onAlarm: () -> Unit, onClose: () -> Unit) {
    var now by remember { mutableLongStateOf(System.currentTimeMillis()) }
    val start = DawnState.sunriseStart
    val end = DawnState.target
    val p = if (end > start) ((now - start).toFloat() / (end - start)).coerceIn(0f, 1f) else 1f

    LaunchedEffect(Unit) {
        while (true) {
            now = System.currentTimeMillis()
            if (RingState.mode != -1) { onAlarm(); break }
            if (!DawnState.active && now > end + 60_000L) { onClose(); break }
            delay(1000)
        }
    }
    LaunchedEffect(p) { onBrightness(0.01f + 0.99f * p * p) }

    val top = skyAt(p * 0.85f)
    val bottom = skyAt((p * 1.15f).coerceAtMost(1f))
    val ink = if (p > 0.6f) Color(0xFF3A2000) else Color.White.copy(alpha = 0.35f + 0.4f * p)
    Box(Modifier.fillMaxSize().background(Brush.verticalGradient(listOf(top, bottom)))) {
        Canvas(Modifier.fillMaxSize()) {
            val r = size.minDimension * (0.18f + 0.12f * p)
            val cy = size.height * (1.05f - 0.55f * p)
            drawCircle(
                Brush.radialGradient(
                    listOf(skyAt(p + 0.25f).copy(alpha = 0.9f), Color.Transparent),
                    center = Offset(size.width / 2, cy), radius = r * 2.2f,
                ),
                radius = r * 2.2f, center = Offset(size.width / 2, cy),
            )
            drawCircle(skyAt(minOf(1f, p + 0.4f)), radius = r, center = Offset(size.width / 2, cy))
        }
        Column(
            Modifier.fillMaxSize().systemBarsPadding().padding(24.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            Spacer(Modifier.height(48.dp))
            val ctx = androidx.compose.ui.platform.LocalContext.current
            Text(DateFormat.getTimeFormat(ctx).format(java.util.Date(now)), color = ink, fontSize = 64.sp, fontWeight = FontWeight.Light)
            Text("Sunrise · alarm in ${untilText(end, now)}", color = ink)
            Spacer(Modifier.weight(1f))
            TextButton(onClick = {
                DawnState.dismissed = true
                onClose()
            }) { Text("Turn off the light", color = ink) }
        }
    }
}
