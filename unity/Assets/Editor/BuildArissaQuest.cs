using System;
using System.IO;
using UnityEditor;
using UnityEditor.Build.Reporting;

namespace Arissa.UnityClient.Editor
{
    public static class BuildArissaQuest
    {
        private const string DefaultScenePath = "Assets/Scenes/Workbench.unity";
        private const string DefaultOutputRelativePath = "Builds/Quest/Arissa.apk";
        private const string DefaultApplicationIdentifier = "com.arissa.client";
        private const string DefaultProductName = "Arissa";
        private const string DefaultCompanyName = "Arissa";
        private const string AndroidExtensionsAssemblyName = "UnityEditor.Android.Extensions";

        public static void PerformBuild()
        {
            string outputPath = GetOutputPath();
            string[] scenes = GetScenes();

            if (scenes.Length == 0)
            {
                throw new InvalidOperationException(
                    "No enabled scenes were found. Create a scene such as Assets/Scenes/Workbench.unity and enable it in Build Settings.");
            }

            Directory.CreateDirectory(Path.GetDirectoryName(outputPath) ?? "Builds");

            EditorUserBuildSettings.SwitchActiveBuildTarget(BuildTargetGroup.Android, BuildTarget.Android);
            ApplyReleaseOverrides();
            ConfigureAndroidExternalTools();

            BuildPlayerOptions options = new BuildPlayerOptions
            {
                scenes = scenes,
                locationPathName = outputPath,
                target = BuildTarget.Android,
                targetGroup = BuildTargetGroup.Android,
                options = BuildOptions.None,
            };

            BuildReport report = BuildPipeline.BuildPlayer(options);
            if (report.summary.result != BuildResult.Succeeded)
            {
                throw new InvalidOperationException(
                    $"Arissa Quest build failed: {report.summary.result} ({report.summary.totalErrors} errors)");
            }

            UnityEngine.Debug.Log($"Arissa Quest build completed: {outputPath}");
        }

        private static string GetOutputPath()
        {
            string overridePath = Environment.GetEnvironmentVariable("ARISSA_UNITY_BUILD_OUTPUT");
            if (!string.IsNullOrWhiteSpace(overridePath))
            {
                return Path.GetFullPath(overridePath);
            }

            return Path.GetFullPath(DefaultOutputRelativePath);
        }

        private static string[] GetScenes()
        {
            EditorBuildSettingsScene[] enabledScenes = Array.FindAll(
                EditorBuildSettings.scenes,
                scene => scene != null && scene.enabled && !string.IsNullOrWhiteSpace(scene.path));

            if (enabledScenes.Length > 0)
            {
                string[] paths = new string[enabledScenes.Length];
                for (int index = 0; index < enabledScenes.Length; index++)
                {
                    paths[index] = enabledScenes[index].path;
                }

                return paths;
            }

            return File.Exists(DefaultScenePath)
                ? new[] { DefaultScenePath }
                : Array.Empty<string>();
        }

        private static void ApplyReleaseOverrides()
        {
            string applicationIdentifier = GetStringSetting("ARISSA_UNITY_APPLICATION_IDENTIFIER", DefaultApplicationIdentifier);
            string versionName = GetStringSetting("ARISSA_UNITY_VERSION_NAME", PlayerSettings.bundleVersion);
            int versionCode = GetIntSetting("ARISSA_UNITY_VERSION_CODE", PlayerSettings.Android.bundleVersionCode);
            string productName = GetStringSetting("ARISSA_UNITY_PRODUCT_NAME", DefaultProductName);
            string companyName = GetStringSetting("ARISSA_UNITY_COMPANY_NAME", DefaultCompanyName);

            PlayerSettings.SetApplicationIdentifier(BuildTargetGroup.Android, applicationIdentifier);
            PlayerSettings.bundleVersion = versionName;
            PlayerSettings.Android.bundleVersionCode = versionCode;
            PlayerSettings.productName = productName;
            PlayerSettings.companyName = companyName;

            string keystorePath = GetOptionalSetting("ARISSA_UNITY_KEYSTORE_PATH");
            if (string.IsNullOrWhiteSpace(keystorePath))
            {
                return;
            }

            string keystorePass = RequireSetting("ARISSA_UNITY_KEYSTORE_PASS");
            string keyaliasName = RequireSetting("ARISSA_UNITY_KEYALIAS_NAME");
            string keyaliasPass = RequireSetting("ARISSA_UNITY_KEYALIAS_PASS");

            PlayerSettings.Android.useCustomKeystore = true;
            PlayerSettings.Android.keystoreName = Path.GetFullPath(keystorePath);
            PlayerSettings.Android.keystorePass = keystorePass;
            PlayerSettings.Android.keyaliasName = keyaliasName;
            PlayerSettings.Android.keyaliasPass = keyaliasPass;
        }

        private static void ConfigureAndroidExternalTools()
        {
            string editorRoot = Directory.GetParent(EditorApplication.applicationPath)?.FullName
                ?? throw new InvalidOperationException("Unable to locate the Unity editor root.");
            string androidPlayerRoot = Path.Combine(editorRoot, "Data", "PlaybackEngines", "AndroidPlayer");
            string sdkPath = GetAndroidToolPath(
                "ARISSA_UNITY_SDK_PATH",
                Path.Combine(androidPlayerRoot, "SDK"));
            string ndkPath = GetAndroidToolPath(
                "ARISSA_UNITY_NDK_PATH",
                Path.Combine(androidPlayerRoot, "NDK"));
            string jdkPath = ResolveJdkPath(androidPlayerRoot);

            SetAndroidToolPath("sdkRootPath", sdkPath, "SdkUseEmbedded", "SdkPath");
            SetAndroidToolPath("ndkRootPath", ndkPath, "NdkUseEmbedded", "NdkPathR23");
            SetAndroidToolPath("jdkRootPath", jdkPath, "JdkUseEmbedded", "JdkPath");
        }

        private static string ResolveJdkPath(string androidPlayerRoot)
        {
            string embedded = Path.Combine(androidPlayerRoot, "OpenJDK");
            return GetAndroidToolPath(
                "ARISSA_UNITY_JDK_PATH",
                embedded,
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), "JetBrains", "PyCharm 2024.3.1.1", "jbr"),
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), "JetBrains", "RustRover 2025.1.3", "jbr"),
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), "Java", "latest"),
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), "Java", "jdk-25.0.2"));
        }

        private static string GetAndroidToolPath(string envVarName, params string[] candidates)
        {
            string explicitValue = GetOptionalSetting(envVarName);
            if (!string.IsNullOrWhiteSpace(explicitValue))
            {
                string explicitPath = Path.GetFullPath(explicitValue);
                if (HasJavaExecutable(explicitPath) || Directory.Exists(explicitPath))
                {
                    return explicitPath;
                }

                throw new InvalidOperationException(
                    $"Environment variable '{envVarName}' points to '{explicitPath}', but that path is not valid.");
            }

            foreach (string candidate in candidates)
            {
                if (string.IsNullOrWhiteSpace(candidate))
                {
                    continue;
                }

                string fullPath = Path.GetFullPath(candidate);
                if (HasJavaExecutable(fullPath) || Directory.Exists(fullPath))
                {
                    return fullPath;
                }
            }

            throw new InvalidOperationException(
                $"Unable to resolve a valid path for '{envVarName}'. Tried: {string.Join(", ", candidates)}");
        }

        private static bool HasJavaExecutable(string directoryPath)
        {
            return File.Exists(Path.Combine(directoryPath, "bin", "java.exe"));
        }

        private static void SetAndroidToolPath(
            string propertyName,
            string path,
            string useEmbeddedEditorPref,
            string pathEditorPref)
        {
            Type settingsType = Type.GetType(
                $"UnityEditor.Android.AndroidExternalToolsSettings, {AndroidExtensionsAssemblyName}");
            if (settingsType != null)
            {
                settingsType.GetProperty(propertyName)?.SetValue(null, path);
            }

            EditorPrefs.SetBool(useEmbeddedEditorPref, false);
            EditorPrefs.SetString(pathEditorPref, path);
        }

        private static string GetOptionalSetting(string name)
        {
            return Environment.GetEnvironmentVariable(name)?.Trim() ?? string.Empty;
        }

        private static string GetStringSetting(string name, string fallback)
        {
            string value = GetOptionalSetting(name);
            return string.IsNullOrWhiteSpace(value) ? fallback : value;
        }

        private static int GetIntSetting(string name, int fallback)
        {
            string raw = GetOptionalSetting(name);
            if (string.IsNullOrWhiteSpace(raw))
            {
                return fallback;
            }

            if (int.TryParse(raw, out int parsed) && parsed > 0)
            {
                return parsed;
            }

            throw new InvalidOperationException(
                $"Environment variable '{name}' must be a positive integer. Received '{raw}'.");
        }

        private static string RequireSetting(string name)
        {
            string value = GetOptionalSetting(name);
            if (!string.IsNullOrWhiteSpace(value))
            {
                return value;
            }

            throw new InvalidOperationException(
                $"Environment variable '{name}' is required when using a custom Android keystore.");
        }
    }
}
