package expo.modules.campusalarm

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Build
import android.util.Log

class AlarmReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent?) {
    val title = AlarmStore.take(context) ?: return
    val service = Intent(context, AlarmService::class.java).putExtra("title", title)
    try {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) context.startForegroundService(service) else context.startService(service)
    } catch (error: Exception) {
      AlarmStore.setRinging(context, false)
      Log.e("CampusAlarm", "Could not start alarm service", error)
    }
  }
}
class StopAlarmReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent?) {
    context.stopService(Intent(context, AlarmService::class.java))
    AlarmStore.setRinging(context, false)
  }
}
