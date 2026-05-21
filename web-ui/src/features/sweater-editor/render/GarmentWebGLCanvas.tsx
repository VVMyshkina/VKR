import { useEffect, useRef } from "react";
import * as THREE from "three";
import type { GarmentRenderModel, MaterialKey, SweaterPart, YarnProfile } from "../model/types";

// Legacy WebGL canvas. Файл оставлен как историческая первая итерация renderer'а;
// актуальный редактор использует SweaterWebGLCanvas.tsx с тканевой текстурой,
// мягким светом, fallback'ом и вращением общей модели.

// ── materialKey → SweaterPart mapping ────────────────────────────────────────

const PART_BY_MATERIAL: Record<MaterialKey, SweaterPart | null> = {
  "body-front": "body",
  "body-back": "body",
  "body-side": "body",
  "sleeve-near": "sleeves",
  "sleeve-far": "sleeves",
  cuff: "sleeves",
  collar: "collar",
  "collar-interior": "collar",
};

// ── component ─────────────────────────────────────────────────────────────────

interface GarmentWebGLCanvasProps {
  model: GarmentRenderModel;
  primaryColor: string;
  yarn: YarnProfile;
  onSelectPart: (part: SweaterPart) => void;
}

export function GarmentWebGLCanvas({
  model,
  primaryColor,
  yarn,
  onSelectPart,
}: GarmentWebGLCanvasProps) {
  const mountRef = useRef<HTMLDivElement>(null);

  // Stable refs for renderer, scene, camera, meshes and raycaster
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const meshesRef = useRef<THREE.Mesh[]>([]);
  const rafRef = useRef<number>(0);

  // ── initialise renderer / scene / lights (once per mount) ──────────────────
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const w = container.clientWidth || 980;
    const h = container.clientHeight || 780;

    // Renderer
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(w, h);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = false;
    container.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    // Scene
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xf2f0ed);
    sceneRef.current = scene;

    // Camera (placeholder aspect; updated in ResizeObserver)
    const camera = new THREE.PerspectiveCamera(42, w / h, 0.01, 200);
    cameraRef.current = camera;

    // Lights (fixed in world space — physically correct)
    const ambient = new THREE.AmbientLight(0xffffff, 0.55);
    scene.add(ambient);

    const key = new THREE.DirectionalLight(0xfffaf0, 1.4);
    key.position.set(-3, 5, 8);
    scene.add(key);

    const fill = new THREE.DirectionalLight(0xe8f0ff, 0.55);
    fill.position.set(4, 0, 2);
    scene.add(fill);

    const rim = new THREE.DirectionalLight(0xfff0e8, 0.3);
    rim.position.set(0, -3, -5);
    scene.add(rim);

    // Render loop
    let animId = 0;
    const animate = () => {
      animId = requestAnimationFrame(animate);
      renderer.render(scene, camera);
    };
    animate();
    rafRef.current = animId;

    // Resize observer
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width, height } = entry.contentRect;
        if (width === 0 || height === 0) continue;
        renderer.setSize(width, height);
        camera.aspect = width / height;
        camera.updateProjectionMatrix();
      }
    });
    ro.observe(container);

    return () => {
      cancelAnimationFrame(animId);
      ro.disconnect();
      renderer.dispose();
      container.removeChild(renderer.domElement);
      rendererRef.current = null;
      sceneRef.current = null;
      cameraRef.current = null;
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // ── rebuild meshes on model / color / yarn change ───────────────────────────
  useEffect(() => {
    const scene = sceneRef.current;
    const camera = cameraRef.current;
    if (!scene || !camera) return;

    // Remove previous meshes
    for (const mesh of meshesRef.current) {
      scene.remove(mesh);
      mesh.geometry.dispose();
      if (Array.isArray(mesh.material)) {
        mesh.material.forEach((m) => m.dispose());
      } else {
        mesh.material.dispose();
      }
    }
    meshesRef.current = [];

    // Build material for this yarn + colour
    function makeMaterial(key: MaterialKey): THREE.MeshPhysicalMaterial {
      // Darken back-facing and far surfaces slightly for depth cue
      const darken =
        key === "body-back" || key === "sleeve-far" || key === "collar-interior"
          ? 0.72
          : 1.0;
      const col = new THREE.Color(primaryColor).multiplyScalar(darken);

      return new THREE.MeshPhysicalMaterial({
        color: col,
        roughness: 0.55 + (1 - yarn.stiffness) * 0.35,
        metalness: 0.0,
        sheen: 0.6 + yarn.fuzz * 0.4,
        sheenRoughness: 0.7 + yarn.fuzz * 0.2,
        sheenColor: new THREE.Color(primaryColor).multiplyScalar(1.15 * darken),
        side: THREE.DoubleSide, // body-back visible in 3/4 views
      });
    }

    // Create a mesh per surface
    const newMeshes: THREE.Mesh[] = [];
    for (const surface of model.surfaces) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(surface.vertices, 3));
      geo.setAttribute("normal", new THREE.BufferAttribute(surface.normals, 3));
      geo.setAttribute("uv", new THREE.BufferAttribute(surface.uvs, 2));
      geo.setIndex(new THREE.BufferAttribute(surface.indices, 1));

      const mat = makeMaterial(surface.materialKey);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.userData["materialKey"] = surface.materialKey;
      mesh.renderOrder = surface.layer;
      scene.add(mesh);
      newMeshes.push(mesh);
    }
    meshesRef.current = newMeshes;

    // Position camera
    const cam = model.camera;
    camera.fov = cam.fovDeg;
    camera.position.set(cam.position[0], cam.position[1], cam.position[2]);
    camera.lookAt(cam.target[0], cam.target[1], cam.target[2]);
    camera.updateProjectionMatrix();
  }, [model, primaryColor, yarn]);

  // ── click → part picking ────────────────────────────────────────────────────
  function handleClick(e: React.MouseEvent<HTMLDivElement>) {
    const container = mountRef.current;
    const camera = cameraRef.current;
    if (!container || !camera || meshesRef.current.length === 0) return;

    const rect = container.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -((e.clientY - rect.top) / rect.height) * 2 + 1,
    );

    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(ndc, camera);
    const hits = raycaster.intersectObjects(meshesRef.current);

    if (hits.length > 0) {
      const key = hits[0].object.userData["materialKey"] as MaterialKey;
      const part = PART_BY_MATERIAL[key];
      if (part) onSelectPart(part);
    }
  }

  return (
    <div
      ref={mountRef}
      onClick={handleClick}
      style={{
        width: "100%",
        height: "100%",
        // Fall-back when the parent grid row has no explicit height
        // (e.g. single-column layout at narrow viewports)
        minHeight: "680px",
        cursor: "pointer",
        display: "block",
      }}
    />
  );
}
