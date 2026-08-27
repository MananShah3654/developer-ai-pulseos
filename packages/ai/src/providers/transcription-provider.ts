/**
 * Transcription abstraction (§31: "Transcription provider must be
 * abstracted"). Unlike `AIModelProvider`/`JiraService`/`GitHubService`, no
 * vendor is named anywhere in the architecture doc and `.env.example` has
 * no transcription credentials scaffolded for one — so there is no "real"
 * implementation here, only the interface and the labelled mock. Adding a
 * specific vendor (Whisper, Deepgram, AssemblyAI, ...) without that being
 * asked for would be inventing a dependency this milestone was never given
 * a target for; the honest state is documented as a known gap rather than
 * guessed at.
 */
export interface TranscriptSegment {
  readonly startSeconds: number;
  readonly endSeconds: number;
  readonly speakerLabel: string | null;
  readonly text: string;
}

export interface TranscriptionResult {
  readonly segments: readonly TranscriptSegment[];
}

export interface TranscriptionProvider {
  readonly name: string;
  transcribe(audio: Buffer, mimeType: string): Promise<TranscriptionResult>;
}
