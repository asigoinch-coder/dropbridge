package com.asigam30.dropbridge;

import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.Locale;

@CapacitorPlugin(name = "NativeTts")
public class NativeTtsPlugin extends Plugin implements TextToSpeech.OnInitListener {
    private TextToSpeech tts;
    private boolean ready = false;
    private boolean initializing = false;

    private String pendingText;
    private String pendingLang;
    private float pendingRate = 1.0f;
    private float pendingPitch = 0.96f;
    private String pendingId;

    @Override
    public void load() {
        ensureInit();
    }

    private void ensureInit() {
        if (tts != null || initializing || getContext() == null) return;
        initializing = true;
        getActivity().runOnUiThread(() -> {
            try {
                tts = new TextToSpeech(getContext().getApplicationContext(), this);
                tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                    @Override
                    public void onStart(String utteranceId) {}

                    @Override
                    public void onDone(String utteranceId) {
                        emitDone(utteranceId);
                    }

                    @Override
                    public void onError(String utteranceId) {
                        emitDone(utteranceId);
                    }

                    @Override
                    public void onError(String utteranceId, int errorCode) {
                        emitDone(utteranceId);
                    }
                });
            } catch (Exception e) {
                initializing = false;
                ready = false;
            }
        });
    }

    private void emitDone(String utteranceId) {
        JSObject data = new JSObject();
        data.put("id", utteranceId == null ? "" : utteranceId);
        notifyListeners("done", data);
    }

    @Override
    public void onInit(int status) {
        initializing = false;
        ready = (status == TextToSpeech.SUCCESS);
        if (ready && pendingText != null) {
            String t = pendingText;
            String l = pendingLang;
            float r = pendingRate;
            float p = pendingPitch;
            String id = pendingId;
            pendingText = null;
            speakInternal(t, l, r, p, id);
        }
    }

    private boolean speakInternal(String text, String lang, float rate, float pitch, String id) {
        if (!ready || tts == null || text == null || text.isEmpty()) return false;
        try {
            if (lang != null && !lang.isEmpty()) {
                Locale locale = Locale.forLanguageTag(lang);
                int avail = tts.isLanguageAvailable(locale);
                if (avail >= TextToSpeech.LANG_AVAILABLE) {
                    tts.setLanguage(locale);
                } else {
                    String prefix = lang.split("[-_]")[0];
                    tts.setLanguage(Locale.forLanguageTag(prefix));
                }
            }
            tts.setSpeechRate(Math.max(0.6f, Math.min(1.6f, rate)));
            tts.setPitch(Math.max(0.6f, Math.min(1.4f, pitch)));
            int res = tts.speak(text, TextToSpeech.QUEUE_FLUSH, null, id == null ? "tts" : id);
            return res == TextToSpeech.SUCCESS;
        } catch (Exception e) {
            return false;
        }
    }

    @PluginMethod
    public void speak(PluginCall call) {
        String text = call.getString("text", "");
        String lang = call.getString("lang", "es-ES");
        float rate = call.getFloat("rate", 1.0f);
        float pitch = call.getFloat("pitch", 0.96f);
        String id = call.getString("id", String.valueOf(System.currentTimeMillis()));

        if (text == null || text.trim().isEmpty()) {
            JSObject ret = new JSObject();
            ret.put("started", false);
            call.resolve(ret);
            return;
        }

        ensureInit();
        JSObject ret = new JSObject();
        if (!ready) {
            pendingText = text;
            pendingLang = lang;
            pendingRate = rate;
            pendingPitch = pitch;
            pendingId = id;
            ret.put("started", true);
            ret.put("queued", true);
            call.resolve(ret);
            return;
        }

        boolean ok = speakInternal(text, lang, rate, pitch, id);
        ret.put("started", ok);
        call.resolve(ret);
    }

    @PluginMethod
    public void stop(PluginCall call) {
        pendingText = null;
        if (tts != null && ready) {
            try {
                tts.stop();
            } catch (Exception ignored) {}
        }
        call.resolve();
    }

    @Override
    protected void handleOnDestroy() {
        pendingText = null;
        if (tts != null) {
            try {
                tts.stop();
                tts.shutdown();
            } catch (Exception ignored) {}
            tts = null;
        }
        ready = false;
        super.handleOnDestroy();
    }
}
