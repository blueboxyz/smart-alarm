package com.smartalarm

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

class AlarmReceiver : BroadcastReceiver() {
    override fun onReceive(ctx: Context, intent: Intent) {
        val id = intent.getIntExtra(Scheduler.EXTRA_ID, -1)
        val kind = intent.getIntExtra(Scheduler.EXTRA_KIND, Scheduler.KIND_MAIN)

        // The daily alarm repeats: queue tomorrow's before ringing today's.
        if (kind == Scheduler.KIND_MAIN) {
            AlarmStore.find(ctx, id)?.let { Scheduler.scheduleMain(ctx, it) }
        }

        val mode = if (kind == Scheduler.KIND_CHECK) Scheduler.MODE_CHECK else Scheduler.MODE_RING
        ctx.startForegroundService(
            Intent(ctx, AlarmService::class.java)
                .putExtra(Scheduler.EXTRA_ID, id)
                .putExtra(Scheduler.EXTRA_MODE, mode)
        )
    }
}

class BootReceiver : BroadcastReceiver() {
    override fun onReceive(ctx: Context, intent: Intent) {
        Scheduler.rescheduleAll(ctx)
    }
}
