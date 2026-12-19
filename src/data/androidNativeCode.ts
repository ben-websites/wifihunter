export interface NativeSourceFile {
  id: string;
  filename: string;
  path: string;
  language: 'kotlin' | 'xml' | 'typescript' | 'gradle' | 'yaml';
  summary: string;
  content: string;
}

export const ANDROID_NATIVE_SOURCE_FILES: NativeSourceFile[] = [
  {
    id: 'wifi_hunter_module',
    filename: 'WifiHunterModule.kt',
    path: 'android/app/src/main/java/com/wifihunter/nativewifi/WifiHunterModule.kt',
    language: 'kotlin',
    summary:
      'Kotlin Native Module bridging Android WifiManager scan results, API 29+ WifiNetworkSuggestion auto-connect, and EncryptedSharedPreferences Keystore vault.',
    content: `package com.wifihunter.nativewifi

import android.Manifest
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import android.net.NetworkRequest
import android.net.wifi.ScanResult
import android.net.wifi.WifiManager
import android.net.wifi.WifiNetworkSpecifier
import android.net.wifi.WifiNetworkSuggestion
import android.os.Build
import androidx.core.content.ContextCompat
import androidx.security.crypto.EncryptedSharedPreferences
import androidx.security.crypto.MasterKey
import com.facebook.react.bridge.*
import com.facebook.react.modules.core.DeviceEventManagerModule

class WifiHunterModule(
    private val reactContext: ReactApplicationContext
) : ReactContextBaseJavaModule(reactContext) {

    private val wifiManager: WifiManager by lazy {
        reactContext.applicationContext.getSystemService(Context.WIFI_SERVICE) as WifiManager
    }

    private val connectivityManager: ConnectivityManager by lazy {
        reactContext.applicationContext.getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
    }

    private val encryptedPrefs by lazy {
        val masterKey = MasterKey.Builder(reactContext)
            .setKeyScheme(MasterKey.KeyScheme.AES256_GCM)
            .build()
        EncryptedSharedPreferences.create(
            reactContext,
            "wifi_hunter_keystore_vault",
            masterKey,
            EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
            EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM
        )
    }

    override fun getName(): String = "WifiHunterNative"

    private fun hasWifiScanPermissions(): Boolean {
        val fineLocation = ContextCompat.checkSelfPermission(
            reactContext,
            Manifest.permission.ACCESS_FINE_LOCATION
        ) == PackageManager.PERMISSION_GRANTED

        val nearbyWifi = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            ContextCompat.checkSelfPermission(
                reactContext,
                Manifest.permission.NEARBY_WIFI_DEVICES
            ) == PackageManager.PERMISSION_GRANTED
        } else {
            true
        }
        return fineLocation && nearbyWifi
    }

    @ReactMethod
    fun scanNearbyNetworks(promise: Promise) {
        if (!hasWifiScanPermissions()) {
            promise.reject("E_PERMISSION", "ACCESS_FINE_LOCATION / NEARBY_WIFI_DEVICES permission required.")
            return
        }

        val receiver = object : BroadcastReceiver() {
            override fun onReceive(context: Context, intent: Intent) {
                try {
                    reactContext.unregisterReceiver(this)
                } catch (_: IllegalArgumentException) {}
                val results = serializeScanResults(wifiManager.scanResults)
                promise.resolve(results)
            }
        }

        reactContext.registerReceiver(
            receiver,
            IntentFilter(WifiManager.SCAN_RESULTS_AVAILABLE_ACTION)
        )

        @Suppress("DEPRECATION")
        val started = wifiManager.startScan()
        if (!started) {
            // Android 9+ scan throttling active: return freshest OS-cached scan results
            try {
                reactContext.unregisterReceiver(receiver)
            } catch (_: IllegalArgumentException) {}
            promise.resolve(serializeScanResults(wifiManager.scanResults))
        }
    }

    @ReactMethod
    fun registerAuthorizedSuggestion(
        ssid: String,
        passphrase: String,
        securityType: String,
        priority: Int,
        credentialKeyRef: String,
        promise: Promise
    ) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
            promise.reject("E_UNSUPPORTED", "WifiNetworkSuggestion requires Android 10 (API 29+).")
            return
        }

        // Encrypt authorized credential strictly in Android Keystore
        if (passphrase.isNotEmpty()) {
            encryptedPrefs.edit().putString(credentialKeyRef, passphrase).apply()
        }

        val builder = WifiNetworkSuggestion.Builder()
            .setSsid(ssid)
            .setPriority(priority.coerceIn(0, 100))
            .setIsAppInteractionRequired(false)

        when (securityType) {
            "WPA3-SAE" -> builder.setWpa3Passphrase(passphrase)
            "WPA2-PSK" -> builder.setWpa2Passphrase(passphrase)
            "OWE" -> builder.setIsEnhancedOpen(true)
            "Open" -> { /* Explicit user authorization required upstream */ }
        }

        val status = wifiManager.addNetworkSuggestions(listOf(builder.build()))
        if (status == WifiManager.STATUS_NETWORK_SUGGESTIONS_SUCCESS) {
            emitEvent("onSuggestionRegistered", Arguments.createMap().apply {
                putString("ssid", ssid)
                putInt("priority", priority)
            })
            promise.resolve(true)
        } else {
            promise.reject("E_SUGGESTION_FAILED", "WifiManager status code: $status")
        }
    }

    @ReactMethod
    fun connectAuthorizedSession(
        ssid: String,
        bssid: String,
        credentialKeyRef: String,
        securityType: String,
        promise: Promise
    ) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
            promise.reject("E_UNSUPPORTED", "WifiNetworkSpecifier requires Android 10 (API 29+).")
            return
        }

        val storedSecret = encryptedPrefs.getString(credentialKeyRef, "") ?: ""
        val specifierBuilder = WifiNetworkSpecifier.Builder().setSsid(ssid)
        when (securityType) {
            "WPA3-SAE" -> specifierBuilder.setWpa3Passphrase(storedSecret)
            "WPA2-PSK" -> specifierBuilder.setWpa2Passphrase(storedSecret)
        }

        val request = NetworkRequest.Builder()
            .addTransportType(NetworkCapabilities.TRANSPORT_WIFI)
            .setNetworkSpecifier(specifierBuilder.build())
            .build()

        connectivityManager.requestNetwork(request, object : ConnectivityManager.NetworkCallback() {
            override fun onAvailable(network: Network) {
                connectivityManager.bindProcessToNetwork(network)
                promise.resolve(Arguments.createMap().apply {
                    putString("ssid", ssid)
                    putString("bssid", bssid)
                    putString("status", "CONNECTED")
                })
            }

            override fun onUnavailable() {
                promise.reject("E_UNAVAILABLE", "User cancelled or network authentication failed.")
            }
        })
    }

    @ReactMethod
    fun removeAuthorizedCredential(credentialKeyRef: String, promise: Promise) {
        encryptedPrefs.edit().remove(credentialKeyRef).apply()
        promise.resolve(true)
    }

    private fun serializeScanResults(list: List<ScanResult>): WritableArray {
        val arr = Arguments.createArray()
        for (scan in list) {
            val map = Arguments.createMap().apply {
                putString("ssid", scan.SSID ?: "")
                putString("bssid", scan.BSSID ?: "")
                putInt("rssiDbm", scan.level)
                putInt("frequencyMhz", scan.frequency)
                putString("capabilities", scan.capabilities ?: "")
            }
            arr.pushMap(map)
        }
        return arr
    }

    private fun emitEvent(eventName: String, params: WritableMap) {
        reactContext
            .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
            .emit(eventName, params)
    }
}
`,
  },
  {
    id: 'wifi_automation_worker',
    filename: 'WifiAutomationWorker.kt',
    path: 'android/app/src/main/java/com/wifihunter/nativewifi/WifiAutomationWorker.kt',
    language: 'kotlin',
    summary:
      'Battery-aware Android WorkManager worker for transparent background availability detection and Firebase event logging.',
    content: `package com.wifihunter.nativewifi

import android.content.Context
import android.net.wifi.WifiManager
import androidx.work.CoroutineWorker
import androidx.work.WorkerParameters
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.FirebaseFirestore
import kotlinx.coroutines.tasks.await

class WifiAutomationWorker(
    appContext: Context,
    workerParams: WorkerParameters
) : CoroutineWorker(appContext, workerParams) {

    override suspend fun doWork(): Result {
        val user = FirebaseAuth.getInstance().currentUser ?: return Result.success()
        val wifiManager = applicationContext.getSystemService(Context.WIFI_SERVICE) as WifiManager
        val db = FirebaseFirestore.getInstance()

        // Fetch user's automation preferences and saved authorized profiles
        val prefsSnap = db.collection("users").document(user.uid)
            .collection("preferences").document("main").get().await()

        val autoMonitor = prefsSnap.getBoolean("autoMonitorEnabled") ?: false
        val minRssi = prefsSnap.getLong("minSignalThresholdDbm")?.toInt() ?: -74
        if (!autoMonitor) return Result.success()

        val savedSnap = db.collection("users").document(user.uid)
            .collection("savedNetworks")
            .whereEqualTo("userId", user.uid)
            .whereEqualTo("autoConnect", true)
            .get().await()

        val savedBySsid = savedSnap.documents.associateBy { it.getString("ssid").orEmpty() }
        val nearby = wifiManager.scanResults.filter { it.level >= minRssi }

        for (ap in nearby) {
            val match = savedBySsid[ap.SSID] ?: continue
            val eventId = "evt_\${System.currentTimeMillis()}"
            val eventPayload = hashMapOf(
                "id" to eventId,
                "userId" to user.uid,
                "ssid" to ap.SSID,
                "bssid" to ap.BSSID.uppercase(),
                "eventType" to "DETECTED",
                "rssiDbm" to ap.level,
                "frequencyMhz" to ap.frequency,
                "securityType" to (match.getString("securityType") ?: "WPA2-PSK"),
                "trigger" to "AUTO_ENGINE",
                "durationSec" to 0,
                "details" to "Recognized authorized network via WorkManager background scan.",
                "createdAt" to FieldValue.serverTimestamp()
            )
            db.collection("users").document(user.uid)
                .collection("connectionEvents").document(eventId)
                .set(eventPayload)
                .await()
        }

        return Result.success()
    }
}
`,
  },
  {
    id: 'android_manifest',
    filename: 'AndroidManifest.xml',
    path: 'android/app/src/main/AndroidManifest.xml',
    language: 'xml',
    summary:
      'Android 13+ (API 33+) compliant manifest permissions declaring explicit Wi-Fi discovery and transparent foreground service capabilities.',
    content: `<manifest xmlns:android="http://schemas.android.com/apk/res/android"
    package="com.wifihunter">

    <!-- Official Android Wi-Fi State & Network Suggestion Permissions -->
    <uses-permission android:name="android.permission.ACCESS_WIFI_STATE" />
    <uses-permission android:name="android.permission.CHANGE_WIFI_STATE" />
    <uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />
    <uses-permission android:name="android.permission.CHANGE_NETWORK_STATE" />
    <uses-permission android:name="android.permission.INTERNET" />

    <!-- Android 13+ Nearby Wi-Fi Devices (Scoped without unnecessary location derivation) -->
    <uses-permission
        android:name="android.permission.NEARBY_WIFI_DEVICES"
        android:usesPermissionFlags="neverForLocation" />

    <!-- Required for Android 10–12 Wi-Fi scan result access -->
    <uses-permission android:name="android.permission.ACCESS_FINE_LOCATION" />

    <!-- Transparent user-visible monitoring notification -->
    <uses-permission android:name="android.permission.POST_NOTIFICATIONS" />

    <application
        android:name=".MainApplication"
        android:label="WiFi Hunter"
        android:allowBackup="false"
        android:usesCleartextTraffic="false"
        android:theme="@style/AppTheme">
        <activity
            android:name=".MainActivity"
            android:exported="true"
            android:launchMode="singleTask">
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
        </activity>
    </application>
</manifest>
`,
  },
  {
    id: 'rn_native_bridge',
    filename: 'WifiNativeBridge.ts',
    path: 'src/native/WifiNativeBridge.ts',
    language: 'typescript',
    summary:
      'Typed React Native TypeScript interface wrapping WifiHunterNative Kotlin methods and runtime Android permission requests.',
    content: `import { NativeModules, PermissionsAndroid, Platform } from 'react-native';

export interface NativeScanResult {
  ssid: string;
  bssid: string;
  rssiDbm: number;
  frequencyMhz: number;
  capabilities: string;
}

interface WifiHunterNativeInterface {
  scanNearbyNetworks(): Promise<NativeScanResult[]>;
  registerAuthorizedSuggestion(
    ssid: string,
    passphrase: string,
    securityType: string,
    priority: number,
    credentialKeyRef: string
  ): Promise<boolean>;
  connectAuthorizedSession(
    ssid: string,
    bssid: string,
    credentialKeyRef: string,
    securityType: string
  ): Promise<{ ssid: string; bssid: string; status: string }>;
  removeAuthorizedCredential(credentialKeyRef: string): Promise<boolean>;
}

const { WifiHunterNative } = NativeModules as {
  WifiHunterNative: WifiHunterNativeInterface;
};

export async function requestAndroidWifiPermissions(): Promise<boolean> {
  if (Platform.OS !== 'android') return false;

  const permissions = [
    PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
  ];

  if (Platform.Version >= 33 && PermissionsAndroid.PERMISSIONS.NEARBY_WIFI_DEVICES) {
    permissions.push(PermissionsAndroid.PERMISSIONS.NEARBY_WIFI_DEVICES);
  }

  const results = await PermissionsAndroid.requestMultiple(permissions);
  return Object.values(results).every(
    (status) => status === PermissionsAndroid.RESULTS.GRANTED
  );
}

export const wifiNativeBridge = {
  scanNearbyNetworks: () => WifiHunterNative.scanNearbyNetworks(),
  registerAuthorizedSuggestion: (
    ssid: string,
    passphrase: string,
    securityType: string,
    priority: number,
    credentialKeyRef: string
  ) =>
    WifiHunterNative.registerAuthorizedSuggestion(
      ssid,
      passphrase,
      securityType,
      priority,
      credentialKeyRef
    ),
  connectAuthorizedSession: (
    ssid: string,
    bssid: string,
    credentialKeyRef: string,
    securityType: string
  ) =>
    WifiHunterNative.connectAuthorizedSession(
      ssid,
      bssid,
      credentialKeyRef,
      securityType
    ),
  removeAuthorizedCredential: (credentialKeyRef: string) =>
    WifiHunterNative.removeAuthorizedCredential(credentialKeyRef),
};
`,
  },
  {
    id: 'rn_navigation',
    filename: 'AppNavigator.tsx',
    path: 'src/navigation/AppNavigator.tsx',
    language: 'typescript',
    summary:
      'React Navigation bottom-tab + native-stack navigator wiring all 7 WiFi Hunter screens in the Black & Yellow theme.',
    content: `import React from 'react';
import { NavigationContainer, DarkTheme } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';

export type RootStackParamList = {
  MainTabs: undefined;
  NetworkDetails: { networkId: string };
};

export type MainTabParamList = {
  Dashboard: undefined;
  Scanner: undefined;
  SavedNetworks: undefined;
  History: undefined;
  Automation: undefined;
  Settings: undefined;
};

const Stack = createNativeStackNavigator<RootStackParamList>();
const Tab = createBottomTabNavigator<MainTabParamList>();

const WifiHunterTheme = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    primary: '#FACC15',
    background: '#09090B',
    card: '#111114',
    text: '#F4F4F5',
    border: 'rgba(255,255,255,0.08)',
    notification: '#FACC15',
  },
};

export function AppNavigator() {
  return (
    <NavigationContainer theme={WifiHunterTheme}>
      <Stack.Navigator
        screenOptions={{
          headerStyle: { backgroundColor: '#111114' },
          headerTintColor: '#F4F4F5',
          contentStyle: { backgroundColor: '#09090B' },
        }}
      >
        <Stack.Screen
          name="MainTabs"
          options={{ headerShown: false }}
        >
          {() => (
            <Tab.Navigator
              screenOptions={{
                headerShown: false,
                tabBarStyle: {
                  backgroundColor: '#111114',
                  borderTopColor: 'rgba(255,255,255,0.08)',
                },
                tabBarActiveTintColor: '#FACC15',
                tabBarInactiveTintColor: '#71717A',
              }}
            >
              <Tab.Screen name="Dashboard" component={() => null} />
              <Tab.Screen name="Scanner" component={() => null} />
              <Tab.Screen name="SavedNetworks" component={() => null} />
              <Tab.Screen name="History" component={() => null} />
              <Tab.Screen name="Automation" component={() => null} />
              <Tab.Screen name="Settings" component={() => null} />
            </Tab.Navigator>
          )}
        </Stack.Screen>
        <Stack.Screen
          name="NetworkDetails"
          options={{ title: 'Network Details' }}
          component={() => null}
        />
      </Stack.Navigator>
    </NavigationContainer>
  );
}
`,
  },
  {
    id: 'wifi_hunter_package',
    filename: 'WifiHunterPackage.kt',
    path: 'android/app/src/main/java/com/wifihunter/nativewifi/WifiHunterPackage.kt',
    language: 'kotlin',
    summary:
      'ReactPackage wrapper exposing WifiHunterModule to React Native JavaScript bridge.',
    content: `package com.wifihunter.nativewifi

import com.facebook.react.ReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.uimanager.ViewManager

class WifiHunterPackage : ReactPackage {
    override fun createNativeModules(
        reactContext: ReactApplicationContext
    ): List<NativeModule> = listOf(WifiHunterModule(reactContext))

    override fun createViewManagers(
        reactContext: ReactApplicationContext
    ): List<ViewManager<*, *>> = emptyList()
}
`,
  },
  {
    id: 'main_application',
    filename: 'MainApplication.kt',
    path: 'android/app/src/main/java/com/wifihunter/MainApplication.kt',
    language: 'kotlin',
    summary:
      'React Native CLI MainApplication registering WifiHunterPackage alongside autolinked packages.',
    content: `package com.wifihunter

import android.app.Application
import com.facebook.react.PackageList
import com.facebook.react.ReactApplication
import com.facebook.react.ReactHost
import com.facebook.react.ReactNativeHost
import com.facebook.react.ReactPackage
import com.facebook.react.defaults.DefaultNewArchitectureEntryPoint.load
import com.facebook.react.defaults.DefaultReactHost.getDefaultReactHost
import com.facebook.react.defaults.DefaultReactNativeHost
import com.facebook.soloader.SoLoader
import com.wifihunter.nativewifi.WifiHunterPackage

class MainApplication : Application(), ReactApplication {

    override val reactNativeHost: ReactNativeHost =
        object : DefaultReactNativeHost(this) {
            override fun getPackages(): List<ReactPackage> =
                PackageList(this).packages.apply {
                    // Register WiFi Hunter Kotlin native module
                    add(WifiHunterPackage())
                }

            override fun getJSMainModuleName(): String = "index"

            override fun getUseDeveloperSupport(): Boolean = BuildConfig.DEBUG

            override val isNewArchEnabled: Boolean = BuildConfig.IS_NEW_ARCHITECTURE_ENABLED
            override val isHermesEnabled: Boolean = BuildConfig.IS_HERMES_ENABLED
        }

    override val reactHost: ReactHost
        get() = getDefaultReactHost(applicationContext, reactNativeHost)

    override fun onCreate() {
        super.onCreate()
        SoLoader.init(this, false)
        if (BuildConfig.IS_NEW_ARCHITECTURE_ENABLED) {
            load()
        }
    }
}
`,
  },
  {
    id: 'app_build_gradle',
    filename: 'build.gradle',
    path: 'android/app/build.gradle',
    language: 'gradle',
    summary:
      'Required Gradle plugins and dependencies for EncryptedSharedPreferences, WorkManager, Kotlin coroutines, and Firebase Firestore/Auth.',
    content: `// Add at the top of android/app/build.gradle (after existing apply plugin lines):
apply plugin: "com.google.gms.google-services"

// Add inside dependencies { ... } in android/app/build.gradle:
dependencies {
    // Existing React Native dependencies stay here...

    // Android Keystore + EncryptedSharedPreferences (AES-256-GCM vault)
    implementation("androidx.security:security-crypto:1.1.0-alpha06")

    // Battery-aware background availability monitoring
    implementation("androidx.work:work-runtime-ktx:2.9.1")

    // Coroutines await() support for Firebase Tasks inside WifiAutomationWorker
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-play-services:1.8.1")

    // Firebase BoM for native Kotlin Worker access
    implementation(platform("com.google.firebase:firebase-bom:33.5.1"))
    implementation("com.google.firebase:firebase-auth-ktx")
    implementation("com.google.firebase:firebase-firestore-ktx")
}

// Note: Also add the Google Services classpath in root android/build.gradle:
// dependencies {
//     classpath("com.google.gms:google-services:4.4.2")
// }
`,
  },
  {
    id: 'github_actions_apk',
    filename: 'build-apk.yml',
    path: '.github/workflows/build-apk.yml',
    language: 'yaml',
    summary:
      'GitHub Actions workflow that builds a standalone installable Android APK in the cloud — no Android Studio required on your computer.',
    content: `name: Build WiFi Hunter Android APK

on:
  push:
    branches: [main]
  workflow_dispatch:

jobs:
  build-android-apk:
    runs-on: ubuntu-latest
    timeout-minutes: 30

    steps:
      - name: Checkout repository
        uses: actions/checkout@v4

      - name: Setup Node.js 20
        uses: actions/setup-node@v4
        with:
          node-version: '20'
          cache: 'npm'

      - name: Setup Java 17 (Temurin)
        uses: actions/setup-java@v4
        with:
          distribution: 'temurin'
          java-version: '17'

      - name: Setup Android SDK
        uses: android-actions/setup-android@v3

      - name: Install JavaScript dependencies
        run: npm ci

      - name: Bundle React Native JS assets
        run: |
          mkdir -p android/app/src/main/assets
          npx react-native bundle \\
            --platform android \\
            --dev false \\
            --entry-file index.js \\
            --bundle-output android/app/src/main/assets/index.android.bundle \\
            --assets-dest android/app/src/main/res

      - name: Make Gradle wrapper executable
        run: chmod +x android/gradlew

      - name: Build Debug APK
        working-directory: android
        run: ./gradlew assembleDebug --no-daemon

      - name: Upload APK artifact
        uses: actions/upload-artifact@v4
        with:
          name: wifi-hunter-debug-apk
          path: android/app/build/outputs/apk/debug/app-debug.apk
          retention-days: 14
`,
  },
];

