using System;
using System.Collections.Generic;
using UnityEngine;

namespace Arissa.UnityClient
{
    public enum ArissaSessionPhase
    {
        Idle = 0,
        Connecting = 1,
        Heard = 2,
        Resolved = 3,
        Working = 4,
        AwaitingApproval = 5,
        Done = 6,
        Error = 7,
    }

    public enum ArissaSessionViewMode
    {
        Regular = 0,
        Debug = 1,
    }

    [Serializable]
    public sealed class ArissaSessionViewModel
    {
        [SerializeField] private ArissaSessionPhase phase = ArissaSessionPhase.Idle;
        [SerializeField] private ArissaSessionViewMode viewMode = ArissaSessionViewMode.Regular;
        [SerializeField] private string bridgeUrl = ArissaBridgeDefaults.DefaultBridgeBaseUrl;
        [SerializeField] private string sessionId = string.Empty;
        [SerializeField] private string deviceId = string.Empty;
        [SerializeField] private string deviceLabel = "Quest Native Client";
        [SerializeField] private string sourceLabel = "quest-native";
        [SerializeField] private string voiceDraft = string.Empty;
        [SerializeField] private string latestResponseTitle = ArissaResponseFormatter.BuildStartupTitle();
        [SerializeField] private string latestResponseSummary = ArissaResponseFormatter.BuildStartupSummary();
        [SerializeField] private string latestResponseRaw = string.Empty;
        [SerializeField] private string latestResponseCommand = string.Empty;
        [SerializeField] private string latestApprovalMessage = string.Empty;
        [SerializeField] private string latestApprovalToken = string.Empty;
        [SerializeField] private string latestApprovalNonce = string.Empty;
        [SerializeField] private string latestApprovalExpiresAt = string.Empty;
        [SerializeField] private string commandState = "waiting for bridge";
        [SerializeField] private string voiceState = "idle";
        [SerializeField] private string approvalState = "off";
        [SerializeField] private bool latestResponseRequiresApproval;
        [SerializeField] private bool latestResponseApproved;
        [SerializeField] private bool bridgeHealthy;
        [SerializeField] private HealthResponse lastHealth;
        [SerializeField] private ConnectResponse lastConnection;
        [SerializeField] private CommandResponse lastCommandResponse;
        [SerializeField] private BridgeCommandInfo[] availableCommands = Array.Empty<BridgeCommandInfo>();
        [SerializeField] private ArissaCommandShortcut[] shortcuts = Array.Empty<ArissaCommandShortcut>();

        public event Action Changed;

        public ArissaSessionPhase Phase => phase;
        public ArissaSessionViewMode ViewMode => viewMode;
        public string BridgeUrl => bridgeUrl;
        public string SessionId => sessionId;
        public string DeviceId => deviceId;
        public string DeviceLabel => deviceLabel;
        public string SourceLabel => sourceLabel;
        public string VoiceDraft => voiceDraft;
        public string LatestResponseTitle => latestResponseTitle;
        public string LatestResponseSummary => latestResponseSummary;
        public string LatestResponseRaw => latestResponseRaw;
        public string LatestResponseCommand => latestResponseCommand;
        public string LatestApprovalMessage => latestApprovalMessage;
        public string LatestApprovalToken => latestApprovalToken;
        public string LatestApprovalNonce => latestApprovalNonce;
        public string LatestApprovalExpiresAt => latestApprovalExpiresAt;
        public string CommandState => commandState;
        public string VoiceState => voiceState;
        public string ApprovalState => approvalState;
        public bool LatestResponseRequiresApproval => latestResponseRequiresApproval;
        public bool LatestResponseApproved => latestResponseApproved;
        public bool BridgeHealthy => bridgeHealthy;
        public HealthResponse LastHealth => lastHealth;
        public ConnectResponse LastConnection => lastConnection;
        public CommandResponse LastCommandResponse => lastCommandResponse;
        public BridgeCommandInfo[] AvailableCommands => availableCommands;
        public ArissaCommandShortcut[] Shortcuts => shortcuts;

        public string VisibleLatestResponse =>
            viewMode == ArissaSessionViewMode.Debug
                ? latestResponseRaw
                : latestResponseSummary;

        public void SetPhase(ArissaSessionPhase nextPhase)
        {
            if (phase == nextPhase)
            {
                return;
            }

            phase = nextPhase;
            RaiseChanged();
        }

        public void SetViewMode(ArissaSessionViewMode nextViewMode)
        {
            if (viewMode == nextViewMode)
            {
                return;
            }

            viewMode = nextViewMode;
            RefreshLatestResponseRaw();
            RaiseChanged();
        }

        public void SetBridgeUrl(string value)
        {
            string normalized = ArissaBridgeDefaults.NormalizeBridgeBaseUrl(value);

            if (bridgeUrl == normalized)
            {
                return;
            }

            bridgeUrl = normalized;
            RaiseChanged();
        }

        public void SetSourceLabel(string value)
        {
            string normalized = NormalizeString(value);
            if (normalized.Length == 0)
            {
                normalized = "quest-native";
            }

            if (sourceLabel == normalized)
            {
                return;
            }

            sourceLabel = normalized;
            RaiseChanged();
        }

        public void SetVoiceDraft(string draft)
        {
            string normalized = NormalizeString(draft);
            if (voiceDraft == normalized)
            {
                return;
            }

            voiceDraft = normalized;
            voiceState = normalized.Length > 0 ? "draft ready" : "idle";
            phase = normalized.Length > 0 ? ArissaSessionPhase.Heard : phase;
            RaiseChanged();
        }

        public void SetCommandState(string text)
        {
            string normalized = NormalizeString(text);
            if (commandState == normalized)
            {
                return;
            }

            commandState = normalized;
            RaiseChanged();
        }

        public void SetVoiceState(string text)
        {
            string normalized = NormalizeString(text);
            if (voiceState == normalized)
            {
                return;
            }

            voiceState = normalized;
            RaiseChanged();
        }

        public void SetApprovalState(string text)
        {
            string normalized = NormalizeString(text);
            if (approvalState == normalized)
            {
                return;
            }

            approvalState = normalized;
            RaiseChanged();
        }

        public void SetResponseNarrative(string title, string summary)
        {
            string normalizedTitle = NormalizeString(title);
            string normalizedSummary = NormalizeString(summary);

            if (latestResponseTitle == normalizedTitle && latestResponseSummary == normalizedSummary)
            {
                return;
            }

            latestResponseTitle = normalizedTitle;
            latestResponseSummary = normalizedSummary;
            RefreshLatestResponseRaw();
            RaiseChanged();
        }

        public void SetAvailableCommands(IEnumerable<BridgeCommandInfo> commands)
        {
            availableCommands = commands == null ? Array.Empty<BridgeCommandInfo>() : new List<BridgeCommandInfo>(commands).ToArray();
            shortcuts = ArissaCommandShortcutCatalog.BuildCatalog(availableCommands);
            RaiseChanged();
        }

        public void ApplyHealth(HealthResponse health)
        {
            lastHealth = health;
            bridgeHealthy = health?.ok == true;
            RaiseChanged();
        }

        public void ApplyConnect(ConnectResponse connect)
        {
            lastConnection = connect;
            if (connect == null)
            {
                return;
            }

            sessionId = NormalizeString(connect.sessionId);
            deviceId = NormalizeString(connect.deviceId);
            if (connect.heartbeatIntervalMs > 0)
            {
                phase = ArissaSessionPhase.Idle;
            }

            RaiseChanged();
        }

        public void ApplyCommandResponse(CommandResponse response)
        {
            lastCommandResponse = response;
            if (response == null)
            {
                return;
            }

            latestResponseCommand = NormalizeString(response.command);
            latestResponseApproved = response.ok && !response.approvalRequired;
            latestResponseRequiresApproval = response.approvalRequired;
            latestApprovalMessage = NormalizeString(response.approvalMessage);
            latestApprovalToken = response.approvalRequired ? NormalizeString(response.approvalToken) : string.Empty;
            latestApprovalNonce = response.approvalRequired ? NormalizeString(response.approvalNonce) : string.Empty;
            latestApprovalExpiresAt = response.approvalRequired ? NormalizeString(response.approvalExpiresAt) : string.Empty;
            latestResponseTitle = ArissaResponseFormatter.BuildTitle(response);
            latestResponseSummary = ArissaResponseFormatter.BuildRegularSummary(response);
            RefreshLatestResponseRaw();

            if (response.approvalRequired)
            {
                approvalState = string.IsNullOrWhiteSpace(latestApprovalToken)
                    ? "required"
                    : "token ready";
                phase = ArissaSessionPhase.AwaitingApproval;
            }
            else if (response.ok)
            {
                approvalState = "off";
                latestApprovalToken = string.Empty;
                latestApprovalNonce = string.Empty;
                latestApprovalExpiresAt = string.Empty;
                phase = ArissaSessionPhase.Done;
            }
            else
            {
                phase = ArissaSessionPhase.Error;
            }

            commandState = response.ok
                ? $"done {latestResponseCommand}"
                : (response.approvalRequired ? $"waiting on approval for {latestResponseCommand}" : $"error {latestResponseCommand}");

            RaiseChanged();
        }

        public void ApplyCommandShortcut(ArissaCommandShortcut shortcut)
        {
            if (shortcut == null)
            {
                return;
            }

            latestResponseCommand = NormalizeString(shortcut.CommandName);
            latestResponseTitle = $"Ready to run {shortcut.Label}";
            latestResponseSummary = $"Arissa mapped this to {shortcut.CommandName} on your laptop bridge.";
            RefreshLatestResponseRaw();
            commandState = $"resolved {shortcut.CommandName}";
            approvalState = shortcut.ApprovalRequired ? "required" : "off";
            voiceState = "idle";
            phase = ArissaSessionPhase.Resolved;
            RaiseChanged();
        }

        public ArissaCommandShortcut FindShortcut(string commandName)
        {
            return ArissaCommandShortcutCatalog.FindShortcut(shortcuts, commandName);
        }

        private void RaiseChanged()
        {
            Changed?.Invoke();
        }

        private void RefreshLatestResponseRaw()
        {
            if (viewMode == ArissaSessionViewMode.Debug && lastCommandResponse != null)
            {
                latestResponseRaw = ArissaResponseFormatter.BuildDebugPayload(lastCommandResponse);
                return;
            }

            latestResponseRaw = string.Empty;
        }

        private static string NormalizeString(string value)
        {
            return string.IsNullOrWhiteSpace(value) ? string.Empty : value.Trim();
        }
    }

    public sealed class ArissaTerminalSessionController : MonoBehaviour
    {
        [SerializeField] private ArissaBridgeClient bridgeClient;
        [SerializeField] private ArissaSessionViewMode initialViewMode = ArissaSessionViewMode.Regular;
        [SerializeField] private bool autoConnectOnEnable = true;

        public ArissaSessionViewModel ViewModel { get; } = new ArissaSessionViewModel();

        public event Action<ArissaSessionViewModel> ViewModelChanged;

        private string cachedBridgeUrl = string.Empty;

        public string GoogleOAuthStatus => bridgeClient != null
            ? bridgeClient.GoogleOAuthStatus
            : "unconfigured";

        private void Awake()
        {
            if (bridgeClient == null)
            {
                bridgeClient = GetComponent<ArissaBridgeClient>();
            }

            if (bridgeClient != null)
            {
                ViewModel.SetBridgeUrl(bridgeClient.BridgeBaseUrl);
                cachedBridgeUrl = bridgeClient.BridgeBaseUrl;
            }

            ViewModel.SetViewMode(initialViewMode);
            SyncBridgeDebugRetention();
            SyncBridgeUrl();
            ViewModel.Changed += HandleViewModelChanged;
        }

        private void OnEnable()
        {
            if (bridgeClient == null)
            {
                return;
            }

            bridgeClient.HealthUpdated += HandleHealthUpdated;
            bridgeClient.Connected += HandleConnected;
            bridgeClient.CommandsUpdated += HandleCommandsUpdated;
            bridgeClient.CommandCompleted += HandleCommandCompleted;

            if (autoConnectOnEnable)
            {
                bridgeClient.RefreshHealth();
                bridgeClient.Connect();
            }
        }

        private void OnDisable()
        {
            if (bridgeClient != null)
            {
                bridgeClient.HealthUpdated -= HandleHealthUpdated;
                bridgeClient.Connected -= HandleConnected;
                bridgeClient.CommandsUpdated -= HandleCommandsUpdated;
                bridgeClient.CommandCompleted -= HandleCommandCompleted;
            }
        }

        private void OnDestroy()
        {
            ViewModel.Changed -= HandleViewModelChanged;
        }

        public void SetRegularView()
        {
            ViewModel.SetViewMode(ArissaSessionViewMode.Regular);
        }

        public void SetDebugView()
        {
            ViewModel.SetViewMode(ArissaSessionViewMode.Debug);
        }

        public void ToggleViewMode()
        {
            ViewModel.SetViewMode(
                ViewModel.ViewMode == ArissaSessionViewMode.Debug
                    ? ArissaSessionViewMode.Regular
                    : ArissaSessionViewMode.Debug);
        }

        public void SetVoiceDraft(string transcript)
        {
            ViewModel.SetVoiceDraft(transcript);
        }

        public void SetBridgeUrl(string bridgeUrl)
        {
            ViewModel.SetBridgeUrl(bridgeUrl);
        }

        public void HandleSpeechAvailability(bool available, bool onDevice, string detail = null)
        {
            if (!available)
            {
                ViewModel.SetVoiceState(string.IsNullOrWhiteSpace(detail) ? "native voice unavailable" : detail);
                return;
            }

            ViewModel.SetVoiceState(onDevice ? "native on-device ready" : "native voice ready");
        }

        public void HandleSpeechListeningStarted()
        {
            ViewModel.SetPhase(ArissaSessionPhase.Heard);
            ViewModel.SetVoiceState("listening");
            ViewModel.SetCommandState("listening for voice");
        }

        public void HandleSpeechListeningStopped()
        {
            if (string.IsNullOrWhiteSpace(ViewModel.VoiceDraft))
            {
                ViewModel.SetVoiceState("idle");
            }
        }

        public void HandleSpeechPartial(string transcript)
        {
            if (string.IsNullOrWhiteSpace(transcript))
            {
                return;
            }

            ViewModel.SetVoiceDraft(transcript);
            ViewModel.SetVoiceState("hearing");
            ViewModel.SetCommandState("hearing voice input");
        }

        public void ApplyNativeTranscript(
            string transcript,
            bool autoSend = true,
            string approvalToken = null,
            string approvalNonce = null)
        {
            if (string.IsNullOrWhiteSpace(transcript))
            {
                return;
            }

            ViewModel.SetVoiceDraft(transcript);
            ViewModel.SetVoiceState("heard");
            ViewModel.SetCommandState("resolved voice draft");

            if (autoSend)
            {
                SendVoiceDraft(approvalToken, approvalNonce);
            }
        }

        public void HandleSpeechError(string reason)
        {
            string safeReason = string.IsNullOrWhiteSpace(reason) ? "native voice error" : reason.Trim();
            ViewModel.SetPhase(ArissaSessionPhase.Error);
            ViewModel.SetVoiceState("error");
            ViewModel.SetCommandState(safeReason);
        }

        public void ApplyShortcut(string commandName)
        {
            ViewModel.ApplyCommandShortcut(ViewModel.FindShortcut(commandName));
        }

        public void SendShortcut(
            string commandName,
            string argsJson = "{}",
            string approvalToken = null,
            string approvalNonce = null)
        {
            if (bridgeClient == null)
            {
                return;
            }

            ArissaCommandShortcut shortcut = ViewModel.FindShortcut(commandName);
            if (shortcut != null)
            {
                ViewModel.ApplyCommandShortcut(shortcut);
            }

            ViewModel.SetPhase(ArissaSessionPhase.Working);
            ViewModel.SetCommandState($"working {commandName}");
            ViewModel.SetApprovalState(
                !string.IsNullOrWhiteSpace(approvalToken) || !string.IsNullOrWhiteSpace(approvalNonce)
                    ? "token ready"
                    : (shortcut?.ApprovalRequired == true ? "required" : "off"));
            bridgeClient.SendCommand(commandName, argsJson, approvalToken, approvalNonce);
        }

        public void SendVoiceDraft(string approvalToken = null, string approvalNonce = null)
        {
            if (bridgeClient == null || string.IsNullOrWhiteSpace(ViewModel.VoiceDraft))
            {
                return;
            }

            ViewModel.SetPhase(ArissaSessionPhase.Heard);
            ViewModel.SetVoiceState("heard");
            ViewModel.SetCommandState("resolving voice draft");
            ViewModel.SetApprovalState(
                !string.IsNullOrWhiteSpace(approvalToken) || !string.IsNullOrWhiteSpace(approvalNonce)
                    ? "token ready"
                    : "off");
            bridgeClient.SendVoiceDraft(ViewModel.VoiceDraft, approvalToken, approvalNonce);
            ViewModel.SetPhase(ArissaSessionPhase.Working);
            ViewModel.SetCommandState("working voice request");
        }

        public void Connect()
        {
            ViewModel.SetPhase(ArissaSessionPhase.Connecting);
            ViewModel.SetCommandState("connecting to bridge");
            ViewModel.SetVoiceState("idle");
            ViewModel.SetApprovalState("off");
            ViewModel.SetResponseNarrative(
                ArissaResponseFormatter.BuildConnectingTitle(),
                ArissaResponseFormatter.BuildConnectingSummary());
            bridgeClient?.Connect();
        }

        public void RefreshHealth()
        {
            bridgeClient?.RefreshHealth();
        }

        private void HandleHealthUpdated(HealthResponse health)
        {
            ViewModel.ApplyHealth(health);
        }

        private void HandleConnected(ConnectResponse response)
        {
            ViewModel.ApplyConnect(response);
            ViewModel.SetAvailableCommands(bridgeClient != null ? bridgeClient.LastCommands : Array.Empty<BridgeCommandInfo>());
            ViewModel.SetResponseNarrative(
                ArissaResponseFormatter.BuildConnectedTitle(),
                ArissaResponseFormatter.BuildConnectedSummary());
            if (!string.IsNullOrWhiteSpace(response?.commandsUrl))
            {
                ViewModel.SetCommandState("ready on bridge");
            }
        }

        private void HandleCommandsUpdated(BridgeCommandInfo[] commands)
        {
            ViewModel.SetAvailableCommands(commands ?? Array.Empty<BridgeCommandInfo>());
        }

        private void HandleCommandCompleted(CommandResponse response)
        {
            ViewModel.ApplyCommandResponse(response);
        }

        private void HandleViewModelChanged()
        {
            SyncBridgeUrl();
            SyncBridgeDebugRetention();
            ViewModelChanged?.Invoke(ViewModel);
        }

        private void SyncBridgeUrl()
        {
            if (bridgeClient == null)
            {
                return;
            }

            string desiredUrl = ArissaBridgeDefaults.NormalizeBridgeBaseUrl(ViewModel.BridgeUrl);
            if (string.Equals(cachedBridgeUrl, desiredUrl, StringComparison.OrdinalIgnoreCase))
            {
                return;
            }

            cachedBridgeUrl = bridgeClient.SetBridgeBaseUrl(desiredUrl);

            if (!string.Equals(ViewModel.BridgeUrl, cachedBridgeUrl, StringComparison.OrdinalIgnoreCase))
            {
                ViewModel.SetBridgeUrl(cachedBridgeUrl);
            }
        }

        private void SyncBridgeDebugRetention()
        {
            if (bridgeClient != null)
            {
                bridgeClient.RetainDebugPayloads = ViewModel.ViewMode == ArissaSessionViewMode.Debug;
            }
        }
    }
}
