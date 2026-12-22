package io.github.speedpeed.skeet;

import android.annotation.SuppressLint;
import android.app.*;
import android.content.*;
import android.content.pm.ServiceInfo;
import android.location.*;
import android.os.*;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.Locale;

/** Nimmt GPS auf, auch bei gesperrtem Handy. Jeder Punkt steht sofort in einer Datei und übersteht so einen Absturz. */
public class TrackService extends Service implements LocationListener {
    static volatile boolean running;
    static volatile String problem = "";
    private static final String CHANNEL = "aufnahme";
    private static final int MAX_READ = 200_000;
    private FileOutputStream out;
    private PowerManager.WakeLock wake;
    private final Handler clock = new Handler(Looper.getMainLooper());

    static File file(Context c) { return new File(c.getFilesDir(), "live.jsonl"); }

    /** Punkte ab einer Stelle der Datei als {"to":n,"p":[...]}. Nur ganze Zeilen, höchstens 200 KB je Aufruf. */
    static String read(Context c, long from) {
        File f = file(c);
        try (RandomAccessFile r = new RandomAccessFile(f, "r")) {
            if (from < 0 || from >= r.length()) return "{\"to\":" + Math.max(0, Math.min(from, r.length())) + ",\"p\":[]}";
            byte[] b = new byte[(int) Math.min(MAX_READ, r.length() - from)];
            r.seek(from); r.readFully(b);
            int end = b.length; while (end > 0 && b[end - 1] != '\n') end--;
            String[] lines = new String(b, 0, end, StandardCharsets.UTF_8).split("\n");
            return "{\"to\":" + (from + end) + ",\"p\":[" + (end == 0 ? "" : String.join(",", lines)) + "]}";
        } catch (IOException e) { return "{\"to\":0,\"p\":[]}"; }
    }

    @Override public IBinder onBind(Intent i) { return null; }

    @SuppressLint({"MissingPermission", "WakelockTimeout"})
    @Override public int onStartCommand(Intent i, int flags, int id) {
        if (running) return START_NOT_STICKY;
        try {
            NotificationManager nm = getSystemService(NotificationManager.class);
            nm.createNotificationChannel(new NotificationChannel(CHANNEL, "Laufende Aufnahme", NotificationManager.IMPORTANCE_LOW));
            PendingIntent open = PendingIntent.getActivity(this, 0, new Intent(this, MainActivity.class), PendingIntent.FLAG_IMMUTABLE);
            Notification n = new Notification.Builder(this, CHANNEL).setSmallIcon(R.drawable.peak).setColor(0xFFD6127C).setContentTitle("Skeet nimmt auf")
                .setContentText("Du kannst das Handy sperren. Beende die Aufnahme in Skeet.").setContentIntent(open).setOngoing(true).build();
            if (Build.VERSION.SDK_INT >= 29) startForeground(1, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION); else startForeground(1, n);
            out = new FileOutputStream(file(this), true);
            wake = getSystemService(PowerManager.class).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "skeet:aufnahme"); wake.acquire();
            LocationManager lm = getSystemService(LocationManager.class);
            problem = lm.isProviderEnabled(LocationManager.GPS_PROVIDER) ? "" : "gps";
            lm.requestLocationUpdates(LocationManager.GPS_PROVIDER, 1000, 0, this, Looper.getMainLooper());
            running = true; clock.post(tick);
        } catch (Exception e) { problem = "start"; stopSelf(); }
        return START_NOT_STICKY;
    }
    // Weckt Skeet auch dann, wenn Android die Zeitgeber der Seite im Hintergrund bremst.
    private final Runnable tick = new Runnable() { @Override public void run() { MainActivity.tick(); clock.postDelayed(this, 3000); } };

    @Override public void onLocationChanged(Location l) {
        String s = String.format(Locale.ROOT, "[%d,%.6f,%.6f,%s,%s,%d]\n", l.getTime(), l.getLongitude(), l.getLatitude(),
            l.hasAltitude() ? String.format(Locale.ROOT, "%.1f", l.getAltitude()) : "null", l.hasSpeed() ? String.format(Locale.ROOT, "%.2f", l.getSpeed()) : "null", Math.round(l.hasAccuracy() ? l.getAccuracy() : 999));
        try { out.write(s.getBytes(StandardCharsets.UTF_8)); problem = ""; } catch (IOException e) { problem = "voll"; }
    }
    @Override public void onProviderDisabled(String p) { problem = "gps"; }
    @Override public void onProviderEnabled(String p) { problem = ""; }
    @Override public void onStatusChanged(String p, int s, Bundle b) { }

    @Override public void onDestroy() {
        running = false; clock.removeCallbacksAndMessages(null);
        getSystemService(LocationManager.class).removeUpdates(this);
        if (wake != null && wake.isHeld()) wake.release();
        try { if (out != null) out.close(); } catch (IOException ignored) { }
    }
}
