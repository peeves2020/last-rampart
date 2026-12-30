package io.github.peeves2020.lastrampart;

import java.io.*;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Properties;
import java.util.regex.*;

/** Picks which copy of the game to run and fetches newer ones. Plain Java, so it can be tested off the phone. */
final class Updater {
    static final int TRIES = 6; // closing the app while it loads counts as a failure too, so be patient
    static final class Info { int version, minShell, shell; String sha; }
    private final File dir, state; private final int builtin; private final Properties p = new Properties();

    Updater(File dir, int builtin) {
        this.dir = dir; this.builtin = builtin; dir.mkdirs(); state = new File(dir, "state.properties");
        try (InputStream in = new FileInputStream(state)) { p.load(in); } catch (Exception e) { /* first run */ }
        File[] fs = dir.listFiles();
        if (fs != null) for (File f : fs) { // half a download left behind when the app was closed
            if (f.getName().endsWith(".part") && System.currentTimeMillis() - f.lastModified() > 86_400_000L) f.delete();
        }
        if (num("builtin") != builtin) { // a new app: its own game replaces every download that is not newer, and old failures no longer count
            if (fs != null) for (File f : fs) { int v = version(f); if (v > 0 && v <= builtin) f.delete(); }
            p.clear(); put("builtin", builtin); flush();
        }
    }
    private static int version(File f) { Matcher m = Pattern.compile("v(\\d{1,8})\\.html").matcher(f.getName()); return m.matches() ? Integer.parseInt(m.group(1)) : 0; }
    private int num(String k) { try { return Integer.parseInt(p.getProperty(k, "0")); } catch (NumberFormatException e) { return 0; } }
    private void put(String k, Object v) { p.setProperty(k, String.valueOf(v)); }
    private void flush() {
        File t = new File(dir, "state.tmp");
        try (OutputStream o = new FileOutputStream(t)) { p.store(o, null); } catch (IOException e) { return; }
        t.renameTo(state);
    }
    private boolean bad(int v) { return ("," + p.getProperty("bad", "") + ",").contains("," + v + ","); }
    File file(int v) { return new File(dir, "v" + v + ".html"); }

    /** Version to run now; 0 means the copy built into the app. A copy that failed to start six times in a row is never used again. */
    synchronized int choose() {
        int t = num("trying");
        if (t > 0 && num("tries") >= TRIES) { put("bad", p.getProperty("bad", "") + "," + t); file(t).delete(); put("trying", 0); put("tries", 0); }
        int best = newestReady();
        if (best > 0 && best != num("good")) { put("tries", num("trying") == best ? num("tries") + 1 : 1); put("trying", best); }
        flush(); return best;
    }
    private int newestReady() {
        int best = 0; File[] fs = dir.listFiles();
        if (fs != null) for (File f : fs) { int v = version(f); if (v > builtin && v > best && !bad(v)) best = v; }
        return best;
    }
    /** The game says it started properly: keep it, plus one older copy to fall back to. */
    synchronized void confirm(int v) {
        if (num("trying") == v) { put("trying", 0); put("tries", 0); }
        put("good", v);
        int keep = 0; File[] fs = dir.listFiles();
        if (fs != null) {
            for (File f : fs) { int k = version(f); if (k < v && k > keep) keep = k; }
            for (File f : fs) { int k = version(f); if (k > 0 && k < v && k != keep) f.delete(); }
        }
        flush();
    }
    static Info parse(String j) {
        Info i = new Info(); i.version = field(j, "version"); i.minShell = field(j, "minShell"); i.shell = field(j, "shell");
        Matcher m = Pattern.compile("\"sha256\"\\s*:\\s*\"([0-9a-f]{64})\"").matcher(j); i.sha = m.find() ? m.group(1) : ""; return i;
    }
    private static int field(String j, String k) { Matcher m = Pattern.compile("\"" + k + "\"\\s*:\\s*(\\d{1,8})").matcher(j); return m.find() ? Integer.parseInt(m.group(1)) : 0; }

    /** Asks each address in turn, until one answers with a whole, matching game or says there is nothing new. */
    String check(String[] bases, int shell, int running) throws Exception {
        Exception last = null;
        for (String b : bases) try { return check(b, shell, running); } catch (Exception e) { last = e; }
        throw last == null ? new IOException("no address") : last;
    }
    /** Looks for a newer game. Returns "game", "app" or "". Saves it for the next start; never touches the running one. */
    String check(String base, int shell, int running) throws Exception {
        Info i = parse(new String(get(base + "version.json?t=" + System.currentTimeMillis(), 100_000), StandardCharsets.UTF_8));
        if (i.version > Math.max(running, builtin) && i.minShell <= shell && !bad(i.version) && !i.sha.isEmpty()) {
            if (!file(i.version).exists()) {
                byte[] b = get(base + "index.html?v=" + i.version, 16_000_000);
                StringBuilder h = new StringBuilder(); for (byte x : MessageDigest.getInstance("SHA-256").digest(b)) h.append(String.format("%02x", x));
                if (!h.toString().equals(i.sha)) throw new IOException("incomplete or mismatched"); // try the next address, or again next time
                File t = File.createTempFile("v" + i.version + "-", ".part", dir); try (FileOutputStream o = new FileOutputStream(t)) { o.write(b); o.getFD().sync(); }
                if (!t.renameTo(file(i.version))) { t.delete(); return ""; }
            }
            return "game";
        }
        return i.shell > shell ? "app" : "";
    }
    private static byte[] get(String u, int max) throws IOException {
        HttpURLConnection c = (HttpURLConnection) new URL(u).openConnection(); c.setConnectTimeout(10000); c.setReadTimeout(20000); c.setUseCaches(false);
        try { if (c.getResponseCode() != 200) throw new IOException("HTTP " + c.getResponseCode());
            ByteArrayOutputStream o = new ByteArrayOutputStream(); byte[] b = new byte[16384]; int n; try (InputStream in = c.getInputStream()) { while ((n = in.read(b)) > 0) { o.write(b, 0, n); if (o.size() > max) throw new IOException("too large"); } } return o.toByteArray();
        } finally { c.disconnect(); }
    }
}
