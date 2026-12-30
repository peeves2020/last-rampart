package io.github.peeves2020.lastrampart;

import android.app.Activity;
import android.content.Intent;
import android.content.pm.ActivityInfo;
import android.content.res.Configuration;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.SystemClock;
import android.view.*;
import android.webkit.*;
import android.widget.FrameLayout;
import java.io.*;
import java.nio.charset.StandardCharsets;

/** A window that shows the game from files on the phone, and quietly fetches newer ones. */
public final class MainActivity extends Activity {
    static final int SHELL = 1;
    static final String[] LIVE = { "https://raw.githubusercontent.com/peeves2020/last-rampart/main/live/", // then a public mirror of the same files, up to a day behind
        "https://cdn.jsdelivr.net/gh/peeves2020/last-rampart@main/live/" };
    static final String APP_PAGE = "https://github.com/peeves2020/last-rampart/raw/main/download/last-rampart.apk";
    static final String HOME = "https://game.last-rampart.invalid/"; // never leaves the phone: answered below
    private WebView web; private Updater updater; private int running, builtin; private long checked; private volatile boolean checking;
    private static int crashes; // times in a row the page has died before getting going

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b); orient();
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        if (Build.VERSION.SDK_INT >= 30) { // fill the whole screen, as Android 15 always does; the padding below keeps clear of bars, camera hole and keyboard
            getWindow().setDecorFitsSystemWindows(false);
            WindowManager.LayoutParams l = getWindow().getAttributes(); l.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS; getWindow().setAttributes(l);
        }
        builtin = Updater.parse(text(asset("version.json"))).version;
        updater = new Updater(new File(getFilesDir(), "game"), builtin);
        FrameLayout root = new FrameLayout(this); root.setBackgroundColor(Color.rgb(11, 14, 36));
        web = new WebView(this); web.setBackgroundColor(Color.rgb(11, 16, 48)); root.addView(web); setContentView(root);
        web.addOnLayoutChangeListener((v, l, t, r, bt, ol, ot, or, ob) -> { if (margins().bottomMargin == 1) web.post(() -> gap(0)); });
        root.setOnApplyWindowInsetsListener((v, in) -> {
            if (Build.VERSION.SDK_INT >= 30) { android.graphics.Insets i = in.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime()); v.setPadding(i.left, i.top, i.right, i.bottom); return WindowInsets.CONSUMED; }
            v.setPadding(in.getSystemWindowInsetLeft(), in.getSystemWindowInsetTop(), in.getSystemWindowInsetRight(), in.getSystemWindowInsetBottom()); return in.consumeSystemWindowInsets();
        });
        WebSettings s = web.getSettings(); s.setJavaScriptEnabled(true); s.setDomStorageEnabled(true); s.setAllowFileAccess(false); s.setAllowContentAccess(false); s.setTextZoom(100);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER); web.setHapticFeedbackEnabled(false);
        web.addJavascriptInterface(new Host(), "LRHost");
        web.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
                String u = r.getUrl().toString();
                if (u.startsWith("blob:") || u.startsWith("data:")) return null;
                if (u.equals(HOME)) return new WebResourceResponse("text/html", "utf-8", page());
                return new WebResourceResponse("text/plain", "utf-8", new ByteArrayInputStream(new byte[0]));
            }
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) { return !r.getUrl().toString().equals(HOME); }
            @Override public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) { if (++crashes > 3) finish(); else recreate(); return true; }
        });
        open();
    }
    private void open() {
        running = updater.choose(); web.loadUrl(HOME); look();
    }
    private void look() { // for a newer game, on its own thread
        if (checking) return;
        checking = true; final int now = running;
        new Thread(() -> {
            try { String k = updater.check(LIVE, SHELL, now); checked = SystemClock.elapsedRealtime(); if (!k.isEmpty()) runOnUiThread(() -> tell(k, 0)); }
            catch (Exception e) { /* offline: play on, and look again when the player comes back */ } finally { checking = false; }
        }, "updates").start();
    }
    // the page may still be loading when the answer comes, so try a few times
    private void tell(String kind, int n) {
        if (isDestroyed() || n > 20) return;
        web.evaluateJavascript("window.LRUpdate?(LRUpdate({kind:'" + kind + "'}),1):0", r -> { if (!"1".equals(r)) web.postDelayed(() -> tell(kind, n + 1), 500); });
    }
    private InputStream page() {
        if (running > 0) try { return new FileInputStream(updater.file(running)); } catch (IOException e) { /* fall through to the built-in copy */ }
        return asset("index.html");
    }
    private InputStream asset(String n) { try { return getAssets().open(n); } catch (IOException e) { return new ByteArrayInputStream(new byte[0]); } }
    private static String text(InputStream in) { try (InputStream i = in) { ByteArrayOutputStream o = new ByteArrayOutputStream(); byte[] b = new byte[4096]; int n; while ((n = i.read(b)) > 0) o.write(b, 0, n); return new String(o.toByteArray(), StandardCharsets.UTF_8); } catch (IOException e) { return ""; } }

    private final class Host {
        @JavascriptInterface public void ready(int v) { crashes = 0; updater.confirm(running); runOnUiThread(() -> fit(2)); }
        @JavascriptInterface public void save(String j) { getSharedPreferences("save", 0).edit().putString("s", j).apply(); }
        @JavascriptInterface public String load() { return getSharedPreferences("save", 0).getString("s", ""); }
        @JavascriptInterface public void reload() { runOnUiThread(MainActivity.this::open); }
        @JavascriptInterface public void openAppPage() { runOnUiThread(() -> { try { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(APP_PAGE))); } catch (Exception e) { } }); }
    }
    @Override public void onBackPressed() { web.evaluateJavascript("window.LRBack?LRBack():false", r -> { if (!"true".equals(r)) finish(); }); }
    // Upright on a phone-sized screen; free on a big (unfolded) screen and in split-screen or pop-up windows.
    private void orient() {
        boolean phone = getResources().getConfiguration().smallestScreenWidthDp < 600 && !isInMultiWindowMode();
        int want = phone ? ActivityInfo.SCREEN_ORIENTATION_PORTRAIT : ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED;
        if (getRequestedOrientation() != want) setRequestedOrientation(want);
    }
    // Folding, unfolding and resizing arrive here; the page stays loaded and lays itself out again.
    @Override public void onConfigurationChanged(Configuration c) { super.onConfigurationChanged(c); orient(); web.requestApplyInsets(); fit(0); }
    // If the pixel density changes too (two screens, or the zoom setting), WebView can keep a stale page width until its size changes.
    // So nudge the size by one pixel, and back once that has been laid out; then for a few seconds do it again if the two widths differ.
    private void fit(int n) {
        if (isDestroyed() || n > 8) return;
        web.evaluateJavascript("Math.round(innerWidth*devicePixelRatio)", r -> {
            try { if (n == 1 || Math.abs(Integer.parseInt(r) - web.getWidth()) > 8) gap(1); } catch (NumberFormatException e) { /* page not ready */ }
            web.postDelayed(() -> fit(n + 1), 500);
        });
    }
    private void gap(int px) { margins().bottomMargin = px; web.requestLayout(); }
    private FrameLayout.LayoutParams margins() { return (FrameLayout.LayoutParams) web.getLayoutParams(); }
    // The new window size can arrive just after this call, so look once it has.
    @Override public void onMultiWindowModeChanged(boolean on) { super.onMultiWindowModeChanged(on); web.post(this::orient); }
    // In split screen the game can be in view without being the active window, so there it only stops once hidden.
    @Override protected void onPause() { super.onPause(); if (!isInMultiWindowMode()) web.onPause(); }
    @Override protected void onStop() { super.onStop(); web.onPause(); }
    @Override protected void onStart() { super.onStart(); web.onResume(); }
    @Override protected void onResume() { super.onResume(); web.onResume(); if (checked == 0 || SystemClock.elapsedRealtime() - checked > 6 * 3_600_000L) look(); }
    @Override protected void onDestroy() { ((ViewGroup) web.getParent()).removeView(web); web.destroy(); super.onDestroy(); }
}
