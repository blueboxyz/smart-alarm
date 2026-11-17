package com.smartalarm

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.media.AudioAttributes
import android.media.MediaPlayer
import android.media.RingtoneManager
import android.os.Build
import android.os.IBinder
import android.os.VibrationEffect
import android.os.Vibrator

/** Shared flag so an open RingActivity notices when the service switches between ring and check. */
object RingState {
    @Volatile
    var mode: Int = -1
}

class AlarmService : Service() {

    private var player: MediaPlayer? = null
    private var vibrator: Vibrator? = null

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == ACTION_STOP) {
            stopSelf()
            return START_NOT_STICKY
        }

        val id = intent?.getIntExtra(Scheduler.EXTRA_ID, -1) ?: -1
        val mode = intent?.getIntExtra(Scheduler.EXTRA_MODE, Scheduler.MODE_RING) ?: Scheduler.MODE_RING
        RingState.mode = mode

        val nm = getSystemService(NotificationManager::class.java)
        nm.createNotificationChannel(
            NotificationChannel(CHANNEL_ID, "Alarms", NotificationManager.IMPORTANCE_HIGH).apply {
                setSound(null, null)
                enableVibration(false)
            }
        )

        val open = Intent(this, RingActivity::class.java)
            .putExtra(Scheduler.EXTRA_ID, id)
            .putExtra(Scheduler.EXTRA_MODE, mode)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
        val pi = PendingIntent.getActivity(
            this, 1, open, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val title = if (mode == Scheduler.MODE_CHECK) "Wake-up check" else "Alarm"
        val body = if (mode == Scheduler.MODE_CHECK) "Tap to confirm you're awake" else "Tap to complete your task"
        val notification = Notification.Builder(this, CHANNEL_ID)
            .setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
            .setContentTitle(title)
            .setContentText(body)
            .setCategory(Notification.CATEGORY_ALARM)
            .setOngoing(true)
            .setContentIntent(pi)
            .setFullScreenIntent(pi, true)
            .build()

        if (Build.VERSION.SDK_INT >= 29) {
            startForeground(NOTIFICATION_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK)
        } else {
            startForeground(NOTIFICATION_ID, notification)
        }

        startSound()

        // If nobody answers the wake-up check, the full alarm comes back.
        if (mode == Scheduler.MODE_CHECK && id >= 0) {
            Scheduler.set(this, id, Scheduler.KIND_ONCE, System.currentTimeMillis() + Scheduler.ESCALATE_MS)
        }
        return START_REDELIVER_INTENT
    }

    private fun startSound() {
        if (player == null) {
            player = MediaPlayer().apply {
                setAudioAttributes(
                    AudioAttributes.Builder()
                        .setUsage(AudioAttributes.USAGE_ALARM)
                        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                        .build()
                )
                setDataSource(this@AlarmService, RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM))
                isLooping = true
                setVolume(1f, 1f)
                prepare()
                start()
            }
        }
        if (vibrator == null) {
            @Suppress("DEPRECATION")
            vibrator = (getSystemService(Context.VIBRATOR_SERVICE) as Vibrator).also {
                it.vibrate(VibrationEffect.createWaveform(longArrayOf(0, 600, 400), 0))
            }
        }
    }

    override fun onDestroy() {
        player?.runCatching { stop(); release() }
        player = null
        vibrator?.cancel()
        vibrator = null
        RingState.mode = -1
        stopForeground(STOP_FOREGROUND_REMOVE)
        super.onDestroy()
    }

    companion object {
        const val ACTION_STOP = "com.smartalarm.STOP"
        private const val CHANNEL_ID = "alarms"
        private const val NOTIFICATION_ID = 42
    }
}
