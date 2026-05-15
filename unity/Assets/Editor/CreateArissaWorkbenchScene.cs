using System.IO;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.SceneManagement;

namespace Arissa.UnityClient.Editor
{
    public static class CreateArissaWorkbenchScene
    {
        private const string SceneDirectory = "Assets/Scenes";
        private const string ScenePath = SceneDirectory + "/Workbench.unity";

        public static void EnsureScene()
        {
            if (!AssetDatabase.IsValidFolder(SceneDirectory))
            {
                Directory.CreateDirectory(Path.Combine(Directory.GetCurrentDirectory(), "Assets", "Scenes"));
                AssetDatabase.Refresh();
            }

            if (File.Exists(Path.Combine(Directory.GetCurrentDirectory(), ScenePath.Replace('/', Path.DirectorySeparatorChar))))
            {
                EnsureBuildSettings();
                return;
            }

            Scene scene = EditorSceneManager.NewScene(NewSceneSetup.DefaultGameObjects, NewSceneMode.Single);

            GameObject workbench = new GameObject("Workbench");
            workbench.AddComponent<ArissaBridgeClient>();
            workbench.AddComponent<ArissaTerminalSessionController>();
            workbench.AddComponent<QuestNativeSpeechBridge>();
            workbench.AddComponent<SpatialWorkbenchLayout>();
            workbench.AddComponent<ArissaTerminalSceneBinder>();

            EditorSceneManager.SaveScene(scene, ScenePath);
            AssetDatabase.Refresh();
            EnsureBuildSettings();

            Debug.Log($"Arissa Workbench scene created: {ScenePath}");
        }

        private static void EnsureBuildSettings()
        {
            EditorBuildSettings.scenes = new[]
            {
                new EditorBuildSettingsScene(ScenePath, true),
            };
        }
    }
}
