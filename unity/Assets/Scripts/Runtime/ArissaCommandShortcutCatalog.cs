using System;
using System.Collections.Generic;
using System.Linq;

namespace Arissa.UnityClient
{
    [Serializable]
    public sealed class ArissaCommandShortcut
    {
        public string Id;
        public string Label;
        public string CommandName;
        public string ArgumentsJson;
        public string Description;
        public bool ApprovalRequired;
        public bool ShowInRegularView = true;
        public bool ShowInDebugView = true;
    }

    public static class ArissaCommandShortcutCatalog
    {
        private static readonly ArissaCommandShortcut[] DefaultShortcuts =
        {
            new ArissaCommandShortcut
            {
                Id = "status",
                Label = "Bridge Status",
                CommandName = "status",
                ArgumentsJson = "{}",
                Description = "See whether the laptop bridge and providers are ready.",
                ApprovalRequired = false,
            },
            new ArissaCommandShortcut
            {
                Id = "session-summary",
                Label = "Session Summary",
                CommandName = "session-summary",
                ArgumentsJson = "{}",
                Description = "Recent session and response summary.",
                ApprovalRequired = false,
            },
            new ArissaCommandShortcut
            {
                Id = "workspace-overview",
                Label = "Workspace Overview",
                CommandName = "workspace-overview",
                ArgumentsJson = "{}",
                Description = "One-shot briefing for the current workspace.",
                ApprovalRequired = false,
            },
            new ArissaCommandShortcut
            {
                Id = "inspect-path",
                Label = "Open src/",
                CommandName = "inspect-path",
                ArgumentsJson = "{\"path\":\"src\"}",
                Description = "Preview a directory or file path.",
                ApprovalRequired = false,
            },
            new ArissaCommandShortcut
            {
                Id = "find-path",
                Label = "Find File",
                CommandName = "find-path",
                ArgumentsJson = "{\"query\":\"Arissa\"}",
                Description = "Search for a path without opening the tree.",
                ApprovalRequired = false,
            },
            new ArissaCommandShortcut
            {
                Id = "git-status",
                Label = "Repo Status",
                CommandName = "git-status",
                ArgumentsJson = "{}",
                Description = "Repository state for the workspace.",
                ApprovalRequired = false,
            },
            new ArissaCommandShortcut
            {
                Id = "search",
                Label = "Search TODO",
                CommandName = "search",
                ArgumentsJson = "{\"pattern\":\"TODO\"}",
                Description = "Ripgrep-backed text search.",
                ApprovalRequired = false,
            },
            new ArissaCommandShortcut
            {
                Id = "quest-status",
                Label = "Quest Status",
                CommandName = "quest-status",
                ArgumentsJson = "{}",
                Description = "ADB-backed headset status.",
                ApprovalRequired = false,
                ShowInRegularView = false,
            },
            new ArissaCommandShortcut
            {
                Id = "https-status",
                Label = "Tunnel Status",
                CommandName = "https-status",
                ArgumentsJson = "{}",
                Description = "Private HTTPS / tailnet readiness.",
                ApprovalRequired = false,
                ShowInRegularView = false,
            },
            new ArissaCommandShortcut
            {
                Id = "run-tests",
                Label = "Run Tests",
                CommandName = "run-tests",
                ArgumentsJson = "{}",
                Description = "Approval-gated workspace test script.",
                ApprovalRequired = true,
                ShowInRegularView = false,
            },
            new ArissaCommandShortcut
            {
                Id = "project-summary",
                Label = "Project Brief",
                CommandName = "project-summary",
                ArgumentsJson = "{}",
                Description = "One-shot project briefing with package and git context.",
                ApprovalRequired = false,
                ShowInRegularView = false,
            },
        };

        public static IReadOnlyList<ArissaCommandShortcut> Defaults => DefaultShortcuts;

        public static ArissaCommandShortcut[] BuildCatalog(IReadOnlyList<BridgeCommandInfo> bridgeCommands)
        {
            if (bridgeCommands == null || bridgeCommands.Count == 0)
            {
                return Clone(DefaultShortcuts);
            }

            Dictionary<string, BridgeCommandInfo> bridgeMap = bridgeCommands
                .Where(command => !string.IsNullOrWhiteSpace(command?.name))
                .ToDictionary(command => Normalize(command.name), command => command);

            List<ArissaCommandShortcut> shortcuts = new List<ArissaCommandShortcut>(DefaultShortcuts.Length);
            foreach (ArissaCommandShortcut shortcut in DefaultShortcuts)
            {
                BridgeCommandInfo bridgeCommand = bridgeMap.TryGetValue(Normalize(shortcut.CommandName), out BridgeCommandInfo match)
                    ? match
                    : null;

                shortcuts.Add(new ArissaCommandShortcut
                {
                    Id = shortcut.Id,
                    Label = shortcut.Label,
                    CommandName = shortcut.CommandName,
                    ArgumentsJson = shortcut.ArgumentsJson,
                    Description = bridgeCommand?.description ?? shortcut.Description,
                    ApprovalRequired = bridgeCommand?.approvalRequired ?? shortcut.ApprovalRequired,
                    ShowInRegularView = shortcut.ShowInRegularView,
                    ShowInDebugView = shortcut.ShowInDebugView,
                });
            }

            return shortcuts.ToArray();
        }

        public static ArissaCommandShortcut FindShortcut(IEnumerable<ArissaCommandShortcut> catalog, string commandName)
        {
            string normalized = Normalize(commandName);
            if (string.IsNullOrWhiteSpace(normalized) || catalog == null)
            {
                return null;
            }

            foreach (ArissaCommandShortcut shortcut in catalog)
            {
                if (Normalize(shortcut?.CommandName) == normalized)
                {
                    return shortcut;
                }
            }

            return null;
        }

        public static ArissaCommandShortcut[] GetVisibleShortcuts(IEnumerable<ArissaCommandShortcut> catalog, ArissaSessionViewMode viewMode)
        {
            if (catalog == null)
            {
                return Array.Empty<ArissaCommandShortcut>();
            }

            List<ArissaCommandShortcut> visible = new List<ArissaCommandShortcut>();
            foreach (ArissaCommandShortcut shortcut in catalog)
            {
                if (shortcut == null)
                {
                    continue;
                }

                bool visibleInMode = viewMode == ArissaSessionViewMode.Debug
                    ? shortcut.ShowInDebugView
                    : shortcut.ShowInRegularView;

                if (visibleInMode)
                {
                    visible.Add(shortcut);
                }
            }

            return visible.ToArray();
        }

        private static ArissaCommandShortcut[] Clone(IEnumerable<ArissaCommandShortcut> source)
        {
            List<ArissaCommandShortcut> clone = new List<ArissaCommandShortcut>();
            foreach (ArissaCommandShortcut shortcut in source)
            {
                clone.Add(new ArissaCommandShortcut
                {
                    Id = shortcut.Id,
                    Label = shortcut.Label,
                    CommandName = shortcut.CommandName,
                    ArgumentsJson = shortcut.ArgumentsJson,
                    Description = shortcut.Description,
                    ApprovalRequired = shortcut.ApprovalRequired,
                    ShowInRegularView = shortcut.ShowInRegularView,
                    ShowInDebugView = shortcut.ShowInDebugView,
                });
            }

            return clone.ToArray();
        }

        private static string Normalize(string value)
        {
            return string.IsNullOrWhiteSpace(value) ? string.Empty : value.Trim().ToLowerInvariant();
        }
    }
}
