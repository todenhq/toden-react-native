// ---------------------------------------------------------------------------
// Spoken liveness guidance — OUTPUT ONLY (no microphone). Mirrors the web
// SDK's liveness/speech.ts and the Flutter SDK's _TtsService.
//
// With a Toden voice set (`voiceGuidance.voice`) a prompt plays that voice's
// pre-recorded clip (voiceClips.ts); anything without a loaded clip is spoken
// by the device voice through expo-speech, exactly as before. Voice guidance
// exists for accessibility; it never records audio, so there is no microphone
// permission and no microphone error code.
// ---------------------------------------------------------------------------

import * as Speech from 'expo-speech';

import { primaryLanguage, resolveVoiceGuidance } from '../config/voiceGuidance';
import type { VoiceGuidanceOption } from '../types/config';
import type { LivenessPhase } from './types';
import { VoiceClips } from './voiceClips';
import { voiceApplicant } from './voiceApplicant';

export { resolveVoiceGuidance, type ResolvedVoiceGuidance } from '../config/voiceGuidance';

/**
 * The device voice for `language`: an Enhanced one when the device has it,
 * else undefined (the engine's default for the language, as before). Only an
 * exact language match counts, so `en-US` never picks a British voice.
 */
export function pickDeviceVoice(voices: readonly Speech.Voice[], language: string): string | undefined {
  const wanted = language.replace(/_/g, '-').toLowerCase();
  const enhanced = voices.find(
    (v) => (v.quality as string) === 'Enhanced' && v.language.replace(/_/g, '-').toLowerCase() === wanted,
  );
  return enhanced?.identifier;
}

/** Whether the device has any voice for `language` (its primary subtag). */
export function deviceSpeaks(voices: readonly Speech.Voice[], language: string): boolean {
  const wanted = primaryLanguage(language);
  return voices.some((v) => primaryLanguage(v.language) === wanted);
}

/**
 * The flow's language, for a voice that may speak it: the language the screen
 * is shown in (a pack code, e.g. `fr`) and the English line for each of its
 * lines, for when nothing can say it in that language.
 */
export interface SpokenLanguage {
  language: string;
  toEnglish: (text: string) => string;
}

/**
 * The pause between one phrase ending and the next starting: a breath, as
 * between two things a person says to you. At a quarter of a second the
 * prompts came back to back ("Hold still" "Turn your head" "Good.") and read
 * as rushed, barked commands, though each clip alone is calm. The web SDK's
 * value (liveness/speech.ts).
 */
export const PAUSE_BETWEEN_PHRASES_MS = 700;

/**
 * How long a phrase waits for its Toden clip while the clips are still
 * landing, before the device voice says it instead. A person heard the device
 * voice say the first prompts and the Toden voice the rest (2026-11-20): the
 * clips were seconds from landing. Only a phrase that may yet have a clip
 * waits; once the download has settled nothing does.
 */
export const CLIP_GRACE_MS = 2_000;

/** PURE. Far longer than any prompt takes to say, at the device voice's slowest. */
export function longestPhraseMs(text: string): number {
  return 2_000 + text.length * 120;
}

/**
 * A tiny speaker that de-dupes consecutive identical phrases (so a guidance
 * string repeated every frame is only spoken once) and no-ops when disabled.
 * One instance per liveness session.
 *
 * Turn-taking, as on web and Flutter: a phrase is never cut off mid-word. One
 * that arrives while another is being said waits for it to finish, then a short
 * pause, and only the NEWEST waiting phrase is said (guidance that changed
 * twice meanwhile skips the stale one in between). Cutting the last phrase off
 * for every new one made the prompts run into each other ("Hold sti- Turn your
 * head"), which a person following them can mistake for one garbled
 * instruction.
 */
export class LivenessSpeaker {
  private readonly enabled: boolean;
  private readonly language: string;
  private readonly voice: string | undefined;
  private readonly guidance: ReturnType<typeof resolveVoiceGuidance>;
  private deviceVoice: string | undefined;
  private clips: VoiceClips | null = null;
  /** The server `clips` load from. */
  private clipServer: string | undefined;
  private recordsAudio: boolean | null = null;
  private lastSpoken: string | null = null;
  private spokeBefore = false;
  /** The phrase being said, clip or device voice, until its pause is over. */
  private speakingText: string | null = null;
  /** The latest phrase waiting for its turn. */
  private waitingText: string | null = null;
  /**
   * The phrase being said has started to sound (its clip plays, or the device
   * speaks it), and has not ended yet. False while it waits for its clip and
   * during the pause after it.
   */
  private sounding = false;
  /** The step has gone (finish): nothing new is said, and the player goes once the last phrase ends. */
  private closing = false;
  /** Counts phrases, so a late end event from an earlier one is ignored. */
  private turn = 0;
  /** The pause after a phrase, or the watchdog that ends a phrase whose end never came. */
  private turnTimer: ReturnType<typeof setTimeout> | null = null;
  private readonly clipGraceMs: number;
  /**
   * The flow's language where it is not the voice's own (`language`): what is
   * said is the screen's line in it, by a Toden voice that speaks it, else by
   * the device in it, else the English line as before (docs/VOICE_GUIDANCE.md,
   * "Other languages", 2026-12-07). Null where the screen is in English.
   */
  private readonly flow: SpokenLanguage | null;
  private deviceFlowVoice: string | undefined;
  /** The device has a voice for the flow's language; false until the device says so. */
  private deviceSpeaksFlow = false;

  constructor(
    option: VoiceGuidanceOption | undefined,
    options: { clipGraceMs?: number; flow?: SpokenLanguage | null } = {},
  ) {
    this.clipGraceMs = options.clipGraceMs ?? CLIP_GRACE_MS;
    const resolved = resolveVoiceGuidance(option);
    this.enabled = resolved.enabled;
    this.language = resolved.language;
    this.voice = resolved.voice;
    this.guidance = resolved;
    const flow = options.flow;
    this.flow = flow && primaryLanguage(flow.language) !== primaryLanguage(resolved.language) ? flow : null;
    if (this.enabled) {
      // Warm the engine NOW, not at the first phrase. Android's TextToSpeech
      // initialises asynchronously, and when the user is well-positioned from
      // the start the first thing this session ever says is the first GESTURE
      // COMMAND — which then races engine init and loses: exactly the phrase
      // a user holding the phone at arm's length cannot afford to miss. Any
      // expo-speech call triggers init; voices is the harmless one, and its
      // answer names the Enhanced voice to prefer. iOS initialises
      // synchronously and ignores the warm-up.
      void Speech.getAvailableVoicesAsync()
        .then((voices) => {
          this.deviceVoice = pickDeviceVoice(voices ?? [], this.language);
          if (this.flow) {
            this.deviceSpeaksFlow = deviceSpeaks(voices ?? [], this.flow.language);
            this.deviceFlowVoice = pickDeviceVoice(voices ?? [], this.flow.language);
          }
        })
        .catch(() => undefined);
    }
  }

  /**
   * Starts loading the Toden voice's clips from `server` (once), joining the
   * download the flow started when it resolved its voice (voicePreload.ts). A
   * no-op with guidance off, the device's voice chosen, or no server. The
   * voice is chosen for `person` (their country and who they are). A phrase
   * whose clip is still on its way waits up to CLIP_GRACE_MS for it, then uses
   * the device voice.
   */
  prepareVoice(server: string | undefined, person: { country?: string | null; userId?: string | null } = {}): void {
    if (!this.enabled || this.guidance.deviceVoice || !server || this.closing) return;
    if (this.clips && this.clipServer === server) return;
    // Another server's clips (the flow's server changed): theirs go.
    this.clips?.release();
    this.clipServer = server;
    this.clips = new VoiceClips();
    if (this.recordsAudio !== null) this.clips.setRecordsAudio(this.recordsAudio);
    void this.clips.load({
      server,
      voice: this.voice,
      language: this.flow?.language ?? this.language,
      ...(this.flow ? { fallbackLanguage: this.language } : {}),
      applicant: voiceApplicant(this.guidance, person),
    });
  }

  /** Whether the liveness recording carries sound, so clips play beside the microphone. */
  setRecordsAudio(recordsAudio: boolean): void {
    this.recordsAudio = recordsAudio;
    this.clips?.setRecordsAudio(recordsAudio);
  }

  /**
   * Speaks `text` once the phrase being said has finished, unless guidance is
   * off or it equals the last phrase asked for.
   */
  speak(text: string): void {
    if (!this.enabled || this.closing || !text || text === this.lastSpoken) return;
    this.lastSpoken = text;
    if (this.speakingText !== null) {
      this.waitingText = text === this.speakingText ? null : text;
      return;
    }
    this.startPhrase(text);
  }

  /**
   * A new attempt (retry): clears the de-dupe memory so the next `speak` always
   * plays, and forgets the phrase waiting for its turn, which belonged to the
   * attempt that ended. The phrase being said finishes.
   */
  reset(): void {
    this.lastSpoken = null;
    this.waitingText = null;
  }

  /**
   * Stops any in-flight speech or clip, and forgets the phrase waiting for its
   * turn. Call when the liveness screen unmounts.
   */
  stop(): void {
    this.lastSpoken = null;
    this.clearTurnTimer();
    this.speakingText = null;
    this.waitingText = null;
    this.sounding = false;
    this.turn += 1;
    this.clips?.stop();
    try {
      Speech.stop();
    } catch {
      /* ignore */
    }
  }

  /** Stops everything and frees the clips. `prepareVoice` may load them again. */
  dispose(): void {
    this.stop();
    this.releaseClips();
  }

  /**
   * The step is going with its selfie taken. The phrase being said plays to
   * its end, as on the web, where the step outlives the camera (the "Checking
   * your selfie" hand-over) and its last words are heard out rather than cut
   * as the camera leaves. Nothing new is said from here, the phrase waiting
   * for its turn (or for its clip) is dropped, and the player is freed once
   * the phrase ends or its watchdog fires. With nothing sounding it is
   * `dispose()`. Leaving before the selfie is taken stays `dispose()`: the
   * voice stops at once, as the web's does when its step unmounts.
   */
  finish(): void {
    this.closing = true;
    this.lastSpoken = null;
    this.waitingText = null;
    if (this.speakingText === null || !this.sounding) this.dispose();
  }

  private startPhrase(text: string): void {
    this.speakingText = text;
    this.sounding = false;
    const turn = ++this.turn;
    const finished = () => this.finishPhrase(turn);
    // An end event that never comes (an engine that drops its callback, a
    // clip the player never finishes) must not silence every prompt after it.
    const clips = this.clips;
    const grace = clips && this.mayHaveClip(clips, text) ? this.clipGraceMs : 0;
    this.setTurnTimer(finished, longestPhraseMs(text) + grace);
    this.silenceLeftovers();
    if (this.playClip(clips, text, finished)) return;
    if (!clips || grace === 0) {
      this.sayWithDeviceVoice(text, finished);
      return;
    }
    // Its clip is still landing: give it a moment rather than say this one in
    // a different voice from the rest. Stopped or overtaken meanwhile, nothing.
    void clips.waitFor(this.clipWords(clips, text) ?? text, grace).then(() => {
      if (turn !== this.turn || this.speakingText !== text) return;
      if (this.clips === clips && this.playClip(clips, text, finished)) return;
      this.sayWithDeviceVoice(text, finished);
    });
  }

  /**
   * The words a clip would say for the screen's `text`: the line itself, or
   * its English where the clips are English (no Toden voice speaks the flow's
   * language). Null where no clip should: the clips are English but the
   * device can say the line in the flow's language, which a person reading it
   * follows better. While the manifest is coming, the line itself.
   */
  private clipWords(clips: VoiceClips, text: string): string | null {
    const flow = this.flow;
    if (!flow) return text;
    const language = clips.language();
    if (language === undefined || language === flow.language) return text;
    return this.deviceSpeaksFlow ? null : flow.toEnglish(text);
  }

  private mayHaveClip(clips: VoiceClips, text: string): boolean {
    const words = this.clipWords(clips, text);
    return words !== null && clips.pending(words);
  }

  private playClip(clips: VoiceClips | null, text: string, finished: () => void): boolean {
    const words = clips ? this.clipWords(clips, text) : null;
    const playing = words !== null && clips!.play(words, finished);
    if (playing) this.sounding = true;
    return playing;
  }

  /**
   * The phrase has been said: pause, then say the one waiting, if any. After
   * `finish()` it was the last: the clips are freed, and nothing follows.
   */
  private finishPhrase(ofTurn: number): void {
    if (ofTurn !== this.turn || this.speakingText === null) return;
    this.sounding = false;
    if (this.closing) {
      // Ended, or given up on by its watchdog. The device voice is not
      // stopped: its phrase is over, and the flow has nothing else to say.
      this.clearTurnTimer();
      this.speakingText = null;
      this.turn += 1;
      this.releaseClips();
      return;
    }
    this.setTurnTimer(() => {
      this.speakingText = null;
      const next = this.waitingText;
      this.waitingText = null;
      if (next !== null) this.startPhrase(next);
    }, PAUSE_BETWEEN_PHRASES_MS);
  }

  /**
   * The device says the line: in the flow's language where it has a voice for
   * it, else the English line in the voice's own language.
   */
  private sayWithDeviceVoice(text: string, finished: () => void): void {
    const flow = this.flow;
    const inFlow = !flow || this.deviceSpeaksFlow;
    const words = inFlow ? text : flow.toEnglish(text);
    const language = flow && inFlow ? flow.language : this.language;
    const voice = flow && inFlow ? this.deviceFlowVoice : this.deviceVoice;
    try {
      this.spokeBefore = true;
      this.sounding = true;
      Speech.speak(words, {
        language,
        ...(voice ? { voice } : {}),
        onDone: finished,
        onStopped: finished,
        onError: finished,
      });
    } catch {
      // TTS is best-effort: a failure must never block the flow, or the queue.
      finished();
    }
  }

  /**
   * Silences what a watchdog-ended phrase may still be saying, so it never
   * overlaps the next. Before anything has been spoken there is nothing to
   * stop, and on Android calling stop() against a still-initialising engine is
   * exactly the poke that can eat the first queued utterance, so the device
   * voice is stopped only once a phrase has actually been issued.
   */
  private silenceLeftovers(): void {
    this.clips?.stop();
    try {
      if (this.spokeBefore) Speech.stop();
    } catch {
      /* best-effort */
    }
  }

  private releaseClips(): void {
    this.clips?.release();
    this.clips = null;
    this.clipServer = undefined;
  }

  private setTurnTimer(run: () => void, ms: number): void {
    this.clearTurnTimer();
    this.turnTimer = setTimeout(() => {
      this.turnTimer = null;
      run();
    }, ms);
  }

  private clearTurnTimer(): void {
    if (this.turnTimer) clearTimeout(this.turnTimer);
    this.turnTimer = null;
  }
}

/**
 * The liveness step is going (unmounted): with its selfie taken (`complete`)
 * the phrase being said plays to its end and nothing after it is said
 * (`finish`); in any other phase, a person leaving mid-check, the voice stops
 * at once and the clips are freed (`dispose`), as the web's stops when its
 * step unmounts.
 */
export function leaveSpeaker(speaker: Pick<LivenessSpeaker, 'finish' | 'dispose'> | null, phase: LivenessPhase): void {
  if (!speaker) return;
  if (phase === 'complete') speaker.finish();
  else speaker.dispose();
}
