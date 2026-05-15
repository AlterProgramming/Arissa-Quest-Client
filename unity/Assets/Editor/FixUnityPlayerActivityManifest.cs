using System.IO;
using System.Xml;
using UnityEditor.Android;
using UnityEngine;

namespace Arissa.UnityClient.Editor
{
    public sealed class FixUnityPlayerActivityManifest : IPostGenerateGradleAndroidProject
    {
        private const string TargetActivity = "com.unity3d.player.UnityPlayerGameActivity";

        public int callbackOrder => 1000;

        public void OnPostGenerateGradleAndroidProject(string path)
        {
            string manifestPath = Path.Combine(path, "src", "main", "AndroidManifest.xml");
            if (!File.Exists(manifestPath))
            {
                Debug.LogWarning($"Arissa manifest patch skipped; manifest missing at {manifestPath}");
                return;
            }

            XmlDocument document = new XmlDocument();
            document.Load(manifestPath);

            XmlNamespaceManager namespaces = new XmlNamespaceManager(document.NameTable);
            namespaces.AddNamespace("android", "http://schemas.android.com/apk/res/android");

            XmlNode activityNode = document.SelectSingleNode(
                $"/manifest/application/activity[@android:name='{TargetActivity}']",
                namespaces);

            if (activityNode is not XmlElement activityElement)
            {
                Debug.LogWarning($"Arissa manifest patch skipped; {TargetActivity} was not found.");
                return;
            }

            SetAndroidAttribute(activityElement, "enabled", "true");
            SetAndroidAttribute(activityElement, "exported", "true");
            SetAndroidAttribute(activityElement, "hardwareAccelerated", "true");
            SetAndroidAttribute(activityElement, "theme", "@style/BaseUnityGameActivityTheme");

            document.Save(manifestPath);
            Debug.Log($"Arissa manifest patch applied: {manifestPath}");
        }

        private static void SetAndroidAttribute(XmlElement element, string localName, string value)
        {
            const string androidNamespace = "http://schemas.android.com/apk/res/android";
            XmlAttribute attribute = element.GetAttributeNode(localName, androidNamespace)
                ?? element.OwnerDocument.CreateAttribute("android", localName, androidNamespace);

            attribute.Value = value;
            if (attribute.OwnerElement == null)
            {
                element.Attributes.Append(attribute);
            }
        }
    }
}
