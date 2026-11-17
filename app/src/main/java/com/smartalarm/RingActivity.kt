package com.smartalarm

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.graphics.Typeface
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.text.InputType
import android.view.Gravity
import android.view.WindowManager
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.TextView
import android.widget.Toast
import kotlin.math.sqrt

class RingActivity : Activity(), SensorEventListener {

    private lateinit var root: LinearLayout
    private var alarm: Alarm? = null
    private var alarmId = -1
    private var mode = Scheduler.MODE_RING
    private var total = 1
    private var done = 0

    private var taskType = Alarm.TASK_MATH
    private var answer = 0
    private var phrase = ""
    private var shakes = 0
    private var lastShake = 0L
    private var shakeLabel: TextView? = null

    private val handler = Handler(Looper.getMainLooper())
    private val tick = object : Runnable {
        override fun run() {
            // The service switched modes (a wake-up check went unanswered): restart with the full task.
            val m = RingState.mode
            if (m != -1 && m != mode) {
                mode = m
                startTasks()
            }
            handler.postDelayed(this, 1000)
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.addFlags(
            WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON or
                WindowManager.LayoutParams.FLAG_DISMISS_KEYGUARD
        )
        window.setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_STATE_VISIBLE)
        root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            setPadding(dp(32), dp(32), dp(32), dp(32))
            setBackgroundColor(Color.rgb(16, 18, 28))
        }
        setContentView(root)
        readIntent(intent)
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        readIntent(intent)
    }

    private fun readIntent(i: Intent) {
        alarmId = i.getIntExtra(Scheduler.EXTRA_ID, -1)
        mode = i.getIntExtra(Scheduler.EXTRA_MODE, Scheduler.MODE_RING)
        alarm = AlarmStore.find(this, alarmId)
        startTasks()
    }

    private fun startTasks() {
        total = if (mode == Scheduler.MODE_CHECK) 1 else (alarm?.taskCount ?: 3)
        done = 0
        render()
    }

    override fun onResume() {
        super.onResume()
        handler.post(tick)
        registerShake()
    }

    override fun onPause() {
        super.onPause()
        handler.removeCallbacks(tick)
        (getSystemService(Context.SENSOR_SERVICE) as SensorManager).unregisterListener(this)
    }

    @Deprecated("The alarm can only be stopped by finishing the task.")
    override fun onBackPressed() {
        // Intentionally blocked.
    }

    // ---- UI ----

    private fun dp(v: Int) = (v * resources.displayMetrics.density).toInt()

    private fun label(s: String, size: Float, bold: Boolean = false) = TextView(this).apply {
        text = s
        textSize = size
        setTextColor(Color.WHITE)
        gravity = Gravity.CENTER
        if (bold) setTypeface(typeface, Typeface.BOLD)
        setPadding(0, dp(8), 0, dp(8))
    }

    private fun render() {
        root.removeAllViews()
        shakeLabel = null
        val check = mode == Scheduler.MODE_CHECK
        taskType = if (check) Alarm.TASK_MATH else (alarm?.task ?: Alarm.TASK_MATH)

        root.addView(label(if (check) "Wake-up check" else "Wake up", 34f, true))
        root.addView(
            label(
                if (check) "Prove you're still awake to stop the alarm."
                else "Finish the task to stop the alarm.",
                16f
            )
        )
        root.addView(label("Task ${done + 1} of $total", 14f))

        when (taskType) {
            Alarm.TASK_SHAKE -> renderShake()
            Alarm.TASK_TYPING -> renderTyping()
            else -> renderMath(check)
        }
    }

    private fun input(numeric: Boolean): EditText = EditText(this).apply {
        setTextColor(Color.WHITE)
        setHintTextColor(Color.GRAY)
        textSize = 26f
        gravity = Gravity.CENTER
        inputType = if (numeric) InputType.TYPE_CLASS_NUMBER or InputType.TYPE_NUMBER_FLAG_SIGNED
        else InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS
        isSingleLine = true
        requestFocus()
    }

    private fun renderMath(easy: Boolean) {
        val a: Int
        val b: Int
        val c: Int
        val question: String
        if (easy) {
            a = (10..40).random()
            b = (10..40).random()
            answer = a + b
            question = "$a + $b = ?"
        } else {
            a = (12..49).random()
            b = (3..9).random()
            c = (10..99).random()
            answer = a * b + c
            question = "$a × $b + $c = ?"
        }
        root.addView(label(question, 36f, true))
        val et = input(true).apply { hint = "Answer" }
        root.addView(et)
        root.addView(Button(this).apply {
            text = "Submit"
            setOnClickListener {
                if (et.text.toString().trim().toIntOrNull() == answer) {
                    next()
                } else {
                    et.setText("")
                    Toast.makeText(this@RingActivity, "Wrong answer. Try again.", Toast.LENGTH_SHORT).show()
                }
            }
        })
    }

    private fun renderTyping() {
        phrase = PHRASES.random()
        root.addView(label("Type this exactly:", 16f))
        root.addView(label(phrase, 22f, true))
        val et = input(false).apply { hint = "Type here"; textSize = 20f }
        root.addView(et)
        root.addView(Button(this).apply {
            text = "Submit"
            setOnClickListener {
                if (normalize(et.text.toString()) == normalize(phrase)) {
                    next()
                } else {
                    Toast.makeText(this@RingActivity, "Doesn't match. Check it and try again.", Toast.LENGTH_SHORT).show()
                }
            }
        })
    }

    private fun normalize(s: String) = s.trim().replace(Regex("\\s+"), " ").lowercase()

    private fun renderShake() {
        shakes = 0
        root.addView(label("Shake your phone", 28f, true))
        shakeLabel = label("0 / $SHAKE_TARGET", 40f, true)
        root.addView(shakeLabel)
        registerShake()
    }

    private fun registerShake() {
        if (taskType != Alarm.TASK_SHAKE || mode == Scheduler.MODE_CHECK) return
        val sm = getSystemService(Context.SENSOR_SERVICE) as SensorManager
        sm.unregisterListener(this)
        sm.getDefaultSensor(Sensor.TYPE_ACCELEROMETER)?.let {
            sm.registerListener(this, it, SensorManager.SENSOR_DELAY_GAME)
        }
    }

    override fun onSensorChanged(e: SensorEvent) {
        if (taskType != Alarm.TASK_SHAKE) return
        val g = sqrt(e.values[0] * e.values[0] + e.values[1] * e.values[1] + e.values[2] * e.values[2])
        val now = System.currentTimeMillis()
        if (g > SHAKE_THRESHOLD && now - lastShake > 300) {
            lastShake = now
            shakes++
            shakeLabel?.text = "$shakes / $SHAKE_TARGET"
            if (shakes >= SHAKE_TARGET) next()
        }
    }

    override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) {}

    // ---- Flow ----

    private fun next() {
        done++
        if (done >= total) complete() else render()
    }

    private fun complete() {
        Scheduler.cancel(this, alarmId, Scheduler.KIND_ONCE)
        startService(Intent(this, AlarmService::class.java).setAction(AlarmService.ACTION_STOP))

        val minutes = alarm?.checkMinutes ?: 0
        if (mode == Scheduler.MODE_RING && minutes > 0 && alarmId >= 0) {
            Scheduler.set(this, alarmId, Scheduler.KIND_CHECK, System.currentTimeMillis() + minutes * 60_000L)
            Toast.makeText(this, "Wake-up check in $minutes min", Toast.LENGTH_LONG).show()
        }
        finish()
    }

    companion object {
        private const val SHAKE_TARGET = 20
        private const val SHAKE_THRESHOLD = 22f
        private val PHRASES = listOf(
            "I am awake and ready to start my day",
            "The early bird gets the worm",
            "Rise and shine today is going to be great",
            "Cold water and sunlight will wake me up",
        )
    }
}
