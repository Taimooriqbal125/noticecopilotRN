package expo.modules.campusalarm

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Intent
import android.media.AudioAttributes
import android.media.MediaPlayer
import android.media.RingtoneManager
import android.os.Build
import android.os.IBinder
import android.os.PowerManager
import android.util.Log
import androidx.core.app.NotificationCompat

class AlarmService : Service() {
  private var player: MediaPlayer? = null
  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    if (player?.isPlaying == true) return START_NOT_STICKY
    val channelId = "campus_audible_alarm"
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      getSystemService(NotificationManager::class.java).createNotificationChannel(NotificationChannel(channelId, "Audible alarms", NotificationManager.IMPORTANCE_HIGH).apply { setSound(null, null); enableVibration(false); lockscreenVisibility = Notification.VISIBILITY_PRIVATE })
    }
    val stop = PendingIntent.getBroadcast(this, 49263, Intent(this, StopAlarmReceiver::class.java), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    val notification = NotificationCompat.Builder(this, channelId).setSmallIcon(android.R.drawable.ic_lock_idle_alarm).setContentTitle(intent?.getStringExtra("title") ?: "Campus alarm").setContentText("Your alarm is ringing.").addAction(0, "Stop", stop).setCategory(NotificationCompat.CATEGORY_ALARM).setPriority(NotificationCompat.PRIORITY_HIGH).setOngoing(true).setOnlyAlertOnce(true).setVisibility(NotificationCompat.VISIBILITY_PRIVATE).setSound(null).build()
    try {
      startForeground(AlarmStore.NOTIFICATION_ID, notification)
      val uri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM) ?: RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION) ?: throw IllegalStateException("No alarm sound")
      val audioPlayer = MediaPlayer()
      player = audioPlayer
      audioPlayer.also { it.setAudioAttributes(AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build()); it.setWakeMode(this, PowerManager.PARTIAL_WAKE_LOCK); it.setDataSource(this, uri); it.isLooping = true; it.prepare(); it.start() }
    } catch (error: Exception) { Log.e("CampusAlarm", "Could not play alarm", error); stopSelf() }
    return START_NOT_STICKY
  }
  override fun onDestroy() {
    try { player?.let { if (it.isPlaying) it.stop(); it.release() } } catch (_: IllegalStateException) { player?.release() }
    player = null
    AlarmStore.setRinging(this, false)
    stopForeground(STOP_FOREGROUND_REMOVE)
    super.onDestroy()
  }
  override fun onBind(intent: Intent?): IBinder? = null
}
