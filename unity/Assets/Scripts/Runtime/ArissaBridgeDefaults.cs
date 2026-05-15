namespace Arissa.UnityClient
{
    public static class ArissaBridgeDefaults
    {
        public const string DefaultBridgeBaseUrl = "http://quest.example.internal:8786";
        public const string BridgeBaseUrlPreferenceKey = "arissa.bridge.base-url";

        public static string NormalizeBridgeBaseUrl(string value)
        {
            if (string.IsNullOrWhiteSpace(value))
            {
                return DefaultBridgeBaseUrl;
            }

            string normalized = value.Trim().TrimEnd('/');
            if (IsLoopbackBridgeUrl(normalized))
            {
                return DefaultBridgeBaseUrl;
            }

            return normalized;
        }

        public static bool IsLoopbackBridgeUrl(string value)
        {
            if (string.IsNullOrWhiteSpace(value))
            {
                return false;
            }

            string normalized = value.Trim().TrimEnd('/');
            return normalized.StartsWith("http://127.0.0.1", System.StringComparison.OrdinalIgnoreCase)
                || normalized.StartsWith("http://localhost", System.StringComparison.OrdinalIgnoreCase)
                || normalized.StartsWith("http://[::1]", System.StringComparison.OrdinalIgnoreCase)
                || normalized.StartsWith("https://127.0.0.1", System.StringComparison.OrdinalIgnoreCase)
                || normalized.StartsWith("https://localhost", System.StringComparison.OrdinalIgnoreCase)
                || normalized.StartsWith("https://[::1]", System.StringComparison.OrdinalIgnoreCase);
        }
    }
}
