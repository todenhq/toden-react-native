package com.margelo.nitro.myazakyc

import com.google.android.play.core.integrity.StandardIntegrityException
import com.google.android.play.core.integrity.model.StandardIntegrityErrorCode
import java.util.concurrent.ExecutionException
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * The bytes an Android proof carries, pinned against kyc-core's
 * attestation/bind.test.ts and the TypeScript and Flutter copies: the server's
 * challenge is the bytes 0x00 to 0x1f; bound to the shared signed-capture
 * digest, the TypeScript side hands this client
 * `g9nP/9W2XH5PqOfUGbNoutTI/BNEetblLCpHWFUe2YI=`.
 */
class PlayIntegrityClientTest {
  private fun base64(text: String): ByteArray = java.util.Base64.getDecoder().decode(text)

  @Test
  fun requestHashIsLowercaseHexSha256OfTheChallenge() {
    val challenge = ByteArray(32) { it.toByte() }
    assertEquals("630dcd2966c4336691125448bbb25b4ff412a49c732db2c8abc1b8581bd710dd", PlayIntegrityClient.requestHash(challenge))
  }

  @Test
  fun requestHashOfTheBoundCaptureVector() {
    val hash = PlayIntegrityClient.requestHash(base64("g9nP/9W2XH5PqOfUGbNoutTI/BNEetblLCpHWFUe2YI="))
    assertEquals("6e6fb0e18c871b1818925bdab9111c6ed2f90ab7c711a9ccc99327c0b098ade0", hash)
    // Within Google's 500-character limit by a wide margin.
    assertEquals(64, hash.length)
  }

  @Test(expected = IllegalArgumentException::class)
  fun anEmptyChallengeIsRefused() {
    PlayIntegrityClient.requestHash(ByteArray(0))
  }

  private fun integrityError(code: Int): StandardIntegrityException {
    val constructor = StandardIntegrityException::class.java.getDeclaredConstructor(
      Int::class.javaPrimitiveType, Boolean::class.javaPrimitiveType, Throwable::class.java,
    )
    constructor.isAccessible = true
    return constructor.newInstance(code, false, null)
  }

  @Test
  fun anExpiredProviderIsRecognisedHoweverTheTaskWrapsIt() {
    val invalid = integrityError(StandardIntegrityErrorCode.INTEGRITY_TOKEN_PROVIDER_INVALID)
    assertTrue(PlayIntegrityClient.providerInvalid(invalid))
    assertTrue(PlayIntegrityClient.providerInvalid(ExecutionException(invalid)))
  }

  @Test
  fun otherFailuresAreNotAnExpiredProvider() {
    assertFalse(PlayIntegrityClient.providerInvalid(integrityError(StandardIntegrityErrorCode.NETWORK_ERROR)))
    assertFalse(PlayIntegrityClient.providerInvalid(ExecutionException(integrityError(StandardIntegrityErrorCode.TOO_MANY_REQUESTS))))
    assertFalse(PlayIntegrityClient.providerInvalid(java.util.concurrent.TimeoutException()))
    assertFalse(PlayIntegrityClient.providerInvalid(null))
  }
}
