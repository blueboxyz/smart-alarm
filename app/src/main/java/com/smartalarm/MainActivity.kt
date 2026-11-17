package com.smartalarm

import android.Manifest
import android.app.Activity
import android.app.AlertDialog
import android.app.NotificationManager
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.text.InputType
import android.text.format.DateFormat
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.widget.ArrayAdapter
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.Spinner
import android.widget.Switch
import android.widget.TextView
import android.widget.TimePicker
import android.widget.Toast

class MainActivity : Activity() {

    private lateinit var list: LinearLayout
    private var askedNotifications = false
    private var askedFullScreen = false

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val col = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(16), dp(24), dp(16), dp(24))
        }
        col.addView(TextView(this).apply {
            text = "Smart Alarm"
            textSize = 28f
            setTypeface(typeface, Typeface.BOLD)
            setTextColor(Color.WHITE)
            setPadding(0, 0, 0, dp(12))
        })
        list = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        col.addView(list)
        col.addView(Button(this).apply {
            text = "Add alarm"
            setOnClickListener { showEditor(null) }
        })
        setContentView(ScrollView(this).apply {
            setBackgroundColor(Color.rgb(16, 18, 28))
            addView(col)
        })
    }

    override fun onResume() {
        super.onResume()
        refresh()
        checkPermissions()
    }

    private fun dp(v: Int) = (v * resources.displayMetrics.density).toInt()

    private fun checkPermissions() {
        if (Build.VERSION.SDK_INT >= 33 &&
            checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
        ) {
            if (!askedNotifications) {
                askedNotifications = true
                requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), 1)
            }
            return
        }
        if (Build.VERSION.SDK_INT >= 34 && !askedFullScreen) {
            val nm = getSystemService(NotificationManager::class.java)
            if (!nm.canUseFullScreenIntent()) {
                askedFullScreen = true
                try {
                    startActivity(
                        Intent(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT, Uri.parse("package:$packageName"))
                    )
                } catch (_: Exception) {
                }
            }
        }
    }

    private fun refresh() {
        list.removeAllViews()
        val alarms = AlarmStore.load(this).sortedWith(compareBy({ it.hour }, { it.minute }))
        if (alarms.isEmpty()) {
            list.addView(TextView(this).apply {
                text = "No alarms yet. Add one to get started."
                setTextColor(Color.LTGRAY)
                setPadding(0, dp(8), 0, dp(16))
            })
        }
        alarms.forEach { list.addView(card(it)) }
    }

    private fun card(a: Alarm): View {
        val box = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(16), dp(12), dp(16), dp(12))
            background = GradientDrawable().apply {
                setColor(Color.rgb(31, 36, 51))
                cornerRadius = dp(14).toFloat()
            }
            layoutParams = LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT
            ).apply { bottomMargin = dp(12) }
        }

        val top = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
        }
        top.addView(TextView(this).apply {
            text = a.timeLabel()
            textSize = 40f
            setTextColor(Color.WHITE)
            layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f)
        })
        top.addView(Switch(this).apply {
            isChecked = a.enabled
            setOnCheckedChangeListener { _, on ->
                a.enabled = on
                persist(a)
            }
        })
        box.addView(top)

        box.addView(TextView(this).apply {
            text = a.summary()
            setTextColor(Color.LTGRAY)
        })

        val row = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL }
        row.addView(Button(this).apply {
            text = "Edit"
            setOnClickListener { showEditor(a) }
        })
        row.addView(Button(this).apply {
            text = "Test in 10s"
            setOnClickListener {
                Scheduler.set(this@MainActivity, a.id, Scheduler.KIND_ONCE, System.currentTimeMillis() + 10_000L)
                Toast.makeText(this@MainActivity, "Alarm rings in 10 seconds", Toast.LENGTH_SHORT).show()
            }
        })
        row.addView(Button(this).apply {
            text = "Delete"
            setOnClickListener {
                Scheduler.cancelAll(this@MainActivity, a.id)
                val all = AlarmStore.load(this@MainActivity).filter { it.id != a.id }
                AlarmStore.save(this@MainActivity, all)
                refresh()
            }
        })
        box.addView(row)
        return box
    }

    private fun persist(a: Alarm) {
        val all = AlarmStore.load(this)
        val i = all.indexOfFirst { it.id == a.id }
        if (i >= 0) all[i] = a else all.add(a)
        AlarmStore.save(this, all)
        Scheduler.scheduleMain(this, a)
    }

    private fun showEditor(existing: Alarm?) {
        val a = existing ?: Alarm(0, 7, 0)

        val tp = TimePicker(this).apply {
            setIs24HourView(DateFormat.is24HourFormat(this@MainActivity))
            hour = a.hour
            minute = a.minute
        }
        val taskSpinner = Spinner(this).apply {
            adapter = ArrayAdapter(
                this@MainActivity,
                android.R.layout.simple_spinner_dropdown_item,
                listOf("Math problems", "Shake your phone", "Type a phrase")
            )
            setSelection(a.task)
        }
        val countEt = numberField(a.taskCount.toString())
        val checkEt = numberField(a.checkMinutes.toString())

        val col = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(20), dp(8), dp(20), dp(8))
            addView(tp)
            addView(caption("Task to turn off the alarm"))
            addView(taskSpinner)
            addView(caption("Number of tasks (1 to 10)"))
            addView(countEt)
            addView(caption("Wake-up check after how many minutes (0 = off)"))
            addView(checkEt)
        }

        AlertDialog.Builder(this)
            .setTitle(if (existing == null) "New alarm" else "Edit alarm")
            .setView(ScrollView(this).apply { addView(col) })
            .setPositiveButton("Save") { _, _ ->
                val all = AlarmStore.load(this)
                val saved = Alarm(
                    id = existing?.id ?: AlarmStore.nextId(all),
                    hour = tp.hour,
                    minute = tp.minute,
                    enabled = true,
                    task = taskSpinner.selectedItemPosition,
                    taskCount = (countEt.text.toString().toIntOrNull() ?: 3).coerceIn(1, 10),
                    checkMinutes = (checkEt.text.toString().toIntOrNull() ?: 5).coerceIn(0, 60),
                )
                persist(saved)
                refresh()
            }
            .setNegativeButton("Cancel", null)
            .show()
    }

    private fun caption(s: String) = TextView(this).apply {
        text = s
        setPadding(0, dp(12), 0, 0)
    }

    private fun numberField(value: String) = EditText(this).apply {
        inputType = InputType.TYPE_CLASS_NUMBER
        setText(value)
        isSingleLine = true
    }
}
