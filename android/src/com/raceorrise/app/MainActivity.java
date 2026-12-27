package com.raceorrise.app;

import android.Manifest;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ContentValues;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.media.MediaScannerConnection;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.os.Handler;
import android.os.SystemClock;
import android.util.Base64;
import android.view.Gravity;
import android.view.View;
import android.view.WindowInsets;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.HashMap;
import java.util.Map;

public class MainActivity extends Activity {
    private static final String HOST = "raceorise.vercel.app";
    private static final String HOME = "https://" + HOST + "/";
    private static final int PICK_FILE = 1;
    private static final int ASK_STORAGE = 2;
    private static final long SPLASH_MIN_MS = 2300;
    private static final long SPLASH_MAX_MS = 7000;

    private final Handler handler = new Handler();
    private final Map<String, String[]> pending = new HashMap<String, String[]>();
    private FrameLayout root;
    private WebView web;
    private View splash;
    private View offline;
    private boolean failed;
    private long started;
    private String lastUrl = HOME;
    private ValueCallback<Uri[]> fileCallback;
    private String waitingId;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        started = SystemClock.uptimeMillis();
        root = new FrameLayout(this);
        root.setBackgroundColor(0xFF060A15);
        root.setOnApplyWindowInsetsListener(new View.OnApplyWindowInsetsListener() {
            @Override
            public WindowInsets onApplyWindowInsets(View v, WindowInsets in) {
                v.setPadding(in.getSystemWindowInsetLeft(), in.getSystemWindowInsetTop(),
                        in.getSystemWindowInsetRight(), in.getSystemWindowInsetBottom());
                return in.consumeSystemWindowInsets();
            }
        });

        web = new WebView(this);
        web.setBackgroundColor(0xFF060A15);
        setUpWeb();
        root.addView(web, fill());
        offline = buildOffline();
        offline.setVisibility(View.GONE);
        root.addView(offline, fill());
        splash = new SplashView(this);
        root.addView(splash, fill());
        setContentView(root);

        if (state == null || web.restoreState(state) == null) web.loadUrl(HOME);
        handler.postDelayed(new Runnable() {
            @Override
            public void run() { hideSplash(); }
        }, SPLASH_MAX_MS);
    }

    private static FrameLayout.LayoutParams fill() {
        return new FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT);
    }

    private void setUpWeb() {
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(true);
        s.setUserAgentString(s.getUserAgentString() + " RaceOrRiseApp/1.0");
        CookieManager.getInstance().setAcceptCookie(true);
        web.addJavascriptInterface(new Bridge(), "RoRApp");

        web.setWebViewClient(new WebViewClient() {
            // Added in API 24 (our minimum); the compile jar is API 23, so no @Override.
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return route(request.getUrl());
            }

            @Override
            public void onPageStarted(WebView view, String url, android.graphics.Bitmap icon) {
                failed = false;
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if (request.isForMainFrame()) {
                    failed = true;
                    lastUrl = request.getUrl().toString();
                    offline.setVisibility(View.VISIBLE);
                    hideSplash();
                }
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                if (!failed) offline.setVisibility(View.GONE);
                long left = SPLASH_MIN_MS - (SystemClock.uptimeMillis() - started);
                handler.postDelayed(new Runnable() {
                    @Override
                    public void run() { hideSplash(); }
                }, Math.max(0, left));
            }
        });

        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (fileCallback != null) fileCallback.onReceiveValue(null);
                fileCallback = callback;
                try {
                    startActivityForResult(params.createIntent(), PICK_FILE);
                } catch (ActivityNotFoundException e) {
                    fileCallback = null;
                    toast("No file picker found on this device");
                    return false;
                }
                return true;
            }
        });
    }

    /** Returns true when the app handles the address itself instead of letting the page load it. */
    private boolean route(Uri uri) {
        String scheme = uri.getScheme() == null ? "" : uri.getScheme().toLowerCase();
        if (scheme.equals("https") && HOST.equalsIgnoreCase(uri.getHost())) {
            String path = uri.getPath() == null ? "" : uri.getPath();
            if (path.equals("/kartik") || path.startsWith("/kartik/")) {
                web.loadUrl(HOME);
                return true;
            }
            return false;
        }
        try {
            Intent intent;
            if (scheme.equals("intent")) {
                intent = Intent.parseUri(uri.toString(), Intent.URI_INTENT_SCHEME);
                intent.addCategory(Intent.CATEGORY_BROWSABLE);
                intent.setComponent(null);
                intent.setSelector(null);
            } else if (scheme.equals("http") || scheme.equals("https") || scheme.equals("upi")
                    || scheme.equals("mailto") || scheme.equals("tel") || scheme.equals("whatsapp")
                    || scheme.equals("tez") || scheme.equals("phonepe") || scheme.equals("paytmmp")) {
                intent = new Intent(Intent.ACTION_VIEW, uri);
            } else {
                return true;
            }
            startActivity(scheme.equals("upi") ? Intent.createChooser(intent, "Pay with") : intent);
        } catch (Exception e) {
            toast(scheme.equals("upi") ? "No UPI app found. Copy the UPI ID and pay manually."
                    : "No app can open this link");
        }
        return true;
    }

    private void hideSplash() {
        final View view = splash;
        if (view == null) return;
        splash = null;
        view.animate().alpha(0f).scaleX(1.12f).scaleY(1.12f).setDuration(450).withEndAction(new Runnable() {
            @Override
            public void run() { root.removeView(view); }
        }).start();
    }

    private View buildOffline() {
        float d = getResources().getDisplayMetrics().density;
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setGravity(Gravity.CENTER);
        box.setBackgroundColor(0xFF060A15);
        box.setClickable(true);
        int pad = (int) (32 * d);
        box.setPadding(pad, pad, pad, pad);

        TextView title = new TextView(this);
        title.setText("No internet");
        title.setTextColor(0xFFEDE8DA);
        title.setTextSize(26);
        title.setTypeface(Typeface.create("serif", Typeface.BOLD));
        title.setGravity(Gravity.CENTER);
        box.addView(title);

        TextView body = new TextView(this);
        body.setText("Check your Wi-Fi or mobile data, then try again.");
        body.setTextColor(0xFF9AA3B8);
        body.setTextSize(15);
        body.setGravity(Gravity.CENTER);
        body.setPadding(0, (int) (10 * d), 0, (int) (24 * d));
        box.addView(body);

        TextView retry = new TextView(this);
        retry.setText("Retry");
        retry.setTextColor(Color.BLACK);
        retry.setTextSize(16);
        retry.setTypeface(Typeface.DEFAULT_BOLD);
        retry.setPadding((int) (40 * d), (int) (14 * d), (int) (40 * d), (int) (14 * d));
        GradientDrawable gold = new GradientDrawable();
        gold.setColor(0xFFDCBD72);
        gold.setCornerRadius(40 * d);
        retry.setBackground(gold);
        retry.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                failed = false;
                web.loadUrl(lastUrl);
            }
        });
        box.addView(retry, new LinearLayout.LayoutParams(LinearLayout.LayoutParams.WRAP_CONTENT,
                LinearLayout.LayoutParams.WRAP_CONTENT));
        return box;
    }

    /** The website hands finished files to this, in pieces, so they land in the Downloads folder. */
    private final class Bridge {
        @JavascriptInterface
        public String startFile(String name, String mime) {
            String id = "dl" + System.nanoTime();
            String safe = name == null ? "file" : name.replaceAll("[^A-Za-z0-9._ -]", "_");
            if (safe.startsWith(".")) safe = "file" + safe;
            String type = mime == null || mime.length() == 0 ? "application/octet-stream" : mime.split(";")[0];
            synchronized (pending) { pending.put(id, new String[] { safe, type }); }
            new File(getCacheDir(), id).delete();
            return id;
        }

        @JavascriptInterface
        public boolean addChunk(String id, String base64) {
            synchronized (pending) { if (!pending.containsKey(id)) return false; }
            try (OutputStream out = new FileOutputStream(new File(getCacheDir(), id), true)) {
                out.write(Base64.decode(base64, Base64.DEFAULT));
                return true;
            } catch (Exception e) {
                return false;
            }
        }

        @JavascriptInterface
        public void finishFile(final String id) {
            runOnUiThread(new Runnable() {
                @Override
                public void run() { save(id); }
            });
        }
    }

    private void save(String id) {
        if (Build.VERSION.SDK_INT < 29
                && checkSelfPermission(Manifest.permission.WRITE_EXTERNAL_STORAGE) != PackageManager.PERMISSION_GRANTED) {
            waitingId = id;
            requestPermissions(new String[] { Manifest.permission.WRITE_EXTERNAL_STORAGE }, ASK_STORAGE);
            return;
        }
        String[] info;
        synchronized (pending) { info = pending.remove(id); }
        if (info == null) return;
        File temp = new File(getCacheDir(), id);
        try (InputStream in = new FileInputStream(temp)) {
            if (Build.VERSION.SDK_INT >= 29) {
                ContentValues values = new ContentValues();
                values.put("_display_name", info[0]);
                values.put("mime_type", info[1]);
                values.put("relative_path", Environment.DIRECTORY_DOWNLOADS);
                Uri item = getContentResolver().insert(Uri.parse("content://media/external/downloads"), values);
                try (OutputStream out = getContentResolver().openOutputStream(item)) {
                    copy(in, out);
                }
            } else {
                File dir = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS);
                dir.mkdirs();
                File target = new File(dir, info[0]);
                for (int i = 1; target.exists(); i++) target = new File(dir, i + "-" + info[0]);
                try (OutputStream out = new FileOutputStream(target)) {
                    copy(in, out);
                }
                MediaScannerConnection.scanFile(this, new String[] { target.getPath() }, null, null);
            }
            toast("Saved to Downloads: " + info[0]);
        } catch (Exception e) {
            toast("Could not save the file");
        } finally {
            temp.delete();
        }
    }

    private static void copy(InputStream in, OutputStream out) throws java.io.IOException {
        byte[] buffer = new byte[65536];
        int n;
        while ((n = in.read(buffer)) > 0) out.write(buffer, 0, n);
    }

    private void toast(String text) {
        Toast.makeText(this, text, Toast.LENGTH_LONG).show();
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] permissions, int[] results) {
        if (code != ASK_STORAGE || waitingId == null) return;
        if (results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED) save(waitingId);
        else toast("Allow storage to save files");
        waitingId = null;
    }

    @Override
    protected void onActivityResult(int code, int result, Intent data) {
        if (code != PICK_FILE || fileCallback == null) return;
        fileCallback.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(result, data));
        fileCallback = null;
    }

    @Override
    public void onBackPressed() {
        if (web.canGoBack()) web.goBack();
        else super.onBackPressed();
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        web.saveState(out);
    }

    @Override
    protected void onPause() {
        super.onPause();
        CookieManager.getInstance().flush();
    }
}
