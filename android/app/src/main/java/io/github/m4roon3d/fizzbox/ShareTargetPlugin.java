package io.github.m4roon3d.fizzbox;

import android.content.ContentResolver;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.provider.OpenableColumns;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.ArrayList;

/**
 * "Share to fizzbox.": receives files (and text) from Android's Share menu.
 * Each shared file is copied into the app's private cache, and the web code (src/native/share-target.ts)
 * reads it from there and opens the tool picker for it. Nothing leaves the phone.
 */
@CapacitorPlugin(name = "ShareTarget")
public class ShareTargetPlugin extends Plugin {

    private static final long MAX_TOTAL_BYTES = 512L * 1024 * 1024;
    private JSObject pending = null;

    @Override
    public void load() {
        Intent intent = getActivity().getIntent();
        if (isShare(intent)) {
            pending = readShare(intent);
            // Handled once: a rotation or restart must not open the same files again.
            getActivity().setIntent(new Intent(Intent.ACTION_MAIN));
        }
    }

    @Override
    protected void handleOnNewIntent(Intent intent) {
        super.handleOnNewIntent(intent);
        if (!isShare(intent)) return;
        JSObject data = readShare(intent);
        if (hasListeners("shared")) {
            notifyListeners("shared", data);
        } else {
            pending = data;
        }
    }

    /** Returns what was shared to the app before the web code was ready, once. */
    @PluginMethod
    public void takePending(PluginCall call) {
        JSObject out = pending != null ? pending : new JSObject();
        pending = null;
        call.resolve(out);
    }

    private static boolean isShare(Intent intent) {
        if (intent == null || intent.getAction() == null) return false;
        String action = intent.getAction();
        return Intent.ACTION_SEND.equals(action) || Intent.ACTION_SEND_MULTIPLE.equals(action);
    }

    @SuppressWarnings("deprecation")
    private JSObject readShare(Intent intent) {
        JSObject out = new JSObject();
        ArrayList<Uri> uris = new ArrayList<>();
        if (Intent.ACTION_SEND_MULTIPLE.equals(intent.getAction())) {
            ArrayList<Uri> list = Build.VERSION.SDK_INT >= 33
                ? intent.getParcelableArrayListExtra(Intent.EXTRA_STREAM, Uri.class)
                : intent.getParcelableArrayListExtra(Intent.EXTRA_STREAM);
            if (list != null) uris.addAll(list);
        } else {
            Uri uri = Build.VERSION.SDK_INT >= 33
                ? intent.getParcelableExtra(Intent.EXTRA_STREAM, Uri.class)
                : intent.getParcelableExtra(Intent.EXTRA_STREAM);
            if (uri != null) uris.add(uri);
        }
        JSArray files = new JSArray();
        File dir = new File(getContext().getCacheDir(), "shared");
        deleteChildren(dir);
        //noinspection ResultOfMethodCallIgnored
        dir.mkdirs();
        long total = 0;
        int index = 0;
        ContentResolver resolver = getContext().getContentResolver();
        for (Uri uri : uris) {
            index++;
            String name = displayName(resolver, uri);
            String mime = resolver.getType(uri);
            File target = new File(dir, index + "-" + safeName(name));
            try (InputStream in = resolver.openInputStream(uri); OutputStream os = new FileOutputStream(target)) {
                if (in == null) continue;
                byte[] buf = new byte[64 * 1024];
                int n;
                while ((n = in.read(buf)) > 0) {
                    total += n;
                    if (total > MAX_TOTAL_BYTES) throw new IllegalStateException("too large");
                    os.write(buf, 0, n);
                }
            } catch (Exception e) {
                //noinspection ResultOfMethodCallIgnored
                target.delete();
                out.put("error", total > MAX_TOTAL_BYTES ? "too_large" : "unreadable");
                continue;
            }
            JSObject f = new JSObject();
            f.put("path", target.getAbsolutePath());
            f.put("name", name);
            f.put("mimeType", mime != null ? mime : "");
            f.put("size", target.length());
            files.put(f);
        }
        out.put("files", files);
        CharSequence text = intent.getCharSequenceExtra(Intent.EXTRA_TEXT);
        if (text != null && uris.isEmpty()) out.put("text", text.toString());
        return out;
    }

    private static String displayName(ContentResolver resolver, Uri uri) {
        String name = null;
        try (Cursor c = resolver.query(uri, new String[] { OpenableColumns.DISPLAY_NAME }, null, null, null)) {
            if (c != null && c.moveToFirst()) name = c.getString(0);
        } catch (Exception ignored) {
            // fall back to the last part of the address
        }
        if (name == null || name.isEmpty()) name = uri.getLastPathSegment();
        return name == null || name.isEmpty() ? "shared-file" : name;
    }

    private static String safeName(String name) {
        String clean = name.replaceAll("[\\\\/:*?\"<>|\\x00-\\x1f]", "_");
        return clean.length() > 120 ? clean.substring(clean.length() - 120) : clean;
    }

    private static void deleteChildren(File dir) {
        File[] children = dir.listFiles();
        if (children == null) return;
        for (File child : children) {
            //noinspection ResultOfMethodCallIgnored
            child.delete();
        }
    }
}
