using UnityEngine;
using UnityEngine.EventSystems;
using UnityEngine.UI;

namespace Arissa.UnityClient
{
    public sealed class ArissaTerminalRuntimeUiRefs
    {
        public InputField BridgeUrlInput;
        public InputField CommandInput;
        public InputField ArgsInput;
        public InputField VoiceDraftInput;
        public Toggle ApprovalToggle;
        public Button ConnectButton;
        public Button SendCommandButton;
        public Button SendVoiceButton;
        public Button StartVoiceCaptureButton;
        public Button StopVoiceCaptureButton;
        public Button RefreshVoiceButton;
        public Button ToggleViewButton;
        public Button RefreshHealthButton;
        public Text SessionPhaseLabel;
        public Text CommandStateLabel;
        public Text VoiceStateLabel;
        public Text ApprovalStateLabel;
        public Text LatestTitleLabel;
        public Text LatestBodyLabel;
        public Text StatusStripLabel;
        public Text ModeLabel;
        public Text ApprovalCardLabel;
        public GameObject ApprovalCard;
        public ArissaTerminalShortcutStrip ShortcutStrip;
    }

    public static class ArissaTerminalRuntimeUiFactory
    {
        public static ArissaTerminalRuntimeUiRefs Build(Transform owner, ArissaTerminalShortcutStrip existingShortcutStrip)
        {
            EnsureEventSystem();

            Font font = Resources.GetBuiltinResource<Font>("Arial.ttf");
            GameObject canvasObject = new GameObject("ArissaRuntimeCanvas", typeof(Canvas), typeof(CanvasScaler), typeof(GraphicRaycaster));
            canvasObject.transform.SetParent(owner, false);

            Canvas canvas = canvasObject.GetComponent<Canvas>();
            Camera targetCamera = ResolveTargetCamera(owner);
            canvas.renderMode = RenderMode.WorldSpace;
            canvas.worldCamera = targetCamera;
            canvas.pixelPerfect = false;
            canvas.sortingOrder = 100;

            CanvasScaler scaler = canvasObject.GetComponent<CanvasScaler>();
            scaler.uiScaleMode = CanvasScaler.ScaleMode.ConstantPixelSize;
            scaler.scaleFactor = 1f;
            scaler.dynamicPixelsPerUnit = 10f;

            RectTransform canvasRect = canvasObject.GetComponent<RectTransform>();
            canvasRect.sizeDelta = new Vector2(1600f, 960f);
            PositionCanvasInFrontOfCamera(canvasRect, targetCamera);

            RectTransform root = CreateStretchRect("Shell", canvasObject.transform);
            Image shellBackground = root.gameObject.AddComponent<Image>();
            shellBackground.color = new Color(0.06f, 0.08f, 0.11f, 0.96f);

            VerticalLayoutGroup shellLayout = root.gameObject.AddComponent<VerticalLayoutGroup>();
            shellLayout.padding = new RectOffset(28, 28, 24, 24);
            shellLayout.spacing = 14f;
            shellLayout.childControlWidth = true;
            shellLayout.childControlHeight = false;
            shellLayout.childForceExpandHeight = false;

            Text title = CreateText("HeaderTitle", root, font, 30, FontStyle.Bold, TextAnchor.MiddleLeft, "Arissa Native");
            LayoutElement titleLayout = title.gameObject.AddComponent<LayoutElement>();
            titleLayout.preferredHeight = 40f;

            Text subtitle = CreateText(
                "HeaderSubtitle",
                root,
                font,
                16,
                FontStyle.Normal,
                TextAnchor.MiddleLeft,
                "Quest terminal surface for the laptop bridge.");
            subtitle.color = new Color(0.78f, 0.84f, 0.9f, 0.92f);
            LayoutElement subtitleLayout = subtitle.gameObject.AddComponent<LayoutElement>();
            subtitleLayout.preferredHeight = 28f;

            RectTransform toolbar = CreateRow("Toolbar", root, 12f);
            InputField bridgeUrlInput = CreateInputField("BridgeUrl", toolbar, font, "Bridge URL");
            bridgeUrlInput.text = ArissaBridgeDefaults.DefaultBridgeBaseUrl;
            SetPreferredSize(bridgeUrlInput.gameObject, -1f, 54f, flexibleWidth: 1f);
            Button connectButton = CreateButton("ConnectButton", toolbar, font, "Connect");
            Button refreshHealthButton = CreateButton("RefreshHealthButton", toolbar, font, "Health");
            Button toggleViewButton = CreateButton("ToggleViewButton", toolbar, font, "Toggle View");

            RectTransform statusRow = CreateRow("StatusRow", root, 10f);
            Text statusStrip = CreatePillLabel("StatusStrip", statusRow, font, "Bridge waiting");
            SetPreferredSize(statusStrip.gameObject, -1f, 42f, flexibleWidth: 1f);
            Text modeLabel = CreatePillLabel("ModeLabel", statusRow, font, "Regular View");
            SetPreferredSize(modeLabel.gameObject, 180f, 42f);

            RectTransform responsePanel = CreatePanel("ResponsePanel", root, new Color(0.09f, 0.11f, 0.15f, 0.98f), 18);
            SetPreferredSize(responsePanel.gameObject, -1f, 260f, flexibleWidth: 1f);
            Text latestTitle = CreateText("LatestTitle", responsePanel, font, 24, FontStyle.Bold, TextAnchor.MiddleLeft, "Waiting for connection");
            SetPreferredSize(latestTitle.gameObject, -1f, 36f);
            Text latestBody = CreateText("LatestBody", responsePanel, font, 18, FontStyle.Normal, TextAnchor.UpperLeft, "Arissa will show the latest response here.");
            latestBody.horizontalOverflow = HorizontalWrapMode.Wrap;
            latestBody.verticalOverflow = VerticalWrapMode.Overflow;
            latestBody.color = new Color(0.9f, 0.94f, 0.98f, 0.96f);
            SetPreferredSize(latestBody.gameObject, -1f, 188f, flexibleHeight: 1f);

            RectTransform phasesRow = CreateRow("PhasesRow", root, 10f);
            Text sessionPhase = CreatePillLabel("SessionPhase", phasesRow, font, "Phase: Idle");
            Text commandState = CreatePillLabel("CommandState", phasesRow, font, "Command: waiting");
            Text voiceState = CreatePillLabel("VoiceState", phasesRow, font, "Voice: idle");
            Text approvalState = CreatePillLabel("ApprovalState", phasesRow, font, "Approval: off");
            SetPreferredSize(sessionPhase.gameObject, 0f, 42f, flexibleWidth: 1f);
            SetPreferredSize(commandState.gameObject, 0f, 42f, flexibleWidth: 1f);
            SetPreferredSize(voiceState.gameObject, 0f, 42f, flexibleWidth: 1f);
            SetPreferredSize(approvalState.gameObject, 0f, 42f, flexibleWidth: 1f);

            RectTransform commandPanel = CreatePanel("CommandPanel", root, new Color(0.1f, 0.13f, 0.17f, 0.98f), 16);
            Text commandLabel = CreateText("CommandPanelLabel", commandPanel, font, 18, FontStyle.Bold, TextAnchor.MiddleLeft, "Command");
            SetPreferredSize(commandLabel.gameObject, -1f, 28f);
            RectTransform commandRow = CreateRow("CommandRow", commandPanel, 10f);
            InputField commandInput = CreateInputField("CommandInput", commandRow, font, "Command");
            commandInput.text = "status";
            SetPreferredSize(commandInput.gameObject, 240f, 48f, flexibleWidth: 0.8f);
            InputField argsInput = CreateInputField("ArgsInput", commandRow, font, "Arguments JSON");
            argsInput.text = "{}";
            argsInput.lineType = InputField.LineType.MultiLineNewline;
            SetPreferredSize(argsInput.gameObject, 0f, 96f, flexibleWidth: 1f);
            Button sendCommandButton = CreateButton("SendCommandButton", commandRow, font, "Run");
            SetPreferredSize(sendCommandButton.gameObject, 110f, 48f);

            RectTransform approvalRow = CreateRow("ApprovalRow", commandPanel, 10f);
            Toggle approvalToggle = CreateToggle("ApprovalToggle", approvalRow, font, "Reuse approval token");
            SetPreferredSize(approvalToggle.gameObject, 240f, 40f);
            Text approvalHint = CreateText("ApprovalHint", approvalRow, font, 14, FontStyle.Normal, TextAnchor.MiddleLeft, "Only used when Arissa explicitly asks for approval.");
            approvalHint.color = new Color(0.76f, 0.81f, 0.88f, 0.88f);
            SetPreferredSize(approvalHint.gameObject, 0f, 32f, flexibleWidth: 1f);

            RectTransform voicePanel = CreatePanel("VoicePanel", root, new Color(0.1f, 0.13f, 0.17f, 0.98f), 16);
            Text voiceLabel = CreateText("VoicePanelLabel", voicePanel, font, 18, FontStyle.Bold, TextAnchor.MiddleLeft, "Voice");
            SetPreferredSize(voiceLabel.gameObject, -1f, 28f);
            InputField voiceDraftInput = CreateInputField("VoiceDraftInput", voicePanel, font, "Speak or type a request");
            voiceDraftInput.lineType = InputField.LineType.MultiLineNewline;
            SetPreferredSize(voiceDraftInput.gameObject, -1f, 88f, flexibleWidth: 1f);
            RectTransform voiceActions = CreateRow("VoiceActions", voicePanel, 10f);
            Button sendVoiceButton = CreateButton("SendVoiceButton", voiceActions, font, "Send Draft");
            Button startVoiceButton = CreateButton("StartVoiceButton", voiceActions, font, "Start Mic");
            Button stopVoiceButton = CreateButton("StopVoiceButton", voiceActions, font, "Stop Mic");
            Button refreshVoiceButton = CreateButton("RefreshVoiceButton", voiceActions, font, "Check Mic");

            RectTransform approvalCard = CreatePanel("ApprovalCard", root, new Color(0.42f, 0.27f, 0.06f, 0.95f), 14);
            Text approvalCardLabel = CreateText("ApprovalCardLabel", approvalCard, font, 16, FontStyle.Bold, TextAnchor.MiddleLeft, "Approval required.");
            approvalCardLabel.color = new Color(1f, 0.92f, 0.74f, 1f);
            SetPreferredSize(approvalCard.gameObject, -1f, 60f);
            approvalCard.gameObject.SetActive(false);

            RectTransform shortcutsPanel = CreatePanel("ShortcutPanel", root, new Color(0.1f, 0.13f, 0.17f, 0.98f), 16);
            Text shortcutsLabel = CreateText("ShortcutLabel", shortcutsPanel, font, 18, FontStyle.Bold, TextAnchor.MiddleLeft, "Quick Commands");
            SetPreferredSize(shortcutsLabel.gameObject, -1f, 28f);
            RectTransform shortcutContainer = CreateRow("ShortcutContainer", shortcutsPanel, 10f);
            ContentSizeFitter shortcutFit = shortcutContainer.gameObject.AddComponent<ContentSizeFitter>();
            shortcutFit.verticalFit = ContentSizeFitter.FitMode.PreferredSize;
            shortcutFit.horizontalFit = ContentSizeFitter.FitMode.Unconstrained;

            Button shortcutButtonPrefab = CreateButton("ShortcutButtonTemplate", shortcutsPanel, font, "Template");
            shortcutButtonPrefab.gameObject.SetActive(false);
            SetPreferredSize(shortcutButtonPrefab.gameObject, 170f, 42f);

            ArissaTerminalShortcutStrip shortcutStrip = existingShortcutStrip ?? owner.gameObject.GetComponent<ArissaTerminalShortcutStrip>();
            if (shortcutStrip == null)
            {
                shortcutStrip = owner.gameObject.AddComponent<ArissaTerminalShortcutStrip>();
            }

            shortcutStrip.Configure(shortcutContainer, shortcutButtonPrefab);

            return new ArissaTerminalRuntimeUiRefs
            {
                BridgeUrlInput = bridgeUrlInput,
                CommandInput = commandInput,
                ArgsInput = argsInput,
                VoiceDraftInput = voiceDraftInput,
                ApprovalToggle = approvalToggle,
                ConnectButton = connectButton,
                SendCommandButton = sendCommandButton,
                SendVoiceButton = sendVoiceButton,
                StartVoiceCaptureButton = startVoiceButton,
                StopVoiceCaptureButton = stopVoiceButton,
                RefreshVoiceButton = refreshVoiceButton,
                ToggleViewButton = toggleViewButton,
                RefreshHealthButton = refreshHealthButton,
                SessionPhaseLabel = sessionPhase,
                CommandStateLabel = commandState,
                VoiceStateLabel = voiceState,
                ApprovalStateLabel = approvalState,
                LatestTitleLabel = latestTitle,
                LatestBodyLabel = latestBody,
                StatusStripLabel = statusStrip,
                ModeLabel = modeLabel,
                ApprovalCardLabel = approvalCardLabel,
                ApprovalCard = approvalCard.gameObject,
                ShortcutStrip = shortcutStrip,
            };
        }

        private static Camera ResolveTargetCamera(Transform owner)
        {
            Camera targetCamera = Camera.main;
            if (targetCamera != null)
            {
                return targetCamera;
            }

            targetCamera = Object.FindObjectOfType<Camera>();
            if (targetCamera != null)
            {
                return targetCamera;
            }

            GameObject cameraObject = new GameObject("Arissa Runtime Camera", typeof(Camera));
            cameraObject.transform.SetParent(owner, false);
            cameraObject.transform.localPosition = new Vector3(0f, 0f, -6f);
            cameraObject.transform.localRotation = Quaternion.identity;
            Camera createdCamera = cameraObject.GetComponent<Camera>();
            createdCamera.clearFlags = CameraClearFlags.SolidColor;
            createdCamera.backgroundColor = new Color(0.03f, 0.04f, 0.06f, 1f);
            createdCamera.nearClipPlane = 0.01f;
            createdCamera.farClipPlane = 50f;
            return createdCamera;
        }

        private static void PositionCanvasInFrontOfCamera(RectTransform canvasRect, Camera targetCamera)
        {
            if (targetCamera == null)
            {
                canvasRect.localPosition = new Vector3(0f, 0f, 2f);
                canvasRect.localRotation = Quaternion.identity;
                canvasRect.localScale = Vector3.one * 0.0015f;
                return;
            }

            Transform cameraTransform = targetCamera.transform;
            canvasRect.position = cameraTransform.position + (cameraTransform.forward * 2f);
            canvasRect.rotation = cameraTransform.rotation;
            canvasRect.localScale = Vector3.one * 0.0015f;
        }

        private static void EnsureEventSystem()
        {
            if (Object.FindObjectOfType<EventSystem>() != null)
            {
                return;
            }

            GameObject eventSystemObject = new GameObject("EventSystem", typeof(EventSystem), typeof(StandaloneInputModule));
            Object.DontDestroyOnLoad(eventSystemObject);
        }

        private static RectTransform CreateStretchRect(string name, Transform parent)
        {
            GameObject go = new GameObject(name, typeof(RectTransform));
            go.transform.SetParent(parent, false);
            RectTransform rect = go.GetComponent<RectTransform>();
            rect.anchorMin = Vector2.zero;
            rect.anchorMax = Vector2.one;
            rect.offsetMin = Vector2.zero;
            rect.offsetMax = Vector2.zero;
            rect.localScale = Vector3.one;
            return rect;
        }

        private static RectTransform CreateRow(string name, Transform parent, float spacing)
        {
            RectTransform row = CreateAutoRect(name, parent);
            HorizontalLayoutGroup layout = row.gameObject.AddComponent<HorizontalLayoutGroup>();
            layout.spacing = spacing;
            layout.childControlWidth = true;
            layout.childControlHeight = true;
            layout.childForceExpandWidth = false;
            layout.childForceExpandHeight = false;
            return row;
        }

        private static RectTransform CreatePanel(string name, Transform parent, Color background, int padding)
        {
            RectTransform panel = CreateAutoRect(name, parent);
            Image panelBackground = panel.gameObject.AddComponent<Image>();
            panelBackground.color = background;
            VerticalLayoutGroup layout = panel.gameObject.AddComponent<VerticalLayoutGroup>();
            layout.padding = new RectOffset(padding, padding, padding, padding);
            layout.spacing = 10f;
            layout.childControlWidth = true;
            layout.childControlHeight = false;
            layout.childForceExpandHeight = false;
            return panel;
        }

        private static RectTransform CreateAutoRect(string name, Transform parent)
        {
            GameObject go = new GameObject(name, typeof(RectTransform));
            go.transform.SetParent(parent, false);
            RectTransform rect = go.GetComponent<RectTransform>();
            rect.localScale = Vector3.one;
            return rect;
        }

        private static Text CreateText(
            string name,
            Transform parent,
            Font font,
            int fontSize,
            FontStyle fontStyle,
            TextAnchor alignment,
            string initialText)
        {
            GameObject go = new GameObject(name, typeof(RectTransform));
            go.transform.SetParent(parent, false);
            Text text = go.AddComponent<Text>();
            text.font = font;
            text.fontSize = fontSize;
            text.fontStyle = fontStyle;
            text.alignment = alignment;
            text.color = new Color(0.94f, 0.97f, 0.99f, 1f);
            text.text = initialText;
            text.horizontalOverflow = HorizontalWrapMode.Wrap;
            text.verticalOverflow = VerticalWrapMode.Truncate;
            return text;
        }

        private static Text CreatePillLabel(string name, Transform parent, Font font, string initialText)
        {
            GameObject go = new GameObject(name, typeof(RectTransform), typeof(Image));
            go.transform.SetParent(parent, false);
            go.GetComponent<Image>().color = new Color(0.16f, 0.2f, 0.27f, 0.95f);
            HorizontalLayoutGroup layout = go.AddComponent<HorizontalLayoutGroup>();
            layout.padding = new RectOffset(12, 12, 8, 8);
            layout.childAlignment = TextAnchor.MiddleLeft;
            layout.childControlWidth = true;
            layout.childControlHeight = true;
            Text text = CreateText("Label", go.transform, font, 14, FontStyle.Normal, TextAnchor.MiddleLeft, initialText);
            text.color = new Color(0.88f, 0.93f, 0.97f, 1f);
            return text;
        }

        private static Button CreateButton(string name, Transform parent, Font font, string label)
        {
            GameObject go = new GameObject(name, typeof(RectTransform), typeof(Image), typeof(Button));
            go.transform.SetParent(parent, false);
            go.GetComponent<Image>().color = new Color(0.19f, 0.35f, 0.56f, 0.98f);
            Button button = go.GetComponent<Button>();
            ColorBlock colors = button.colors;
            colors.normalColor = new Color(0.19f, 0.35f, 0.56f, 0.98f);
            colors.highlightedColor = new Color(0.24f, 0.42f, 0.66f, 1f);
            colors.pressedColor = new Color(0.14f, 0.28f, 0.46f, 1f);
            colors.selectedColor = colors.highlightedColor;
            button.colors = colors;

            Text text = CreateText("Label", go.transform, font, 16, FontStyle.Bold, TextAnchor.MiddleCenter, label);
            SetPreferredSize(text.gameObject, -1f, 22f);
            HorizontalLayoutGroup layout = go.AddComponent<HorizontalLayoutGroup>();
            layout.padding = new RectOffset(16, 16, 10, 10);
            layout.childAlignment = TextAnchor.MiddleCenter;
            layout.childControlWidth = true;
            layout.childControlHeight = true;
            SetPreferredSize(go, 0f, 46f);
            return button;
        }

        private static InputField CreateInputField(string name, Transform parent, Font font, string placeholderText)
        {
            GameObject root = new GameObject(name, typeof(RectTransform), typeof(Image), typeof(InputField));
            root.transform.SetParent(parent, false);
            Image background = root.GetComponent<Image>();
            background.color = new Color(0.13f, 0.16f, 0.22f, 0.98f);
            InputField input = root.GetComponent<InputField>();
            input.textComponent = CreateText("Text", root.transform, font, 16, FontStyle.Normal, TextAnchor.MiddleLeft, string.Empty);
            input.textComponent.supportRichText = false;
            input.textComponent.color = new Color(0.95f, 0.97f, 0.99f, 1f);

            Text placeholder = CreateText("Placeholder", root.transform, font, 16, FontStyle.Italic, TextAnchor.MiddleLeft, placeholderText);
            placeholder.color = new Color(0.58f, 0.64f, 0.72f, 0.92f);
            input.placeholder = placeholder;

            RectTransform textRect = input.textComponent.rectTransform;
            textRect.anchorMin = Vector2.zero;
            textRect.anchorMax = Vector2.one;
            textRect.offsetMin = new Vector2(14f, 10f);
            textRect.offsetMax = new Vector2(-14f, -10f);

            RectTransform placeholderRect = placeholder.rectTransform;
            placeholderRect.anchorMin = Vector2.zero;
            placeholderRect.anchorMax = Vector2.one;
            placeholderRect.offsetMin = new Vector2(14f, 10f);
            placeholderRect.offsetMax = new Vector2(-14f, -10f);

            input.lineType = InputField.LineType.SingleLine;
            input.contentType = InputField.ContentType.Standard;
            SetPreferredSize(root, 0f, 48f, flexibleWidth: 1f);
            return input;
        }

        private static Toggle CreateToggle(string name, Transform parent, Font font, string label)
        {
            GameObject root = new GameObject(name, typeof(RectTransform), typeof(Toggle));
            root.transform.SetParent(parent, false);
            Toggle toggle = root.GetComponent<Toggle>();

            RectTransform row = CreateRow("ToggleRow", root.transform, 10f);
            row.anchorMin = Vector2.zero;
            row.anchorMax = Vector2.one;
            row.offsetMin = Vector2.zero;
            row.offsetMax = Vector2.zero;

            GameObject checkbox = new GameObject("Checkbox", typeof(RectTransform), typeof(Image));
            checkbox.transform.SetParent(row, false);
            Image checkboxImage = checkbox.GetComponent<Image>();
            checkboxImage.color = new Color(0.16f, 0.2f, 0.27f, 0.98f);
            SetPreferredSize(checkbox, 28f, 28f);

            GameObject checkmark = new GameObject("Checkmark", typeof(RectTransform), typeof(Image));
            checkmark.transform.SetParent(checkbox.transform, false);
            Image checkmarkImage = checkmark.GetComponent<Image>();
            checkmarkImage.color = new Color(0.32f, 0.8f, 0.49f, 1f);
            RectTransform checkmarkRect = checkmark.GetComponent<RectTransform>();
            checkmarkRect.anchorMin = new Vector2(0.2f, 0.2f);
            checkmarkRect.anchorMax = new Vector2(0.8f, 0.8f);
            checkmarkRect.offsetMin = Vector2.zero;
            checkmarkRect.offsetMax = Vector2.zero;

            Text labelText = CreateText("Label", row, font, 15, FontStyle.Normal, TextAnchor.MiddleLeft, label);
            labelText.color = new Color(0.89f, 0.94f, 0.98f, 1f);
            SetPreferredSize(labelText.gameObject, 0f, 28f, flexibleWidth: 1f);

            toggle.graphic = checkmarkImage;
            toggle.targetGraphic = checkboxImage;
            toggle.isOn = false;
            SetPreferredSize(root, 0f, 34f, flexibleWidth: 0f);
            return toggle;
        }

        private static void SetPreferredSize(GameObject target, float preferredWidth, float preferredHeight, float flexibleWidth = 0f, float flexibleHeight = 0f)
        {
            LayoutElement layout = target.GetComponent<LayoutElement>();
            if (layout == null)
            {
                layout = target.AddComponent<LayoutElement>();
            }

            layout.preferredWidth = preferredWidth;
            layout.preferredHeight = preferredHeight;
            layout.flexibleWidth = flexibleWidth;
            layout.flexibleHeight = flexibleHeight;
        }
    }
}
