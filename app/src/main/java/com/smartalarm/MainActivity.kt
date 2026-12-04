@file:OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)

package com.smartalarm

import android.Manifest
import android.annotation.SuppressLint
import android.app.AlarmManager
import android.app.NotificationManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.PowerManager
import android.provider.Settings
import android.text.format.DateFormat
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.ArrowBack
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ExtendedFloatingActionButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.delay

class MainActivity : ComponentActivity() {
    private val resumeTick = mutableIntStateOf(0)

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent { SmartTheme { App(resumeTick.intValue) } }
    }

    override fun onResume() {
        super.onResume()
        resumeTick.intValue++
    }
}

sealed interface Screen {
    object Home : Screen
    data class Edit(val alarm: Alarm, val isNew: Boolean) : Screen
    object Journal : Screen
    object Sleep : Screen
    object Science : Screen
}

@Composable
fun App(tick: Int) {
    val ctx = LocalContext.current
    var screen by remember { mutableStateOf<Screen>(Screen.Home) }
    var alarms by remember { mutableStateOf(AlarmStore.load(ctx)) }
    LaunchedEffect(tick) { alarms = AlarmStore.load(ctx) }

    fun save(a: Alarm): Alarm {
        val saved = a.copy(enabled = true)
        AlarmStore.upsert(ctx, saved)
        Scheduler.scheduleMain(ctx, saved)
        alarms = AlarmStore.load(ctx)
        return saved
    }

    Surface(Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.background) {
        when (val s = screen) {
            Screen.Home -> HomeScreen(
                alarms = alarms,
                tick = tick,
                onAdd = { screen = Screen.Edit(Alarm(id = AlarmStore.nextId(alarms)), true) },
                onEdit = { screen = Screen.Edit(it, false) },
                onToggle = { a, on ->
                    val u = a.copy(enabled = on)
                    AlarmStore.upsert(ctx, u)
                    Scheduler.scheduleMain(ctx, u)
                    alarms = AlarmStore.load(ctx)
                },
                onJournal = { screen = Screen.Journal },
                onSleep = { screen = Screen.Sleep },
                onScience = { screen = Screen.Science },
            )
            is Screen.Edit -> {
                BackHandler { screen = Screen.Home }
                EditorScreen(
                    initial = s.alarm,
                    isNew = s.isNew,
                    onBack = { screen = Screen.Home },
                    onSave = {
                        val saved = save(it)
                        Toast.makeText(ctx, "Rings in ${untilText(Scheduler.nextTrigger(saved))}", Toast.LENGTH_SHORT).show()
                        screen = Screen.Home
                    },
                    onTest = {
                        val saved = save(it)
                        Scheduler.set(ctx, saved.id, Scheduler.KIND_TEST, System.currentTimeMillis() + 10_000L)
                        Toast.makeText(ctx, "Test alarm in 10 seconds. Lock your phone to see it full screen.", Toast.LENGTH_LONG).show()
                        screen = Screen.Home
                    },
                    onDelete = {
                        Scheduler.cancelAll(ctx, s.alarm.id)
                        AlarmStore.delete(ctx, s.alarm.id)
                        alarms = AlarmStore.load(ctx)
                        screen = Screen.Home
                    },
                )
            }
            Screen.Journal -> {
                BackHandler { screen = Screen.Home }
                JournalScreen(onBack = { screen = Screen.Home })
            }
            Screen.Sleep -> {
                BackHandler { screen = Screen.Home }
                SleepScreen(
                    onBack = { screen = Screen.Home },
                    onCreateAlarm = { h, m ->
                        screen = Screen.Edit(Alarm(id = AlarmStore.nextId(alarms), hour = h, minute = m, days = emptySet()), true)
                    },
                )
            }
            Screen.Science -> {
                BackHandler { screen = Screen.Home }
                ScienceScreen(onBack = { screen = Screen.Home })
            }
        }
    }
}

@Composable
fun HomeScreen(
    alarms: List<Alarm>, tick: Int, onAdd: () -> Unit, onEdit: (Alarm) -> Unit,
    onToggle: (Alarm, Boolean) -> Unit, onJournal: () -> Unit, onSleep: () -> Unit, onScience: () -> Unit,
) {
    val ctx = LocalContext.current
    var now by remember { mutableLongStateOf(System.currentTimeMillis()) }
    LaunchedEffect(tick) {
        while (true) {
            now = System.currentTimeMillis()
            delay(20_000)
        }
    }
    val sorted = alarms.sortedWith(compareBy({ it.hour }, { it.minute }))
    val next = alarms.filter { it.enabled }.minOfOrNull { Scheduler.nextTrigger(it) }
    val streak = remember(tick) { Stats.streak(ctx) }
    val best = remember(tick) { Stats.best(ctx) }
    val spread = remember(tick) { Stats.wakeSpread(ctx) }

    Scaffold(
        containerColor = MaterialTheme.colorScheme.background,
        floatingActionButton = {
            ExtendedFloatingActionButton(
                onClick = onAdd,
                icon = { Icon(Icons.Default.Add, contentDescription = null) },
                text = { Text("New alarm") },
                containerColor = MaterialTheme.colorScheme.primary,
                contentColor = MaterialTheme.colorScheme.onPrimary,
            )
        },
    ) { pad ->
        LazyColumn(
            Modifier.padding(pad).fillMaxSize(),
            contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 20.dp, bottom = 110.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            item {
                Column(Modifier.padding(bottom = 4.dp)) {
                    Text(
                        "Smart Alarm", style = MaterialTheme.typography.headlineLarge,
                        fontWeight = FontWeight.SemiBold,
                    )
                    Text(
                        if (next == null) "No alarms on" else "Next alarm in ${untilText(next, now)}",
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        style = MaterialTheme.typography.titleMedium,
                    )
                    FlowRow(
                        Modifier.padding(top = 12.dp),
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                        verticalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        Pill("$streak day streak", highlight = streak > 0)
                        Pill("Best: $best")
                        spread?.let { Pill("Wake time ±$it min") }
                    }
                    FlowRow(Modifier.padding(top = 4.dp)) {
                        TextButton(onClick = onSleep) { Text("Sleep planner") }
                        TextButton(onClick = onScience) { Text("The science") }
                        TextButton(onClick = onJournal) { Text("Dream journal") }
                    }
                }
            }
            item { PermissionCard(tick, alarms.any { it.task == Task.WALK || it.task == Task.MIX }) }
            if (sorted.isEmpty()) {
                item {
                    Card(colors = CardDefaults.cardColors(containerColor = Panel), shape = RoundedCornerShape(24.dp)) {
                        Text(
                            "No alarms yet. Tap New alarm to set your first one.",
                            modifier = Modifier.padding(24.dp),
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                }
            }
            items(sorted, key = { it.id }) { a ->
                AlarmCard(a, now, onClick = { onEdit(a) }, onToggle = { onToggle(a, it) })
            }
        }
    }
}

@Composable
fun Pill(text: String, highlight: Boolean = false) {
    Surface(
        shape = RoundedCornerShape(50),
        color = if (highlight) MaterialTheme.colorScheme.primaryContainer else MaterialTheme.colorScheme.surfaceVariant,
        contentColor = if (highlight) MaterialTheme.colorScheme.onPrimaryContainer else MaterialTheme.colorScheme.onSurface,
    ) {
        Text(text, modifier = Modifier.padding(horizontal = 12.dp, vertical = 6.dp), style = MaterialTheme.typography.labelLarge)
    }
}

@Composable
private fun AlarmCard(a: Alarm, now: Long, onClick: () -> Unit, onToggle: (Boolean) -> Unit) {
    val ctx = LocalContext.current
    Card(
        onClick = onClick,
        colors = CardDefaults.cardColors(containerColor = Panel),
        shape = RoundedCornerShape(24.dp),
    ) {
        Column(Modifier.padding(20.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Text(
                        clock(ctx, a.hour, a.minute), fontSize = 44.sp, fontWeight = FontWeight.Light,
                        color = if (a.enabled) MaterialTheme.colorScheme.onSurface else MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                    Text(
                        listOf(a.label, a.daysLabel()).filter { it.isNotBlank() }.joinToString(" · "),
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
                Switch(checked = a.enabled, onCheckedChange = onToggle)
            }
            if (a.enabled) {
                Text(
                    "Rings in ${untilText(Scheduler.nextTrigger(a), now)}",
                    color = MaterialTheme.colorScheme.primary, style = MaterialTheme.typography.labelLarge,
                )
            }
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Pill(a.taskLabel())
                Pill(a.checksLabel())
                Pill(Sounds.label(a))
                if (a.sunrise > 0) Pill("Sunrise ${a.sunrise}m")
                if (a.smartWindow > 0) Pill("Smart ${a.smartWindow}m")
            }
        }
    }
}

private data class Fix(val title: String, val body: String, val action: () -> Unit)

@SuppressLint("BatteryLife")
@Composable
private fun PermissionCard(tick: Int, needsSteps: Boolean) {
    val ctx = LocalContext.current
    var asked by remember { mutableIntStateOf(0) }
    val permission = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { asked++ }
    val fixes = remember(tick, asked, needsSteps) { buildFixes(ctx, needsSteps) { permission.launch(it) } }
    if (fixes.isEmpty()) return

    Card(
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.secondaryContainer),
        shape = RoundedCornerShape(24.dp),
    ) {
        Column(Modifier.padding(20.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Text("So your alarms always ring", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold)
            fixes.forEach { f ->
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        Text(f.title, fontWeight = FontWeight.Medium)
                        Text(f.body, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSecondaryContainer.copy(alpha = 0.8f))
                    }
                    TextButton(onClick = f.action) { Text("Allow") }
                }
            }
        }
    }
}

@SuppressLint("BatteryLife")
private fun buildFixes(ctx: Context, needsSteps: Boolean, request: (String) -> Unit): List<Fix> {
    val pkg = Uri.parse("package:${ctx.packageName}")
    fun open(intent: Intent) {
        try {
            ctx.startActivity(intent)
        } catch (_: Exception) {
            ctx.startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, pkg))
        }
    }
    val list = mutableListOf<Fix>()
    if (Build.VERSION.SDK_INT >= 33 &&
        ctx.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
    ) {
        list += Fix("Notifications", "Needed to ring and to show wake-up checks.") { request(Manifest.permission.POST_NOTIFICATIONS) }
    }
    if (Build.VERSION.SDK_INT >= 34 && !ctx.getSystemService(NotificationManager::class.java).canUseFullScreenIntent()) {
        list += Fix("Full-screen alarms", "Shows the alarm over your lock screen.") {
            open(Intent(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT, pkg))
        }
    }
    if (Build.VERSION.SDK_INT in 31..32 && !ctx.getSystemService(AlarmManager::class.java).canScheduleExactAlarms()) {
        list += Fix("Exact alarms", "Lets alarms ring on the minute.") {
            open(Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, pkg))
        }
    }
    if (!ctx.getSystemService(PowerManager::class.java).isIgnoringBatteryOptimizations(ctx.packageName)) {
        list += Fix("Unrestricted battery", "Stops Android from delaying your alarms.") {
            open(Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, pkg))
        }
    }
    if (needsSteps && Build.VERSION.SDK_INT >= 29 &&
        ctx.checkSelfPermission(Manifest.permission.ACTIVITY_RECOGNITION) != PackageManager.PERMISSION_GRANTED
    ) {
        list += Fix("Step counting", "Used by the Walk task.") { request(Manifest.permission.ACTIVITY_RECOGNITION) }
    }
    return list
}

@Composable
fun JournalScreen(onBack: () -> Unit) {
    val ctx = LocalContext.current
    val entries = remember { JournalStore.load(ctx) }
    Scaffold(
        containerColor = MaterialTheme.colorScheme.background,
        topBar = {
            TopAppBar(
                title = { Text("Dream journal") },
                navigationIcon = { IconButton(onClick = onBack) { Icon(Icons.Default.ArrowBack, "Back") } },
                colors = TopAppBarDefaults.topAppBarColors(containerColor = MaterialTheme.colorScheme.background),
            )
        },
    ) { pad ->
        LazyColumn(
            Modifier.padding(pad).fillMaxSize(),
            contentPadding = PaddingValues(16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            if (entries.isEmpty()) {
                item {
                    Text(
                        "No entries yet. Choose Dream journal as an alarm's task and your entries will collect here.",
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            }
            items(entries, key = { it.time }) { e ->
                Card(colors = CardDefaults.cardColors(containerColor = Panel), shape = RoundedCornerShape(20.dp)) {
                    Column(Modifier.fillMaxWidth().padding(18.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Text(
                            DateFormat.format("EEEE, MMM d · ", e.time).toString() + DateFormat.getTimeFormat(ctx).format(e.time) +
                                if (e.label.isNotBlank()) " · ${e.label}" else "",
                            color = MaterialTheme.colorScheme.primary, style = MaterialTheme.typography.labelLarge,
                        )
                        Text(e.text, style = MaterialTheme.typography.bodyLarge)
                    }
                }
            }
        }
    }
}
