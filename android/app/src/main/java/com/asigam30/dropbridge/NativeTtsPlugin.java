package com.asigam30.dropbridge;

import android.media.AudioAttributes;
import android.os.Bundle;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.util.Log;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.Locale;

@CapacitorPlugin(name = "NativeTts")
public class NativeTtsPlugin extends Plugin implements TextToSpeech.OnInitListener {
    private static final String TAG = "DropbridgeTTS";
    private final Object lock = new Object();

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
        synchronized (lock) {
            if (tts != null || initializing || getContext() == null || getActivity() == null) return;
            initializing = true;
        }
        getActivity().runOnUiThread(() -> {
            try {
                TextToSpeech instance = new TextToSpeech(getContext().getApplicationContext(), this);
                synchronized (lock) {
                    tts = instance;
                }
            } catch (Exception e) {
                Log.w(TAG, "TTS init failed", e);
                synchronized (lock) {
                    initializing = false;
                    ready = false;
                }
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
        String t = null;
        String l = null;
        float r = 1.0f;
        float p = 0.96f;
        String id = null;

        synchronized (lock) {
            initializing = false;
            ready = (status == TextToSpeech.SUCCESS);
            if (!ready || tts == null) {
                Log.w(TAG, "TTS onInit failed status=" + status);
                return;
            }
            try {
                tts.setAudioAttributes(
                    new AudioAttributes.Builder()
                        .setUsage(AudioAttributes.USAGE_GAME)
                        .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                        .build()
                );
                tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                    @Override
                    public void onStart(String utteranceId) {}

                    @Override
                    public void onDone(String utteranceId) {
                        emitDone(utteranceId);
                    }

                    @Override
                    @SuppressWarnings("deprecation")
                    public void onError(String utteranceId) {
                        emitDone(utteranceId);
                    }

                    @Override
                    public void onError(String utteranceId, int errorCode) {
                        Log.w(TAG, "TTS error code=" + errorCode + " id=" + utteranceId);
                        emitDone(utteranceId);
                    }
                });
            } catch (Exception e) {
                Log.w(TAG, "TTS config failed", e);
            }

            if (pendingText != null) {
                t = pendingText;
                l = pendingLang;
                r = pendingRate;
                p = pendingPitch;
                id = pendingId;
                pendingText = null;
            }
        }

        if (t != null) {
            speakInternal(t, l, r, p, id);
        }
    }

    private void applyLanguage(TextToSpeech engine, String lang) {
        try {
            if (lang != null && !lang.isEmpty()) {
                Locale target = Locale.forLanguageTag(lang);
                int avail = engine.isLanguageAvailable(target);
                if (avail >= TextToSpeech.LANG_AVAILABLE) {
                    engine.setLanguage(target);
                    return;
                }
                String prefix = lang.split("[-_]")[0];
                Locale shortLocale = Locale.forLanguageTag(prefix);
                if (engine.isLanguageAvailable(shortLocale) >= TextToSpeech.LANG_AVAILABLE) {
                    engine.setLanguage(shortLocale);
                    return;
                }
            }
            Locale def = Locale.getDefault();
            if (engine.isLanguageAvailable(def) >= TextToSpeech.LANG_AVAILABLE) {
                engine.setLanguage(def);
            }
        } catch (Exception e) {
            Log.w(TAG, "TTS setLanguage failed", e);
        }
    }

    private boolean speakInternal(String text, String lang, float rate, float pitch, String id) {
        TextToSpeech engine;
        synchronized (lock) {
            if (!ready || tts == null || text == null || text.isEmpty()) return false;
            engine = tts;
        }
        try {
            applyLanguage(engine, lang);
            engine.setSpeechRate(Math.max(0.6f, Math.min(1.6f, rate)));
            engine.setPitch(Math.max(0.6f, Math.min(1.4f, pitch)));
            Bundle params = new Bundle();
            params.putFloat(TextToSpeech.Engine.KEY_PARAM_VOLUME, 1.0f);
            int res = engine.speak(text, TextToSpeech.QUEUE_FLUSH, params, id == null ? "tts" : id);
            return res == TextToSpeech.SUCCESS;
        } catch (Exception e) {
            Log.w(TAG, "TTS speak failed", e);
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
        if (text.length() > 1000) {
            text = text.substring(0, 1000);
        }

        ensureInit();
        JSObject ret = new JSObject();
        boolean isReady;
        synchronized (lock) {
            isReady = ready && tts != null;
            if (!isReady) {
                pendingText = text;
                pendingLang = lang;
                pendingRate = rate;
                pendingPitch = pitch;
                pendingId = id;
            }
        }

        if (!isReady) {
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
        TextToSpeech engine;
        synchronized (lock) {
            pendingText = null;
            engine = (ready && tts != null) ? tts : null;
        }
        if (engine != null) {
            try {
                engine.stop();
            } catch (Exception ignored) {}
        }
        call.resolve();
    }

    @Override
    protected void handleOnDestroy() {
        TextToSpeech engine;
        synchronized (lock) {
            pendingText = null;
            ready = false;
            engine = tts;
            tts = null;
        }
        if (engine != null) {
            try {
                engine.stop();
                engine.shutdown();
            } catch (Exception ignored) {}
        }
        super.handleOnDestroy();
    }
}
