using System;
using System.Collections;
using System.Text;
using UnityEngine;
using UnityEngine.Networking;

namespace Arissa.UnityClient
{
    public sealed class ArissaBridgeClient : MonoBehaviour
    {
        [SerializeField] private string bridgeBaseUrl = ArissaBridgeDefaults.DefaultBridgeBaseUrl;
        [SerializeField] private string deviceLabel = "Quest Native Client";
        [SerializeField] private string sourceLabel = "quest-native";

        public bool RetainDebugPayloads { get; set; }
        public ArissaGoogleOAuthConfig GoogleOAuthConfig { get; private set; }

        public string BridgeBaseUrl => bridgeBaseUrl;
        public string SessionId { get; private set; }
        public string DeviceId { get; private set; }
        public HealthResponse LastHealth { get; private set; }
        public BridgeCommandInfo[] LastCommands { get; private set; } = Array.Empty<BridgeCommandInfo>();
        public string GoogleOAuthStatus => GoogleOAuthConfig?.Describe() ?? "unconfigured";

        public event Action<HealthResponse> HealthUpdated;
        public event Action<ConnectResponse> Connected;
        public event Action<BridgeCommandInfo[]> CommandsUpdated;
        public event Action<CommandResponse> CommandCompleted;

        private void Awake()
        {
            bridgeBaseUrl = ArissaBridgeDefaults.NormalizeBridgeBaseUrl(
                PlayerPrefs.GetString(ArissaBridgeDefaults.BridgeBaseUrlPreferenceKey, bridgeBaseUrl));

            if (string.IsNullOrWhiteSpace(DeviceId))
            {
                DeviceId = $"quest-native-{Guid.NewGuid():N}";
            }

            GoogleOAuthConfig = ArissaGoogleOAuthConfig.LoadFromResources();
            if (GoogleOAuthConfig == null)
            {
                Debug.LogWarning("Arissa Google OAuth config was not found in Resources/ArissaGoogleOAuthConfig.json");
            }
            else
            {
                Debug.Log($"Arissa Google OAuth config loaded: {GoogleOAuthConfig.Describe()}");
            }
        }

        public string SetBridgeBaseUrl(string value)
        {
            bridgeBaseUrl = ArissaBridgeDefaults.NormalizeBridgeBaseUrl(value);
            PersistBridgeBaseUrl(bridgeBaseUrl);
            return bridgeBaseUrl;
        }

        public void RefreshHealth()
        {
            StartCoroutine(GetHealthRoutine());
        }

        public void Connect()
        {
            StartCoroutine(ConnectRoutine());
        }

        public void SendCommand(
            string commandName,
            string argsJson = "{}",
            string approvalToken = null,
            string approvalNonce = null)
        {
            StartCoroutine(SendCommandRoutine(commandName, argsJson, approvalToken, approvalNonce));
        }

        public void SendVoiceDraft(
            string transcript,
            string approvalToken = null,
            string approvalNonce = null)
        {
            StartCoroutine(SendVoiceDraftRoutine(transcript, approvalToken, approvalNonce));
        }

        private IEnumerator GetHealthRoutine()
        {
            using UnityWebRequest request = UnityWebRequest.Get(BuildUrl("/health"));
            yield return request.SendWebRequest();

            if (request.result != UnityWebRequest.Result.Success)
            {
                Debug.LogWarning($"Arissa health request failed: {request.error}");
                yield break;
            }

            LastHealth = JsonUtility.FromJson<HealthResponse>(request.downloadHandler.text);
            HealthUpdated?.Invoke(LastHealth);
        }

        private IEnumerator ConnectRoutine()
        {
            ConnectRequest payload = new ConnectRequest
            {
                sessionId = SessionId,
                deviceId = DeviceId,
                deviceLabel = deviceLabel,
                source = sourceLabel,
                capabilities = new ClientCapabilities
                {
                    microphone = true,
                    eventStream = false,
                    audioPlayback = true,
                },
            };

            using UnityWebRequest request = CreateJsonRequest("/v1/connect", JsonUtility.ToJson(payload));
            yield return request.SendWebRequest();

            if (request.result != UnityWebRequest.Result.Success)
            {
                Debug.LogWarning($"Arissa connect failed: {request.error}");
                yield break;
            }

            ConnectResponse response = JsonUtility.FromJson<ConnectResponse>(request.downloadHandler.text);
            SessionId = response.sessionId;
            DeviceId = response.deviceId;
            Connected?.Invoke(response);

            yield return LoadCommandRegistryRoutine();
        }

        private IEnumerator LoadCommandRegistryRoutine()
        {
            using UnityWebRequest request = UnityWebRequest.Get(BuildUrl("/v1/commands"));
            yield return request.SendWebRequest();

            if (request.result != UnityWebRequest.Result.Success)
            {
                Debug.LogWarning($"Arissa command list failed: {request.error}");
                yield break;
            }

            CommandListResponse response = JsonUtility.FromJson<CommandListResponse>(request.downloadHandler.text);
            LastCommands = response.commands ?? Array.Empty<BridgeCommandInfo>();
            CommandsUpdated?.Invoke(LastCommands);
        }

        private IEnumerator SendCommandRoutine(
            string commandName,
            string argsJson,
            string approvalToken,
            string approvalNonce)
        {
            string payloadJson = BuildCommandPayload(commandName, argsJson, approvalToken, approvalNonce);
            using UnityWebRequest request = CreateJsonRequest("/v1/commands", payloadJson);
            yield return request.SendWebRequest();

            CommandResponse response = BuildCommandResponse(
                request,
                commandName,
                request.downloadHandler.text,
                null);
            CommandCompleted?.Invoke(response);
        }

        private IEnumerator SendVoiceDraftRoutine(
            string transcript,
            string approvalToken,
            string approvalNonce)
        {
            string safeTranscript = transcript?.Trim() ?? string.Empty;
            if (safeTranscript.Length == 0)
            {
                yield break;
            }

            string endpoint = !string.IsNullOrWhiteSpace(SessionId)
                ? $"/v1/sessions/{Uri.EscapeDataString(SessionId)}/voice"
                : "/v1/voice";
            string payloadJson = BuildVoicePayload(safeTranscript, approvalToken, approvalNonce);
            using UnityWebRequest request = CreateJsonRequest(endpoint, payloadJson);
            yield return request.SendWebRequest();

            CommandResponse response = BuildCommandResponse(
                request,
                "voice",
                request.downloadHandler.text,
                RetainDebugPayloads ? safeTranscript : null);
            CommandCompleted?.Invoke(response);
        }

        private string BuildUrl(string path)
        {
            return $"{ArissaBridgeDefaults.NormalizeBridgeBaseUrl(bridgeBaseUrl)}{path}";
        }

        private static UnityWebRequest CreateJsonRequest(string path, string json)
        {
            byte[] body = Encoding.UTF8.GetBytes(json);
            UnityWebRequest request = new UnityWebRequest(path, UnityWebRequest.kHttpVerbPOST)
            {
                uploadHandler = new UploadHandlerRaw(body),
                downloadHandler = new DownloadHandlerBuffer(),
            };
            request.SetRequestHeader("Content-Type", "application/json");
            return request;
        }

        private CommandResponse BuildCommandResponse(
            UnityWebRequest request,
            string fallbackCommandName,
            string responseJson,
            string transcript)
        {
            CommandResponse response = new CommandResponse
            {
                ok = request.result == UnityWebRequest.Result.Success,
                command = fallbackCommandName,
                sessionId = SessionId,
                transcript = RetainDebugPayloads ? transcript : string.Empty,
                rawJson = string.Empty,
                error = request.result == UnityWebRequest.Result.Success ? null : request.error,
            };

            if (!string.IsNullOrWhiteSpace(responseJson))
            {
                try
                {
                    BridgeCommandEnvelope envelope = JsonUtility.FromJson<BridgeCommandEnvelope>(responseJson);
                    response.ok = envelope.ok;
                    response.command = string.IsNullOrWhiteSpace(envelope.command)
                        ? fallbackCommandName
                        : envelope.command;
                    response.sessionId = envelope.sessionId;
                    response.error = envelope.error;
                    response.approvalRequired = envelope.approvalRequired;
                    response.approvalPending = envelope.approvalPending;
                    response.approvalMessage = envelope.approvalMessage;
                    response.approvalToken = envelope.approvalToken;
                    response.approvalNonce = envelope.approvalNonce;
                    response.approvalExpiresAt = envelope.approvalExpiresAt;

                    if (RetainDebugPayloads)
                    {
                        response.transcript = string.IsNullOrWhiteSpace(envelope.transcript)
                            ? transcript
                            : envelope.transcript;
                    }
                }
                catch (Exception exception)
                {
                    Debug.LogWarning($"Failed to parse Arissa command response: {exception.Message}");
                }
            }

            return response;
        }

        private static void PersistBridgeBaseUrl(string value)
        {
            if (string.IsNullOrWhiteSpace(value))
            {
                return;
            }

            PlayerPrefs.SetString(ArissaBridgeDefaults.BridgeBaseUrlPreferenceKey, value);
            PlayerPrefs.Save();
        }

        private string BuildCommandPayload(
            string commandName,
            string argsJson,
            string approvalToken,
            string approvalNonce)
        {
            string safeArgsJson = string.IsNullOrWhiteSpace(argsJson) ? "{}" : argsJson.Trim();
            string approvalTokenFragment = string.IsNullOrWhiteSpace(approvalToken)
                ? string.Empty
                : $",\"approvalToken\":\"{EscapeJson(approvalToken)}\"";
            string approvalNonceFragment = string.IsNullOrWhiteSpace(approvalNonce)
                ? string.Empty
                : $",\"approvalNonce\":\"{EscapeJson(approvalNonce)}\"";
            return "{" +
                $"\"command\":\"{EscapeJson(commandName)}\"," +
                $"\"sessionId\":\"{EscapeJson(SessionId)}\"," +
                $"\"source\":\"{EscapeJson(sourceLabel)}\"," +
                $"\"args\":{safeArgsJson}" +
                approvalTokenFragment +
                approvalNonceFragment +
                "}"; 
        }

        private string BuildVoicePayload(
            string transcript,
            string approvalToken,
            string approvalNonce)
        {
            string approvalTokenFragment = string.IsNullOrWhiteSpace(approvalToken)
                ? string.Empty
                : $",\"approvalToken\":\"{EscapeJson(approvalToken)}\"";
            string approvalNonceFragment = string.IsNullOrWhiteSpace(approvalNonce)
                ? string.Empty
                : $",\"approvalNonce\":\"{EscapeJson(approvalNonce)}\"";
            return "{" +
                $"\"sessionId\":\"{EscapeJson(SessionId)}\"," +
                $"\"source\":\"{EscapeJson(sourceLabel)}\"," +
                $"\"transcript\":\"{EscapeJson(transcript)}\"" +
                approvalTokenFragment +
                approvalNonceFragment +
                "}";
        }

        private static string EscapeJson(string value)
        {
            return (value ?? string.Empty)
                .Replace("\\", "\\\\")
                .Replace("\"", "\\\"");
        }

        [Serializable]
        private sealed class BridgeCommandEnvelope
        {
            public bool ok;
            public string command;
            public string sessionId;
            public string transcript;
            public string error;
            public bool approvalRequired;
            public bool approvalPending;
            public string approvalMessage;
            public string approvalToken;
            public string approvalNonce;
            public string approvalExpiresAt;
        }
    }
}
