package io.github.speedpeed.skeet;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.*;
import android.content.*;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.*;
import android.provider.Settings;
import android.util.Base64;
import android.webkit.*;
import androidx.core.content.FileProvider;
import java.io.*;
import java.lang.ref.WeakReference;

/** Zeigt Skeet und stellt der Seite window.SkeetApp bereit. */
public class MainActivity extends Activity {
    private static final int ASK_RECORD = 1, ASK_SHOW = 2, PICK = 3;
    private static final String CHANNEL = "warnung";
    private static WeakReference<MainActivity> shown = new WeakReference<>(null);
    private WebView web;
    private ValueCallback<Uri[]> picked;
    private GeolocationPermissions.Callback geo;
    private String geoOrigin;
    private volatile String refused = "";

    static void tick() { MainActivity a = shown.get(); if (a != null && a.web != null) a.web.evaluateJavascript("dispatchEvent(new Event('skeettick'))", null); }

    @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface"})
    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        shown = new WeakReference<>(this);
        NotificationChannel ch = new NotificationChannel(CHANNEL, "Warnungen auf Tour", NotificationManager.IMPORTANCE_HIGH);
        ch.enableVibration(true); ch.setVibrationPattern(new long[]{0, 400, 200, 400, 200, 400});
        getSystemService(NotificationManager.class).createNotificationChannel(ch);
        WebView.setWebContentsDebuggingEnabled(BuildConfig.DEBUG);
        web = new WebView(this); setContentView(web);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true); s.setDomStorageEnabled(true); s.setMediaPlaybackRequiresUserGesture(false); s.setAllowFileAccess(false); s.setAllowContentAccess(false); s.setTextZoom(100);
        web.setRendererPriorityPolicy(WebView.RENDERER_PRIORITY_IMPORTANT, false);
        web.addJavascriptInterface(new Bridge(), "SkeetApp");
        web.setWebViewClient(new Client());
        web.setWebChromeClient(new Chrome());
        web.loadUrl(BuildConfig.HOME);
    }
    @Override protected void onDestroy() { if (shown.get() == this) shown.clear(); web.destroy(); web = null; super.onDestroy(); }
    // Zurück geht in Skeet zurück und schließt die App nie, damit die Seite bei einer Aufnahme weiterläuft.
    @SuppressWarnings("deprecation") @Override public void onBackPressed() { if (web.canGoBack()) web.goBack(); else moveTaskToBack(true); }

    private boolean may(String p) { return checkSelfPermission(p) == PackageManager.PERMISSION_GRANTED; }
    private void toast(String t) { android.widget.Toast.makeText(this, t, android.widget.Toast.LENGTH_LONG).show(); }

    private class Client extends WebViewClient {
        private boolean ours(Uri u) { Uri h = Uri.parse(BuildConfig.HOME); return h.getScheme().equals(u.getScheme()) && h.getAuthority().equals(u.getAuthority()) && u.getPath() != null && u.getPath().startsWith(h.getPath()); }
        @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
            Uri u = r.getUrl(); if (ours(u)) return false;
            String s = String.valueOf(u.getScheme());
            try { if (s.equals("tel")) startActivity(new Intent(Intent.ACTION_DIAL, u)); else if (s.equals("https") || s.equals("http") || s.equals("mailto")) startActivity(new Intent(Intent.ACTION_VIEW, u)); }
            catch (ActivityNotFoundException e) { toast("Keine App kann diesen Link öffnen."); }
            return true;
        }
        @Override public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) {
            if (!r.isForMainFrame()) return;
            v.loadDataWithBaseURL(null, "<meta name=viewport content='width=device-width'><body style='font:18px sans-serif;color:#14213a;background:#f7f9fc;padding:15vh 24px'><h1>Kein Netz</h1><p>Beim ersten Start braucht Skeet eine Verbindung. Danach geht es auch ohne.</p><p><a style='color:#b30c66;font-weight:700' href='" + BuildConfig.HOME + "'>Noch einmal versuchen</a></p>", "text/html", "utf-8", null);
        }
        // Android darf die Seite bei knappem Speicher beenden. Die Aufnahme läuft im Dienst weiter, die Seite lädt neu.
        @Override public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) { recreate(); return true; }
    }
    private class Chrome extends WebChromeClient {
        @Override public void onGeolocationPermissionsShowPrompt(String origin, GeolocationPermissions.Callback cb) {
            if (may(Manifest.permission.ACCESS_FINE_LOCATION)) { cb.invoke(origin, true, false); return; }
            geo = cb; geoOrigin = origin; requestPermissions(new String[]{Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION}, ASK_SHOW);
        }
        @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
            if (picked != null) picked.onReceiveValue(null);
            picked = cb; // GPX hat auf vielen Geräten keinen eigenen Typ, darum alle Dateien anbieten
            try { startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*"), PICK); } catch (ActivityNotFoundException e) { picked = null; return false; }
            return true;
        }
    }
    @Override protected void onActivityResult(int code, int result, Intent data) {
        if (code != PICK || picked == null) return;
        picked.onReceiveValue(result == RESULT_OK && data != null && data.getData() != null ? new Uri[]{data.getData()} : null); picked = null;
    }
    @Override public void onRequestPermissionsResult(int code, String[] names, int[] results) {
        boolean ok = may(Manifest.permission.ACCESS_FINE_LOCATION);
        if (code == ASK_SHOW && geo != null) { geo.invoke(geoOrigin, ok, false); geo = null; }
        if (code == ASK_RECORD) { if (ok) begin(); else refused = "erlaubnis"; }
    }
    private void begin() {
        refused = "";
        try { startForegroundService(new Intent(this, TrackService.class)); } catch (RuntimeException e) { refused = "start"; return; }
        // Einmal fragen: Manche Hersteller beenden sonst Apps bei gesperrtem Handy.
        SharedPreferences p = getPreferences(MODE_PRIVATE);
        if (p.getBoolean("akku", false) || getSystemService(PowerManager.class).isIgnoringBatteryOptimizations(getPackageName())) return;
        p.edit().putBoolean("akku", true).apply();
        try { startActivity(new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:" + getPackageName()))); } catch (ActivityNotFoundException ignored) { }
    }

    /** Alles, was Skeet aufrufen darf. Im WebView läuft nur die eigene Seite, fremde Links öffnen im Browser. */
    private class Bridge {
        @JavascriptInterface public void start(boolean fresh) {
            if (fresh && !TrackService.running) TrackService.file(MainActivity.this).delete();
            refused = "";
            runOnUiThread(() -> {
                if (TrackService.running) return;
                if (may(Manifest.permission.ACCESS_FINE_LOCATION)) { begin(); return; }
                String[] ask = Build.VERSION.SDK_INT >= 33 ? new String[]{Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION, Manifest.permission.POST_NOTIFICATIONS} : new String[]{Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION};
                requestPermissions(ask, ASK_RECORD);
            });
        }
        @JavascriptInterface public void stop() { runOnUiThread(() -> stopService(new Intent(MainActivity.this, TrackService.class))); }
        @JavascriptInterface public boolean running() { return TrackService.running; }
        /** Leer = alles in Ordnung, sonst "erlaubnis", "gps", "voll" oder "start". */
        @JavascriptInterface public String problem() { return refused.isEmpty() ? TrackService.problem : refused; }
        @JavascriptInterface public String read(double from) { return TrackService.read(MainActivity.this, (long) from); }
        @JavascriptInterface public void alarm(String text) {
            getSystemService(NotificationManager.class).notify(2, new Notification.Builder(MainActivity.this, CHANNEL).setSmallIcon(R.drawable.peak).setColor(0xFFD6127C).setContentTitle("Skeet").setContentText(text)
                .setStyle(new Notification.BigTextStyle().bigText(text)).setCategory(Notification.CATEGORY_ALARM).setVisibility(Notification.VISIBILITY_PUBLIC).setAutoCancel(true)
                .setContentIntent(PendingIntent.getActivity(MainActivity.this, 0, new Intent(MainActivity.this, MainActivity.class), PendingIntent.FLAG_IMMUTABLE)).build());
        }
        @JavascriptInterface public void shareText(String text) { runOnUiThread(() -> startActivity(Intent.createChooser(new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, text), null))); }
        @JavascriptInterface public boolean shareFile(String name, String type, String base64) {
            File dir = new File(getCacheDir(), "teilen"), f = new File(dir, new File(name).getName()); dir.mkdirs();
            try (FileOutputStream o = new FileOutputStream(f)) { o.write(Base64.decode(base64, Base64.DEFAULT)); } catch (IOException | IllegalArgumentException e) { return false; }
            Uri u = FileProvider.getUriForFile(MainActivity.this, "io.github.speedpeed.skeet.files", f);
            Intent i = new Intent(Intent.ACTION_SEND).setType(type.isEmpty() ? "*/*" : type).putExtra(Intent.EXTRA_STREAM, u).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION); i.setClipData(ClipData.newRawUri(name, u));
            runOnUiThread(() -> startActivity(Intent.createChooser(i, null))); return true;
        }
    }
}
