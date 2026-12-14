package com.margelo.nitro.myazakyc

import android.content.Context
import android.util.Base64
import com.google.android.gms.tasks.Task
import com.google.android.gms.tasks.Tasks
import com.google.android.play.core.integrity.IntegrityManagerFactory
import com.google.android.play.core.integrity.StandardIntegrityException
import com.google.android.play.core.integrity.StandardIntegrityManager.PrepareIntegrityTokenRequest
import com.google.android.play.core.integrity.StandardIntegrityManager.StandardIntegrityTokenProvider
import com.google.android.play.core.integrity.StandardIntegrityManager.StandardIntegrityTokenRequest
import com.google.android.play.core.integrity.model.StandardIntegrityErrorCode
import java.security.MessageDigest
import java.util.concurrent.TimeUnit

/**
 * Play Integrity, Standard API, as the wire contract asks (kyc-core
 * docs/DEVICE_INTEL_WIRE.md): prepare a token provider for the cloud project
 * the server names, then request a token bound to the server's challenge via
 * `requestHash = lowercase hex SHA-256(challenge bytes)` ([requestHash]).
 *
 * Preparing is the slow part (Google: a few seconds, most under ten), so it is
 * started as soon as the session config names the project ([warm]) and the one
 * prepare is shared: [token] waits on the same Task, up to its own short
 * bound, and a prepare that outlives that bound keeps going and serves the
 * next request instead of being thrown away and started again. Google limits
 * an app instance to five prepares a minute, and each counts against the
 * project's daily quota.
 *
 * [token] blocks (`Tasks.await`), so it must only run on a background thread:
 * HybridMyazaDeviceIntel calls it from `Promise.parallel`. The TypeScript side
 * bounds the whole attestation step on top of the per-call timeouts here.
 */
internal object PlayIntegrityClient {
  /** How long a request waits on a prepare still in flight; the prepare itself is not cut short. */
  private const val PREPARE_WAIT_S = 4L
  private const val REQUEST_TIMEOUT_S = 4L

  private var prepared: Task<StandardIntegrityTokenProvider>? = null
  private var preparedFor: Long? = null

  /** Start preparing the provider for [cloudProjectNumber] in the background, if not already. Never throws. */
  fun warm(context: Context, cloudProjectNumber: String) {
    try {
      val number = cloudProjectNumber.trim().toLongOrNull() ?: return
      prepare(context, number)
    } catch (_: Throwable) {
      // Best-effort: the token request prepares again if this could not.
    }
  }

  fun token(context: Context, cloudProjectNumber: String, challengeBase64: String): String {
    val number = cloudProjectNumber.trim().toLong()
    val challenge = Base64.decode(challengeBase64, Base64.DEFAULT)
    val hash = requestHash(challenge)
    return try {
      request(Tasks.await(prepare(context, number), PREPARE_WAIT_S, TimeUnit.SECONDS), hash)
    } catch (error: Throwable) {
      if (!providerInvalid(error)) {
        // A prepare that failed outright is dropped so the next call tries
        // again; a slow one (a timeout here) is kept and goes on preparing.
        dropIfFailed()
        throw error
      }
      // The provider expired (Google: handle INTEGRITY_TOKEN_PROVIDER_INVALID
      // by requesting a new one). Prepare afresh once and retry.
      forget()
      request(Tasks.await(prepare(context, number), PREPARE_WAIT_S, TimeUnit.SECONDS), hash)
    }
  }

  /**
   * The requestHash for a challenge: lowercase hex SHA-256 of its bytes, 64
   * characters (Google allows 500). Core compares the decoded
   * `requestDetails.requestHash` with exactly this (play-integrity.ts
   * requestHashFor); pinned by PlayIntegrityClientTest.
   */
  fun requestHash(challenge: ByteArray): String {
    require(challenge.isNotEmpty()) { "empty challenge" }
    return MessageDigest.getInstance("SHA-256").digest(challenge).joinToString("") { "%02x".format(it) }
  }

  /** Whether [error] is Google's "this provider has expired", however the Task wraps it. */
  fun providerInvalid(error: Throwable?): Boolean {
    var cause = error
    while (cause != null) {
      if (cause is StandardIntegrityException) {
        return cause.errorCode == StandardIntegrityErrorCode.INTEGRITY_TOKEN_PROVIDER_INVALID
      }
      cause = cause.cause?.takeIf { it !== cause }
    }
    return false
  }

  @Synchronized
  private fun prepare(context: Context, number: Long): Task<StandardIntegrityTokenProvider> {
    prepared?.takeIf { preparedFor == number && !(it.isComplete && !it.isSuccessful) }?.let { return it }
    val task = IntegrityManagerFactory.createStandard(context.applicationContext).prepareIntegrityToken(
      PrepareIntegrityTokenRequest.builder().setCloudProjectNumber(number).build(),
    )
    prepared = task
    preparedFor = number
    return task
  }

  @Synchronized
  private fun dropIfFailed() {
    val task = prepared ?: return
    if (task.isComplete && !task.isSuccessful) forget()
  }

  @Synchronized
  private fun forget() {
    prepared = null
    preparedFor = null
  }

  private fun request(provider: StandardIntegrityTokenProvider, requestHash: String): String {
    val task = provider.request(
      StandardIntegrityTokenRequest.builder().setRequestHash(requestHash).build(),
    )
    return Tasks.await(task, REQUEST_TIMEOUT_S, TimeUnit.SECONDS).token()
  }
}
