@file:OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)

package com.smartalarm

import android.text.format.DateFormat
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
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
import androidx.compose.material.icons.filled.ArrowBack
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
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
import java.util.Calendar
import java.util.Date

@Composable
private fun Page(title: String, onBack: () -> Unit, content: androidx.compose.foundation.lazy.LazyListScope.() -> Unit) {
    Scaffold(
        containerColor = MaterialTheme.colorScheme.background,
        topBar = {
            TopAppBar(
                title = { Text(title) },
                navigationIcon = { IconButton(onClick = onBack) { Icon(Icons.Default.ArrowBack, "Back") } },
                colors = TopAppBarDefaults.topAppBarColors(containerColor = MaterialTheme.colorScheme.background),
            )
        },
    ) { pad ->
        LazyColumn(
            Modifier.padding(pad).fillMaxSize(),
            contentPadding = PaddingValues(start = 16.dp, end = 16.dp, bottom = 40.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
            content = content,
        )
    }
}

@Composable
private fun Block(title: String, content: @Composable ColumnScope.() -> Unit) {
    Card(colors = CardDefaults.cardColors(containerColor = Panel), shape = RoundedCornerShape(24.dp)) {
        Column(Modifier.fillMaxWidth().padding(18.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Text(title, style = MaterialTheme.typography.titleMedium, color = MaterialTheme.colorScheme.primary, fontWeight = FontWeight.SemiBold)
            content()
        }
    }
}

@Composable
private fun Faint(text: String) {
    Text(text, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
}

@Composable
fun SleepScreen(onBack: () -> Unit, onCreateAlarm: (Int, Int) -> Unit) {
    val ctx = LocalContext.current
    val fmt = DateFormat.getTimeFormat(ctx)
    var now by remember { mutableLongStateOf(System.currentTimeMillis()) }
    LaunchedEffect(Unit) { while (true) { now = System.currentTimeMillis(); delay(30_000) } }
    val next = remember { Bedtime.nextAlarm(ctx) }
    var reminder by remember { mutableStateOf(Bedtime.reminderOn(ctx)) }
    var cycles by remember { mutableIntStateOf(Bedtime.cycles(ctx)) }
    val wakes = remember { Stats.wakes(ctx) }
    val spread = remember { Stats.wakeSpread(ctx) }

    Page("Sleep planner", onBack) {
        item {
            Block("If you go to bed now") {
                Faint("Sleep runs in cycles of about 90 minutes. Waking at the end of one, in light sleep, feels easier than waking from deep sleep.")
                listOf(6, 5, 4).forEach { n ->
                    val t = Bedtime.wakeFor(now, n)
                    val c = Calendar.getInstance().apply { timeInMillis = t }
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text(fmt.format(Date(t)), fontSize = 28.sp, fontWeight = FontWeight.Light)
                            Faint("$n cycles · ${n * 90 / 60}h${if (n * 90 % 60 > 0) " 30m" else ""} of sleep" + if (n == 4) " (short night)" else "")
                        }
                        FilledTonalButton(onClick = { onCreateAlarm(c.get(Calendar.HOUR_OF_DAY), c.get(Calendar.MINUTE)) }) { Text("Set alarm") }
                    }
                }
            }
        }
        item {
            Block("For your next alarm") {
                if (next == null) {
                    Faint("Turn on an alarm to see bedtimes for it.")
                } else {
                    Faint("Alarm at ${fmt.format(Date(next))}. Be in bed by:")
                    listOf(6, 5, 4).forEach { n ->
                        val bed = Bedtime.bedFor(next, n)
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Text(fmt.format(Date(bed)), fontSize = 28.sp, fontWeight = FontWeight.Light, modifier = Modifier.weight(1f))
                            Faint(if (bed < now) "passed" else "$n cycles")
                        }
                    }
                }
            }
        }
        item {
            Block("Wind-down reminder") {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text("Remind me 30 min before bedtime", Modifier.weight(1f))
                    Switch(checked = reminder, onCheckedChange = { reminder = it; Bedtime.setReminder(ctx, it) })
                }
                Text("Sleep goal", style = MaterialTheme.typography.labelLarge)
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    listOf(4 to "6 h", 5 to "7.5 h", 6 to "9 h").forEach { (n, label) ->
                        FilterChip(selected = cycles == n, onClick = { cycles = n; Bedtime.setCycles(ctx, n) }, label = { Text("$label ($n cycles)") })
                    }
                }
                Faint("Adults need at least 7 hours. 5 cycles (7.5 h) fits most people.")
            }
        }
        item {
            Block("Wake-time consistency") {
                if (spread == null) {
                    Faint("Finish ${3 - wakes.size} more ${if (3 - wakes.size == 1) "morning" else "mornings"} to see how regular your wake time is.")
                } else {
                    Text("±$spread min", fontSize = 36.sp, fontWeight = FontWeight.Light)
                    Faint(
                        when {
                            spread <= 15 -> "Very regular. Keep it up, weekends included."
                            spread <= 45 -> "Fairly regular. Try to get the gap under 30 minutes."
                            else -> "Irregular. A steady wake time, weekends included, is one of the best things for sleep."
                        }
                    )
                    Faint("Last ${wakes.size} mornings: " + wakes.joinToString(", ") { clock(ctx, it / 60, it % 60) })
                }
            }
        }
    }
}

private data class Finding(val title: String, val body: String, val inApp: String, val source: String)

private val FINDINGS = listOf(
    Finding(
        "Waking from deep sleep makes grogginess worse",
        "Sleep inertia, the groggy, slow feeling after waking, is stronger when you wake from deep (slow-wave) sleep and usually fades over 15–30 minutes, sometimes longer.",
        "Smart wake window rings when you move, a sign of lighter sleep. Wake-up checks keep you up while inertia wears off.",
        "Tassi & Muzet, Sleep Med Rev 2000; Hilditch & McHill, Nat Sci Sleep 2019",
    ),
    Finding(
        "Phone motion only roughly tracks sleep stages",
        "Body movement is more common in light sleep and brief awakenings. Wrist actigraphy estimates sleep and wake well, but phone-on-mattress tracking is far less precise and can't see stages directly.",
        "Smart wake only moves the alarm earlier inside a window you choose. If it sees nothing, it rings on time.",
        "Sadeh, Sleep Med Rev 2011; Fino & Mazzetti, Sleep Breath 2019",
    ),
    Finding(
        "Dawn light before waking reduces grogginess",
        "Gradually brightening light in the 30 minutes before waking improved how alert people felt, and in some studies their performance, compared with waking in the dark.",
        "Sunrise light turns the screen from deep red to warm white before the alarm.",
        "Thompson et al., Eur J Appl Physiol 2014; Van de Werken et al., J Sleep Res 2010; Gimenez et al., Chronobiol Int 2010",
    ),
    Finding(
        "Melodic alarms may beat harsh beeps",
        "People who woke to melodic alarms reported less grogginess than those using neutral beeps, and a small follow-up found fewer attention lapses. Evidence is early and small.",
        "The default sound is Melody, a rhythmic major-key phrase. It starts quiet and gets louder.",
        "McFarlane et al., PLOS ONE 2020; McFarlane et al., Clocks & Sleep 2020",
    ),
    Finding(
        "Sleep runs in roughly 90-minute cycles",
        "A night is 4–6 cycles of light, deep and REM sleep, each about 90 minutes (70–120). Cycle length varies, so cycle timing is an estimate, not exact.",
        "The Sleep planner suggests bedtimes and wake times at cycle boundaries, allowing 15 minutes to fall asleep.",
        "Carskadon & Dement, Principles and Practice of Sleep Medicine",
    ),
    Finding(
        "Most adults need 7 hours or more",
        "Regularly sleeping under 7 hours is linked with worse health and performance.",
        "The wind-down reminder tells you when to start getting ready for bed for your sleep goal.",
        "Watson et al., AASM/SRS consensus, Sleep 2015",
    ),
    Finding(
        "A regular schedule matters as much as hours",
        "In 60,000+ UK Biobank adults, more regular sleep timing predicted 20–48% lower mortality risk, a stronger link than sleep duration. Irregular schedules are also tied to later body clocks and worse grades.",
        "The app tracks how much your wake time varies across the week.",
        "Windred et al., Sleep 2024; Phillips et al., Sci Rep 2017",
    ),
    Finding(
        "Morning light sets your body clock",
        "Bright light soon after waking shifts the circadian clock earlier and increases alertness. Outdoor daylight is far brighter than indoor lights.",
        "The morning checklist after your alarm starts with getting bright light.",
        "Blume, Garbazza & Spitschan, Somnologie 2019",
    ),
    Finding(
        "Snoozing isn't as harmful as believed",
        "In a lab study of habitual snoozers, 30 minutes of snoozing did not hurt sleep, mood or cortisol and slightly helped thinking right after waking. It still costs some sleep.",
        "One snooze is allowed, with an extra task so it doesn't become a habit.",
        "Sundelin, Landry & Axelsson, J Sleep Res 2023",
    ),
)

@Composable
fun ScienceScreen(onBack: () -> Unit) {
    Page("The science", onBack) {
        item {
            Faint("What the research says about waking up, and how Smart Alarm uses it. This is general information, not medical advice. If you're always tired despite enough sleep, talk to a doctor.")
        }
        items(FINDINGS) { f ->
            Block(f.title) {
                Text(f.body)
                Text("In the app: ${f.inApp}", color = MaterialTheme.colorScheme.tertiary)
                Text(f.source, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
        }
    }
}
