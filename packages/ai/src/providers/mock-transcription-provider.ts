import type {
  TranscriptionProvider,
  TranscriptionResult,
  TranscriptSegment,
} from './transcription-provider';

/**
 * The labelled mock transcription adapter — what actually runs in this
 * environment, since no real provider is configured (see
 * `transcription-provider.ts`'s doc comment).
 *
 * It does no speech recognition — it cannot, honestly, without a real ASR
 * model. Real audio/video bytes decoded as text would produce garbage, so
 * rather than fake that, this treats the upload as already being a plain-text
 * transcript (one line per utterance, optionally `Speaker: text`) — the
 * same "leave blank to run a clearly-labelled stand-in" pattern used
 * everywhere else, made explicit here because unlike Jira/GitHub/Anthropic
 * there is no real counterpart to silently prefer once one exists.
 *
 * Nominal 15-second-per-line timestamps are a labelled approximation, not
 * real timing data — never presented as more precise than that.
 */
const SECONDS_PER_LINE = 15;
const SPEAKER_LINE_PATTERN = /^([A-Za-z][A-Za-z .'-]{1,30}):\s*(.+)$/;

export class MockTranscriptionProvider implements TranscriptionProvider {
  readonly name = 'mock';

  async transcribe(audio: Buffer): Promise<TranscriptionResult> {
    const text = audio.toString('utf8');
    const lines = text
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line.length > 0);

    const segments: TranscriptSegment[] = lines.map((line, index) => {
      const match = SPEAKER_LINE_PATTERN.exec(line);
      const startSeconds = index * SECONDS_PER_LINE;

      return {
        startSeconds,
        endSeconds: startSeconds + SECONDS_PER_LINE,
        speakerLabel: match?.[1]?.trim() ?? null,
        text: match?.[2]?.trim() ?? line,
      };
    });

    return { segments };
  }
}
