package com.asigam30.dropbridge;

import android.content.Context;
import android.os.Build;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.os.VibratorManager;
import com.getcapacitor.JSArray;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "NativeHaptics")
public class NativeHapticsPlugin extends Plugin {

    private Vibrator getVibrator() {
        Context ctx = getContext();
        if (ctx == null) return null;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            VibratorManager vm = (VibratorManager) ctx.getSystemService(Context.VIBRATOR_MANAGER_SERVICE);
            return vm != null ? vm.getDefaultVibrator() : null;
        }
        return (Vibrator) ctx.getSystemService(Context.VIBRATOR_SERVICE);
    }

    @PluginMethod
    public void vibrate(PluginCall call) {
        try {
            Vibrator vibrator = getVibrator();
            JSArray timingsArr = call.getArray("timings");
            if (vibrator == null || !vibrator.hasVibrator() || timingsArr == null || timingsArr.length() == 0) {
                call.resolve();
                return;
            }

            int len = Math.min(timingsArr.length(), 32);
            long[] timings = new long[len];
            int[] amps = new int[len];
            JSArray ampsArr = call.getArray("amplitudes");

            for (int i = 0; i < len; i++) {
                long t = Math.max(0L, Math.min(2000L, timingsArr.optLong(i, 0L)));
                timings[i] = t;
                if (ampsArr != null && i < ampsArr.length()) {
                    amps[i] = Math.max(0, Math.min(255, ampsArr.optInt(i, 0)));
                } else {
                    amps[i] = (i % 2 == 0) ? VibrationEffect.DEFAULT_AMPLITUDE : 0;
                }
            }

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                if (len == 1) {
                    int amp = amps[0] <= 0 ? VibrationEffect.DEFAULT_AMPLITUDE : Math.min(255, amps[0]);
                    vibrator.vibrate(VibrationEffect.createOneShot(Math.max(1L, timings[0]), amp));
                } else {
                    // createWaveform(timings, amplitudes, repeat) expects no leading 0; amp 0 = pause
                    vibrator.vibrate(VibrationEffect.createWaveform(timings, amps, -1));
                }
            } else {
                if (len == 1) {
                    vibrator.vibrate(Math.max(1L, timings[0]));
                } else {
                    long[] legacyPattern = new long[len + 1];
                    legacyPattern[0] = 0L;
                    System.arraycopy(timings, 0, legacyPattern, 1, len);
                    vibrator.vibrate(legacyPattern, -1);
                }
            }
        } catch (Exception ignored) {
            // Never crash gameplay on restricted or missing vibrator hardware
        }
        call.resolve();
    }

    @PluginMethod
    public void cancel(PluginCall call) {
        try {
            Vibrator vibrator = getVibrator();
            if (vibrator != null) {
                vibrator.cancel();
            }
        } catch (Exception ignored) {
            // Ignore cancellation errors
        }
        call.resolve();
    }
}
