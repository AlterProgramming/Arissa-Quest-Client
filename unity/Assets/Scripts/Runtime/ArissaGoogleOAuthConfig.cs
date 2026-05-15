using System;
using UnityEngine;

namespace Arissa.UnityClient
{
    [Serializable]
    public sealed class ArissaGoogleOAuthConfig
    {
        private const string ResourceName = "ArissaGoogleOAuthConfig";

        [SerializeField] private string projectId = string.Empty;
        [SerializeField] private string buildVariant = "production";
        [SerializeField] private string debugClientId = string.Empty;
        [SerializeField] private string productionClientId = string.Empty;

        public string ProjectId => projectId;
        public string BuildVariant => NormalizeBuildVariant(buildVariant);
        public string DebugClientId => debugClientId;
        public string ProductionClientId => productionClientId;
        public string ActiveClientId => IsDebugVariant ? debugClientId : productionClientId;
        public bool IsDebugVariant => string.Equals(BuildVariant, "debug", StringComparison.OrdinalIgnoreCase);
        public bool IsConfigured => !string.IsNullOrWhiteSpace(ProjectId) && !string.IsNullOrWhiteSpace(ActiveClientId);

        public string Describe()
        {
            if (!IsConfigured)
            {
                return "unconfigured";
            }

            return $"{ProjectId}/{BuildVariant}";
        }

        public static ArissaGoogleOAuthConfig LoadFromResources()
        {
            TextAsset resource = Resources.Load<TextAsset>(ResourceName);
            if (resource == null || string.IsNullOrWhiteSpace(resource.text))
            {
                return null;
            }

            try
            {
                return JsonUtility.FromJson<ArissaGoogleOAuthConfig>(resource.text);
            }
            catch (Exception exception)
            {
                Debug.LogWarning($"Arissa Google OAuth config could not be parsed: {exception.Message}");
                return null;
            }
        }

        private static string NormalizeBuildVariant(string value)
        {
            if (string.IsNullOrWhiteSpace(value))
            {
                return "production";
            }

            string normalized = value.Trim().ToLowerInvariant();
            return normalized == "debug" ? "debug" : "production";
        }
    }
}
