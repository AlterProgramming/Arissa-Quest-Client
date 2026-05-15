using System;
using UnityEngine;
using UnityEngine.UI;

namespace Arissa.UnityClient
{
    public sealed class ArissaTerminalShortcutStrip : MonoBehaviour
    {
        [SerializeField] private Transform container;
        [SerializeField] private Button shortcutButtonPrefab;

        public void Configure(Transform targetContainer, Button targetShortcutButtonPrefab)
        {
            container = targetContainer;
            shortcutButtonPrefab = targetShortcutButtonPrefab;
        }

        public void Render(ArissaCommandShortcut[] shortcuts, Action<ArissaCommandShortcut> onSelected)
        {
            if (container == null || shortcutButtonPrefab == null)
            {
                return;
            }

            for (int index = container.childCount - 1; index >= 0; index--)
            {
                Destroy(container.GetChild(index).gameObject);
            }

            if (shortcuts == null)
            {
                return;
            }

            foreach (ArissaCommandShortcut shortcut in shortcuts)
            {
                if (shortcut == null)
                {
                    continue;
                }

                Button button = Instantiate(shortcutButtonPrefab, container);
                Text label = button.GetComponentInChildren<Text>();
                if (label != null)
                {
                    label.text = shortcut.Label;
                }

                button.onClick.RemoveAllListeners();
                button.onClick.AddListener(() => onSelected?.Invoke(shortcut));
            }
        }
    }
}
