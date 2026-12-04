package com.smartalarm

import android.content.Context
import android.content.Intent
import android.os.Bundle
import android.text.format.DateFormat
import android.view.KeyEvent
import android.view.WindowManager
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.ui.draw.clip
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.systemBarsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.LocalContentColor
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.input.pointer.PointerEventPass
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.delay
import java.util.Date

class RingActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setShowWhenLocked(true)
        setTurnScreenOn(true)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        setContent { SmartTheme { RingScreen { finishAndRemoveTask() } } }
    }

    // Volume buttons do nothing while the alarm is up.
    override fun onKeyDown(keyCode: Int, event: KeyEvent?): Boolean = when (keyCode) {
        KeyEvent.KEYCODE_VOLUME_UP, KeyEvent.KEYCODE_VOLUME_DOWN, KeyEvent.KEYCODE_VOLUME_MUTE -> true
        else -> super.onKeyDown(keyCode, event)
    }

    override fun onKeyUp(keyCode: Int, event: KeyEvent?): Boolean = when (keyCode) {
        KeyEvent.KEYCODE_VOLUME_UP, KeyEvent.KEYCODE_VOLUME_DOWN, KeyEvent.KEYCODE_VOLUME_MUTE -> true
        else -> super.onKeyUp(keyCode, event)
    }
}

private fun makePlan(ctx: Context, a: Alarm, mode: Int): List<Int> {
    val check = mode == Scheduler.MODE_CHECK
    val n = if (check) 1 else a.taskCount + Session.extra(ctx)
    val base = if (check) a.checkTask else a.task
    return List(n.coerceAtLeast(1)) { if (base == Task.MIX) Task.mixPool.random() else base }
}

@Composable
fun RingScreen(onFinish: () -> Unit) {
    val ctx = LocalContext.current
    val alarm = remember { AlarmStore.find(ctx, RingState.alarmId) ?: Alarm(id = RingState.alarmId) }
    var now by remember { mutableLongStateOf(System.currentTimeMillis()) }
    var mode by remember { mutableIntStateOf(RingState.mode) }
    var inTask by remember { mutableStateOf(false) }
    var done by remember { mutableIntStateOf(0) }
    var plan by remember { mutableStateOf(makePlan(ctx, alarm, RingState.mode)) }
    var message by remember { mutableStateOf<String?>(null) }
    var finished by remember { mutableStateOf(false) }
    var afterWake by remember { mutableStateOf<String?>(null) }
    val smartEarly = remember { Session.smartEarly(ctx) }
    val check = mode == Scheduler.MODE_CHECK
    val canSnooze = remember(mode) {
        !check && alarm.snooze && alarm.id >= 0 && !Session.snoozed(ctx) && Session.checkIndex(ctx) < 0
    }

    fun leaveTask() {
        inTask = false
        RingState.inTask = false
    }

    fun stopService() {
        ctx.startService(Intent(ctx, AlarmService::class.java).setAction(AlarmService.ACTION_STOP))
    }

    fun advance() {
        if (finished) return
        if (done + 1 < plan.size) {
            done++
            RingState.touch()
            return
        }
        finished = true
        leaveTask()
        val msg = if (check) Flow.finishCheck(ctx, alarm) else Flow.finishRing(ctx, alarm)
        stopService()
        if (check) {
            Toast.makeText(ctx, msg, Toast.LENGTH_LONG).show()
            onFinish()
        } else {
            afterWake = msg
        }
    }

    BackHandler { }

    LaunchedEffect(Unit) {
        while (true) {
            now = System.currentTimeMillis()
            val m = RingState.mode
            if (m == -1) {
                if (!finished) {
                    finished = true
                    onFinish()
                }
                break
            }
            if (m != mode) {
                if (mode == Scheduler.MODE_CHECK) message = "You missed the wake-up check, so you have 1 extra task."
                mode = m
                plan = makePlan(ctx, alarm, m)
                done = 0
                leaveTask()
            }
            delay(250)
        }
    }

    val idle = inTask && now - RingState.lastInteraction > RingState.INACTIVE_MS
    val p = if (inTask) 0.1f else ((now - RingState.ringStart) / 90_000f).coerceIn(0f, 1f)
    val background = Brush.verticalGradient(
        listOf(
            lerp(Color(0xFF0B0D1C), Color(0xFF2B1F4E), p),
            lerp(Color(0xFF14172E), Color(0xFFB4506A), p),
            lerp(Color(0xFF1B1E3A), Color(0xFFFFB05C), p),
        )
    )

    afterWake?.let {
        CompositionLocalProvider(LocalContentColor provides Color.White) { MorningScreen(it, onFinish) }
        return
    }

    CompositionLocalProvider(LocalContentColor provides Color.White) {
        Box(
            Modifier
                .fillMaxSize()
                .background(background)
                .pointerInput(Unit) {
                    awaitPointerEventScope {
                        while (true) {
                            awaitPointerEvent(PointerEventPass.Initial)
                            RingState.touch()
                        }
                    }
                }
        ) {
            if (!inTask) {
                ClockFace(
                    now = now, alarm = alarm, check = check, remaining = plan.size - done,
                    message = message ?: if (smartEarly > 0 && !check)
                        "Smart wake: you stirred in lighter sleep, so this rang $smartEarly min early." else null,
                    canSnooze = canSnooze,
                    onStart = {
                        message = null
                        inTask = true
                        RingState.inTask = true
                        RingState.touch()
                    },
                    onSnooze = {
                        finished = true
                        leaveTask()
                        Flow.snooze(ctx, alarm)
                        stopService()
                        Toast.makeText(ctx, "Snoozed for 9 minutes. 1 extra task added.", Toast.LENGTH_LONG).show()
                        onFinish()
                    },
                )
            } else {
                TaskPane(now, alarm, check, plan[done], done, plan.size, idle) { advance() }
            }
        }
    }
}

/** After the alarm: the steps that shake off sleep inertia fastest. */
@Composable
private fun MorningScreen(message: String, onClose: () -> Unit) {
    val steps = listOf(
        "Get bright light" to "Open the curtains or step outside for 10 min. Morning light clears grogginess and sets your body clock.",
        "Drink a glass of water" to "You lose water overnight. It's an easy first step out of bed.",
        "Move for 2 minutes" to "Stretch, walk or do a few squats. Activity raises your heart rate and alertness.",
        "Go easy for 20 minutes" to "Sleep inertia can last 15–30 min. Save big decisions and driving until it passes.",
    )
    var checked by remember { mutableStateOf(setOf<Int>()) }
    Column(
        Modifier
            .fillMaxSize()
            .background(Brush.verticalGradient(listOf(Color(0xFF2B1F4E), Color(0xFFB4506A), Color(0xFFFFB05C))))
            .systemBarsPadding()
            .verticalScroll(rememberScrollState())
            .padding(24.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        Spacer(Modifier.height(24.dp))
        Text("Good morning", fontSize = 40.sp, fontWeight = FontWeight.Light)
        Text(message, color = Color.White.copy(alpha = 0.85f))
        Spacer(Modifier.height(8.dp))
        steps.forEachIndexed { i, (title, body) ->
            val on = i in checked
            Surface(
                shape = RoundedCornerShape(18.dp),
                color = Color.Black.copy(alpha = if (on) 0.15f else 0.3f),
                contentColor = Color.White,
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(18.dp))
                    .clickable { checked = if (on) checked - i else checked + i },
            ) {
                Row(Modifier.padding(16.dp), verticalAlignment = Alignment.CenterVertically) {
                    Text(if (on) "✓" else "○", fontSize = 22.sp, modifier = Modifier.padding(end = 14.dp))
                    Column {
                        Text(title, fontWeight = FontWeight.SemiBold)
                        Text(body, style = MaterialTheme.typography.bodySmall, color = Color.White.copy(alpha = 0.8f))
                    }
                }
            }
        }
        Spacer(Modifier.height(8.dp))
        Button(
            onClick = onClose,
            modifier = Modifier.fillMaxWidth().height(56.dp),
            shape = RoundedCornerShape(20.dp),
            colors = ButtonDefaults.buttonColors(containerColor = Color.White, contentColor = Color(0xFF1B1E3A)),
        ) { Text(if (checked.size == steps.size) "All done" else "Close", fontSize = 18.sp) }
    }
}

@Composable
private fun ClockFace(
    now: Long, alarm: Alarm, check: Boolean, remaining: Int, message: String?,
    canSnooze: Boolean, onStart: () -> Unit, onSnooze: () -> Unit,
) {
    val ctx = LocalContext.current
    val is24 = DateFormat.is24HourFormat(ctx)
    Column(
        Modifier.fillMaxSize().systemBarsPadding().padding(24.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Spacer(Modifier.height(40.dp))
        Text(
            if (check) "WAKE-UP CHECK" else alarm.label.ifBlank { "ALARM" }.uppercase(),
            color = Color.White.copy(alpha = 0.7f), letterSpacing = 4.sp,
            style = MaterialTheme.typography.labelLarge,
        )
        Row(verticalAlignment = Alignment.Bottom) {
            Text(
                DateFormat.format(if (is24) "HH:mm" else "h:mm", now).toString(),
                fontSize = 96.sp, fontWeight = FontWeight.Light,
            )
            if (!is24) {
                Text(
                    DateFormat.format(" a", now).toString(), fontSize = 22.sp,
                    color = Color.White.copy(alpha = 0.8f), modifier = Modifier.padding(bottom = 22.dp),
                )
            }
        }
        Text(
            DateFormat.format("EEEE, MMMM d", now).toString(),
            color = Color.White.copy(alpha = 0.85f), style = MaterialTheme.typography.titleMedium,
        )

        Spacer(Modifier.weight(1f))
        if (check) {
            val left = RingState.countdown.coerceAtLeast(0)
            Box(Modifier.size(210.dp), contentAlignment = Alignment.Center) {
                CircularProgressIndicator(
                    progress = { left / RingState.CHECK_SECONDS.toFloat() },
                    modifier = Modifier.fillMaxSize(),
                    color = Color.White,
                    strokeWidth = 10.dp,
                    trackColor = Color.White.copy(alpha = 0.2f),
                )
                Column(horizontalAlignment = Alignment.CenterHorizontally) {
                    Text("%d:%02d".format(left / 60, left % 60), fontSize = 48.sp, fontWeight = FontWeight.Light)
                    Text(
                        "until the alarm\ncomes back", textAlign = TextAlign.Center,
                        color = Color.White.copy(alpha = 0.75f), style = MaterialTheme.typography.bodyMedium,
                    )
                }
            }
        } else {
            Text(
                if (remaining == 1) "1 task to turn this off" else "$remaining tasks to turn this off",
                style = MaterialTheme.typography.titleLarge,
            )
        }
        message?.let {
            Surface(
                shape = RoundedCornerShape(16.dp), color = Color.Black.copy(alpha = 0.35f),
                contentColor = Color.White, modifier = Modifier.padding(top = 20.dp),
            ) { Text(it, modifier = Modifier.padding(16.dp), textAlign = TextAlign.Center) }
        }
        Spacer(Modifier.weight(1f))

        Button(
            onClick = onStart,
            modifier = Modifier.fillMaxWidth().height(64.dp),
            shape = RoundedCornerShape(20.dp),
            colors = ButtonDefaults.buttonColors(containerColor = Color.White, contentColor = Color(0xFF1B1E3A)),
        ) { Text(if (check) "I'm awake" else "Start task", fontSize = 20.sp, fontWeight = FontWeight.SemiBold) }
        if (canSnooze) {
            TextButton(onClick = onSnooze, modifier = Modifier.padding(top = 4.dp)) {
                Text("Snooze 9 min (+1 task)", color = Color.White.copy(alpha = 0.85f))
            }
        }
        Spacer(Modifier.height(12.dp))
    }
}

@Composable
private fun TaskPane(
    now: Long, alarm: Alarm, check: Boolean, type: Int, index: Int, total: Int, idle: Boolean,
    onDone: () -> Unit,
) {
    val ctx = LocalContext.current
    Column(
        Modifier
            .fillMaxSize()
            .systemBarsPadding()
            .imePadding()
            .verticalScroll(rememberScrollState())
            .padding(20.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(16.dp),
    ) {
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            Text(DateFormat.getTimeFormat(ctx).format(Date(now)), style = MaterialTheme.typography.titleMedium)
            Spacer(Modifier.weight(1f))
            Text(
                if (check) "Wake-up check" else "Task ${index + 1} of $total",
                color = Color.White.copy(alpha = 0.8f),
            )
        }
        LinearProgressIndicator(
            progress = { index.toFloat() / total },
            modifier = Modifier.fillMaxWidth(),
            trackColor = Color.White.copy(alpha = 0.15f),
        )
        if (idle) {
            Surface(
                color = MaterialTheme.colorScheme.error, contentColor = MaterialTheme.colorScheme.onError,
                shape = RoundedCornerShape(16.dp), modifier = Modifier.fillMaxWidth(),
            ) {
                Text(
                    "Still there? The alarm is loud again. Keep going to quiet it.",
                    modifier = Modifier.padding(16.dp), fontWeight = FontWeight.SemiBold,
                )
            }
        } else if (check) {
            val left = RingState.countdown.coerceAtLeast(0)
            Text(
                "Countdown paused at %d:%02d while you work".format(left / 60, left % 60),
                color = Color.White.copy(alpha = 0.7f),
            )
        }
        Text(Task.name(type), style = MaterialTheme.typography.headlineMedium, fontWeight = FontWeight.SemiBold)
        key(index, type) { TaskHost(type, alarm, check, onDone) }
    }
}
