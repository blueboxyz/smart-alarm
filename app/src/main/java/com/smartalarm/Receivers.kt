package com.smartalarm

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

class AlarmReceiver : BroadcastReceiver() {
    override fun onReceive(c: Context, intent: Intent) {
        val id = intent.getIntExtra(Scheduler.EXTRA_ID, -1)
        val kind = intent.getIntExtra(Scheduler.EXTRA_KIND, Scheduler.KIND_MAIN)
        val alarm = AlarmStore.find(c, id)

        when (kind) {
            Scheduler.KIND_PREWAKE -> {
                if (alarm != null && alarm.enabled) {
                    c.startForegroundService(Intent(c, DawnService::class.java).putExtra(Scheduler.EXTRA_ID, id))
                }
                return
            }
            Scheduler.KIND_BEDTIME -> {
                Bedtime.notify(c)
                return
            }
            Scheduler.KIND_MAIN -> {
                Session.start(c, id, test = false)
                if (alarm != null) {
                    if (alarm.days.isEmpty()) AlarmStore.upsert(c, alarm.copy(enabled = false))
                    else Scheduler.scheduleMain(c, alarm)
                }
                ring(c, id, Scheduler.MODE_RING)
            }
            Scheduler.KIND_TEST -> {
                Session.start(c, id, test = true)
                ring(c, id, Scheduler.MODE_RING)
            }
            Scheduler.KIND_CHECK -> ring(c, id, Scheduler.MODE_CHECK)
            Scheduler.KIND_ESCALATE -> {
                // Backup in case the ringing service was killed during a check.
                Session.markMissed(c)
                ring(c, id, Scheduler.MODE_RING)
            }
            else -> ring(c, id, Scheduler.MODE_RING)
        }
    }

    private fun ring(c: Context, id: Int, mode: Int) {
        c.startForegroundService(
            Intent(c, AlarmService::class.java)
                .putExtra(Scheduler.EXTRA_ID, id)
                .putExtra(Scheduler.EXTRA_MODE, mode)
        )
    }
}

class BootReceiver : BroadcastReceiver() {
    override fun onReceive(c: Context, intent: Intent) {
        Scheduler.rescheduleAll(c)
    }
}
