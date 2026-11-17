package com.smartalarm

import android.Manifest
import android.app.Activity
import android.app.KeyguardManager
import android.content.Context
import android.content.pm.PackageManager
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.os.Build
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.journeyapps.barcodescanner.ScanContract
import com.journeyapps.barcodescanner.ScanOptions
import kotlinx.coroutines.delay
import kotlin.math.sqrt
import kotlin.random.Random

private val PHRASES = listOf(
    "I am awake and ready to start my day",
    "The early bird gets the worm",
    "Rise and shine, today is going to be great",
    "Cold water and sunlight will wake me up",
    "I will not crawl back into bed",
)

@Composable
fun TaskHost(type: Int, alarm: Alarm, check: Boolean, onDone: () -> Unit) {
    when (type) {
        Task.SHAKE -> ShakeTask(if (check) 15 else alarm.shakeCount, onDone)
        Task.TYPING -> TypingTask(alarm.phrase, onDone)
        Task.MEMORY -> MemoryTask(if (check) 0 else alarm.difficulty, onDone)
        Task.TAP -> TapTask(if (check) 0 else alarm.difficulty, onDone)
        Task.WALK -> WalkTask(if (check) 15 else alarm.steps, onDone)
        Task.QR -> if (alarm.qrCode.isBlank()) {
            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                Hint("No code is saved for this alarm, so here's math instead.")
                MathTask(alarm.difficulty, onDone)
            }
        } else {
            QrTask(alarm.qrCode, onDone)
        }
        Task.JOURNAL -> JournalTask(alarm, onDone)
        else -> MathTask(if (check) 0 else alarm.difficulty, onDone)
    }
}

@Composable
private fun Hint(text: String) {
    Text(
        text, color = Color.White.copy(alpha = 0.8f), textAlign = TextAlign.Center,
        style = MaterialTheme.typography.bodyLarge, modifier = Modifier.padding(bottom = 8.dp)
    )
}

@Composable
private fun SensorEffect(type: Int, onEvent: (SensorEvent) -> Unit): Boolean {
    val ctx = LocalContext.current
    val sm = remember { ctx.getSystemService(Context.SENSOR_SERVICE) as SensorManager }
    val sensor = remember(type) { sm.getDefaultSensor(type) }
    val callback by rememberUpdatedState(onEvent)
    DisposableEffect(sensor) {
        val listener = object : SensorEventListener {
            override fun onSensorChanged(e: SensorEvent) = callback(e)
            override fun onAccuracyChanged(s: Sensor?, accuracy: Int) {}
        }
        if (sensor != null) sm.registerListener(listener, sensor, SensorManager.SENSOR_DELAY_GAME)
        onDispose { sm.unregisterListener(listener) }
    }
    return sensor != null
}

@Composable
private fun CounterRing(value: Int, target: Int, caption: String) {
    Box(Modifier.size(210.dp), contentAlignment = Alignment.Center) {
        CircularProgressIndicator(
            progress = { (value.toFloat() / target).coerceAtMost(1f) },
            modifier = Modifier.fillMaxSize(),
            color = MaterialTheme.colorScheme.primary,
            strokeWidth = 12.dp,
            trackColor = Color.White.copy(alpha = 0.12f),
        )
        Column(horizontalAlignment = Alignment.CenterHorizontally) {
            Text("$value", fontSize = 60.sp, fontWeight = FontWeight.Light, color = Color.White)
            Text("of $target $caption", color = Color.White.copy(alpha = 0.7f))
        }
    }
}

// ---- Math ----

private fun makeProblem(difficulty: Int): Pair<String, Int> {
    val r = Random.Default
    return when (difficulty) {
        0 -> {
            val a = r.nextInt(10, 50); val b = r.nextInt(10, 50)
            "$a + $b" to a + b
        }
        2 -> {
            val a = r.nextInt(11, 30); val b = r.nextInt(3, 10)
            val c = r.nextInt(11, 20); val d = r.nextInt(3, 10)
            "$a × $b + $c × $d" to a * b + c * d
        }
        else -> {
            val a = r.nextInt(12, 50); val b = r.nextInt(3, 10); val c = r.nextInt(10, 100)
            "$a × $b + $c" to a * b + c
        }
    }
}

@Composable
fun MathTask(difficulty: Int, onDone: () -> Unit) {
    var problem by remember { mutableStateOf(makeProblem(difficulty)) }
    var entry by remember { mutableStateOf("") }
    var wrong by remember { mutableStateOf(false) }

    Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(16.dp)) {
        Text(problem.first, fontSize = 40.sp, fontWeight = FontWeight.SemiBold, color = Color.White)
        Surface(
            shape = RoundedCornerShape(18.dp),
            color = if (wrong) MaterialTheme.colorScheme.error.copy(alpha = 0.25f) else Color.White.copy(alpha = 0.08f),
            modifier = Modifier.fillMaxWidth(),
        ) {
            Text(
                if (wrong && entry.isEmpty()) "Wrong. Here's a new one." else entry.ifEmpty { "?" },
                fontSize = 32.sp, textAlign = TextAlign.Center, color = Color.White,
                modifier = Modifier.padding(vertical = 14.dp),
            )
        }
        Keypad { key ->
            when (key) {
                "⌫" -> entry = entry.dropLast(1)
                "OK" -> if (entry.toIntOrNull() == problem.second) {
                    onDone()
                } else {
                    wrong = true
                    entry = ""
                    problem = makeProblem(difficulty)
                }
                else -> {
                    wrong = false
                    if (entry.length < 6) entry += key
                }
            }
        }
    }
}

@Composable
private fun Keypad(onKey: (String) -> Unit) {
    val rows = listOf(
        listOf("1", "2", "3"), listOf("4", "5", "6"),
        listOf("7", "8", "9"), listOf("⌫", "0", "OK"),
    )
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        rows.forEach { row ->
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                row.forEach { k ->
                    Button(
                        onClick = { onKey(k) },
                        modifier = Modifier.size(width = 92.dp, height = 62.dp),
                        shape = RoundedCornerShape(18.dp),
                        colors = if (k == "OK") ButtonDefaults.buttonColors()
                        else ButtonDefaults.buttonColors(containerColor = Color.White.copy(alpha = 0.1f), contentColor = Color.White),
                    ) { Text(k, fontSize = 24.sp) }
                }
            }
        }
    }
}

// ---- Shake ----

@Composable
fun ShakeTask(target: Int, onDone: () -> Unit) {
    var count by remember { mutableIntStateOf(0) }
    var last by remember { mutableLongStateOf(0L) }
    val ok = SensorEffect(Sensor.TYPE_ACCELEROMETER) { e ->
        val g = sqrt(e.values[0] * e.values[0] + e.values[1] * e.values[1] + e.values[2] * e.values[2])
        val now = System.currentTimeMillis()
        if (g > 20f && now - last > 250) {
            last = now
            count++
            RingState.touch()
            if (count == target) onDone()
        }
    }
    Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(16.dp)) {
        Hint(if (ok) "Shake your phone hard. Gentle wiggles don't count." else "This phone has no motion sensor. Pick another task in settings.")
        CounterRing(count, target, "shakes")
        if (!ok) MathTask(1, onDone)
    }
}

// ---- Walk ----

@Composable
fun WalkTask(target: Int, onDone: () -> Unit) {
    val ctx = LocalContext.current
    val allowed = Build.VERSION.SDK_INT < 29 ||
        ctx.checkSelfPermission(Manifest.permission.ACTIVITY_RECOGNITION) == PackageManager.PERMISSION_GRANTED
    val sm = remember { ctx.getSystemService(Context.SENSOR_SERVICE) as SensorManager }
    val detector = remember { allowed && sm.getDefaultSensor(Sensor.TYPE_STEP_DETECTOR) != null }
    var steps by remember { mutableIntStateOf(0) }
    var last by remember { mutableLongStateOf(0L) }

    fun step() {
        steps++
        RingState.touch()
        if (steps == target) onDone()
    }

    if (detector) {
        SensorEffect(Sensor.TYPE_STEP_DETECTOR) { step() }
    } else {
        SensorEffect(Sensor.TYPE_ACCELEROMETER) { e ->
            val g = sqrt(e.values[0] * e.values[0] + e.values[1] * e.values[1] + e.values[2] * e.values[2])
            val now = System.currentTimeMillis()
            if (g > 12.5f && now - last > 350) {
                last = now
                step()
            }
        }
    }
    Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(16.dp)) {
        Hint("Get out of bed and walk around with your phone in your hand.")
        CounterRing(steps, target, "steps")
    }
}

// ---- Typing ----

private fun normalize(s: String) = s.trim().replace(Regex("\\s+"), " ").lowercase().trimEnd('.', '!')

@Composable
fun TypingTask(phrase: String, onDone: () -> Unit) {
    val target = remember { phrase.ifBlank { PHRASES.random() } }
    var text by remember { mutableStateOf("") }
    var error by remember { mutableStateOf(false) }
    Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(16.dp)) {
        Hint("Type this exactly:")
        Surface(shape = RoundedCornerShape(18.dp), color = Color.White.copy(alpha = 0.08f), modifier = Modifier.fillMaxWidth()) {
            Text(
                target, style = MaterialTheme.typography.titleLarge, color = Color.White,
                textAlign = TextAlign.Center, modifier = Modifier.padding(18.dp)
            )
        }
        OutlinedTextField(
            value = text,
            onValueChange = { text = it; error = false; RingState.touch() },
            modifier = Modifier.fillMaxWidth(),
            isError = error,
            supportingText = { if (error) Text("That doesn't match yet.") },
            keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.None, autoCorrect = false),
        )
        Button(onClick = { if (normalize(text) == normalize(target)) onDone() else error = true }, modifier = Modifier.fillMaxWidth().height(56.dp)) {
            Text("Submit", fontSize = 18.sp)
        }
    }
}

// ---- Memory ----

@Composable
fun MemoryTask(difficulty: Int, onDone: () -> Unit) {
    val length = 4 + difficulty
    var round by remember { mutableIntStateOf(0) }
    val sequence = remember(round) { List(length) { Random.nextInt(9) } }
    var lit by remember { mutableIntStateOf(-1) }
    var showing by remember { mutableStateOf(true) }
    var pos by remember { mutableIntStateOf(0) }
    var message by remember { mutableStateOf("Watch the pattern") }
    var tapped by remember { mutableIntStateOf(-1) }
    var taps by remember { mutableIntStateOf(0) }

    LaunchedEffect(round) {
        showing = true
        pos = 0
        delay(800)
        for (i in sequence) {
            lit = i
            delay(550)
            lit = -1
            delay(220)
            RingState.touch()
        }
        showing = false
        message = "Now repeat it"
    }
    LaunchedEffect(taps) {
        delay(180)
        tapped = -1
    }

    Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(14.dp)) {
        Hint(message)
        Text("$pos / $length", color = Color.White.copy(alpha = 0.7f))
        for (r in 0 until 3) {
            Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                for (c in 0 until 3) {
                    val i = r * 3 + c
                    val on = lit == i || tapped == i
                    Box(
                        Modifier
                            .size(92.dp)
                            .clip(RoundedCornerShape(22.dp))
                            .background(if (on) MaterialTheme.colorScheme.primary else Color.White.copy(alpha = 0.1f))
                            .clickable(enabled = !showing) {
                                tapped = i
                                taps++
                                if (sequence[pos] == i) {
                                    pos++
                                    if (pos == length) onDone()
                                } else {
                                    message = "Wrong tile. Watch again."
                                    round++
                                }
                            }
                    )
                }
            }
        }
    }
}

// ---- Tap targets ----

@Composable
fun TapTask(difficulty: Int, onDone: () -> Unit) {
    val target = listOf(10, 15, 22)[difficulty.coerceIn(0, 2)]
    val dot = listOf(72, 56, 42)[difficulty.coerceIn(0, 2)].dp
    var hits by remember { mutableIntStateOf(0) }
    var fx by remember { mutableFloatStateOf(0.5f) }
    var fy by remember { mutableFloatStateOf(0.5f) }

    Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Hint("Tap the dot. It jumps every time.")
        Text("$hits / $target", color = Color.White, style = MaterialTheme.typography.titleLarge)
        BoxWithConstraints(
            Modifier
                .fillMaxWidth()
                .height(420.dp)
                .clip(RoundedCornerShape(24.dp))
                .background(Color.White.copy(alpha = 0.06f))
        ) {
            val maxX = maxWidth - dot
            val maxY = maxHeight - dot
            Box(
                Modifier
                    .offset(x = maxX * fx, y = maxY * fy)
                    .size(dot)
                    .clip(CircleShape)
                    .background(MaterialTheme.colorScheme.primary)
                    .clickable {
                        hits++
                        fx = Random.nextFloat()
                        fy = Random.nextFloat()
                        if (hits == target) onDone()
                    }
            )
        }
    }
}

// ---- QR / barcode ----

@Composable
fun QrTask(code: String, onDone: () -> Unit) {
    val ctx = LocalContext.current
    var message by remember { mutableStateOf("Go to where you put your code and scan it.") }
    val launcher = rememberLauncherForActivityResult(ScanContract()) { r ->
        RingState.touch()
        when (r.contents) {
            null -> message = "Scan cancelled. Try again."
            code -> onDone()
            else -> message = "That's a different code. Find the one you saved."
        }
    }
    Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(16.dp)) {
        Hint(message)
        Button(
            onClick = {
                RingState.touchFor(90_000L)
                (ctx as? Activity)?.let { act ->
                    act.getSystemService(KeyguardManager::class.java)?.requestDismissKeyguard(act, null)
                }
                launcher.launch(ScanOptions().apply {
                    setPrompt("Scan your wake-up code")
                    setBeepEnabled(false)
                    setOrientationLocked(false)
                })
            },
            modifier = Modifier.fillMaxWidth().height(64.dp),
        ) { Text("Open scanner", fontSize = 18.sp) }
    }
}

// ---- Dream journal ----

@Composable
fun JournalTask(alarm: Alarm, onDone: () -> Unit) {
    val ctx = LocalContext.current
    val target = alarm.journalChars
    var text by remember { mutableStateOf("") }
    val length = text.trim().length
    val words = text.trim().split(Regex("\\s+")).count { it.length > 1 }
    val enoughWords = words >= target / 12
    val ready = length >= target && enoughWords

    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Hint("Write down your dream, or anything you remember from the night.")
        OutlinedTextField(
            value = text,
            onValueChange = { text = it; RingState.touch() },
            modifier = Modifier.fillMaxWidth().heightIn(min = 220.dp),
            placeholder = { Text("I was in a…") },
            keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Sentences),
        )
        LinearProgressIndicator(
            progress = { (length.toFloat() / target).coerceAtMost(1f) },
            modifier = Modifier.fillMaxWidth(),
            trackColor = Color.White.copy(alpha = 0.12f),
        )
        Text(
            "$length / $target characters" + if (length >= target && !enoughWords) ". Use real words." else "",
            color = Color.White.copy(alpha = 0.75f),
        )
        Button(
            onClick = {
                JournalStore.add(ctx, alarm.label, text.trim())
                onDone()
            },
            enabled = ready,
            modifier = Modifier.fillMaxWidth().height(56.dp),
        ) { Text("Save entry", fontSize = 18.sp) }
    }
}
