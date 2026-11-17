# Smart Alarm

An Android alarm that keeps ringing until you finish a task, then sends a wake-up check a few minutes later.

## Build the APK

1. Install Android Studio (free): https://developer.android.com/studio
2. Open Android Studio, choose File > Open, and pick this `SmartAlarm` folder. Let Gradle sync finish (it downloads what it needs).
3. Choose Build > Build Bundle(s) / APK(s) > Build APK(s).
4. Click "locate" in the popup. The file is `app/build/outputs/apk/debug/app-debug.apk`.
5. Copy it to your phone and open it. Allow "install unknown apps" when asked.

## First run on the phone

- Allow notifications when asked.
- On Android 14+, allow full-screen alerts when the settings page opens, so the alarm can appear over the lock screen.
- For reliable alarms, set battery use for Smart Alarm to "Unrestricted" in Android settings.
- Tap "Test in 10s" on an alarm to check the whole flow before trusting it with a morning.

## How it works

- Each alarm repeats daily and has a task type (math, shake, or type a phrase), a task count, and a wake-up check delay in minutes.
- The alarm rings at full alarm volume and cannot be dismissed. The back button is disabled and the notification cannot be swiped away. Only finishing the tasks stops it.
- After you finish, a wake-up check is scheduled. It rings again and needs one quick math answer.
- If the check is not answered within 90 seconds, the full alarm comes back, and the cycle repeats until you pass the check.
- Alarms are restored after a reboot.

## Notes

- A determined user can still force-stop the app or power the phone off. This is a friction tool, not a lock.
- Shake sensitivity is `SHAKE_THRESHOLD` in `RingActivity.kt`.
- The escalation delay is `ESCALATE_MS` in `Alarm.kt`.
