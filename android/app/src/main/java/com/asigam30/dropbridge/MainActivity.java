package com.asigam30.dropbridge;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(NativeTtsPlugin.class);
        registerPlugin(NativeHapticsPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
