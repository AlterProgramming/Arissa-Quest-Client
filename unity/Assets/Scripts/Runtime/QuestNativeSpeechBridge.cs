using System;
using System.Collections.Generic;
using UnityEngine;
#if UNITY_ANDROID && !UNITY_EDITOR
using UnityEngine.Android;
#endif

namespace Arissa.UnityClient
{
    public sealed class QuestNativeSpeechBridge : MonoBehaviour
    {
        [Header("Runtime")]
        [SerializeField] private ArissaTerminalSessionController controller;

        [Header("Recognition")]
        [SerializeField] private bool preferOnDeviceRecognition = true;
        [SerializeField] private bool autoSendRecognizedText = true;
        [SerializeField] private bool requestMicrophonePermissionOnStart = true;
        [SerializeField] private string languageTag = "en-US";
        [SerializeField] private int maxResults = 1;

        private readonly Queue<Action> pendingCallbacks = new Queue<Action>();
        private readonly object callbackLock = new object();

#if UNITY_ANDROID && !UNITY_EDITOR
        private AndroidJavaObject unityActivity;
        private AndroidJavaObject speechRecognizer;
        private AndroidJavaObject recognizerIntent;
        private RecognitionListenerProxy recognitionListener;
        private bool recognitionAvailable;
        private bool onDeviceRecognitionAvailable;
        private bool pendingStartAfterPermission;
#endif

        public bool AutoSendRecognizedText => autoSendRecognizedText;

        private void Awake()
        {
            if (controller == null)
            {
                controller = GetComponent<ArissaTerminalSessionController>();
            }
        }

        private void Start()
        {
#if UNITY_ANDROID && !UNITY_EDITOR
            InitializeAndroidBindings();
            RefreshAvailability();

            if (requestMicrophonePermissionOnStart)
            {
                EnsureMicrophonePermission(false);
            }
#else
            controller?.HandleSpeechAvailability(false, false, "native voice unavailable in editor");
#endif
        }

        private void Update()
        {
            FlushPendingCallbacks();

#if UNITY_ANDROID && !UNITY_EDITOR
            if (pendingStartAfterPermission && Permission.HasUserAuthorizedPermission(Permission.Microphone))
            {
                pendingStartAfterPermission = false;
                StartListeningInternal();
            }
#endif
        }

        private void OnDestroy()
        {
#if UNITY_ANDROID && !UNITY_EDITOR
            RunOnUiThread(DestroyRecognizerInternal);
#endif
        }

        public void RefreshAvailability()
        {
#if UNITY_ANDROID && !UNITY_EDITOR
            InitializeAndroidBindings();

            using (AndroidJavaClass speechRecognizerClass = new AndroidJavaClass("android.speech.SpeechRecognizer"))
            {
                recognitionAvailable = speechRecognizerClass.CallStatic<bool>("isRecognitionAvailable", unityActivity);
                onDeviceRecognitionAvailable = false;

                try
                {
                    onDeviceRecognitionAvailable = speechRecognizerClass.CallStatic<bool>("isOnDeviceRecognitionAvailable", unityActivity);
                }
                catch (Exception)
                {
                    onDeviceRecognitionAvailable = false;
                }
            }

            controller?.HandleSpeechAvailability(
                recognitionAvailable,
                onDeviceRecognitionAvailable,
                onDeviceRecognitionAvailable
                    ? null
                    : "native speech is closed until on-device recognition is available");
#else
            controller?.HandleSpeechAvailability(false, false, "native voice unavailable in editor");
#endif
        }

        public void StartListening()
        {
#if UNITY_ANDROID && !UNITY_EDITOR
            if (!EnsureMicrophonePermission(true))
            {
                controller?.HandleSpeechError("awaiting microphone permission");
                return;
            }

            if (!recognitionAvailable)
            {
                RefreshAvailability();
            }

            if (!onDeviceRecognitionAvailable)
            {
                controller?.HandleSpeechError("native on-device speech recognition unavailable");
                return;
            }

            StartListeningInternal();
#else
            controller?.HandleSpeechError("native voice unavailable in editor");
#endif
        }

        public void StopListening()
        {
#if UNITY_ANDROID && !UNITY_EDITOR
            RunOnUiThread(() =>
            {
                if (speechRecognizer != null)
                {
                    speechRecognizer.Call("stopListening");
                }
            });
            controller?.HandleSpeechListeningStopped();
#endif
        }

        public void CancelListening()
        {
#if UNITY_ANDROID && !UNITY_EDITOR
            RunOnUiThread(() =>
            {
                if (speechRecognizer != null)
                {
                    speechRecognizer.Call("cancel");
                }
            });
            controller?.HandleSpeechListeningStopped();
#endif
        }

#if UNITY_ANDROID && !UNITY_EDITOR
        private void InitializeAndroidBindings()
        {
            if (unityActivity != null)
            {
                return;
            }

            using (AndroidJavaClass unityPlayer = new AndroidJavaClass("com.unity3d.player.UnityPlayer"))
            {
                unityActivity = unityPlayer.GetStatic<AndroidJavaObject>("currentActivity");
            }
        }

        private bool EnsureMicrophonePermission(bool startAfterPermission)
        {
            if (Permission.HasUserAuthorizedPermission(Permission.Microphone))
            {
                return true;
            }

            pendingStartAfterPermission = pendingStartAfterPermission || startAfterPermission;
            Permission.RequestUserPermission(Permission.Microphone);
            return false;
        }

        private void StartListeningInternal()
        {
            RunOnUiThread(() =>
            {
                try
                {
                    EnsureRecognizer();
                    if (speechRecognizer == null || recognizerIntent == null)
                    {
                        EnqueueCallback(() => controller?.HandleSpeechError("native recognizer initialization failed"));
                        return;
                    }

                    speechRecognizer.Call("cancel");
                    speechRecognizer.Call("startListening", recognizerIntent);
                    EnqueueCallback(() => controller?.HandleSpeechListeningStarted());
                }
                catch (Exception exception)
                {
                    EnqueueCallback(() => controller?.HandleSpeechError(exception.Message));
                }
            });
        }

        private void EnsureRecognizer()
        {
            if (speechRecognizer != null)
            {
                return;
            }

            InitializeAndroidBindings();

            using (AndroidJavaClass speechRecognizerClass = new AndroidJavaClass("android.speech.SpeechRecognizer"))
            {
                if (!onDeviceRecognitionAvailable)
                {
                    throw new InvalidOperationException("native on-device speech recognition unavailable");
                }

                if (!preferOnDeviceRecognition)
                {
                    throw new InvalidOperationException("v1 requires on-device speech recognition");
                }

                speechRecognizer = speechRecognizerClass.CallStatic<AndroidJavaObject>("createOnDeviceSpeechRecognizer", unityActivity);
            }

            recognitionListener = new RecognitionListenerProxy(this);
            speechRecognizer.Call("setRecognitionListener", recognitionListener);
            recognizerIntent = BuildRecognizerIntent();
        }

        private void DestroyRecognizerInternal()
        {
            if (speechRecognizer == null)
            {
                return;
            }

            try
            {
                speechRecognizer.Call("cancel");
                speechRecognizer.Call("destroy");
            }
            catch (Exception)
            {
                // Best effort cleanup only.
            }
            finally
            {
                speechRecognizer.Dispose();
                speechRecognizer = null;
                recognizerIntent?.Dispose();
                recognizerIntent = null;
                recognitionListener = null;
            }
        }

        private AndroidJavaObject BuildRecognizerIntent()
        {
            AndroidJavaObject intent = new AndroidJavaObject(
                "android.content.Intent",
                "android.speech.action.RECOGNIZE_SPEECH");

            intent.Call<AndroidJavaObject>("putExtra", "android.speech.extra.LANGUAGE_MODEL", "free_form");
            intent.Call<AndroidJavaObject>("putExtra", "android.speech.extra.PARTIAL_RESULTS", true);
            intent.Call<AndroidJavaObject>("putExtra", "android.speech.extra.PREFER_OFFLINE", preferOnDeviceRecognition);
            intent.Call<AndroidJavaObject>("putExtra", "android.speech.extra.MAX_RESULTS", Mathf.Max(1, maxResults));

            if (!string.IsNullOrWhiteSpace(languageTag))
            {
                intent.Call<AndroidJavaObject>("putExtra", "android.speech.extra.LANGUAGE", languageTag);
            }

            return intent;
        }

        private void RunOnUiThread(Action action)
        {
            if (unityActivity == null || action == null)
            {
                return;
            }

            unityActivity.Call("runOnUiThread", new AndroidJavaRunnable(action));
        }

        private void EnqueueCallback(Action action)
        {
            if (action == null)
            {
                return;
            }

            lock (callbackLock)
            {
                pendingCallbacks.Enqueue(action);
            }
        }

        private static string ExtractBestResult(AndroidJavaObject bundle)
        {
            if (bundle == null)
            {
                return string.Empty;
            }

            AndroidJavaObject results = bundle.Call<AndroidJavaObject>("getStringArrayList", "results_recognition");
            if (results == null || results.Call<int>("size") <= 0)
            {
                return string.Empty;
            }

            return results.Call<string>("get", 0) ?? string.Empty;
        }

        private static string FormatError(int errorCode)
        {
            return errorCode switch
            {
                1 => "native voice network timeout",
                2 => "native voice network error",
                3 => "native voice audio error",
                4 => "native voice server error",
                5 => "native voice client error",
                6 => "native voice speech timeout",
                7 => "native voice no match",
                8 => "native voice recognizer busy",
                9 => "native voice insufficient permissions",
                10 => "native voice too many requests",
                11 => "native voice server disconnected",
                12 => "native voice language unavailable",
                13 => "native voice language unsupported",
                _ => $"native voice error {errorCode}",
            };
        }

        private sealed class RecognitionListenerProxy : AndroidJavaProxy
        {
            private readonly QuestNativeSpeechBridge owner;

            public RecognitionListenerProxy(QuestNativeSpeechBridge owner)
                : base("android.speech.RecognitionListener")
            {
                this.owner = owner;
            }

            public void onReadyForSpeech(AndroidJavaObject @params)
            {
                owner.EnqueueCallback(() => owner.controller?.HandleSpeechListeningStarted());
            }

            public void onBeginningOfSpeech()
            {
                owner.EnqueueCallback(() => owner.controller?.HandleSpeechListeningStarted());
            }

            public void onEndOfSpeech()
            {
                owner.EnqueueCallback(() => owner.controller?.HandleSpeechListeningStopped());
            }

            public void onError(int error)
            {
                owner.EnqueueCallback(() => owner.controller?.HandleSpeechError(FormatError(error)));
            }

            public void onResults(AndroidJavaObject results)
            {
                string transcript = ExtractBestResult(results);
                owner.EnqueueCallback(() =>
                {
                    owner.controller?.ApplyNativeTranscript(
                        transcript,
                        owner.autoSendRecognizedText);
                });
            }

            public void onPartialResults(AndroidJavaObject partialResults)
            {
                string transcript = ExtractBestResult(partialResults);
                owner.EnqueueCallback(() => owner.controller?.HandleSpeechPartial(transcript));
            }

            public void onBufferReceived(byte[] buffer) { }

            public void onEvent(int eventType, AndroidJavaObject @params) { }

            public void onRmsChanged(float rmsdB) { }
        }
#endif

        private void FlushPendingCallbacks()
        {
#if UNITY_ANDROID && !UNITY_EDITOR
            lock (callbackLock)
            {
                while (pendingCallbacks.Count > 0)
                {
                    pendingCallbacks.Dequeue()?.Invoke();
                }
            }
#endif
        }
    }
}
