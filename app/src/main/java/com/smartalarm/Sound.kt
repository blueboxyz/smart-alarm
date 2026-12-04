package com.smartalarm

import android.content.Context
import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioTrack
import android.media.MediaPlayer
import android.net.Uri
import kotlin.math.PI
import kotlin.math.exp
import kotlin.math.sin

val ALARM_ATTRS: AudioAttributes = AudioAttributes.Builder()
    .setUsage(AudioAttributes.USAGE_ALARM)
    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
    .build()

/** Loops either a phone tone (by URI) or one of the built-in synthesized tones on the alarm stream. */
class SoundPlayer(ctx: Context, spec: String) {
    private var media: MediaPlayer? = null
    private var track: AudioTrack? = null

    init {
        if (Sounds.isBuiltin(spec)) {
            startSynth(spec.removePrefix("builtin:").toIntOrNull() ?: 0)
        } else {
            try {
                media = MediaPlayer().apply {
                    setAudioAttributes(ALARM_ATTRS)
                    setDataSource(ctx, Uri.parse(spec))
                    isLooping = true
                    prepare()
                    start()
                }
            } catch (e: Exception) {
                media?.release()
                media = null
                startSynth(0)
            }
        }
    }

    private fun startSynth(i: Int) {
        val data = Synth.make(i)
        val t = AudioTrack.Builder()
            .setAudioAttributes(ALARM_ATTRS)
            .setAudioFormat(
                AudioFormat.Builder()
                    .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
                    .setSampleRate(Synth.RATE)
                    .setChannelMask(AudioFormat.CHANNEL_OUT_MONO)
                    .build()
            )
            .setBufferSizeInBytes(data.size * 2)
            .setTransferMode(AudioTrack.MODE_STATIC)
            .build()
        t.write(data, 0, data.size)
        t.setLoopPoints(0, data.size, -1)
        t.play()
        track = t
    }

    fun setGain(g: Float) {
        val v = g.coerceIn(0f, 1f)
        media?.setVolume(v, v)
        track?.setVolume(v)
    }

    fun release() {
        runCatching { media?.stop() }
        media?.release()
        media = null
        runCatching { track?.stop() }
        track?.release()
        track = null
    }
}

object Synth {
    const val RATE = 22050

    fun make(i: Int): ShortArray = when (i) {
        1 -> rising()
        2 -> pulse()
        3 -> chime()
        4 -> melody()
        else -> beacon()
    }

    private fun buf(seconds: Float) = FloatArray((RATE * seconds).toInt())

    private fun tone(
        out: FloatArray, start: Float, dur: Float, f0: Float, f1: Float = f0,
        amp: Float = 0.8f, decay: Float = 0f,
    ) {
        val s = (start * RATE).toInt()
        val n = (dur * RATE).toInt()
        val edge = 0.006f * RATE
        var phase = 0.0
        for (k in 0 until n) {
            val idx = s + k
            if (idx >= out.size) break
            val f = f0 + (f1 - f0) * (k.toFloat() / n)
            phase += 2.0 * PI * f / RATE
            val fade = minOf(1f, k / edge, (n - k) / edge)
            val env = if (decay > 0f) exp(-decay * k / RATE.toFloat()) else 1f
            out[idx] += (sin(phase) * amp * fade * env).toFloat()
        }
    }

    private fun pcm(f: FloatArray) = ShortArray(f.size) { (f[it].coerceIn(-1f, 1f) * 32767f).toInt().toShort() }

    private fun beacon(): ShortArray {
        val b = buf(1.6f)
        for (j in 0 until 4) tone(b, j * 0.2f, 0.12f, 880f)
        return pcm(b)
    }

    private fun rising(): ShortArray {
        val b = buf(1.0f)
        tone(b, 0f, 0.8f, 500f, 1500f, amp = 0.7f)
        return pcm(b)
    }

    private fun pulse(): ShortArray {
        val b = buf(1.0f)
        for (j in 0 until 4) tone(b, j * 0.25f, 0.22f, if (j % 2 == 0) 660f else 990f, amp = 0.7f)
        return pcm(b)
    }

    /**
     * Melodic, rhythmic phrase in a major key at about 120 bpm. Melodic alarm sounds were linked with less
     * reported grogginess than harsh beeps (McFarlane et al., PLOS ONE 2020).
     */
    private fun melody(): ShortArray {
        val step = 0.25f
        // C5 E5 G5 C6 | B5 G5 E5 G5 | A5 F5 D5 F5 | G5 E5 D5 C5
        val notes = listOf(
            523.25f, 659.25f, 783.99f, 1046.5f, 987.77f, 783.99f, 659.25f, 783.99f,
            880.0f, 698.46f, 587.33f, 698.46f, 783.99f, 659.25f, 587.33f, 523.25f,
        )
        val bass = listOf(130.81f, 196.0f, 174.61f, 196.0f) // C G F G
        val b = buf(notes.size * step + 0.75f)
        notes.forEachIndexed { j, f ->
            val t = j * step
            val dur = if (j == notes.lastIndex) 1.0f else step * 1.6f
            tone(b, t, dur, f, amp = 0.32f, decay = 5f)
            tone(b, t, dur, f * 2, amp = 0.08f, decay = 8f)
            tone(b, t, dur, f * 3, amp = 0.03f, decay = 10f)
        }
        bass.forEachIndexed { j, f -> tone(b, j * step * 4, step * 3.8f, f, amp = 0.22f, decay = 1.5f) }
        return pcm(b)
    }

    private fun chime(): ShortArray {
        val b = buf(2.4f)
        listOf(523.25f, 659.25f, 783.99f).forEachIndexed { j, f -> tone(b, j * 0.4f, 1.3f, f, amp = 0.45f, decay = 3f) }
        return pcm(b)
    }
}
