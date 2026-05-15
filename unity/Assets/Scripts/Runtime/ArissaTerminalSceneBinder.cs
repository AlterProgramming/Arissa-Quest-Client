using UnityEngine;
using UnityEngine.UI;

namespace Arissa.UnityClient
{
    public sealed class ArissaTerminalSceneBinder : MonoBehaviour
    {
        [Header("Runtime")]
        [SerializeField] private ArissaTerminalSessionController controller;
        [SerializeField] private QuestNativeSpeechBridge nativeSpeechBridge;

        [Header("Inputs")]
        [SerializeField] private InputField bridgeUrlInput;
        [SerializeField] private InputField commandInput;
        [SerializeField] private InputField argsInput;
        [SerializeField] private InputField voiceDraftInput;
        [SerializeField] private Toggle approvalToggle;

        [Header("Buttons")]
        [SerializeField] private Button connectButton;
        [SerializeField] private Button sendCommandButton;
        [SerializeField] private Button sendVoiceButton;
        [SerializeField] private Button startVoiceCaptureButton;
        [SerializeField] private Button stopVoiceCaptureButton;
        [SerializeField] private Button refreshVoiceButton;
        [SerializeField] private Button toggleViewButton;
        [SerializeField] private Button refreshHealthButton;

        [Header("Labels")]
        [SerializeField] private Text sessionPhaseLabel;
        [SerializeField] private Text commandStateLabel;
        [SerializeField] private Text voiceStateLabel;
        [SerializeField] private Text approvalStateLabel;
        [SerializeField] private Text latestTitleLabel;
        [SerializeField] private Text latestBodyLabel;
        [SerializeField] private Text statusStripLabel;
        [SerializeField] private Text modeLabel;
        [SerializeField] private Text approvalCardLabel;

        [Header("Panels")]
        [SerializeField] private GameObject approvalCard;
        [SerializeField] private ArissaTerminalShortcutStrip shortcutStrip;

        private void Awake()
        {
            Debug.Log("ArissaTerminalSceneBinder: Awake");
            if (controller == null)
            {
                controller = GetComponent<ArissaTerminalSessionController>();
            }

            if (nativeSpeechBridge == null)
            {
                nativeSpeechBridge = GetComponent<QuestNativeSpeechBridge>();
            }

            if (shortcutStrip == null)
            {
                shortcutStrip = GetComponent<ArissaTerminalShortcutStrip>();
            }

            EnsureRuntimeUiIfNeeded();
            BindUi();
            Render();
        }

        private void OnEnable()
        {
            if (controller != null)
            {
                controller.ViewModelChanged += HandleViewModelChanged;
            }
        }

        private void OnDisable()
        {
            if (controller != null)
            {
                controller.ViewModelChanged -= HandleViewModelChanged;
            }
        }

        private void EnsureRuntimeUiIfNeeded()
        {
            if (!RequiresRuntimeUiGeneration())
            {
                Debug.Log("ArissaTerminalSceneBinder: serialized UI bindings already present");
                return;
            }

            Debug.Log("ArissaTerminalSceneBinder: generating runtime UI shell");
            ArissaTerminalRuntimeUiRefs generated = ArissaTerminalRuntimeUiFactory.Build(transform, shortcutStrip);
            ApplyGeneratedUi(generated);
        }

        private bool RequiresRuntimeUiGeneration()
        {
            return bridgeUrlInput == null
                || commandInput == null
                || argsInput == null
                || voiceDraftInput == null
                || connectButton == null
                || sendCommandButton == null
                || sendVoiceButton == null
                || latestTitleLabel == null
                || latestBodyLabel == null
                || statusStripLabel == null;
        }

        private void ApplyGeneratedUi(ArissaTerminalRuntimeUiRefs generated)
        {
            if (generated == null)
            {
                return;
            }

            bridgeUrlInput = generated.BridgeUrlInput;
            commandInput = generated.CommandInput;
            argsInput = generated.ArgsInput;
            voiceDraftInput = generated.VoiceDraftInput;
            approvalToggle = generated.ApprovalToggle;
            connectButton = generated.ConnectButton;
            sendCommandButton = generated.SendCommandButton;
            sendVoiceButton = generated.SendVoiceButton;
            startVoiceCaptureButton = generated.StartVoiceCaptureButton;
            stopVoiceCaptureButton = generated.StopVoiceCaptureButton;
            refreshVoiceButton = generated.RefreshVoiceButton;
            toggleViewButton = generated.ToggleViewButton;
            refreshHealthButton = generated.RefreshHealthButton;
            sessionPhaseLabel = generated.SessionPhaseLabel;
            commandStateLabel = generated.CommandStateLabel;
            voiceStateLabel = generated.VoiceStateLabel;
            approvalStateLabel = generated.ApprovalStateLabel;
            latestTitleLabel = generated.LatestTitleLabel;
            latestBodyLabel = generated.LatestBodyLabel;
            statusStripLabel = generated.StatusStripLabel;
            modeLabel = generated.ModeLabel;
            approvalCardLabel = generated.ApprovalCardLabel;
            approvalCard = generated.ApprovalCard;
            shortcutStrip = generated.ShortcutStrip;
        }

        private void BindUi()
        {
            connectButton?.onClick.AddListener(() =>
            {
                controller?.Connect();
            });

            refreshHealthButton?.onClick.AddListener(() =>
            {
                controller?.RefreshHealth();
            });

            toggleViewButton?.onClick.AddListener(() =>
            {
                controller?.ToggleViewMode();
            });

            sendCommandButton?.onClick.AddListener(() =>
            {
                if (controller == null)
                {
                    return;
                }

                string commandName = commandInput != null ? commandInput.text : string.Empty;
                string argsJson = argsInput != null ? argsInput.text : "{}";
                string approvalToken = approvalToggle != null && approvalToggle.isOn
                    ? controller.ViewModel.LatestApprovalToken
                    : null;
                string approvalNonce = approvalToggle != null && approvalToggle.isOn
                    ? controller.ViewModel.LatestApprovalNonce
                    : null;
                controller.SendShortcut(
                    commandName,
                    string.IsNullOrWhiteSpace(argsJson) ? "{}" : argsJson,
                    approvalToken,
                    approvalNonce);
            });

            sendVoiceButton?.onClick.AddListener(() =>
            {
                if (controller == null)
                {
                    return;
                }

                controller.SetVoiceDraft(voiceDraftInput != null ? voiceDraftInput.text : string.Empty);
                string approvalToken = approvalToggle != null && approvalToggle.isOn
                    ? controller.ViewModel.LatestApprovalToken
                    : null;
                string approvalNonce = approvalToggle != null && approvalToggle.isOn
                    ? controller.ViewModel.LatestApprovalNonce
                    : null;
                controller.SendVoiceDraft(approvalToken, approvalNonce);
            });

            startVoiceCaptureButton?.onClick.AddListener(() =>
            {
                nativeSpeechBridge?.StartListening();
            });

            stopVoiceCaptureButton?.onClick.AddListener(() =>
            {
                nativeSpeechBridge?.StopListening();
            });

            refreshVoiceButton?.onClick.AddListener(() =>
            {
                nativeSpeechBridge?.RefreshAvailability();
            });

            if (bridgeUrlInput != null)
            {
                bridgeUrlInput.onEndEdit.AddListener(value =>
                {
                    controller?.SetBridgeUrl(value);
                });
            }

            if (voiceDraftInput != null)
            {
                voiceDraftInput.onValueChanged.AddListener(value =>
                {
                    controller?.SetVoiceDraft(value);
                });
            }
        }

        private void HandleViewModelChanged(ArissaSessionViewModel _)
        {
            Render();
        }

        private void Render()
        {
            if (controller == null)
            {
                return;
            }

            ArissaSessionViewModel model = controller.ViewModel;
            SetText(sessionPhaseLabel, $"Phase: {model.Phase}");
            SetText(commandStateLabel, $"Command: {model.CommandState}");
            SetText(voiceStateLabel, $"Voice: {model.VoiceState}");
            SetText(approvalStateLabel, $"Approval: {model.ApprovalState}");
            SetText(latestTitleLabel, model.LatestResponseTitle);
            SetText(latestBodyLabel, model.VisibleLatestResponse);
            SetText(
                statusStripLabel,
                $"Bridge {(model.BridgeHealthy ? "healthy" : "waiting")} | OAuth {DisplayValue(controller.GoogleOAuthStatus)} | Session {DisplayValue(model.SessionId)} | URL {DisplayValue(model.BridgeUrl)}");
            SetText(modeLabel, model.ViewMode == ArissaSessionViewMode.Debug ? "Debug View" : "Regular View");
            SetText(approvalCardLabel, string.IsNullOrWhiteSpace(model.LatestApprovalMessage)
                ? "Approval required."
                : string.IsNullOrWhiteSpace(model.LatestApprovalToken)
                    ? model.LatestApprovalMessage
                    : $"{model.LatestApprovalMessage} Approval token is ready.");

            if (bridgeUrlInput != null && !bridgeUrlInput.isFocused && bridgeUrlInput.text != model.BridgeUrl)
            {
                bridgeUrlInput.text = model.BridgeUrl;
            }

            if (voiceDraftInput != null && !voiceDraftInput.isFocused && voiceDraftInput.text != model.VoiceDraft)
            {
                voiceDraftInput.text = model.VoiceDraft;
            }

            if (approvalCard != null)
            {
                approvalCard.SetActive(model.LatestResponseRequiresApproval);
            }

            if (shortcutStrip != null)
            {
                shortcutStrip.Render(
                    ArissaCommandShortcutCatalog.GetVisibleShortcuts(model.Shortcuts, model.ViewMode),
                    shortcut => controller.SendShortcut(shortcut.CommandName, shortcut.ArgumentsJson));
            }
        }

        private static void SetText(Text target, string value)
        {
            if (target != null)
            {
                target.text = value ?? string.Empty;
            }
        }

        private static string DisplayValue(string value)
        {
            return string.IsNullOrWhiteSpace(value) ? "unset" : value;
        }
    }
}
