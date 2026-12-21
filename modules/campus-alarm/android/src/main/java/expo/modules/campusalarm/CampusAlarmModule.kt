package expo.modules.campusalarm

import android.app.AlarmManager
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class CampusAlarmModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("CampusAlarm")
    AsyncFunction("status") {
      val context = appContext.reactContext ?: throw IllegalStateException("App is unavailable")
      val alarms = context.getSystemService(AlarmManager::class.java)
      val allowed = Build.VERSION.SDK_INT < Build.VERSION_CODES.S || alarms.canScheduleExactAlarms()
      mapOf("exactAllowed" to allowed, "notificationsEnabled" to AlarmStore.notificationsEnabled(context), "pending" to AlarmStore.isPending(context), "ringing" to AlarmStore.isRinging(context), "time" to AlarmStore.time(context).toDouble(), "source" to AlarmStore.source(context))
    }
    AsyncFunction("schedule") { timestamp: Double, title: String, source: String ->
      val context = appContext.reactContext ?: throw IllegalStateException("App is unavailable")
      AlarmStore.schedule(context, timestamp.toLong(), title, source)
    }
    AsyncFunction("cancel") {
      val context = appContext.reactContext ?: throw IllegalStateException("App is unavailable")
      AlarmStore.cancel(context)
    }
    AsyncFunction("stop") {
      val context = appContext.reactContext ?: throw IllegalStateException("App is unavailable")
      context.stopService(Intent(context, AlarmService::class.java))
      AlarmStore.setRinging(context, false)
    }
    AsyncFunction("openExactAlarmSettings") {
      val activity = appContext.currentActivity ?: throw IllegalStateException("Open the app to change alarm settings")
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
        activity.startActivity(Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, Uri.parse("package:${activity.packageName}")))
      }
    }
  }
}
