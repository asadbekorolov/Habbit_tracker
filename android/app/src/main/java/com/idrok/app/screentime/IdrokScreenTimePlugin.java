package com.idrok.app.screentime;

import android.app.AppOpsManager;
import android.content.pm.ApplicationInfo;
import android.app.usage.UsageEvents;
import android.app.usage.UsageStatsManager;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.net.Uri;
import android.os.Build;
import android.os.Process;
import android.provider.Settings;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.util.ArrayList;
import java.util.Calendar;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * Ekran vaqti (UsageStatsManager). JS: registerPlugin('IdrokScreenTime').
 *  - getTodayScreenTime({ startMs? })  -> { granted, minutes }
 *  - getScreenTime({ startMs, endMs }) -> { granted, minutes }
 *  - requestPermission()               -> "Foydalanish ma'lumotlariga ruxsat" sozlamasini ochadi
 *  - openHealthConnectInstall()        -> Play Store: Health Connect (uyqu uchun kerak)
 *  - openNotificationSettings()        -> tizimdagi IDROK bildirishnoma sozlamalari (ruxsat rad etilgan bo'lsa)
 *  - getDailyAppUsage({ startMs, endMs?, limit? })
 *        -> { granted, apps: [{ packageName, appName, totalMinutes, isGame, hourlyBreakdown[] }] }
 *        hourlyBreakdown[i] — startMs dan boshlab i-soatdagi daqiqalar (startMs = Toshkent 00:00
 *        bo'lsa, indeks = Toshkent soati). Halollik auditi (integrityAudit.ts) ishlatadi.
 * Hisob: oraliqdagi ilovalarning oldingi plandagi vaqti yig'indisi (bosh ekran — launcher — hisobga olinmaydi).
 */
@CapacitorPlugin(name = "IdrokScreenTime")
public class IdrokScreenTimePlugin extends Plugin {

    @PluginMethod
    public void getTodayScreenTime(PluginCall call) {
        long now = System.currentTimeMillis();
        Long startArg = call.getLong("startMs");
        long start;
        if (startArg != null && startArg > 0 && startArg < now) {
            start = startArg;
        } else {
            Calendar c = Calendar.getInstance();
            c.set(Calendar.HOUR_OF_DAY, 0);
            c.set(Calendar.MINUTE, 0);
            c.set(Calendar.SECOND, 0);
            c.set(Calendar.MILLISECOND, 0);
            start = c.getTimeInMillis();
        }
        resolveRange(call, start, now);
    }

    @PluginMethod
    public void getScreenTime(PluginCall call) {
        long now = System.currentTimeMillis();
        Long startArg = call.getLong("startMs");
        Long endArg = call.getLong("endMs");
        if (startArg == null || startArg <= 0) {
            call.reject("startMs is required");
            return;
        }
        long end = (endArg == null || endArg <= 0 || endArg > now) ? now : endArg;
        if (end <= startArg) {
            call.reject("invalid range");
            return;
        }
        resolveRange(call, startArg, end);
    }

    @PluginMethod
    public void isGranted(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("granted", hasUsageAccess());
        call.resolve(ret);
    }

    @PluginMethod
    public void requestPermission(PluginCall call) {
        Context context = getContext();
        Intent intent = new Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS);
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        try {
            // Ba'zi qurilmalarda to'g'ridan-to'g'ri shu ilova sahifasi ochiladi
            Intent direct = new Intent(intent);
            direct.setData(Uri.parse("package:" + context.getPackageName()));
            if (direct.resolveActivity(context.getPackageManager()) != null) {
                context.startActivity(direct);
            } else {
                context.startActivity(intent);
            }
        } catch (Exception e) {
            try {
                context.startActivity(intent);
            } catch (Exception e2) {
                call.reject("settings_unavailable");
                return;
            }
        }
        JSObject ret = new JSObject();
        ret.put("granted", hasUsageAccess());
        call.resolve(ret);
    }

    /**
     * Bildirishnoma ruxsati rad etilgach Android qayta so'ramaydi — foydalanuvchi
     * uni faqat shu sahifada yoqa oladi. Ochilmasa — ilova ma'lumotlari sahifasi.
     */
    @PluginMethod
    public void openNotificationSettings(PluginCall call) {
        Context context = getContext();
        try {
            Intent intent = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS);
            intent.putExtra(Settings.EXTRA_APP_PACKAGE, context.getPackageName());
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            context.startActivity(intent);
        } catch (Exception e) {
            try {
                Intent details = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                    Uri.parse("package:" + context.getPackageName()));
                details.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                context.startActivity(details);
            } catch (Exception e2) {
                call.reject("settings_unavailable");
                return;
            }
        }
        call.resolve();
    }

    /**
     * Health Connect o'rnatilmagan yoki yangilanishi kerak bo'lsa (Android 13 va
     * undan eski, ba'zi Samsung'lar) — Play Store'dagi sahifasini ochadi.
     */
    @PluginMethod
    public void openHealthConnectInstall(PluginCall call) {
        Context context = getContext();
        String pkg = "com.google.android.apps.healthdata";
        Intent market = new Intent(Intent.ACTION_VIEW,
            Uri.parse("market://details?id=" + pkg + "&url=healthconnect%3A%2F%2Fonboarding"));
        market.setPackage("com.android.vending");
        market.putExtra("overlay", true);
        market.putExtra("callerId", context.getPackageName());
        market.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        try {
            context.startActivity(market);
        } catch (Exception e) {
            try {
                Intent web = new Intent(Intent.ACTION_VIEW, Uri.parse("https://play.google.com/store/apps/details?id=" + pkg));
                web.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                context.startActivity(web);
            } catch (Exception e2) {
                call.reject("store_unavailable");
                return;
            }
        }
        call.resolve();
    }

    @PluginMethod
    public void getDailyAppUsage(PluginCall call) {
        long now = System.currentTimeMillis();
        Long startArg = call.getLong("startMs");
        Long endArg = call.getLong("endMs");
        Integer limitArg = call.getInt("limit");
        if (startArg == null || startArg <= 0 || startArg >= now) {
            call.reject("startMs is required");
            return;
        }
        long start = startArg;
        long end = (endArg == null || endArg <= 0 || endArg > now) ? now : endArg;
        if (end <= start) {
            call.reject("invalid range");
            return;
        }
        int limit = (limitArg == null || limitArg <= 0) ? 25 : Math.min(limitArg, 100);

        JSObject ret = new JSObject();
        if (!hasUsageAccess()) {
            ret.put("granted", false);
            ret.put("apps", new JSArray());
            call.resolve(ret);
            return;
        }
        try {
            int buckets = (int) Math.max(1, Math.min(48, (long) Math.ceil((end - start) / 3600000.0)));
            Map<String, long[]> perApp = foregroundByApp(start, end, buckets);
            List<Map.Entry<String, long[]>> entries = new ArrayList<>(perApp.entrySet());
            Collections.sort(entries, (a, b) -> Long.compare(sum(b.getValue()), sum(a.getValue())));

            PackageManager pm = getContext().getPackageManager();
            JSArray apps = new JSArray();
            for (int i = 0; i < entries.size() && apps.length() < limit; i++) {
                String pkg = entries.get(i).getKey();
                long[] hourly = entries.get(i).getValue();
                long total = sum(hourly);
                if (total < 30000L) continue; // 30 soniyadan kam

                String label = pkg;
                boolean isGame = false;
                try {
                    ApplicationInfo ai = pm.getApplicationInfo(pkg, 0);
                    CharSequence l = pm.getApplicationLabel(ai);
                    if (l != null) label = l.toString();
                    isGame = ai.category == ApplicationInfo.CATEGORY_GAME;
                } catch (Exception ignored) {
                    // Paket ko'rinmasa - nom o'rniga paket nomi (JS tanish nomlarni o'zi qo'yadi)
                }

                JSArray hours = new JSArray();
                for (long ms : hourly) hours.put(Math.round(ms / 6000.0) / 10.0);

                JSObject app = new JSObject();
                app.put("packageName", pkg);
                app.put("appName", label);
                app.put("totalMinutes", (int) Math.round(total / 60000.0));
                app.put("isGame", isGame);
                app.put("hourlyBreakdown", hours);
                apps.put(app);
            }
            ret.put("granted", true);
            ret.put("apps", apps);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("usage_query_failed", e);
        }
    }

    private static long sum(long[] values) {
        long t = 0;
        for (long v : values) t += v;
        return t;
    }

    /** Oraliqni soatlik qutilarga bo'lib qo'shadi. */
    private static void addInterval(Map<String, long[]> perApp, String pkg, long a, long b, long start, long end, int buckets) {
        long s = Math.max(a, start);
        long e = Math.min(b, end);
        if (e <= s) return;
        long[] hourly = perApp.get(pkg);
        if (hourly == null) {
            hourly = new long[buckets];
            perApp.put(pkg, hourly);
        }
        long t = s;
        while (t < e) {
            int idx = (int) ((t - start) / 3600000L);
            if (idx >= buckets) break;
            long bucketEnd = start + (idx + 1) * 3600000L;
            long chunkEnd = Math.min(e, bucketEnd);
            hourly[idx] += chunkEnd - t;
            t = chunkEnd;
        }
    }

    /** Har bir ilovaning oldingi plan vaqti, soatlar kesimida (foregroundMillis bilan bir xil qoida). */
    private Map<String, long[]> foregroundByApp(long start, long end, int buckets) {
        Map<String, long[]> perApp = new HashMap<>();
        UsageStatsManager usm = (UsageStatsManager) getContext().getSystemService(Context.USAGE_STATS_SERVICE);
        if (usm == null) return perApp;
        String launcher = launcherPackage();
        long lookback = 3L * 60 * 60 * 1000;
        UsageEvents events = usm.queryEvents(Math.max(0, start - lookback), end);
        UsageEvents.Event ev = new UsageEvents.Event();

        String current = null;
        long currentSince = 0;
        while (events.hasNextEvent()) {
            events.getNextEvent(ev);
            int type = ev.getEventType();
            String pkg = ev.getPackageName();
            long ts = ev.getTimeStamp();
            if (pkg == null) continue;

            if (type == UsageEvents.Event.MOVE_TO_FOREGROUND) {
                if (current != null && !current.equals(pkg)) {
                    addInterval(perApp, current, currentSince, ts, start, end, buckets);
                }
                if (pkg.equals(launcher)) {
                    current = null;
                } else if (!pkg.equals(current)) {
                    current = pkg;
                    currentSince = ts;
                }
            } else if (type == UsageEvents.Event.MOVE_TO_BACKGROUND) {
                if (pkg.equals(current)) {
                    addInterval(perApp, current, currentSince, ts, start, end, buckets);
                    current = null;
                }
            } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P
                && (type == UsageEvents.Event.SCREEN_NON_INTERACTIVE || type == UsageEvents.Event.DEVICE_SHUTDOWN)) {
                if (current != null) {
                    addInterval(perApp, current, currentSince, ts, start, end, buckets);
                    current = null;
                }
            }
        }
        if (current != null) {
            addInterval(perApp, current, currentSince, end, start, end, buckets);
        }
        return perApp;
    }

    private void resolveRange(PluginCall call, long start, long end) {
        JSObject ret = new JSObject();
        if (!hasUsageAccess()) {
            ret.put("granted", false);
            ret.put("minutes", 0);
            call.resolve(ret);
            return;
        }
        try {
            long ms = foregroundMillis(start, end);
            ret.put("granted", true);
            ret.put("minutes", (int) Math.round(ms / 60000.0));
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("usage_query_failed", e);
        }
    }

    private boolean hasUsageAccess() {
        Context context = getContext();
        try {
            AppOpsManager ops = (AppOpsManager) context.getSystemService(Context.APP_OPS_SERVICE);
            int mode;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                mode = ops.unsafeCheckOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), context.getPackageName());
            } else {
                mode = ops.checkOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), context.getPackageName());
            }
            if (mode == AppOpsManager.MODE_DEFAULT) {
                return context.checkCallingOrSelfPermission(android.Manifest.permission.PACKAGE_USAGE_STATS)
                    == PackageManager.PERMISSION_GRANTED;
            }
            return mode == AppOpsManager.MODE_ALLOWED;
        } catch (Exception e) {
            return false;
        }
    }

    private String launcherPackage() {
        try {
            Intent home = new Intent(Intent.ACTION_MAIN);
            home.addCategory(Intent.CATEGORY_HOME);
            ResolveInfo info = getContext().getPackageManager().resolveActivity(home, PackageManager.MATCH_DEFAULT_ONLY);
            return info != null && info.activityInfo != null ? info.activityInfo.packageName : null;
        } catch (Exception e) {
            return null;
        }
    }

    /** Oraliqdagi oldingi plan vaqti (ms): RESUMED/PAUSED hodisalari juftligi bo'yicha. */
    private long foregroundMillis(long start, long end) {
        UsageStatsManager usm = (UsageStatsManager) getContext().getSystemService(Context.USAGE_STATS_SERVICE);
        if (usm == null) return 0;
        String launcher = launcherPackage();
        // Oraliq boshlanishidan oldin ochilgan ilovani ham ushlash uchun biroz oldindan o'qiymiz
        long lookback = 3L * 60 * 60 * 1000;
        UsageEvents events = usm.queryEvents(Math.max(0, start - lookback), end);
        UsageEvents.Event ev = new UsageEvents.Event();

        long total = 0;
        String current = null; // hozir oldingi plandagi paket
        long currentSince = 0;

        while (events.hasNextEvent()) {
            events.getNextEvent(ev);
            int type = ev.getEventType();
            String pkg = ev.getPackageName();
            long ts = ev.getTimeStamp();
            if (pkg == null) continue;

            if (type == UsageEvents.Event.MOVE_TO_FOREGROUND) { // = ACTIVITY_RESUMED
                if (current != null && !current.equals(pkg)) {
                    total += overlap(currentSince, ts, start, end);
                }
                if (pkg.equals(launcher)) {
                    current = null;
                } else if (!pkg.equals(current)) {
                    current = pkg;
                    currentSince = ts;
                }
            } else if (type == UsageEvents.Event.MOVE_TO_BACKGROUND) { // = ACTIVITY_PAUSED
                if (pkg.equals(current)) {
                    total += overlap(currentSince, ts, start, end);
                    current = null;
                }
            } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P
                && (type == UsageEvents.Event.SCREEN_NON_INTERACTIVE || type == UsageEvents.Event.DEVICE_SHUTDOWN)) {
                if (current != null) {
                    total += overlap(currentSince, ts, start, end);
                    current = null;
                }
            }
        }
        if (current != null) {
            total += overlap(currentSince, end, start, end);
        }
        return total;
    }

    private static long overlap(long a, long b, long start, long end) {
        long s = Math.max(a, start);
        long e = Math.min(b, end);
        return e > s ? e - s : 0;
    }
}
