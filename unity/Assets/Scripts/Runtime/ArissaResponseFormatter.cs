using System;
using System.Text;

namespace Arissa.UnityClient
{
    public static class ArissaResponseFormatter
    {
        public static string BuildStartupTitle()
        {
            return "Connect to your laptop bridge";
        }

        public static string BuildStartupSummary()
        {
            return "Arissa sends Quest commands to this PC bridge, then shows the result here.";
        }

        public static string BuildConnectingTitle()
        {
            return "Connecting to your laptop bridge";
        }

        public static string BuildConnectingSummary()
        {
            return "Arissa is opening the session link and checking command availability.";
        }

        public static string BuildConnectedTitle()
        {
            return "Connected to your laptop bridge";
        }

        public static string BuildConnectedSummary()
        {
            return "Arissa is ready to route commands from Quest.";
        }

        public static string BuildTitle(CommandResponse response)
        {
            if (response == null)
            {
                return BuildStartupTitle();
            }

            if (response.approvalRequired)
            {
                return string.IsNullOrWhiteSpace(response.command)
                    ? "Approval needed"
                    : $"Approval needed for {response.command}";
            }

            if (response.ok)
            {
                return string.IsNullOrWhiteSpace(response.command)
                    ? "Command completed"
                    : $"Completed {response.command}";
            }

            if (!string.IsNullOrWhiteSpace(response.command))
            {
                return $"Failed {response.command}";
            }

            return "Command failed";
        }

        public static string BuildRegularSummary(CommandResponse response)
        {
            if (response == null)
            {
                return BuildStartupSummary();
            }

            if (response.approvalRequired)
            {
                if (!string.IsNullOrWhiteSpace(response.approvalMessage))
                {
                    return response.approvalMessage.Trim();
                }

                return string.IsNullOrWhiteSpace(response.command)
                    ? "Arissa needs approval before the laptop bridge can continue."
                    : $"Arissa needs approval before {response.command} can continue.";
            }

            if (response.ok)
            {
                return string.IsNullOrWhiteSpace(response.command)
                    ? "Arissa completed the request on your laptop bridge."
                    : $"Arissa completed {response.command} on your laptop bridge.";
            }

            if (!string.IsNullOrWhiteSpace(response.error))
            {
                return string.IsNullOrWhiteSpace(response.command)
                    ? $"Arissa could not finish the request: {response.error}"
                    : $"Arissa could not finish {response.command}: {response.error}";
            }

            return string.IsNullOrWhiteSpace(response.command)
                ? "Arissa returned a bridge response."
                : $"Arissa returned a bridge response for {response.command}.";
        }

        public static string BuildDebugPayload(CommandResponse response)
        {
            if (response == null)
            {
                return "{}";
            }

            StringBuilder builder = new StringBuilder();
            builder.AppendLine("{");
            builder.AppendLine($"  \"ok\": {response.ok.ToString().ToLowerInvariant()},");
            builder.AppendLine($"  \"command\": \"{EscapeJson(response.command)}\",");
            builder.AppendLine($"  \"sessionId\": \"{EscapeJson(response.sessionId)}\",");
            builder.AppendLine($"  \"approvalRequired\": {response.approvalRequired.ToString().ToLowerInvariant()},");
            builder.AppendLine($"  \"approvalPending\": {response.approvalPending.ToString().ToLowerInvariant()},");
            builder.AppendLine($"  \"approvalMessage\": \"{EscapeJson(response.approvalMessage)}\",");
            builder.AppendLine($"  \"approvalTokenAvailable\": {(!string.IsNullOrWhiteSpace(response.approvalToken)).ToString().ToLowerInvariant()},");
            builder.AppendLine($"  \"approvalExpiresAt\": \"{EscapeJson(response.approvalExpiresAt)}\",");
            builder.AppendLine($"  \"transcript\": \"{EscapeJson(response.transcript)}\",");
            builder.AppendLine($"  \"error\": \"{EscapeJson(response.error)}\"");
            builder.AppendLine("}");
            return builder.ToString();
        }

        private static string EscapeJson(string value)
        {
            return (value ?? string.Empty)
                .Replace("\\", "\\\\")
                .Replace("\"", "\\\"");
        }
    }
}
