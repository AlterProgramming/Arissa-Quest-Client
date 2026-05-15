using System;
using System.Collections.Generic;
using UnityEngine;

namespace Arissa.UnityClient
{
    public sealed class SpatialWorkbenchLayout : MonoBehaviour
    {
        [Serializable]
        public sealed class DockPoint
        {
            public string id;
            public Transform anchor;
        }

        [SerializeField] private DockPoint[] leftRail = Array.Empty<DockPoint>();
        [SerializeField] private DockPoint[] centerLane = Array.Empty<DockPoint>();
        [SerializeField] private DockPoint[] rightRail = Array.Empty<DockPoint>();
        [SerializeField] private float snapSpeed = 12f;

        private readonly Dictionary<Transform, Pose> activeTargets = new Dictionary<Transform, Pose>();

        public void SnapLeft(Transform panel, int slot = 0)
        {
            Snap(panel, leftRail, slot);
        }

        public void SnapCenter(Transform panel, int slot = 0)
        {
            Snap(panel, centerLane, slot);
        }

        public void SnapRight(Transform panel, int slot = 0)
        {
            Snap(panel, rightRail, slot);
        }

        public void FocusCenter(Transform panel)
        {
            SnapCenter(panel);
            panel.localScale = Vector3.one * 1.08f;
        }

        public void ReleasePanel(Transform panel)
        {
            activeTargets.Remove(panel);
            panel.localScale = Vector3.one;
        }

        private void Update()
        {
            if (activeTargets.Count == 0)
            {
                return;
            }

            List<Transform> panels = new List<Transform>(activeTargets.Keys);
            foreach (Transform panel in panels)
            {
                if (panel == null)
                {
                    activeTargets.Remove(panel);
                    continue;
                }

                Pose target = activeTargets[panel];
                panel.position = Vector3.Lerp(panel.position, target.position, Time.deltaTime * snapSpeed);
                panel.rotation = Quaternion.Slerp(panel.rotation, target.rotation, Time.deltaTime * snapSpeed);
            }
        }

        private void Snap(Transform panel, DockPoint[] rail, int slot)
        {
            if (panel == null || rail.Length == 0)
            {
                return;
            }

            int index = Mathf.Clamp(slot, 0, rail.Length - 1);
            Transform anchor = rail[index].anchor;
            if (anchor == null)
            {
                return;
            }

            panel.localScale = Vector3.one;
            activeTargets[panel] = new Pose(anchor.position, anchor.rotation);
        }
    }
}
