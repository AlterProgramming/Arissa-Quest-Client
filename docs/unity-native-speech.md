# Unity Native Speech

Arissa's first native speech path should use Quest's built-in Android on-device speech recognizer instead of a cloud transcription dependency.

## Device Reality

On the current Quest device:

- `secure.voice_recognition_service` points to `com.oculus.systemintelligence/.android.speech.OnDeviceRecognitionService`
- `com.oculus.systemintelligence` exposes Android `RecognitionService` implementations
- Quest accessibility already provides native text-to-speech separately

So the right first STT path is Quest-native Android speech recognition, and v1 should fail closed if on-device recognition is not available.

## Runtime Component

`QuestNativeSpeechBridge`

Responsibilities:

- check whether on-device speech recognition is available on the device
- fail closed if on-device recognition is not available
- request microphone permission
- start and stop Android speech recognition
- surface partial transcripts into the same Arissa voice draft field
- deliver the final transcript into the same session flow as typed commands

## Intended Flow

1. User presses `Start Listening`.
2. Arissa checks on-device recognition availability.
3. If on-device recognition is unavailable, speech capture stops with a clear error and no fallback transcription path is used.
4. If on-device recognition is available, Quest speech recognizer starts natively.
5. Partial text can populate the voice draft field.
6. Final text is delivered to `ArissaTerminalSessionController`.
7. The same `heard -> working -> approval -> done` bridge flow continues.

## Why This Path

- avoids immediate cloud STT dependency
- uses device-native permissions and services
- keeps text and voice on one shared session path
- stays closer to a portable Android/Quest app architecture
- avoids an implicit remote transcription fallback that could widen the privacy boundary

## Current Constraints

- this is designed for short push-to-talk requests, not continuous dictation
- microphone permission must be granted by the user
- support still depends on the Quest OS build exposing an on-device recognizer service
- v1 intentionally fails closed if on-device recognition is not present
- Unity project setup and Android manifest work still need to be completed in the actual Unity project
