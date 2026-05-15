using System;

namespace Arissa.UnityClient
{
    [Serializable]
    public sealed class HealthResponse
    {
        public bool ok;
        public string service;
        public int uptimeSeconds;
        public int sessions;
        public int heartbeatIntervalMs;
        public QuestAccessInfo questAccess;
    }

    [Serializable]
    public sealed class QuestAccessInfo
    {
        public string mode;
        public bool configured;
        public string preferredUrl;
    }

    [Serializable]
    public sealed class CommandListResponse
    {
        public bool ok;
        public BridgeCommandInfo[] commands;
    }

    [Serializable]
    public sealed class BridgeCommandInfo
    {
        public string name;
        public string description;
        public bool approvalRequired;
    }

    [Serializable]
    public sealed class ConnectRequest
    {
        public string sessionId;
        public string deviceId;
        public string deviceLabel;
        public string source;
        public ClientCapabilities capabilities;
    }

    [Serializable]
    public sealed class ClientCapabilities
    {
        public bool microphone;
        public bool eventStream;
        public bool audioPlayback;
    }

    [Serializable]
    public sealed class ConnectResponse
    {
        public bool ok;
        public string sessionId;
        public string deviceId;
        public int heartbeatIntervalMs;
        public string eventsUrl;
        public string voiceUrl;
        public string commandsUrl;
    }

    [Serializable]
    public sealed class CommandRequest
    {
        public string command;
        public string sessionId;
        public string source;
        public string approvalToken;
        public string approvalNonce;
        public string argsJson;
    }

    [Serializable]
    public sealed class CommandResponse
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
        public string rawJson;
    }
}
