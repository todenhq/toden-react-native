package com.margelo.nitro.myazakyc

import android.Manifest
import android.annotation.SuppressLint
import android.content.pm.PackageManager
import android.provider.Settings
import com.margelo.nitro.NitroModules
import com.margelo.nitro.core.Promise

/**
 * Android half of the native Device Intelligence signals, implementing the
 * nitrogen-generated `HybridMyazaDeviceIntelSpec` from
 * src/specs/MyazaDeviceIntel.nitro.ts. The iOS half is
 * HybridMyazaDeviceIntel.swift. Wire contract: kyc-core
 * docs/DEVICE_INTEL_WIRE.md.
 *
 * Collects only. Whether a Play Integrity verdict is acceptable, and what a
 * root signal means, is the server's call: it decodes the token with the org's
 * Google Cloud project, which this file never sees.
 */
class HybridMyazaDeviceIntel : HybridMyazaDeviceIntelSpec() {

  /**
   * `Settings.Secure.ANDROID_ID`: per signing key, user and device, and kept
   * across a reinstall since Android 8. The TypeScript side reads the same
   * value through expo-application first; this is the fallback when that
   * module is not installed. Empty when unavailable.
   */
  @SuppressLint("HardwareIds")
  override fun stableId(): String {
    val resolver = NitroModules.applicationContext?.contentResolver ?: return ""
    return try {
      Settings.Secure.getString(resolver, Settings.Secure.ANDROID_ID) ?: ""
    } catch (_: Throwable) {
      ""
    }
  }

  /** Whether the host's manifest asks for RECORD_AUDIO. Never prompts. */
  override fun declaresMicrophone(): Boolean {
    val context = NitroModules.applicationContext ?: return false
    return try {
      context.packageManager
        .getPackageInfo(context.packageName, PackageManager.GET_PERMISSIONS)
        .requestedPermissions
        ?.contains(Manifest.permission.RECORD_AUDIO) == true
    } catch (_: Throwable) {
      false
    }
  }

  /** Whether a VPN is up, and the SIM's and mobile network's countries (AndroidNetworkSignals.kt). */
  override fun networkSignals(): NetworkSignals = AndroidNetworkSignals.read(NitroModules.applicationContext)

  override fun integritySignals(): Promise<Array<String>> =
    // A background thread: the checks read /proc and probe a loopback port.
    Promise.parallel { AndroidIntegrityChecks.run(NitroModules.applicationContext).toTypedArray() }

  // ── App Attest (iOS only) ────────────────────────────────────────────────

  override fun appAttestSupported(): Boolean = false

  override fun appAttestKeyId(): String = ""

  override fun appAttestAttestNewKey(challengeBase64: String): Promise<AppAttestKey> =
    Promise.rejected(UnsupportedOperationException("App Attest is iOS-only"))

  override fun appAttestAssert(keyId: String, challengeBase64: String): Promise<String> =
    Promise.rejected(UnsupportedOperationException("App Attest is iOS-only"))

  // ── Play Integrity ───────────────────────────────────────────────────────

  override fun playIntegrityToken(cloudProjectNumber: String, challengeBase64: String): Promise<String> =
    Promise.parallel {
      val context = NitroModules.applicationContext
        ?: throw IllegalStateException("no application context")
      PlayIntegrityClient.token(context, cloudProjectNumber, challengeBase64)
    }

  override fun playIntegrityWarm(cloudProjectNumber: String) {
    val context = NitroModules.applicationContext ?: return
    PlayIntegrityClient.warm(context, cloudProjectNumber)
  }

  // ── Presence device key (PresenceDeviceKey.kt) ───────────────────────────

  override fun presenceKeyCreate(alias: String): String =
    PresenceDeviceKey.create(NitroModules.applicationContext, alias)?.publicKey ?: ""

  override fun presenceKeySign(alias: String, text: String): String = PresenceDeviceKey.sign(alias, text) ?: ""

  override fun presenceKeyDelete(alias: String) = PresenceDeviceKey.delete(NitroModules.applicationContext, alias)

  override fun presenceKeyStorage(alias: String): String =
    PresenceDeviceKey.storage(NitroModules.applicationContext, alias)
}
