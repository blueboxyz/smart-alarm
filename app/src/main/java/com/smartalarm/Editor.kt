@file:OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)

package com.smartalarm

import android.content.Intent
import android.media.RingtoneManager
import android.net.Uri
import android.text.format.DateFormat
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ArrowBack
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.FilledTonalIconButton
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.InputChip
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.RadioButton
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SegmentedButton
import androidx.compose.material3.SegmentedButtonDefaults
import androidx.compose.material3.SingleChoiceSegmentedButtonRow
import androidx.compose.material3.Slider
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TimePicker
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.material3.rememberTimePickerState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.journeyapps.barcodescanner.ScanContract
import com.journeyapps.barcodescanner.ScanOptions
import kotlinx.coroutines.delay
import kotlin.math.roundToInt

@Composable
fun EditorScreen(
    initial: Alarm, isNew: Boolean, onBack: () -> Unit,
    onSave: (Alarm) -> Unit, onTest: (Alarm) -> Unit, onDelete: () -> Unit,
) {
    val ctx = LocalContext.current
    var a by remember { mutableStateOf(initial) }
    val time = rememberTimePickerState(initial.hour, initial.minute, DateFormat.is24HourFormat(ctx))
    fun current() = a.copy(hour = time.hour, minute = time.minute)

    var preview by remember { mutableStateOf<SoundPlayer?>(null) }
    fun stopPreview() {
        preview?.release()
        preview = null
    }
    DisposableEffect(Unit) { onDispose { preview?.release() } }
    LaunchedEffect(preview) {
        if (preview != null) {
            delay(5000)
            stopPreview()
        }
    }

    val tonePicker = rememberLauncherForActivityResult(ActivityResultContracts.StartActivityForResult()) { r ->
        @Suppress("DEPRECATION")
        val uri = r.data?.getParcelableExtra<Uri>(RingtoneManager.EXTRA_RINGTONE_PICKED_URI)
        if (uri != null) {
            val name = runCatching { RingtoneManager.getRingtone(ctx, uri)?.getTitle(ctx) }.getOrNull() ?: "Phone tone"
            a = a.copy(sound = uri.toString(), soundName = name)
        }
    }
    val qrScanner = rememberLauncherForActivityResult(ScanContract()) { r ->
        r.contents?.let { a = a.copy(qrCode = it) }
    }

    Scaffold(
        containerColor = MaterialTheme.colorScheme.background,
        topBar = {
            TopAppBar(
                title = { Text(if (isNew) "New alarm" else "Edit alarm") },
                navigationIcon = { IconButton(onClick = onBack) { Icon(Icons.Default.ArrowBack, "Back") } },
                colors = TopAppBarDefaults.topAppBarColors(containerColor = MaterialTheme.colorScheme.background),
            )
        },
    ) { pad ->
        Column(
            Modifier
                .padding(pad)
                .imePadding()
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 16.dp)
                .padding(bottom = 40.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp),
        ) {
            Box(Modifier.fillMaxWidth(), contentAlignment = Alignment.Center) { TimePicker(state = time) }
            run {
                val wake = Scheduler.nextTrigger(a.copy(hour = time.hour, minute = time.minute, enabled = true))
                val fmt = DateFormat.getTimeFormat(ctx)
                val five = fmt.format(java.util.Date(Bedtime.bedFor(wake, 5)))
                val six = fmt.format(java.util.Date(Bedtime.bedFor(wake, 6)))
                Note("Sleep-cycle bedtimes: $five (5 cycles, 7.5 h) or $six (6 cycles, 9 h). Allows about 15 min to fall asleep.")
            }

            OutlinedTextField(
                value = a.label,
                onValueChange = { a = a.copy(label = it.take(30)) },
                label = { Text("Label") },
                placeholder = { Text("Gym, Work, School…") },
                singleLine = true,
                modifier = Modifier.fillMaxWidth(),
            )

            Section("Repeat") {
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                    DAY_ORDER.forEach { d ->
                        val on = d in a.days
                        Box(
                            Modifier
                                .size(40.dp)
                                .clip(CircleShape)
                                .background(if (on) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.surfaceVariant)
                                .clickable { a = a.copy(days = if (on) a.days - d else a.days + d) },
                            contentAlignment = Alignment.Center,
                        ) {
                            Text(
                                DAY_LETTER.getValue(d), fontWeight = FontWeight.SemiBold,
                                color = if (on) MaterialTheme.colorScheme.onPrimary else MaterialTheme.colorScheme.onSurface,
                            )
                        }
                    }
                }
                Row {
                    TextButton(onClick = { a = a.copy(days = WEEKDAYS) }) { Text("Weekdays") }
                    TextButton(onClick = { a = a.copy(days = EVERY_DAY) }) { Text("Every day") }
                    TextButton(onClick = { a = a.copy(days = emptySet()) }) { Text("Once") }
                }
                Note(if (a.days.isEmpty()) "Rings once, then switches off." else "Repeats: ${a.daysLabel()}")
            }

            Section("Task to turn it off") {
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Task.all.forEach { t ->
                        FilterChip(selected = a.task == t, onClick = { a = a.copy(task = t) }, label = { Text(Task.name(t)) })
                    }
                }
                Note(Task.blurb(a.task))

                when (a.task) {
                    Task.SHAKE -> LabeledSlider("Shakes per task", a.shakeCount, 10..80) { a = a.copy(shakeCount = it) }
                    Task.WALK -> LabeledSlider("Steps per task", a.steps, 10..150, step = 5) { a = a.copy(steps = it) }
                    Task.JOURNAL -> LabeledSlider("Characters to write", a.journalChars, 50..600, step = 10) { a = a.copy(journalChars = it) }
                    Task.TYPING -> OutlinedTextField(
                        value = a.phrase,
                        onValueChange = { a = a.copy(phrase = it.take(120)) },
                        label = { Text("Your phrase") },
                        placeholder = { Text("Leave empty for a random one") },
                        modifier = Modifier.fillMaxWidth(),
                    )
                    Task.QR -> {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Text(
                                if (a.qrCode.isBlank()) "No code saved yet" else "Code saved",
                                color = if (a.qrCode.isBlank()) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.primary,
                                fontWeight = FontWeight.SemiBold, modifier = Modifier.weight(1f),
                            )
                            FilledTonalButton(onClick = {
                                qrScanner.launch(ScanOptions().apply {
                                    setPrompt("Scan the code you'll use to wake up")
                                    setBeepEnabled(false)
                                    setOrientationLocked(false)
                                })
                            }) { Text(if (a.qrCode.isBlank()) "Scan to save" else "Scan a new one") }
                        }
                        Note("Any QR code or product barcode works, like the one on your toothpaste. Keep it away from your bed.")
                    }
                }

                if (a.task in Task.usesDifficulty) {
                    Text("Difficulty", style = MaterialTheme.typography.labelLarge)
                    SingleChoiceSegmentedButtonRow(Modifier.fillMaxWidth()) {
                        DIFFICULTIES.forEachIndexed { i, label ->
                            SegmentedButton(
                                selected = a.difficulty == i,
                                onClick = { a = a.copy(difficulty = i) },
                                shape = SegmentedButtonDefaults.itemShape(i, DIFFICULTIES.size),
                            ) { Text(label) }
                        }
                    }
                }
            }

            Section("Gentle wake") {
                Text("Sunrise light", style = MaterialTheme.typography.labelLarge)
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    listOf(0, 5, 10, 15, 20, 30).forEach { m ->
                        FilterChip(
                            selected = a.sunrise == m, onClick = { a = a.copy(sunrise = m) },
                            label = { Text(if (m == 0) "Off" else "$m min") },
                        )
                    }
                }
                Note(
                    if (a.sunrise == 0) "No light before the alarm."
                    else "The screen glows from deep red to warm white over ${a.sunrise} min before the alarm. " +
                        "Dawn light before waking reduces grogginess. Lean the phone so it faces you."
                )
                Text("Smart wake window", style = MaterialTheme.typography.labelLarge)
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    listOf(0, 10, 20, 30).forEach { m ->
                        FilterChip(
                            selected = a.smartWindow == m, onClick = { a = a.copy(smartWindow = m) },
                            label = { Text(if (m == 0) "Off" else "$m min") },
                        )
                    }
                }
                Note(
                    if (a.smartWindow == 0) "Rings exactly at the set time."
                    else "Up to ${a.smartWindow} min early, the alarm rings as soon as you move in your sleep, a sign of " +
                        "lighter sleep. Waking from light sleep causes less grogginess than from deep sleep. Put the phone on " +
                        "the mattress near your pillow. If you lie still, it rings at the set time."
                )
            }

            Section("How many tasks") {
                Stepper(a.taskCount, 1..10) { a = a.copy(taskCount = it) }
                Note("Each missed wake-up check or snooze adds 1 more.")
            }

            Section("Wake-up checks") {
                Note("After you turn the alarm off, each check rings this many minutes after the one before. Miss one and the full alarm comes back with 1 extra task.")
                if (a.checks.isEmpty()) {
                    Note("No checks. The alarm ends once you finish the tasks.")
                } else {
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        a.checks.forEachIndexed { i, m ->
                            InputChip(
                                selected = false,
                                onClick = { a = a.copy(checks = a.checks.filterIndexed { j, _ -> j != i }) },
                                label = { Text("#${i + 1}: $m min") },
                                trailingIcon = { Icon(Icons.Default.Close, "Remove", Modifier.size(16.dp)) },
                            )
                        }
                    }
                }
                var newMinutes by remember { mutableIntStateOf(5) }
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Stepper(newMinutes, 1..60) { newMinutes = it }
                    Text("min", Modifier.padding(start = 4.dp))
                    Spacer(Modifier.weight(1f))
                    FilledTonalButton(
                        onClick = { a = a.copy(checks = a.checks + newMinutes) },
                        enabled = a.checks.size < 6,
                    ) { Text("Add check") }
                }
                if (a.checks.isNotEmpty()) {
                    Text("Check task", style = MaterialTheme.typography.labelLarge)
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Task.checkChoices.forEach { t ->
                            FilterChip(selected = a.checkTask == t, onClick = { a = a.copy(checkTask = t) }, label = { Text(Task.name(t)) })
                        }
                    }
                }
            }

            Section("Sound") {
                Sounds.builtins.forEachIndexed { i, name ->
                    val spec = "builtin:$i"
                    ChoiceRow(name, selected = a.sound == spec) {
                        stopPreview()
                        a = a.copy(sound = spec)
                    }
                }
                val custom = !Sounds.isBuiltin(a.sound)
                ChoiceRow(if (custom) a.soundName.ifBlank { "Phone tone" } else "Choose a phone tone…", selected = custom) {
                    stopPreview()
                    val intent = Intent(RingtoneManager.ACTION_RINGTONE_PICKER).apply {
                        putExtra(RingtoneManager.EXTRA_RINGTONE_TYPE, RingtoneManager.TYPE_ALARM)
                        putExtra(RingtoneManager.EXTRA_RINGTONE_SHOW_SILENT, false)
                        putExtra(RingtoneManager.EXTRA_RINGTONE_SHOW_DEFAULT, true)
                        if (custom) putExtra(RingtoneManager.EXTRA_RINGTONE_EXISTING_URI, Uri.parse(a.sound))
                    }
                    tonePicker.launch(intent)
                }
                OutlinedButton(onClick = {
                    if (preview != null) stopPreview()
                    else preview = SoundPlayer(ctx, a.sound).also { it.setGain(0.8f) }
                }) {
                    Icon(Icons.Default.PlayArrow, contentDescription = null, Modifier.size(18.dp))
                    Spacer(Modifier.width(6.dp))
                    Text(if (preview == null) "Preview" else "Stop")
                }
                SwitchRow("Start quiet and get louder", a.ramp) { a = a.copy(ramp = it) }
                Text("Vibration", style = MaterialTheme.typography.labelLarge)
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    VIBRATIONS.forEachIndexed { i, v ->
                        FilterChip(selected = a.vibration == i, onClick = { a = a.copy(vibration = i) }, label = { Text(v) })
                    }
                }
                LabeledSlider("Minimum volume", a.volume, 50..100, step = 5, suffix = "%") { a = a.copy(volume = it) }
                Note("If the volume gets turned down while it rings, it goes straight back up to this. The volume buttons are blocked on the alarm screen.")
            }

            Section("Snooze") {
                SwitchRow("Allow one snooze (adds 1 task)", a.snooze) { a = a.copy(snooze = it) }
            }

            Button(
                onClick = { stopPreview(); onSave(current()) },
                modifier = Modifier.fillMaxWidth().height(56.dp),
                shape = RoundedCornerShape(18.dp),
            ) { Text("Save alarm", fontSize = 17.sp) }
            OutlinedButton(
                onClick = { stopPreview(); onTest(current()) },
                modifier = Modifier.fillMaxWidth().height(52.dp),
                shape = RoundedCornerShape(18.dp),
            ) { Text("Save and test in 10 seconds") }
            if (!isNew) {
                TextButton(
                    onClick = { stopPreview(); onDelete() },
                    colors = ButtonDefaults.textButtonColors(contentColor = MaterialTheme.colorScheme.error),
                    modifier = Modifier.fillMaxWidth(),
                ) { Text("Delete alarm") }
            }
        }
    }
}

@Composable
private fun Section(title: String, content: @Composable ColumnScope.() -> Unit) {
    Card(colors = CardDefaults.cardColors(containerColor = Panel), shape = RoundedCornerShape(24.dp)) {
        Column(Modifier.fillMaxWidth().padding(18.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Text(title, style = MaterialTheme.typography.titleMedium, color = MaterialTheme.colorScheme.primary, fontWeight = FontWeight.SemiBold)
            content()
        }
    }
}

@Composable
private fun Note(text: String) {
    Text(text, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
}

@Composable
private fun Stepper(value: Int, range: IntRange, onChange: (Int) -> Unit) {
    Row(verticalAlignment = Alignment.CenterVertically) {
        FilledTonalIconButton(onClick = { if (value > range.first) onChange(value - 1) }) { Text("−", fontSize = 22.sp) }
        Text(
            "$value", style = MaterialTheme.typography.titleLarge, textAlign = TextAlign.Center,
            modifier = Modifier.widthIn(min = 48.dp),
        )
        FilledTonalIconButton(onClick = { if (value < range.last) onChange(value + 1) }) { Text("+", fontSize = 22.sp) }
    }
}

@Composable
private fun LabeledSlider(label: String, value: Int, range: IntRange, step: Int = 1, suffix: String = "", onChange: (Int) -> Unit) {
    Column {
        Row {
            Text(label, Modifier.weight(1f))
            Text("$value$suffix", color = MaterialTheme.colorScheme.primary, fontWeight = FontWeight.SemiBold)
        }
        Slider(
            value = value.toFloat(),
            onValueChange = { onChange(((it / step).roundToInt() * step).coerceIn(range.first, range.last)) },
            valueRange = range.first.toFloat()..range.last.toFloat(),
        )
    }
}

@Composable
private fun ChoiceRow(label: String, selected: Boolean, onClick: () -> Unit) {
    Row(
        Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).clickable(onClick = onClick),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        RadioButton(selected = selected, onClick = onClick)
        Text(label)
    }
}

@Composable
private fun SwitchRow(label: String, checked: Boolean, onChange: (Boolean) -> Unit) {
    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
        Text(label, Modifier.weight(1f))
        Switch(checked = checked, onCheckedChange = onChange)
    }
}
