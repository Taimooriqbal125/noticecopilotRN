package expo.modules.campusalarm

import android.app.AlarmManager
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Build

internal object AlarmStore {
  private const val PREFS = "campus_audible_alarm"
  const val NOTIFICATION_ID = 49262
  private fun prefs(context: Context) = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
  private fun intent(context: Context, flags: Int): PendingIntent? = PendingIntent.getBroadcast(context, 49261, Intent(context, AlarmReceiver::class.java).setAction("expo.modules.campusalarm.RING"), flags or PendingIntent.FLAG_IMMUTABLE)
  fun notificationsEnabled(context: Context): Boolean {
    val manager = context.getSystemService(NotificationManager::class.java)
    if (!manager.areNotificationsEnabled()) return false
    return Build.VERSION.SDK_INT < Build.VERSION_CODES.O || manager.getNotificationChannel("campus_audible_alarm")?.importance != NotificationManager.IMPORTANCE_NONE
  }
  fun time(context: Context): Long = prefs(context).getLong("time", 0)
  fun source(context: Context): String = prefs(context).getString("source", "") ?: ""
  fun isRinging(context: Context): Boolean = prefs(context).getBoolean("ringing", false)
  fun setRinging(context: Context, ringing: Boolean) { prefs(context).edit().putBoolean("ringing", ringing).commit() }
  fun isPending(context: Context): Boolean = prefs(context).getBoolean("armed", false) && intent(context, PendingIntent.FLAG_NO_CREATE) != null && time(context) > System.currentTimeMillis()
  @Synchronized fun schedule(context: Context, timestamp: Long, title: String, source: String) {
    require(timestamp > System.currentTimeMillis()) { "Choose a future time." }
    check(!isPending(context) && !isRinging(context)) { "An audible alarm is already set or ringing. Cancel or stop it first." }
    val manager = context.getSystemService(AlarmManager::class.java)
    check(Build.VERSION.SDK_INT < Build.VERSION_CODES.S || manager.canScheduleExactAlarms()) { "Allow exact alarms in Android settings." }
    check(notificationsEnabled(context)) { "Allow notifications in Android settings." }
    val alarmIntent = intent(context, PendingIntent.FLAG_UPDATE_CURRENT) ?: throw IllegalStateException("Could not create alarm")
    if (!prefs(context).edit().putBoolean("armed", true).putLong("time", timestamp).putString("title", title).putString("source", source).commit()) throw IllegalStateException("Could not save alarm state")
    try { manager.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, timestamp, alarmIntent) }
    catch (e: Exception) { prefs(context).edit().putBoolean("armed", false).remove("time").commit(); alarmIntent.cancel(); throw e }
  }
  @Synchronized fun take(context: Context): String? {
    val p = prefs(context)
    if (!p.getBoolean("armed", false)) return null
    val title = p.getString("title", "Campus alarm") ?: "Campus alarm"
    if (!p.edit().putBoolean("armed", false).putBoolean("ringing", true).commit()) return null
    return title
  }
  @Synchronized fun cancel(context: Context) {
    intent(context, PendingIntent.FLAG_NO_CREATE)?.let { context.getSystemService(AlarmManager::class.java).cancel(it); it.cancel() }
    if (!prefs(context).edit().putBoolean("armed", false).remove("time").commit()) throw IllegalStateException("Could not clear alarm")
  }
}
