export function createTranscriptionProvider() {
  return {
    describe() {
      return {
        mode: 'mock',
        ready: false,
        purpose: 'Transcript normalization for voice intake will plug in here.',
      };
    },

    transcribe(input = {}) {
      const transcript = normalizeTranscript(input);
      if (!transcript) {
        return {
          ok: false,
          error: 'Transcript text is required for voice intake.',
        };
      }

      return {
        ok: true,
        transcript,
        source: normalizeSource(input.source),
        confidence: normalizeConfidence(input.confidence),
      };
    },
  };
}

function normalizeTranscript(input) {
  return normalizeOptionalString(
    input.transcript
    ?? input.voiceDraft
    ?? input.utterance
    ?? input.text
    ?? input.commandText,
  );
}

function normalizeSource(value) {
  const source = normalizeOptionalString(value);
  return source || 'quest-voice';
}

function normalizeConfidence(value) {
  const parsed = Number.parseFloat(String(value ?? 1));
  if (!Number.isFinite(parsed)) {
    return 1;
  }

  return Math.min(Math.max(parsed, 0), 1);
}

function normalizeOptionalString(value) {
  if (typeof value !== 'string') {
    return undefined;
  }

  const trimmed = value.trim();
  return trimmed || undefined;
}
