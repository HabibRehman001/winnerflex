import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import {
  ContactShadows,
  Edges,
  OrbitControls,
  PointerLockControls,
  SoftShadows,
  useGLTF,
} from "@react-three/drei";
import {
  Suspense,
  useEffect,
  useMemo,
  useRef,
  type MutableRefObject,
} from "react";
import * as THREE from "three";
import { pbrFromFinish } from "@studiocad/drawing";
import {
  handleLocalCentreMm,
  resolveDoorFront,
  resolveDoorFrontColor,
  resolveHandle,
} from "./articleOptions.js";
import { roomBounds } from "./demoKitchen.js";
import {
  createDefaultRoomFinishes,
  floorTilePlanPolygon,
  isFloorTile,
  wallFinish,
  wallTileElevationPolygon,
} from "./finishes.js";
import {
  DEFAULT_LIGHT_COLOR,
  effectiveFixtureIntensity,
  isLightFixtureKind,
  resolveLightColor,
} from "./lighting.js";
import {
  isOpeningKind,
  openingPiercesWall,
  openingRevealMm,
  openingsOnWall,
  openingSillDepthMm,
  openingWallInterval,
  wallPierceHoles,
} from "./openings.js";
import { useEditStore } from "./editStore.js";
import { resolveBrandingLogoSrc } from "./printSheets.js";
import { useShellModulesStore } from "./shellModulesStore.js";
import {
  installKindStroke,
  pipeMediaStroke,
  resolveInstallMount,
  resolveInstallWorldPos,
} from "./install.js";
import {
  isCornerCabinetLike,
  isFreestandingForIslandRun,
} from "./cabinetRunTools.js";
import {
  isCoveringKind,
  isCoveringRun,
  wallFeatureDrawSpans,
} from "./covering.js";
import {
  addFloorCeilingObjectAt,
  addInstallSymbolAt,
  isIdSelected,
  placeCornerCabinetAt,
  placeIslandRunAt,
  setSelectedId,
  useCadScene,
} from "./sceneStore.js";
import type {
  CadScene,
  InstallSymbol,
  PipeRun,
  SceneObject,
  TileArea,
  Wall,
  WallFeature,
} from "./sceneTypes.js";
import {
  buildCeilingHeightfield,
  ceilingCornerHeights,
  ceilingUsesHeightfield,
  isFloorCeilingKind,
} from "./slopingCeiling.js";
import { getRoomBoundary } from "./roomBoundary.js";
import {
  cutoutPlanCue,
  edgeProfileCueEdges,
  sideboardWorldBox,
  waterfallWorldBox,
  worktopEdgeSegment,
} from "./worktop.js";
import {
  getLightingRecipe,
  kelvinToHex,
  LIGHTING_PRESET_LABELS,
  lightingMood,
  pbrForKind,
  usePerspectiveStore,
  VR_EYE_HEIGHT_MM,
  VR_SOFT_COLLISION_PAD_MM,
  type VisibilityFlags,
} from "./perspectiveStore.js";
import { sampleCameraPath } from "./cameraPath.js";

/** Scene mm → Three.js meters. Plan XY → Three XZ; scene Z-up → Three Y-up. */
const MM = 0.001;
const SELECT = "#c45c26";
/** VR eye height in metres (~1600 mm). */
const VR_EYE_Y = VR_EYE_HEIGHT_MM * MM;
/** Soft room-bound padding in metres. */
const VR_SOFT_PAD = VR_SOFT_COLLISION_PAD_MM * MM;
/** Walk speed (m/s) while holding WASD. */
const VR_MOVE_SPEED = 2.4;

function materialFor(kind: SceneObject["kind"], color?: string) {
  const { lightingPreset, customProfile } = usePerspectiveStore.getState();
  const recipe = getLightingRecipe(lightingPreset, customProfile);
  return pbrForKind(
    kind,
    lightingMood(lightingPreset),
    color,
    recipe.envIntensity,
  );
}

/**
 * Ceiling underside mesh. Uses a heightfield when flat height zones exist
 * and/or slopingCeiling is pitched so region heights are visible in 3D
 * (Wave 13 · W13-D). Falls back to a 4-corner quad for plain pitched rooms.
 */
function SlopingCeilingMesh({
  scene,
  color,
  roughness,
  metalness,
  envMapIntensity,
}: {
  scene: CadScene;
  color: string;
  roughness: number;
  metalness: number;
  envMapIntensity: number;
}) {
  const geometry = useMemo(() => {
    const geo = new THREE.BufferGeometry();
    if ((scene.ceilingHeightZones ?? []).length > 0) {
      const field = buildCeilingHeightfield(scene, 20);
      const meters = new Float32Array(field.positions.length);
      for (let i = 0; i < field.positions.length; i++) {
        meters[i] = field.positions[i]! * MM;
      }
      geo.setAttribute("position", new THREE.BufferAttribute(meters, 3));
      geo.setIndex(field.indices);
    } else {
      const c = ceilingCornerHeights(scene);
      const positions = new Float32Array([
        c.minX * MM,
        c.h00 * MM,
        c.minY * MM,
        c.maxX * MM,
        c.h10 * MM,
        c.minY * MM,
        c.maxX * MM,
        c.h11 * MM,
        c.maxY * MM,
        c.minX * MM,
        c.h01 * MM,
        c.maxY * MM,
      ]);
      geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
      geo.setIndex([0, 1, 2, 0, 2, 3]);
    }
    geo.computeVertexNormals();
    return geo;
  }, [scene]);

  useEffect(() => {
    return () => {
      geometry.dispose();
    };
  }, [geometry]);

  return (
    <mesh geometry={geometry} userData={{ cadKind: "ceiling-heightfield" }}>
      <meshStandardMaterial
        color={color}
        roughness={roughness}
        metalness={metalness}
        envMapIntensity={envMapIntensity}
        side={THREE.DoubleSide}
      />
    </mesh>
  );
}

function waitAnimationFrames(count: number): Promise<void> {
  return new Promise((resolve) => {
    let left = Math.max(1, count);
    const tick = () => {
      left -= 1;
      if (left <= 0) resolve();
      else requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}

function objectVisible(obj: SceneObject, vis: VisibilityFlags): boolean {
  if (isLightFixtureKind(obj.kind)) return vis.lights !== false;
  if (isFloorCeilingKind(obj.kind)) return true;
  if (obj.kind === "cabinet" || obj.kind === "island") return vis.cabinets;
  if (obj.kind === "worktop") return vis.cabinets;
  if (obj.kind === "appliance" || obj.kind === "hood") return vis.appliances;
  if (
    obj.kind === "door" ||
    obj.kind === "window" ||
    obj.kind === "niche" ||
    obj.kind === "annotation" ||
    obj.kind === "mesh" ||
    obj.kind === "decor"
  ) {
    return vis.decorativeItems;
  }
  if (
    obj.kind === "plinth" ||
    obj.kind === "skirting" ||
    obj.kind === "filler" ||
    obj.kind === "cornice" ||
    obj.kind === "lightPelmet" ||
    obj.kind === "other" ||
    /filler|plinth|skirting|toe.?kick|cornice|pelmet/i.test(obj.name)
  ) {
    return vis.fillerStrips;
  }
  return true;
}

function downloadDataUrl(dataUrl: string, filename: string) {
  const a = document.createElement("a");
  a.href = dataUrl;
  a.download = filename;
  a.click();
}

function SelectableBox({
  id,
  size,
  position,
  selected,
  color,
  roughness,
  metalness,
  envMapIntensity = 1,
  emissive = "#000000",
  emissiveIntensity = 0,
  withCounter,
}: {
  id: string;
  size: [number, number, number];
  position: [number, number, number];
  selected: boolean;
  color: string;
  roughness: number;
  metalness: number;
  envMapIntensity?: number;
  emissive?: string;
  emissiveIntensity?: number;
  withCounter?: boolean;
}) {
  const onSelect = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    setSelectedId(id);
  };

  const [w, h, d] = size;
  const counterH = 0.036;

  return (
    <group position={position}>
      <mesh castShadow receiveShadow onClick={onSelect}>
        <boxGeometry args={size} />
        <meshStandardMaterial
          color={selected ? "#e8c4a8" : color}
          roughness={roughness}
          metalness={metalness}
          envMapIntensity={envMapIntensity}
          emissive={selected ? "#000000" : emissive}
          emissiveIntensity={selected ? 0 : emissiveIntensity}
        />
        {selected ? <Edges threshold={15} color={SELECT} /> : null}
      </mesh>
      {withCounter ? (
        <mesh
          castShadow
          receiveShadow
          position={[0, h / 2 + counterH / 2, 0]}
          onClick={onSelect}
        >
          <boxGeometry args={[w + 0.01, counterH, d + 0.01]} />
          <meshStandardMaterial
            color={selected ? "#b07040" : "#6e757c"}
            roughness={0.32}
            metalness={0.18}
            envMapIntensity={envMapIntensity}
          />
          {selected ? <Edges threshold={15} color={SELECT} /> : null}
        </mesh>
      ) : null}
    </group>
  );
}

/**
 * Imported glTF/GLB décor — seats the asset so its AABB min corner aligns with
 * the plan footprint origin (mm → metres).
 */
function ImportedGltfMesh({
  obj,
  selected,
}: {
  obj: SceneObject;
  selected: boolean;
}) {
  const url = obj.gltfUrl!;
  const companions = obj.gltfCompanionUrls;
  const { scene: gltfScene } = useGLTF(
    url,
    undefined,
    undefined,
    companions
      ? (loader) => {
          loader.manager.setURLModifier((requestUrl) => {
            const name =
              requestUrl.split(/[/\\]/).pop()?.split("?")[0] ?? requestUrl;
            return companions[name] ?? requestUrl;
          });
        }
      : undefined,
  );
  const root = useMemo(() => {
    const clone = gltfScene.clone(true);
    clone.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
      }
    });
    return clone;
  }, [gltfScene]);

  const offset = obj.gltfOriginOffset ?? { x: 0, y: 0, z: 0 };
  const rad = (-obj.rotYDeg * Math.PI) / 180;

  const onSelect = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    setSelectedId(obj.id);
  };

  return (
    <group
      position={[obj.x * MM, obj.z * MM, obj.y * MM]}
      rotation={[0, rad, 0]}
      onClick={onSelect}
    >
      <group position={[-offset.x, -offset.y, -offset.z]}>
        <primitive object={root} />
      </group>
      {selected ? (
        <mesh
          position={[
            (obj.width * MM) / 2,
            (obj.height * MM) / 2,
            (obj.depth * MM) / 2,
          ]}
        >
          <boxGeometry
            args={[obj.width * MM, obj.height * MM, obj.depth * MM]}
          />
          <meshBasicMaterial
            color={SELECT}
            wireframe
            transparent
            opacity={0.85}
          />
        </mesh>
      ) : null}
    </group>
  );
}

/**
 * Worktop with CSG-free holes: THREE.Shape + Path holes → ExtrudeGeometry.
 * Joint seams drawn as thin dark strips on the top face.
 */
function WorktopMesh({
  obj,
  selected,
}: {
  obj: SceneObject;
  selected: boolean;
}) {
  const lightingPreset = usePerspectiveStore((s) => s.lightingPreset);
  const mat = useMemo(
    () => materialFor("worktop", obj.color),
    [obj.color, lightingPreset],
  );
  const thickness = Math.max(obj.height, 1) * MM;

  const geometry = useMemo(() => {
    const outline =
      obj.outline && obj.outline.length >= 3
        ? obj.outline
        : [
            { x: obj.x, y: obj.y },
            { x: obj.x + obj.width, y: obj.y },
            { x: obj.x + obj.width, y: obj.y + obj.depth },
            { x: obj.x, y: obj.y + obj.depth },
          ];
    const shape = new THREE.Shape();
    // Shape in XY; negate plan-Y so rotateX(-90°) maps to +Z plan depth.
    const toLocal = (p: { x: number; y: number }) => ({
      x: (p.x - obj.x) * MM,
      y: -(p.y - obj.y) * MM,
    });
    const first = toLocal(outline[0]!);
    shape.moveTo(first.x, first.y);
    for (let i = 1; i < outline.length; i++) {
      const p = toLocal(outline[i]!);
      shape.lineTo(p.x, p.y);
    }
    shape.closePath();

    for (const c of obj.cutouts ?? []) {
      const hole = new THREE.Path();
      const x0 = (c.minX - obj.x) * MM;
      const x1 = (c.maxX - obj.x) * MM;
      const y0 = -(c.minY - obj.y) * MM;
      const y1 = -(c.maxY - obj.y) * MM;
      hole.moveTo(x0, y0);
      hole.lineTo(x1, y0);
      hole.lineTo(x1, y1);
      hole.lineTo(x0, y1);
      hole.closePath();
      shape.holes.push(hole);
    }

    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: thickness,
      bevelEnabled: false,
      steps: 1,
    });
    geo.rotateX(-Math.PI / 2);
    geo.computeVertexNormals();
    return geo;
  }, [
    obj.x,
    obj.y,
    obj.width,
    obj.depth,
    obj.height,
    obj.outline,
    obj.cutouts,
    thickness,
  ]);

  useEffect(() => {
    return () => {
      geometry.dispose();
    };
  }, [geometry]);

  const onSelect = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    setSelectedId(obj.id);
  };

  return (
    <group position={[obj.x * MM, obj.z * MM, obj.y * MM]}>
      <mesh
        castShadow
        receiveShadow
        geometry={geometry}
        onClick={onSelect}
      >
        <meshStandardMaterial
          color={selected ? "#e8c4a8" : mat.color}
          roughness={mat.roughness}
          metalness={mat.metalness}
          envMapIntensity={mat.envMapIntensity}
          emissive={selected ? "#000000" : mat.emissive}
          emissiveIntensity={selected ? 0 : mat.emissiveIntensity}
          side={THREE.DoubleSide}
        />
        {selected ? <Edges threshold={15} color={SELECT} /> : null}
      </mesh>
      {/* Darker hole-floor decals + library cues (visual depth without CSG). */}
      {(obj.cutouts ?? []).map((c) => {
        const cw = Math.max(1, c.maxX - c.minX) * MM;
        const cd = Math.max(1, c.maxY - c.minY) * MM;
        const cx = (c.minX + c.maxX) / 2 - obj.x;
        const cz = (c.minY + c.maxY) / 2 - obj.y;
        const cue = cutoutPlanCue(c);
        const rimColor = c.purpose === "Sink" ? "#4a90a8" : "#c07838";
        const insetW = cue.inset
          ? Math.max(1, cue.inset.maxX - cue.inset.minX) * MM
          : 0;
        const insetD = cue.inset
          ? Math.max(1, cue.inset.maxY - cue.inset.minY) * MM
          : 0;
        const frameT = 0.008;
        return (
          <group key={c.id}>
            <mesh
              position={[cx * MM, 0.001, cz * MM]}
              rotation={[-Math.PI / 2, 0, 0]}
              onClick={onSelect}
            >
              <planeGeometry args={[cw, cd]} />
              <meshStandardMaterial
                color={c.purpose === "Sink" ? "#2a3036" : "#1a1e22"}
                roughness={0.85}
                metalness={0.05}
              />
            </mesh>
            {/* Top-face rim frame around the opening. */}
            <mesh position={[cx * MM, thickness + 0.001, (cz * MM) - cd / 2]}>
              <boxGeometry args={[cw + frameT, 0.0016, frameT]} />
              <meshStandardMaterial color={rimColor} roughness={0.5} metalness={0.12} />
            </mesh>
            <mesh position={[cx * MM, thickness + 0.001, (cz * MM) + cd / 2]}>
              <boxGeometry args={[cw + frameT, 0.0016, frameT]} />
              <meshStandardMaterial color={rimColor} roughness={0.5} metalness={0.12} />
            </mesh>
            <mesh position={[(cx * MM) - cw / 2, thickness + 0.001, cz * MM]}>
              <boxGeometry args={[frameT, 0.0016, cd]} />
              <meshStandardMaterial color={rimColor} roughness={0.5} metalness={0.12} />
            </mesh>
            <mesh position={[(cx * MM) + cw / 2, thickness + 0.001, cz * MM]}>
              <boxGeometry args={[frameT, 0.0016, cd]} />
              <meshStandardMaterial color={rimColor} roughness={0.5} metalness={0.12} />
            </mesh>
            {cue.inset ? (
              <mesh
                position={[cx * MM, 0.0014, cz * MM]}
                rotation={[-Math.PI / 2, 0, 0]}
              >
                <planeGeometry args={[insetW, insetD]} />
                <meshStandardMaterial
                  color="#2c3238"
                  roughness={0.7}
                  metalness={0.2}
                  transparent
                  opacity={0.55}
                />
              </mesh>
            ) : null}
            {cue.divider ? (
              <mesh
                position={[cx * MM, 0.0016, cz * MM]}
                rotation={[-Math.PI / 2, 0, 0]}
              >
                <planeGeometry args={[0.006, cd * 0.78]} />
                <meshStandardMaterial
                  color="#7ec4d8"
                  roughness={0.5}
                  metalness={0.1}
                />
              </mesh>
            ) : null}
          </group>
        );
      })}
      {/* Joint seam strips on the top face. */}
      {(obj.joints ?? []).map((j) => {
        const mx = (j.a.x + j.b.x) / 2 - obj.x;
        const mz = (j.a.y + j.b.y) / 2 - obj.y;
        const len = Math.hypot(j.b.x - j.a.x, j.b.y - j.a.y) * MM;
        const ang = -Math.atan2(j.b.y - j.a.y, j.b.x - j.a.x);
        return (
          <mesh
            key={j.id}
            position={[mx * MM, thickness + 0.0008, mz * MM]}
            rotation={[0, ang, 0]}
          >
            <boxGeometry args={[len, 0.0015, 0.008]} />
            <meshStandardMaterial
              color="#3a4048"
              roughness={0.7}
              metalness={0.1}
            />
          </mesh>
        );
      })}
      {/* Linked waterfall vertical slabs (full drop). */}
      {(obj.waterfalls ?? []).map((w) => {
        const box = waterfallWorldBox(obj, w);
        const cx = box.x + box.width / 2 - obj.x;
        const cz = box.y + box.depth / 2 - obj.y;
        const cy = box.z + box.height / 2 - obj.z;
        return (
          <mesh
            key={w.id}
            castShadow
            receiveShadow
            position={[cx * MM, cy * MM, cz * MM]}
            onClick={onSelect}
          >
            <boxGeometry
              args={[box.width * MM, box.height * MM, box.depth * MM]}
            />
            <meshStandardMaterial
              color={selected ? "#e8c4a8" : mat.color}
              roughness={mat.roughness}
              metalness={mat.metalness}
              envMapIntensity={mat.envMapIntensity}
              emissive={selected ? "#000000" : mat.emissive}
              emissiveIntensity={selected ? 0 : mat.emissiveIntensity}
              side={THREE.DoubleSide}
            />
            {selected ? <Edges threshold={15} color={SELECT} /> : null}
          </mesh>
        );
      })}
      {/* Sideboard / dovetail returns (short upstands on top face). */}
      {(obj.sideboards ?? []).map((s) => {
        const box = sideboardWorldBox(obj, s);
        const cx = box.x + box.width / 2 - obj.x;
        const cz = box.y + box.depth / 2 - obj.y;
        const cy = box.z + box.height / 2 - obj.z;
        return (
          <mesh
            key={s.id}
            castShadow
            receiveShadow
            position={[cx * MM, cy * MM, cz * MM]}
            onClick={onSelect}
          >
            <boxGeometry
              args={[box.width * MM, box.height * MM, box.depth * MM]}
            />
            <meshStandardMaterial
              color={
                selected
                  ? "#e8c4a8"
                  : s.dovetail
                    ? "#5a6570"
                    : mat.color
              }
              roughness={mat.roughness}
              metalness={mat.metalness}
              envMapIntensity={mat.envMapIntensity}
              emissive={selected ? "#000000" : mat.emissive}
              emissiveIntensity={selected ? 0 : mat.emissiveIntensity}
              side={THREE.DoubleSide}
            />
            {selected ? <Edges threshold={15} color={SELECT} /> : null}
          </mesh>
        );
      })}
      {/* Edge-profile cues — thin accent strip along profiled edges (not CNC mesh). */}
      {obj.edgeProfile
        ? edgeProfileCueEdges(obj).map((edge) => {
            const seg = worktopEdgeSegment(obj, edge);
            const midX = (seg.a.x + seg.b.x) / 2 - obj.x;
            const midZ = (seg.a.y + seg.b.y) / 2 - obj.y;
            const len = Math.hypot(seg.b.x - seg.a.x, seg.b.y - seg.a.y);
            const detail = Math.max(3, obj.edgeProfile?.detailMm ?? 6);
            const alongX = Math.abs(seg.b.x - seg.a.x) >= Math.abs(seg.b.y - seg.a.y);
            const stripW = alongX ? len : detail;
            const stripD = alongX ? detail : len;
            return (
              <mesh
                key={`edge-profile-${edge}`}
                castShadow={false}
                receiveShadow={false}
                position={[
                  midX * MM,
                  (obj.height + detail * 0.35) * MM,
                  midZ * MM,
                ]}
                onClick={onSelect}
              >
                <boxGeometry
                  args={[stripW * MM, detail * 0.7 * MM, stripD * MM]}
                />
                <meshStandardMaterial
                  color={selected ? "#d4a574" : "#8a9098"}
                  roughness={0.55}
                  metalness={0.15}
                  transparent
                  opacity={0.85}
                  side={THREE.DoubleSide}
                />
              </mesh>
            );
          })
        : null}
    </group>
  );
}

function CabinetHandleMesh({ obj }: { obj: SceneObject }) {
  const handle = resolveHandle(obj);
  if (!handle || handle.style === "none") return null;
  const centre = handleLocalCentreMm(obj, handle);
  const cx = centre.x * MM;
  const cy = centre.y * MM;
  const cz = centre.z * MM;
  const metal = handle.finishColor ?? "#8a9098";
  const vertical =
    handle.position === "left" || handle.position === "right";

  if (handle.style === "knob") {
    const r = ((handle.diameterMm ?? 24) * MM) / 2;
    return (
      <mesh position={[cx, cy, cz]} castShadow>
        <sphereGeometry args={[Math.max(0.008, r), 16, 12]} />
        <meshStandardMaterial color={metal} metalness={0.75} roughness={0.28} />
      </mesh>
    );
  }

  if (handle.style === "integrated") {
    const grooveW = vertical ? 0.01 : Math.max(0.08, obj.width * MM * 0.55);
    const grooveH = vertical ? Math.max(0.08, obj.height * MM * 0.45) : 0.01;
    const grooveD = 0.012;
    return (
      <mesh position={[cx, cy, cz]} castShadow>
        <boxGeometry args={[grooveW, grooveH, grooveD]} />
        <meshStandardMaterial
          color={metal === "#8a9098" ? "#3a3f46" : metal}
          metalness={0.2}
          roughness={0.7}
        />
      </mesh>
    );
  }

  if (handle.style === "cup") {
    const len = (handle.lengthMm ?? 64) * MM;
    const thick = ((handle.diameterMm ?? 20) * MM);
    const cupW = vertical ? thick : Math.min(len, obj.width * MM * 0.45);
    const cupH = vertical ? Math.min(len, obj.height * MM * 0.4) : thick;
    return (
      <mesh position={[cx, cy, cz]} castShadow>
        <boxGeometry args={[cupW, cupH, 0.012]} />
        <meshStandardMaterial color={metal} metalness={0.65} roughness={0.35} />
      </mesh>
    );
  }

  // bar + bow — lengthMm drives grip size when present
  const lenMm =
    handle.lengthMm ??
    (handle.style === "bow" ? 128 : Math.max(60, Math.min(180, (vertical ? obj.height : obj.width) * 0.28)));
  const len = lenMm * MM;
  const thick = handle.style === "bow" ? 0.014 : 0.012;
  const barW = vertical ? thick : Math.min(len, obj.width * MM * 0.85);
  const barH = vertical ? Math.min(len, obj.height * MM * 0.85) : thick;
  const barD = handle.style === "bow" ? 0.018 : 0.014;
  return (
    <mesh position={[cx, cy, cz]} castShadow>
      <boxGeometry args={[barW, barH, barD]} />
      <meshStandardMaterial
        color={metal}
        metalness={handle.style === "bow" ? 0.72 : 0.8}
        roughness={handle.style === "bow" ? 0.3 : 0.25}
      />
    </mesh>
  );
}

function CabinetDoorFrontMesh({ obj }: { obj: SceneObject }) {
  const front = resolveDoorFront(obj);
  if (!front) return null;
  const color = resolveDoorFrontColor(obj);
  const w = obj.width * MM;
  const h = obj.height * MM;
  const thickness = 0.016;
  const z = obj.depth * MM + thickness / 2;
  const isGlass = front.typeId === "glass" || front.typeId === "highgloss";
  const isShaker = front.typeId === "shaker" || front.typeId === "frame";
  const isMatte = front.typeId === "matte";
  const isReeded = front.typeId === "reeded";

  return (
    <group>
      <mesh position={[w / 2, h / 2, z]} castShadow receiveShadow>
        <boxGeometry args={[w * 0.98, h * 0.98, thickness]} />
        <meshStandardMaterial
          color={color}
          roughness={
            isGlass ? 0.12 : isMatte ? 0.92 : isReeded ? 0.7 : 0.55
          }
          metalness={isGlass ? 0.4 : 0.05}
          transparent={front.typeId === "glass"}
          opacity={front.typeId === "glass" ? 0.55 : 1}
        />
      </mesh>
      {isReeded ? (
        <>
          {[-0.28, -0.14, 0, 0.14, 0.28].map((ox) => (
            <mesh
              key={ox}
              position={[w / 2 + w * ox, h / 2, z + thickness * 0.4]}
              castShadow
            >
              <boxGeometry args={[w * 0.04, h * 0.9, thickness * 0.35]} />
              <meshStandardMaterial color={color} roughness={0.75} metalness={0.04} />
            </mesh>
          ))}
        </>
      ) : null}
      {isShaker ? (
        <mesh position={[w / 2, h / 2, z + thickness * 0.35]} castShadow>
          <boxGeometry args={[w * 0.72, h * 0.72, thickness * 0.4]} />
          <meshStandardMaterial
            color={color}
            roughness={0.62}
            metalness={0.04}
          />
        </mesh>
      ) : null}
    </group>
  );
}

const DEFAULT_CORNER_DEPTH_FOR_MESH = 600;

function CornerLFloorCue({
  widthM,
  depthM,
  depthAMm,
  depthBMm,
  color,
}: {
  widthM: number;
  depthM: number;
  depthAMm: number;
  depthBMm: number;
  color: string;
}) {
  const lineObj = useMemo(() => {
    const da = depthAMm * MM;
    const db = depthBMm * MM;
    const pts = [
      new THREE.Vector3(0, 0.008, 0),
      new THREE.Vector3(widthM, 0.008, 0),
      new THREE.Vector3(widthM, 0.008, da),
      new THREE.Vector3(db, 0.008, da),
      new THREE.Vector3(db, 0.008, depthM),
      new THREE.Vector3(0, 0.008, depthM),
      new THREE.Vector3(0, 0.008, 0),
    ];
    const geom = new THREE.BufferGeometry().setFromPoints(pts);
    const mat = new THREE.LineBasicMaterial({ color });
    return new THREE.Line(geom, mat);
  }, [widthM, depthM, depthAMm, depthBMm, color]);
  return <primitive object={lineObj} />;
}

/** Plan-footprint cue under freestanding / island units (Wave 10). */
function IslandFloorCue({
  widthM,
  depthM,
  color,
}: {
  widthM: number;
  depthM: number;
  color: string;
}) {
  const lineObj = useMemo(() => {
    const pts = [
      new THREE.Vector3(0, 0.01, 0),
      new THREE.Vector3(widthM, 0.01, 0),
      new THREE.Vector3(widthM, 0.01, depthM),
      new THREE.Vector3(0, 0.01, depthM),
      new THREE.Vector3(0, 0.01, 0),
    ];
    const geom = new THREE.BufferGeometry().setFromPoints(pts);
    const mat = new THREE.LineDashedMaterial({
      color,
      dashSize: 0.08,
      gapSize: 0.05,
    });
    const line = new THREE.Line(geom, mat);
    line.computeLineDistances();
    return line;
  }, [widthM, depthM, color]);
  return <primitive object={lineObj} />;
}

function BoxObjectMesh({
  obj,
  selected,
  suppressFakeCounter,
}: {
  obj: SceneObject;
  selected: boolean;
  suppressFakeCounter?: boolean;
}) {
  const lightingPreset = usePerspectiveStore((s) => s.lightingPreset);
  const front = resolveDoorFront(obj);
  const mat = useMemo(() => {
    // Veneered cabinet fronts / finish-tinted coverings use live color tint.
    // Door-front selection also drives the carcass/front tint.
    const frontColor = front ? resolveDoorFrontColor(obj) : obj.color;
    const kindForPbr =
      (obj.veneer || front) &&
      (obj.kind === "cabinet" || obj.kind === "island")
        ? "door"
        : obj.kind;
    return materialFor(kindForPbr, frontColor);
  }, [obj.kind, obj.color, obj.veneer, obj.finishId, obj.doorFront, lightingPreset, front]);
  const w = obj.width * MM;
  const h = obj.height * MM;
  const d = obj.depth * MM;
  const rad = (-obj.rotYDeg * Math.PI) / 180;
  const withCounter =
    !suppressFakeCounter &&
    (obj.kind === "cabinet" || obj.kind === "island") &&
    obj.z < 400;
  const showFront =
    (obj.kind === "cabinet" || obj.kind === "island") && Boolean(front);
  const cornerL =
    (obj.kind === "cabinet" || obj.kind === "island") &&
    isCornerCabinetLike(obj) &&
    (obj.outline?.length ?? 0) >= 6;
  const islandCue =
    !cornerL && isFreestandingForIslandRun(obj) && selected;

  // L-corner: two carcass boxes (leg along +X and residual along +Y).
  const depthA = Math.min(DEFAULT_CORNER_DEPTH_FOR_MESH, obj.depth);
  const depthB = Math.min(DEFAULT_CORNER_DEPTH_FOR_MESH, obj.width);

  return (
    <group
      position={[obj.x * MM, obj.z * MM, obj.y * MM]}
      rotation={[0, rad, 0]}
    >
      {cornerL ? (
        <>
          <SelectableBox
            id={obj.id}
            size={[w, h, depthA * MM]}
            position={[w / 2, h / 2, (depthA * MM) / 2]}
            selected={selected}
            color={mat.color}
            roughness={mat.roughness}
            metalness={mat.metalness}
            envMapIntensity={mat.envMapIntensity}
            emissive={mat.emissive}
            emissiveIntensity={mat.emissiveIntensity}
            withCounter={withCounter}
          />
          <SelectableBox
            id={obj.id}
            size={[depthB * MM, h, Math.max(0.02, d - depthA * MM)]}
            position={[
              (depthB * MM) / 2,
              h / 2,
              depthA * MM + Math.max(0.02, d - depthA * MM) / 2,
            ]}
            selected={selected}
            color={mat.color}
            roughness={mat.roughness}
            metalness={mat.metalness}
            envMapIntensity={mat.envMapIntensity}
            emissive={mat.emissive}
            emissiveIntensity={mat.emissiveIntensity}
            withCounter={false}
          />
          <CornerLFloorCue
            widthM={w}
            depthM={d}
            depthAMm={depthA}
            depthBMm={depthB}
            color={selected ? SELECT : "#8a6a3d"}
          />
        </>
      ) : (
        <>
          <SelectableBox
            id={obj.id}
            size={[w, h, d]}
            position={[w / 2, h / 2, d / 2]}
            selected={selected}
            color={mat.color}
            roughness={mat.roughness}
            metalness={mat.metalness}
            envMapIntensity={mat.envMapIntensity}
            emissive={mat.emissive}
            emissiveIntensity={mat.emissiveIntensity}
            withCounter={withCounter}
          />
          {islandCue ? (
            <IslandFloorCue widthM={w} depthM={d} color={SELECT} />
          ) : null}
        </>
      )}
      {showFront && !cornerL ? <CabinetDoorFrontMesh obj={obj} /> : null}
      {obj.kind === "cabinet" || obj.kind === "island" ? (
        <CabinetHandleMesh obj={obj} />
      ) : null}
      {isCoveringKind(obj.kind) && isCoveringRun(obj) ? (
        <mesh position={[w / 2, h * 0.92, 0.004]}>
          <boxGeometry args={[Math.max(0.02, w * 0.98), 0.006, 0.008]} />
          <meshStandardMaterial
            color={selected ? SELECT : "#2a5a7a"}
            roughness={0.45}
            metalness={0.2}
            emissive={selected ? "#3a2010" : "#1a3040"}
            emissiveIntensity={0.35}
          />
        </mesh>
      ) : null}
    </group>
  );
}

function InstallSymbolCue({
  sym,
  walls,
  roomHeightMm,
  selected,
}: {
  sym: InstallSymbol;
  walls: Wall[];
  roomHeightMm: number;
  selected: boolean;
}) {
  const pos = resolveInstallWorldPos(sym, walls);
  const mount = resolveInstallMount(sym);
  const y =
    mount === "ceiling"
      ? Math.max(0.02, (sym.heightMm || roomHeightMm - 20) * MM)
      : mount === "floor"
        ? 0.02
        : Math.max(0.05, sym.heightMm * MM);
  const color = selected ? SELECT : installKindStroke(sym.kind);
  const r = mount === "wall" ? 0.045 : 0.06;
  return (
    <group position={[pos.x * MM, y, pos.y * MM]}>
      <mesh
        rotation={mount === "wall" ? [0, 0, 0] : [-Math.PI / 2, 0, 0]}
        onClick={(e) => {
          e.stopPropagation();
          setSelectedId(sym.id);
        }}
      >
        {mount === "ceiling" ? (
          <boxGeometry args={[r * 1.6, r * 1.6, 0.02]} />
        ) : (
          <cylinderGeometry args={[r, r, 0.02, 20]} />
        )}
        <meshStandardMaterial
          color={color}
          roughness={0.55}
          metalness={0.15}
          emissive={selected ? "#3a2010" : "#000000"}
          emissiveIntensity={selected ? 0.35 : 0}
        />
        {selected ? <Edges threshold={15} color={SELECT} /> : null}
      </mesh>
    </group>
  );
}

function PipeRunCue({
  pipe,
  selected,
}: {
  pipe: PipeRun;
  selected: boolean;
}) {
  const color = selected ? SELECT : pipeMediaStroke(pipe.media);
  const y = Math.max(0.03, pipe.heightMm * MM);
  const radius = Math.max(0.006, (pipe.diameterMm * MM) / 2);
  const segs = [];
  for (let i = 1; i < pipe.points.length; i++) {
    const a = pipe.points[i - 1]!;
    const b = pipe.points[i]!;
    const dx = (b.x - a.x) * MM;
    const dz = (b.y - a.y) * MM;
    const len = Math.hypot(dx, dz);
    if (len < 1e-4) continue;
    const midX = ((a.x + b.x) / 2) * MM;
    const midZ = ((a.y + b.y) / 2) * MM;
    const angle = Math.atan2(dx, dz);
    segs.push(
      <mesh
        key={`${pipe.id}-seg-${i}`}
        position={[midX, y, midZ]}
        rotation={[0, angle, Math.PI / 2]}
        onClick={(e) => {
          e.stopPropagation();
          setSelectedId(pipe.id);
        }}
      >
        <cylinderGeometry args={[radius, radius, len, 10]} />
        <meshStandardMaterial
          color={color}
          roughness={0.4}
          metalness={0.35}
        />
        {selected ? <Edges threshold={15} color={SELECT} /> : null}
      </mesh>,
    );
  }
  return <group>{segs}</group>;
}

function LightFixtureMesh({
  obj,
  selected,
}: {
  obj: SceneObject;
  selected: boolean;
}) {
  const lightingPreset = usePerspectiveStore((s) => s.lightingPreset);
  const mat = useMemo(
    () => materialFor(obj.kind, resolveLightColor(obj)),
    [obj.kind, obj.lightColor, obj.lightColorTemp, obj.color, lightingPreset],
  );
  const w = obj.width * MM;
  const h = Math.max(obj.height, 8) * MM;
  const d = obj.depth * MM;
  const rad = (-obj.rotYDeg * Math.PI) / 180;
  const disc =
    obj.kind === "ceilingLight" ||
    obj.kind === "spotLight" ||
    obj.kind === "vitrineLight";

  return (
    <group
      position={[obj.x * MM, obj.z * MM, obj.y * MM]}
      rotation={[0, rad, 0]}
    >
      {disc ? (
        <mesh
          castShadow={false}
          position={[w / 2, h / 2, d / 2]}
          rotation={[Math.PI / 2, 0, 0]}
          onClick={(e) => {
            e.stopPropagation();
            setSelectedId(obj.id);
          }}
        >
          <cylinderGeometry args={[Math.min(w, d) / 2, Math.min(w, d) / 2, h, 24]} />
          <meshStandardMaterial
            color={selected ? "#e8c4a8" : mat.color}
            roughness={mat.roughness}
            metalness={mat.metalness}
            envMapIntensity={mat.envMapIntensity}
            emissive={selected ? "#000000" : mat.emissive}
            emissiveIntensity={selected ? 0 : mat.emissiveIntensity}
          />
          {selected ? <Edges threshold={15} color={SELECT} /> : null}
        </mesh>
      ) : (
        <SelectableBox
          id={obj.id}
          size={[w, h, d]}
          position={[w / 2, h / 2, d / 2]}
          selected={selected}
          color={mat.color}
          roughness={mat.roughness}
          metalness={mat.metalness}
          envMapIntensity={mat.envMapIntensity}
          emissive={mat.emissive}
          emissiveIntensity={mat.emissiveIntensity}
        />
      )}
    </group>
  );
}

function SceneObjectMesh({
  obj,
  selected,
  suppressFakeCounter,
}: {
  obj: SceneObject;
  selected: boolean;
  /** When real worktops exist, skip the decorative counter slab. */
  suppressFakeCounter?: boolean;
}) {
  if (obj.kind === "mesh" && obj.gltfUrl) {
    return (
      <Suspense fallback={null}>
        <ImportedGltfMesh obj={obj} selected={selected} />
      </Suspense>
    );
  }

  if (obj.kind === "worktop") {
    return <WorktopMesh obj={obj} selected={selected} />;
  }

  if (isLightFixtureKind(obj.kind)) {
    return <LightFixtureMesh obj={obj} selected={selected} />;
  }

  if (isOpeningKind(obj.kind)) {
    return <OpeningMesh obj={obj} selected={selected} />;
  }

  return (
    <BoxObjectMesh
      obj={obj}
      selected={selected}
      suppressFakeCounter={suppressFakeCounter}
    />
  );
}

function WallMesh({
  wall,
  selected,
  objects,
  finishColorHex,
  finishRoughness,
  finishMetalness,
}: {
  wall: Wall;
  selected: boolean;
  objects: SceneObject[];
  finishColorHex?: string;
  finishRoughness?: number;
  finishMetalness?: number;
}) {
  const lightingPreset = usePerspectiveStore((s) => s.lightingPreset);
  const customProfile = usePerspectiveStore((s) => s.customProfile);
  const recipe = useMemo(
    () => getLightingRecipe(lightingPreset, customProfile),
    [lightingPreset, customProfile],
  );
  const dx = wall.end.x - wall.start.x;
  const dy = wall.end.y - wall.start.y;
  const lenMm = Math.hypot(dx, dy);
  const thick = wall.thickness * MM;
  const ang = -Math.atan2(dy, dx);
  const mood = lightingMood(lightingPreset);

  const openings = useMemo(
    () => openingsOnWall(objects, wall.id),
    [objects, wall.id],
  );

  const holes = useMemo(
    () => wallPierceHoles(wall, objects),
    [wall, objects],
  );

  const geometry = useMemo(() => {
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.lineTo(lenMm, 0);
    shape.lineTo(lenMm, wall.height);
    shape.lineTo(0, wall.height);
    shape.closePath();

    for (const h of holes) {
      const t0 = Math.max(0, Math.min(lenMm, h.t0));
      const t1 = Math.max(0, Math.min(lenMm, h.t1));
      const z0 = Math.max(0, Math.min(wall.height, h.z0));
      const z1 = Math.max(0, Math.min(wall.height, h.z1));
      if (t1 - t0 < 1 || z1 - z0 < 1) continue;
      const hole = new THREE.Path();
      hole.moveTo(t0, z0);
      hole.lineTo(t1, z0);
      hole.lineTo(t1, z1);
      hole.lineTo(t0, z1);
      hole.closePath();
      shape.holes.push(hole);
    }

    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: wall.thickness,
      bevelEnabled: false,
      steps: 1,
    });
    // Shape XY (along-wall, up) → extrude +Z (thickness). Map to Three X/Y/Z.
    geo.scale(MM, MM, MM);
    geo.translate(0, 0, -thick / 2);
    geo.computeVertexNormals();
    return geo;
  }, [lenMm, wall.height, wall.thickness, thick, holes]);

  useEffect(() => {
    return () => {
      geometry.dispose();
    };
  }, [geometry]);

  const onSelect = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    setSelectedId(wall.id);
  };

  return (
    <group
      position={[wall.start.x * MM, 0, wall.start.y * MM]}
      rotation={[0, ang, 0]}
    >
      <mesh
        castShadow
        receiveShadow
        geometry={geometry}
        onClick={onSelect}
      >
        <meshStandardMaterial
          color={
            selected
              ? "#e8c4a8"
              : finishColorHex ?? recipe.wallColor
          }
          roughness={
            finishRoughness ?? (mood === "night" ? 0.82 : 0.94)
          }
          metalness={finishMetalness ?? 0}
          envMapIntensity={recipe.envIntensity * 0.35}
          // Double-sided so cutaway edges / orbit angles don't flash hollow.
          side={THREE.DoubleSide}
        />
        {selected ? <Edges threshold={15} color={SELECT} /> : null}
      </mesh>
      {/* Niche recesses that do not fully pierce — inset dark boxes. */}
      {openings
        .filter(
          (o) =>
            o.kind === "niche" &&
            o.wallId === wall.id &&
            !openingPiercesWall(o, wall),
        )
        .map((o) => {
          const { t0, t1 } = openingWallInterval(wall, o);
          const w = Math.max(1, t1 - t0) * MM;
          const h = o.height * MM;
          const d = Math.min(o.depth, wall.thickness) * MM;
          const cx = ((t0 + t1) / 2) * MM;
          const cy = (o.z + o.height / 2) * MM;
          return (
            <mesh
              key={`niche-recess-${o.id}`}
              position={[cx, cy, thick / 2 - d / 2]}
              onClick={(e) => {
                e.stopPropagation();
                setSelectedId(o.id);
              }}
            >
              <boxGeometry args={[w, h, d]} />
              <meshStandardMaterial
                color="#6a5a40"
                roughness={0.9}
                metalness={0.02}
                side={THREE.DoubleSide}
              />
            </mesh>
          );
        })}
    </group>
  );
}

/** Tile / splash slab on a wall face (rect or free-draw polygon). */
function TileAreaMesh({
  tile,
  wall,
  selected,
}: {
  tile: TileArea;
  wall: Wall;
  selected: boolean;
}) {
  const lightingPreset = usePerspectiveStore((s) => s.lightingPreset);
  const customProfile = usePerspectiveStore((s) => s.customProfile);
  const recipe = useMemo(
    () => getLightingRecipe(lightingPreset, customProfile),
    [lightingPreset, customProfile],
  );
  const pbr = useMemo(() => pbrFromFinish(tile.finish), [tile.finish]);
  const dx = wall.end.x - wall.start.x;
  const dy = wall.end.y - wall.start.y;
  const ang = -Math.atan2(dy, dx);
  const thick = wall.thickness * MM;
  const d = Math.max(0.004, tile.depthMm * MM);
  const poly = tile.polygon && tile.polygon.length >= 3;

  const geo = useMemo(() => {
    if (!poly) return null;
    const elevPoly = wallTileElevationPolygon(tile);
    const shape = new THREE.Shape();
    elevPoly.forEach((p, i) => {
      const x = p.x * MM;
      const y = p.y * MM;
      if (i === 0) shape.moveTo(x, y);
      else shape.lineTo(x, y);
    });
    shape.closePath();
    return new THREE.ExtrudeGeometry(shape, {
      depth: d,
      bevelEnabled: false,
    });
  }, [poly, tile, d]);

  useEffect(() => {
    return () => {
      geo?.dispose();
    };
  }, [geo]);

  const w = tile.widthMm * MM;
  const h = tile.heightMm * MM;
  const cx = (tile.alongMm + tile.widthMm / 2) * MM;
  const cy = (tile.zMm + tile.heightMm / 2) * MM;
  /* Sit on the room-facing face of the wall. */
  const cz = thick / 2 + d / 2;

  return (
    <group
      position={[wall.start.x * MM, 0, wall.start.y * MM]}
      rotation={[0, ang, 0]}
    >
      {geo ? (
        <mesh
          castShadow
          receiveShadow
          geometry={geo}
          position={[0, 0, thick / 2]}
          onClick={(e) => {
            e.stopPropagation();
            setSelectedId(tile.id);
          }}
        >
          <meshStandardMaterial
            color={selected ? "#e8c4a8" : pbr.color}
            roughness={pbr.roughness}
            metalness={pbr.metalness}
            envMapIntensity={recipe.envIntensity * 0.55}
          />
          {selected ? <Edges threshold={15} color={SELECT} /> : null}
        </mesh>
      ) : (
        <mesh
          castShadow
          receiveShadow
          position={[cx, cy, cz]}
          onClick={(e) => {
            e.stopPropagation();
            setSelectedId(tile.id);
          }}
        >
          <boxGeometry args={[w, h, d]} />
          <meshStandardMaterial
            color={selected ? "#e8c4a8" : pbr.color}
            roughness={pbr.roughness}
            metalness={pbr.metalness}
            envMapIntensity={recipe.envIntensity * 0.55}
          />
          {selected ? <Edges threshold={15} color={SELECT} /> : null}
        </mesh>
      )}
    </group>
  );
}

/** Feature panel / dado / picture rail / wall skirting slab on a wall face. */
function WallFeatureMesh({
  feature,
  wall,
  objects,
  selected,
}: {
  feature: WallFeature;
  wall: Wall;
  objects: SceneObject[];
  selected: boolean;
}) {
  const lightingPreset = usePerspectiveStore((s) => s.lightingPreset);
  const customProfile = usePerspectiveStore((s) => s.customProfile);
  const recipe = useMemo(
    () => getLightingRecipe(lightingPreset, customProfile),
    [lightingPreset, customProfile],
  );
  const pbr = useMemo(() => pbrFromFinish(feature.finish), [feature.finish]);
  const spans = useMemo(
    () => wallFeatureDrawSpans(wall, feature, objects),
    [wall, feature, objects],
  );
  const dx = wall.end.x - wall.start.x;
  const dy = wall.end.y - wall.start.y;
  const ang = -Math.atan2(dy, dx);
  const thick = wall.thickness * MM;
  const h = feature.heightMm * MM;
  const d = Math.max(0.004, feature.depthMm * MM);
  const cy = (feature.zMm + feature.heightMm / 2) * MM;
  const cz = thick / 2 + d / 2;
  const color = selected
    ? "#e8c4a8"
    : feature.color || pbr.color;

  return (
    <group
      position={[wall.start.x * MM, 0, wall.start.y * MM]}
      rotation={[0, ang, 0]}
      userData={{ wallFeatureId: feature.id, kind: feature.kind }}
    >
      {spans.map((span, si) => {
        const w = span.widthMm * MM;
        const cx = (span.alongMm + span.widthMm / 2) * MM;
        return (
          <mesh
            key={`${feature.id}-${si}`}
            castShadow
            receiveShadow
            position={[cx, cy, cz]}
            name={`wall-feature-${feature.id}-${si}`}
            onClick={(e) => {
              e.stopPropagation();
              setSelectedId(feature.id);
            }}
          >
            <boxGeometry args={[w, h, d]} />
            <meshStandardMaterial
              color={color}
              roughness={pbr.roughness}
              metalness={pbr.metalness}
              envMapIntensity={recipe.envIntensity * 0.55}
            />
            {selected ? <Edges threshold={15} color={SELECT} /> : null}
          </mesh>
        );
      })}
    </group>
  );
}

/** Floor free-draw / rect tile slab (thin Extrude on plan). */
function FloorTileMesh({
  tile,
  selected,
}: {
  tile: TileArea;
  selected: boolean;
}) {
  const lightingPreset = usePerspectiveStore((s) => s.lightingPreset);
  const customProfile = usePerspectiveStore((s) => s.customProfile);
  const recipe = useMemo(
    () => getLightingRecipe(lightingPreset, customProfile),
    [lightingPreset, customProfile],
  );
  const pbr = useMemo(() => pbrFromFinish(tile.finish), [tile.finish]);
  const poly = floorTilePlanPolygon(tile);
  const depth = Math.max(0.004, tile.depthMm * MM);

  const geo = useMemo(() => {
    if (!poly || poly.length < 3) return null;
    const shape = new THREE.Shape();
    poly.forEach((p, i) => {
      const x = p.x * MM;
      const y = -p.y * MM;
      if (i === 0) shape.moveTo(x, y);
      else shape.lineTo(x, y);
    });
    shape.closePath();
    return new THREE.ExtrudeGeometry(shape, {
      depth,
      bevelEnabled: false,
    });
  }, [poly, depth]);

  useEffect(() => {
    return () => {
      geo?.dispose();
    };
  }, [geo]);

  if (!geo) return null;

  return (
    <mesh
      castShadow
      receiveShadow
      geometry={geo}
      rotation={[-Math.PI / 2, 0, 0]}
      position={[0, depth * 0.5, 0]}
      onClick={(e) => {
        e.stopPropagation();
        setSelectedId(tile.id);
      }}
    >
      <meshStandardMaterial
        color={selected ? "#e8c4a8" : pbr.color}
        roughness={pbr.roughness}
        metalness={pbr.metalness}
        envMapIntensity={recipe.envIntensity * 0.45}
      />
      {selected ? <Edges threshold={15} color={SELECT} /> : null}
    </mesh>
  );
}

/** Door leaf / window glass / niche frame in perspective. */
function OpeningMesh({
  obj,
  selected,
}: {
  obj: SceneObject;
  selected: boolean;
}) {
  const lightingPreset = usePerspectiveStore((s) => s.lightingPreset);
  const mat = useMemo(
    () => materialFor(obj.kind, obj.color),
    [obj.kind, obj.color, lightingPreset],
  );
  const w = obj.width * MM;
  const h = obj.height * MM;
  const d = Math.max(0.02, obj.depth * MM);
  const rad = (-obj.rotYDeg * Math.PI) / 180;
  const revealM =
    obj.kind === "door" || obj.kind === "window"
      ? Math.min(w / 2 - 0.005, h / 2 - 0.005, openingRevealMm(obj) * MM)
      : 0;
  const sillDepthM =
    obj.kind === "door" || obj.kind === "window"
      ? openingSillDepthMm(obj) * MM
      : 0;
  const frame = Math.max(0.02, revealM > 0 ? revealM : 0.04);
  const lintelH = Math.min(h * 0.08, Math.max(0.02, frame));

  const frameCues =
    (obj.kind === "door" || obj.kind === "window") &&
    (sillDepthM > 0.001 || revealM > 0.001) ? (
      <>
        {sillDepthM > 0.001 ? (
          <mesh
            position={[w / 2, lintelH * 0.35, d / 2 + sillDepthM / 2]}
            userData={{ openingCue: "sill" }}
          >
            <boxGeometry
              args={[Math.max(0.01, w - frame * 0.5), lintelH * 0.7, sillDepthM]}
            />
            <meshStandardMaterial
              color="#c8b89a"
              roughness={0.75}
              metalness={0.05}
            />
          </mesh>
        ) : null}
        <mesh
          position={[w / 2, h - lintelH / 2, d / 2]}
          userData={{ openingCue: "lintel" }}
        >
          <boxGeometry args={[w, lintelH, Math.max(d * 0.9, 0.02)]} />
          <meshStandardMaterial
            color="#9a8b78"
            roughness={0.7}
            metalness={0.08}
          />
        </mesh>
      </>
    ) : obj.kind === "door" || obj.kind === "window" ? (
      <mesh
        position={[w / 2, h - lintelH / 2, d / 2]}
        userData={{ openingCue: "lintel" }}
      >
        <boxGeometry args={[w, lintelH, Math.max(d * 0.9, 0.02)]} />
        <meshStandardMaterial
          color="#9a8b78"
          roughness={0.7}
          metalness={0.08}
        />
      </mesh>
    ) : null;

  if (obj.kind === "window") {
    return (
      <group
        position={[obj.x * MM, obj.z * MM, obj.y * MM]}
        rotation={[0, rad, 0]}
      >
        {/* Frame */}
        <SelectableBox
          id={obj.id}
          size={[w, h, d]}
          position={[w / 2, h / 2, d / 2]}
          selected={selected}
          color={mat.color}
          roughness={0.55}
          metalness={0.15}
          envMapIntensity={mat.envMapIntensity}
        />
        {/* Glass pane (reveal-inset) */}
        <mesh position={[w / 2, h / 2, d / 2]} userData={{ openingCue: "reveal" }}>
          <boxGeometry
            args={[
              Math.max(0.01, w - frame * 2),
              Math.max(0.01, h - frame * 2),
              d * 0.35,
            ]}
          />
          <meshStandardMaterial
            color="#a8d4ec"
            transparent
            opacity={0.45}
            roughness={0.15}
            metalness={0.05}
            side={THREE.DoubleSide}
          />
        </mesh>
        {frameCues}
      </group>
    );
  }

  if (obj.kind === "niche") {
    return (
      <group
        position={[obj.x * MM, obj.z * MM, obj.y * MM]}
        rotation={[0, rad, 0]}
      >
        <SelectableBox
          id={obj.id}
          size={[w, h, d]}
          position={[w / 2, h / 2, d / 2]}
          selected={selected}
          color={mat.color}
          roughness={mat.roughness}
          metalness={mat.metalness}
          envMapIntensity={mat.envMapIntensity}
        />
      </group>
    );
  }

  /* Door leaf */
  return (
    <group
      position={[obj.x * MM, obj.z * MM, obj.y * MM]}
      rotation={[0, rad, 0]}
    >
      <SelectableBox
        id={obj.id}
        size={[w, h, d]}
        position={[w / 2, h / 2, d / 2]}
        selected={selected}
        color={mat.color}
        roughness={mat.roughness}
        metalness={mat.metalness}
        envMapIntensity={mat.envMapIntensity}
      />
      {revealM > 0.001 ? (
        <mesh
          position={[w / 2, h / 2, d / 2 + 0.002]}
          userData={{ openingCue: "reveal" }}
        >
          <boxGeometry
            args={[
              Math.max(0.01, w - frame * 2),
              Math.max(0.01, h - frame * 2),
              0.004,
            ]}
          />
          <meshStandardMaterial
            color="#6b4423"
            roughness={0.65}
            metalness={0.05}
          />
        </mesh>
      ) : null}
      {frameCues}
    </group>
  );
}

function SceneLighting({
  cx,
  cz,
  roomH,
  fixtures,
  lightsVisible,
}: {
  cx: number;
  cz: number;
  roomH: number;
  fixtures: SceneObject[];
  lightsVisible: boolean;
}) {
  const lightingPreset = usePerspectiveStore((s) => s.lightingPreset);
  const customProfile = usePerspectiveStore((s) => s.customProfile);
  const sun = usePerspectiveStore((s) => s.sun);
  const qualityMode = usePerspectiveStore((s) => s.quality.mode);
  const renderJobActive = usePerspectiveStore((s) => s.renderJob.active);
  const recipe = useMemo(
    () => getLightingRecipe(lightingPreset, customProfile),
    [lightingPreset, customProfile],
  );
  const mood = lightingMood(lightingPreset);
  const hiResShadows = qualityMode === "full" || renderJobActive;
  const shadowMap = hiResShadows ? 2048 : 1024;

  const az = (sun.azimuth * Math.PI) / 180;
  const el = (sun.elevation * Math.PI) / 180;
  const dist = mood === "night" ? 6 : 8;
  const sunPos: [number, number, number] = [
    cx + Math.cos(az) * Math.cos(el) * dist,
    Math.sin(el) * dist + roomH * 0.3,
    cz + Math.sin(az) * Math.cos(el) * dist,
  ];

  const activeFixtures = lightsVisible
    ? fixtures.filter(
        (f) =>
          effectiveFixtureIntensity(
            f,
            recipe.interiorIntensity,
            recipe.cabinetIntensity,
          ) > 0.01,
      )
    : [];
  const hasCeilingOrSpot = activeFixtures.some(
    (f) => f.kind === "ceilingLight" || f.kind === "spotLight",
  );
  const hasCabinetStrip = activeFixtures.some(
    (f) =>
      f.kind === "underCabinetLight" ||
      f.kind === "plinthLight" ||
      f.kind === "handleLed" ||
      f.kind === "vitrineLight" ||
      f.kind === "underShelfLight",
  );
  // Keep mood fallbacks when no design fixtures cover that role (Night/Day intact).
  const useFallbackInterior =
    recipe.interiorIntensity > 0.01 && !hasCeilingOrSpot;
  const useFallbackCabinet =
    recipe.cabinetIntensity > 0.01 && !hasCabinetStrip;

  return (
    <>
      <color attach="background" args={[recipe.bg]} />
      <fog attach="fog" args={[recipe.fog, recipe.fogNear, recipe.fogFar]} />
      <hemisphereLight
        args={[recipe.hemiSky, recipe.hemiGround, recipe.hemiIntensity]}
      />
      <directionalLight
        castShadow
        position={sunPos}
        intensity={recipe.sunIntensity}
        color={recipe.sunColor}
        shadow-mapSize-width={shadowMap}
        shadow-mapSize-height={shadowMap}
        shadow-bias={-0.00025}
        shadow-normalBias={0.03}
        shadow-camera-near={0.5}
        shadow-camera-far={30}
        shadow-camera-left={-8}
        shadow-camera-right={8}
        shadow-camera-top={8}
        shadow-camera-bottom={-8}
      />
      <directionalLight
        position={[cx - 3, roomH * 0.8, cz + 3]}
        intensity={recipe.fillIntensity}
        color={recipe.fillColor}
      />
      {useFallbackInterior ? (
        <pointLight
          castShadow={mood === "night"}
          position={[cx, roomH * 0.92, cz]}
          intensity={recipe.interiorIntensity}
          distance={14}
          decay={2}
          color={recipe.interiorColor}
          shadow-mapSize-width={hiResShadows ? 1024 : 512}
          shadow-mapSize-height={hiResShadows ? 1024 : 512}
        />
      ) : null}
      {useFallbackCabinet ? (
        <pointLight
          position={[cx + 1.2, 1.75, cz - 0.4]}
          intensity={recipe.cabinetIntensity}
          distance={6}
          decay={2}
          color={recipe.interiorColor}
        />
      ) : null}
      {activeFixtures.map((f, i) => {
        const intensity = effectiveFixtureIntensity(
          f,
          recipe.interiorIntensity,
          recipe.cabinetIntensity,
        );
        const color = resolveLightColor(f) || DEFAULT_LIGHT_COLOR;
        const px = (f.x + f.width / 2) * MM;
        const py = (f.z + f.height / 2) * MM;
        const pz = (f.y + f.depth / 2) * MM;
        if (f.kind === "spotLight" || f.kind === "vitrineLight") {
          return (
            <spotLight
              key={f.id}
              position={[px, py, pz]}
              intensity={
                intensity * (f.kind === "vitrineLight" ? 1.1 : 1.35)
              }
              color={color}
              angle={f.kind === "vitrineLight" ? 0.7 : 0.55}
              penumbra={0.45}
              distance={f.kind === "vitrineLight" ? 3.5 : 10}
              decay={2}
              castShadow={mood === "night" && i === 0 && f.kind === "spotLight"}
              shadow-mapSize-width={hiResShadows ? 1024 : 512}
              shadow-mapSize-height={hiResShadows ? 1024 : 512}
            >
              <object3D attach="target" position={[0, -1, 0]} />
            </spotLight>
          );
        }
        const distance =
          f.kind === "ceilingLight"
            ? 12
            : f.kind === "underCabinetLight" || f.kind === "underShelfLight"
              ? 4.5
              : f.kind === "handleLed"
                ? 2.8
                : 3.2;
        return (
          <pointLight
            key={f.id}
            position={[px, py, pz]}
            intensity={intensity}
            color={color}
            distance={distance}
            decay={2}
            castShadow={
              mood === "night" && f.kind === "ceilingLight" && i === 0
            }
            shadow-mapSize-width={hiResShadows ? 1024 : 512}
            shadow-mapSize-height={hiResShadows ? 1024 : 512}
          />
        );
      })}
    </>
  );
}

function vrFootprintSpots(
  cx: number,
  cz: number,
  roomW: number,
  roomD: number,
): [number, number][] {
  return [
    [cx - roomW * 0.2, cz],
    [cx, cz + roomD * 0.15],
    [cx + roomW * 0.15, cz - roomD * 0.1],
    [cx - roomW * 0.05, cz - roomD * 0.2],
  ];
}

function VrFootprints({
  cx,
  cz,
  roomW,
  roomD,
}: {
  cx: number;
  cz: number;
  roomW: number;
  roomD: number;
}) {
  const { camera } = useThree();
  const vrMode = usePerspectiveStore((s) => s.vrMode);
  if (!vrMode) return null;
  const spots = vrFootprintSpots(cx, cz, roomW, roomD);
  return (
    <group>
      {spots.map(([x, z], i) => (
        <mesh
          key={i}
          position={[x, 0.02, z]}
          rotation={[-Math.PI / 2, 0, 0]}
          onClick={(e) => {
            e.stopPropagation();
            camera.position.set(x, VR_EYE_Y, z);
          }}
          onPointerOver={() => {
            document.body.style.cursor = "pointer";
          }}
          onPointerOut={() => {
            document.body.style.cursor = "auto";
          }}
        >
          <circleGeometry args={[0.12, 24]} />
          <meshBasicMaterial color="#4a6fa5" transparent opacity={0.55} />
        </mesh>
      ))}
    </group>
  );
}

/**
 * First-person walkthrough: PointerLock mouse-look + WASD, soft room clamp,
 * eye height ~1600 mm. Enter saves orbit; exit restores it.
 */
function WalkthroughControls({
  enabled,
  cx,
  cz,
  roomW,
  roomD,
  controlsRef,
}: {
  enabled: boolean;
  cx: number;
  cz: number;
  roomW: number;
  roomD: number;
  controlsRef: MutableRefObject<{
    target: THREE.Vector3;
    update: () => void;
    minDistance: number;
    maxDistance: number;
  } | null>;
}) {
  const { camera } = useThree();
  const saveOrbitSnapshot = usePerspectiveStore((s) => s.saveOrbitSnapshot);
  const clearOrbitSnapshot = usePerspectiveStore((s) => s.clearOrbitSnapshot);
  const keysRef = useRef({ w: false, a: false, s: false, d: false });
  const forward = useMemo(() => new THREE.Vector3(), []);
  const right = useMemo(() => new THREE.Vector3(), []);
  const move = useMemo(() => new THREE.Vector3(), []);
  const up = useMemo(() => new THREE.Vector3(0, 1, 0), []);
  const wasEnabled = useRef(false);

  useEffect(() => {
    if (enabled && !wasEnabled.current) {
      const controls = controlsRef.current;
      saveOrbitSnapshot({
        position: camera.position.toArray() as [number, number, number],
        target: controls
          ? (controls.target.toArray() as [number, number, number])
          : [cx, Math.min(roomD * 0.2, 0.95), cz],
      });
      const [sx, sz] = vrFootprintSpots(cx, cz, roomW, roomD)[0] ?? [cx, cz];
      camera.position.set(sx, VR_EYE_Y, sz);
      camera.near = 0.05;
      if (camera instanceof THREE.PerspectiveCamera) {
        camera.fov = 68;
      }
      camera.lookAt(cx, VR_EYE_Y, cz + roomD * 0.25);
      camera.updateProjectionMatrix();
      wasEnabled.current = true;
    } else if (!enabled && wasEnabled.current) {
      const snap = usePerspectiveStore.getState().orbitSnapshot;
      const controls = controlsRef.current;
      if (snap) {
        camera.position.set(...snap.position);
        if (controls) {
          controls.target.set(...snap.target);
          controls.update();
        }
        clearOrbitSnapshot();
      }
      camera.near = 0.12;
      if (camera instanceof THREE.PerspectiveCamera) {
        camera.fov = 42;
      }
      camera.updateProjectionMatrix();
      if (document.pointerLockElement) {
        document.exitPointerLock();
      }
      keysRef.current = { w: false, a: false, s: false, d: false };
      wasEnabled.current = false;
    }
  }, [
    enabled,
    camera,
    controlsRef,
    cx,
    cz,
    roomW,
    roomD,
    saveOrbitSnapshot,
    clearOrbitSnapshot,
  ]);

  useEffect(() => {
    if (!enabled) return;
    const isTypingTarget = (t: EventTarget | null) => {
      if (!(t instanceof HTMLElement)) return false;
      const tag = t.tagName;
      return (
        tag === "INPUT" ||
        tag === "TEXTAREA" ||
        tag === "SELECT" ||
        t.isContentEditable
      );
    };
    const setKey = (code: string, down: boolean) => {
      if (code === "KeyW" || code === "ArrowUp") keysRef.current.w = down;
      else if (code === "KeyS" || code === "ArrowDown") keysRef.current.s = down;
      else if (code === "KeyA" || code === "ArrowLeft") keysRef.current.a = down;
      else if (code === "KeyD" || code === "ArrowRight") keysRef.current.d = down;
    };
    const onDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (isTypingTarget(e.target)) return;
      setKey(e.code, true);
    };
    const onUp = (e: KeyboardEvent) => {
      setKey(e.code, false);
    };
    window.addEventListener("keydown", onDown);
    window.addEventListener("keyup", onUp);
    return () => {
      window.removeEventListener("keydown", onDown);
      window.removeEventListener("keyup", onUp);
    };
  }, [enabled]);

  useFrame((_, dt) => {
    if (!enabled) return;
    const k = keysRef.current;
    camera.getWorldDirection(forward);
    forward.y = 0;
    if (forward.lengthSq() < 1e-6) {
      forward.set(0, 0, -1);
    } else {
      forward.normalize();
    }
    right.crossVectors(forward, up).normalize();
    move.set(0, 0, 0);
    if (k.w) move.add(forward);
    if (k.s) move.sub(forward);
    if (k.a) move.sub(right);
    if (k.d) move.add(right);
    if (move.lengthSq() > 0) {
      move.normalize().multiplyScalar(VR_MOVE_SPEED * Math.min(dt, 0.05));
      camera.position.add(move);
    }
    // Soft collision: keep walker inside room AABB with padding.
    const padX = Math.min(VR_SOFT_PAD, roomW * 0.35);
    const padZ = Math.min(VR_SOFT_PAD, roomD * 0.35);
    const minX = cx - roomW / 2 + padX;
    const maxX = cx + roomW / 2 - padX;
    const minZ = cz - roomD / 2 + padZ;
    const maxZ = cz + roomD / 2 - padZ;
    camera.position.x = THREE.MathUtils.clamp(camera.position.x, minX, maxX);
    camera.position.z = THREE.MathUtils.clamp(camera.position.z, minZ, maxZ);
    camera.position.y = VR_EYE_Y;
  });

  if (!enabled) return null;

  return (
    <PointerLockControls makeDefault selector="#perspective-r3f-root" />
  );
}

/**
 * Showcase auto path — slow orbit + mild elevation slide around kitchen center.
 * Disables while VR / 360 preview owns the camera.
 */
function ShowcaseOrbitPath({
  enabled,
  cx,
  cz,
  roomW,
  roomD,
  roomH,
  controlsRef,
}: {
  enabled: boolean;
  cx: number;
  cz: number;
  roomW: number;
  roomD: number;
  roomH: number;
  controlsRef: MutableRefObject<{
    target: THREE.Vector3;
    update: () => void;
    minDistance: number;
    maxDistance: number;
  } | null>;
}) {
  const { camera } = useThree();
  const angleRef = useRef(0);
  const radiusRef = useRef(2.4);
  const started = useRef(false);
  const activeViewpointId = usePerspectiveStore((s) => s.activeViewpointId);
  const viewpoints = usePerspectiveStore((s) => s.viewpoints);

  useEffect(() => {
    if (enabled) {
      const span = Math.max(roomW, roomD);
      let radius = Math.max(span * 0.72, 2.4);
      let angle = 0;
      /* Seed orbit from active viewpoint so Showcase can start at a bookmark. */
      const vp = viewpoints.find((v) => v.id === activeViewpointId) ?? viewpoints[0];
      if (vp) {
        const dx = vp.position[0] - cx;
        const dz = vp.position[2] - cz;
        angle = Math.atan2(dz, dx);
        radius = Math.max(Math.hypot(dx, dz), span * 0.45);
        camera.position.set(...vp.position);
        const controls = controlsRef.current;
        if (controls) {
          controls.target.set(...vp.target);
          controls.update();
        }
        if (camera instanceof THREE.PerspectiveCamera && vp.fov) {
          camera.fov = vp.fov;
          camera.updateProjectionMatrix();
        }
      }
      angleRef.current = angle;
      radiusRef.current = radius;
      started.current = true;
    } else {
      started.current = false;
    }
  }, [
    enabled,
    activeViewpointId,
    viewpoints,
    cx,
    cz,
    roomW,
    roomD,
    camera,
    controlsRef,
  ]);

  useFrame((_, dt) => {
    if (!enabled || !started.current) return;
    const controls = controlsRef.current;
    const radius = radiusRef.current;
    angleRef.current += dt * 0.22;
    const elevWave = 0.5 + 0.35 * Math.sin(angleRef.current * 0.65);
    const y = THREE.MathUtils.clamp(
      roomH * (0.42 + elevWave * 0.28),
      1.35,
      Math.max(roomH * 0.92, 2.2),
    );
    const x = cx + Math.cos(angleRef.current) * radius;
    const z = cz + Math.sin(angleRef.current) * radius * 0.92 - roomD * 0.08;
    camera.position.set(x, y, z);
    const targetY = Math.min(roomH * 0.34, 1.05);
    if (controls) {
      controls.target.set(cx, targetY, cz);
      controls.update();
    } else {
      camera.lookAt(cx, targetY, cz);
    }
  });

  return null;
}

/**
 * Authored CadScene.cameraPath playback (walk / orbit).
 * Mutual-exclusive with VR / Showcase / 360 / presentation via perspectiveStore.
 * Honesty: local WebGL — not Flex Cloud tour.
 */
function CameraPathPlayer({
  enabled,
  cx,
  cz,
  roomH,
  controlsRef,
}: {
  enabled: boolean;
  cx: number;
  cz: number;
  roomH: number;
  controlsRef: MutableRefObject<{
    target: THREE.Vector3;
    update: () => void;
    minDistance: number;
    maxDistance: number;
  } | null>;
}) {
  const { camera } = useThree();
  const scene = useCadScene();
  const viewpoints = usePerspectiveStore((s) => s.viewpoints);
  const playMode = usePerspectiveStore((s) => s.cameraPathPlayMode);
  const stopCameraPath = usePerspectiveStore((s) => s.stopCameraPath);
  const tRef = useRef(0);
  const started = useRef(false);

  useEffect(() => {
    if (enabled) {
      tRef.current = 0;
      started.current = true;
    } else {
      started.current = false;
      tRef.current = 0;
    }
  }, [enabled, scene.cameraPath?.id, playMode]);

  useFrame((_, dt) => {
    if (!enabled || !started.current) return;
    const path = scene.cameraPath;
    if (!path || path.points.length === 0) {
      stopCameraPath();
      return;
    }
    tRef.current += Math.min(dt, 0.05);
    const sample = sampleCameraPath(
      path,
      viewpoints,
      tRef.current,
      [cx, Math.min(roomH * 0.34, 1.05), cz],
      playMode,
    );
    if (!sample) {
      stopCameraPath();
      return;
    }
    camera.position.set(...sample.position);
    const controls = controlsRef.current;
    if (controls) {
      controls.target.set(...sample.target);
      controls.update();
    } else {
      camera.lookAt(...sample.target);
    }
    if (
      sample.fov != null &&
      camera instanceof THREE.PerspectiveCamera &&
      Math.abs(camera.fov - sample.fov) > 0.05
    ) {
      camera.fov = sample.fov;
      camera.updateProjectionMatrix();
    }
  });

  return null;
}

/** 360° look mode — camera fixed at room center; OrbitControls rotate only. */
function Preview360Rig({
  enabled,
  cx,
  cz,
  roomH,
  controlsRef,
}: {
  enabled: boolean;
  cx: number;
  cz: number;
  roomH: number;
  controlsRef: MutableRefObject<{
    target: THREE.Vector3;
    update: () => void;
    minDistance: number;
    maxDistance: number;
    enablePan?: boolean;
  } | null>;
}) {
  const { camera } = useThree();
  const wasOn = useRef(false);

  useEffect(() => {
    if (enabled && !wasOn.current) {
      const eye = Math.min(Math.max(roomH * 0.55, 1.45), 1.75);
      camera.position.set(cx, eye, cz);
      const controls = controlsRef.current;
      if (controls) {
        controls.target.set(cx, eye, cz + 0.01);
        controls.update();
      }
      if (camera instanceof THREE.PerspectiveCamera) {
        camera.fov = 75;
        camera.updateProjectionMatrix();
      }
      wasOn.current = true;
    } else if (!enabled && wasOn.current) {
      if (camera instanceof THREE.PerspectiveCamera) {
        camera.fov = 42;
        camera.updateProjectionMatrix();
      }
      wasOn.current = false;
    }
  }, [enabled, camera, controlsRef, cx, cz, roomH]);

  return null;
}

/** Day-view framing: pull back so the full kitchen sits in white canvas. */
function framePerspectiveCamera(
  cx: number,
  cz: number,
  roomW: number,
  roomD: number,
  roomH: number,
): {
  position: [number, number, number];
  target: [number, number, number];
} {
  const span = Math.max(roomW, roomD, 3.2);
  return {
    position: [
      cx - span * 0.22,
      Math.max(roomH * 0.95, 2.35),
      cz - span * 1.45,
    ],
    target: [cx, Math.min(roomH * 0.28, 0.85), cz + roomD * 0.04],
  };
}

function CameraCommandHandler({
  controlsRef,
  cx,
  cz,
  roomW,
  roomD,
  roomH,
}: {
  controlsRef: MutableRefObject<{
    target: THREE.Vector3;
    update: () => void;
    minDistance: number;
    maxDistance: number;
  } | null>;
  cx: number;
  cz: number;
  roomW: number;
  roomD: number;
  roomH: number;
}) {
  const { camera, gl, scene: threeScene } = useThree();
  const cameraCommand = usePerspectiveStore((s) => s.cameraCommand);
  const clearCameraCommand = usePerspectiveStore((s) => s.clearCameraCommand);
  const viewpoints = usePerspectiveStore((s) => s.viewpoints);
  const activeViewpointId = usePerspectiveStore((s) => s.activeViewpointId);
  const addViewpoint = usePerspectiveStore((s) => s.addViewpoint);
  const setActiveViewpointId = usePerspectiveStore((s) => s.setActiveViewpointId);
  const showToast = usePerspectiveStore((s) => s.showToast);
  const renderSettings = usePerspectiveStore((s) => s.renderSettings);

  useEffect(() => {
    if (!cameraCommand) return;
    const controls = controlsRef.current;
    const cmd = cameraCommand;

    const applyViewpoint = (vp: (typeof viewpoints)[number]) => {
      camera.position.set(...vp.position);
      if (controls) {
        controls.target.set(...vp.target);
        controls.update();
      } else {
        camera.lookAt(...vp.target);
      }
      if (camera instanceof THREE.PerspectiveCamera) {
        camera.fov = vp.fov ?? 42;
        camera.updateProjectionMatrix();
      }
      setActiveViewpointId(vp.id);
    };

    const capture = (format: "png" | "jpg", name?: string) => {
      const filename =
        name ??
        `perspective-${renderSettings.width}x${renderSettings.height}.${format}`;
      const mime = format === "jpg" ? "image/jpeg" : "image/png";
      const url = gl.domElement.toDataURL(mime, format === "jpg" ? 0.92 : undefined);
      downloadDataUrl(url, filename);
      showToast(`Saved ${format.toUpperCase()}`);
    };

    if (cmd.type === "viewpoint") {
      const vp = viewpoints.find((v) => v.id === cmd.viewpointId);
      if (vp) applyViewpoint(vp);
    } else if (cmd.type === "cycle-viewpoint") {
      if (viewpoints.length === 0) {
        showToast("No saved viewpoints");
      } else {
        const cur = activeViewpointId
          ? viewpoints.findIndex((v) => v.id === activeViewpointId)
          : -1;
        const nextIdx =
          cmd.direction === "next"
            ? cur < 0
              ? 0
              : (cur + 1) % viewpoints.length
            : cur < 0
              ? viewpoints.length - 1
              : (cur - 1 + viewpoints.length) % viewpoints.length;
        const vp = viewpoints[nextIdx];
        if (vp) {
          applyViewpoint(vp);
          showToast(vp.name);
        }
      }
    } else if (cmd.type === "zoom-in" && controls) {
      const offset = new THREE.Vector3().subVectors(
        camera.position,
        controls.target,
      );
      const dist = offset.length();
      const minD = 1.4;
      if (dist > minD * 1.05) {
        offset.multiplyScalar(Math.max(minD / dist, 0.82));
        camera.position.copy(controls.target).add(offset);
        controls.update();
      }
    } else if (cmd.type === "zoom-out" && controls) {
      const offset = new THREE.Vector3().subVectors(
        camera.position,
        controls.target,
      );
      const dist = offset.length();
      const maxD = Math.max(roomW, roomD) * 3.2;
      if (dist < maxD * 0.98) {
        offset.multiplyScalar(Math.min(maxD / dist, 1.22));
        camera.position.copy(controls.target).add(offset);
        controls.update();
      }
    } else if (cmd.type === "zoom-all" && controls) {
      const frame = framePerspectiveCamera(cx, cz, roomW, roomD, roomH);
      camera.position.set(...frame.position);
      controls.target.set(...frame.target);
      controls.update();
    } else if (cmd.type === "save-viewpoint") {
      const target = controls
        ? (controls.target.toArray() as [number, number, number])
        : ([cx, 0.85, cz] as [number, number, number]);
      const fov =
        camera instanceof THREE.PerspectiveCamera ? camera.fov : 42;
      addViewpoint({
        id: `vp-user-${Date.now()}`,
        name: cmd.name,
        position: camera.position.toArray() as [number, number, number],
        target,
        fov,
      });
      showToast(`Saved viewpoint “${cmd.name}”`);
    } else if (cmd.type === "capture") {
      capture(cmd.format);
    } else if (cmd.type === "render-capture") {
      // Legacy path — prefer startRenderJob / RenderCaptureController.
      const fmt = cmd.format ?? renderSettings.format;
      capture(
        fmt,
        `render-${renderSettings.width}x${renderSettings.height}-${Date.now()}.${fmt}`,
      );
    } else if (cmd.type === "capture-360") {
      /* Prefer active viewpoint eye when set so Showcase/360 can target a bookmark. */
      const activeVp = viewpoints.find((v) => v.id === activeViewpointId);
      const eye = Math.min(Math.max(roomH * 0.55, 1.45), 1.75);
      const origin = activeVp
        ? new THREE.Vector3(...activeVp.position)
        : new THREE.Vector3(cx, eye, cz);
      const prevPos = camera.position.clone();
      const prevTarget = controls
        ? controls.target.clone()
        : origin.clone().add(new THREE.Vector3(0, 0, 1));
      const prevFov =
        camera instanceof THREE.PerspectiveCamera ? camera.fov : 42;

      if (camera instanceof THREE.PerspectiveCamera) {
        camera.fov = 90;
        camera.aspect = 1;
        camera.updateProjectionMatrix();
      }
      camera.position.copy(origin);

      const faces: { name: string; dir: THREE.Vector3; up: THREE.Vector3 }[] = [
        { name: "px", dir: new THREE.Vector3(1, 0, 0), up: new THREE.Vector3(0, -1, 0) },
        { name: "nx", dir: new THREE.Vector3(-1, 0, 0), up: new THREE.Vector3(0, -1, 0) },
        { name: "py", dir: new THREE.Vector3(0, 1, 0), up: new THREE.Vector3(0, 0, 1) },
        { name: "ny", dir: new THREE.Vector3(0, -1, 0), up: new THREE.Vector3(0, 0, -1) },
        { name: "pz", dir: new THREE.Vector3(0, 0, 1), up: new THREE.Vector3(0, -1, 0) },
        { name: "nz", dir: new THREE.Vector3(0, 0, -1), up: new THREE.Vector3(0, -1, 0) },
      ];

      if (cmd.mode === "cubemap") {
        const stamp = Date.now();
        const prevAspect =
          camera instanceof THREE.PerspectiveCamera ? camera.aspect : 1;
        if (camera instanceof THREE.PerspectiveCamera) {
          camera.aspect = 1;
          camera.updateProjectionMatrix();
        }
        for (const face of faces) {
          const look = origin.clone().add(face.dir);
          camera.up.copy(face.up);
          camera.lookAt(look);
          gl.render(threeScene, camera);
          downloadDataUrl(
            gl.domElement.toDataURL("image/png"),
            `showcase-cubemap-${face.name}-${stamp}.png`,
          );
        }
        if (camera instanceof THREE.PerspectiveCamera) {
          camera.aspect = prevAspect;
          camera.updateProjectionMatrix();
        }
        showToast("Saved 6 cubemap face PNGs");
      } else {
        // Equirectangular stub: wide canvas with current view + face labels.
        const w = 2048;
        const h = 1024;
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.fillStyle = "#1a2030";
          ctx.fillRect(0, 0, w, h);
          const shot = gl.domElement.toDataURL("image/png");
          const img = new Image();
          img.onload = () => {
            ctx.drawImage(img, w * 0.25, h * 0.2, w * 0.5, h * 0.6);
            ctx.fillStyle = "rgba(255,255,255,0.85)";
            ctx.font = "28px sans-serif";
            ctx.fillText("StudioCAD 360° equirectangular stub", 48, 56);
            ctx.font = "18px sans-serif";
            ctx.fillText(
              "Placeholder panorama — use Capture cubemap faces for six PNGs",
              48,
              92,
            );
            downloadDataUrl(
              canvas.toDataURL("image/png"),
              `showcase-equirect-stub-${Date.now()}.png`,
            );
            showToast("Saved equirectangular stub PNG");
          };
          img.onerror = () => {
            ctx.fillText("Equirectangular stub (no live frame)", 48, 56);
            downloadDataUrl(
              canvas.toDataURL("image/png"),
              `showcase-equirect-stub-${Date.now()}.png`,
            );
            showToast("Saved equirectangular stub PNG");
          };
          img.src = shot;
        } else {
          showToast("Could not create equirect stub canvas");
        }
      }

      camera.up.set(0, 1, 0);
      camera.position.copy(prevPos);
      if (camera instanceof THREE.PerspectiveCamera) {
        camera.fov = prevFov;
        camera.updateProjectionMatrix();
      }
      if (controls) {
        controls.target.copy(prevTarget);
        controls.update();
      }
    } else if (cmd.type === "print") {
      const url = gl.domElement.toDataURL("image/png");
      const w = window.open("");
      if (w) {
        w.document.write(
          `<html><head><title>Print perspective</title></head><body style="margin:0;text-align:center"><img src="${url}" style="max-width:100%"/><script>onload=()=>{print();}</script></body></html>`,
        );
        w.document.close();
      } else {
        showToast("Popup blocked — allow popups to print");
      }
    }

    clearCameraCommand();
  }, [
    cameraCommand,
    camera,
    gl,
    controlsRef,
    viewpoints,
    activeViewpointId,
    addViewpoint,
    setActiveViewpointId,
    clearCameraCommand,
    showToast,
    cx,
    cz,
    roomW,
    roomD,
    roomH,
    renderSettings.width,
    renderSettings.height,
    threeScene,
  ]);

  return null;
}

function ToneMappingSync() {
  const { gl } = useThree();
  const tonemapper = usePerspectiveStore((s) => s.tonemapper);

  useEffect(() => {
    gl.outputColorSpace = THREE.SRGBColorSpace;
    gl.toneMapping = THREE.ACESFilmicToneMapping;
    // Exposure × brightness on the real WebGLRenderer; contrast/WB via mild CSS.
    const exposure = Math.max(
      0.05,
      tonemapper.exposure * tonemapper.brightness,
    );
    gl.toneMappingExposure = exposure;
    const canvas = gl.domElement;
    const contrast = tonemapper.contrast;
    const wbDelta = (tonemapper.whiteBalance - 5500) / 5500;
    const sepia = Math.min(0.22, Math.abs(wbDelta) * 0.18);
    const hue = wbDelta * 8;
    canvas.style.filter = `contrast(${contrast}) sepia(${sepia}) hue-rotate(${hue}deg)`;
    canvas.dataset.wb = kelvinToHex(tonemapper.whiteBalance);
  }, [gl, tonemapper]);

  return null;
}

function QualitySync() {
  const { gl } = useThree();
  const quality = usePerspectiveStore((s) => s.quality);
  const renderJobActive = usePerspectiveStore((s) => s.renderJob.active);

  useEffect(() => {
    // High-res render job owns pixel ratio / buffer size.
    if (renderJobActive) return;
    const maxDpr =
      quality.mode === "full"
        ? Math.min(window.devicePixelRatio, 2)
        : Math.min(window.devicePixelRatio, 1.5);
    const aaBoost =
      quality.antiAliasing === 0
        ? 0.85
        : quality.antiAliasing === 2
          ? 1
          : quality.antiAliasing === 4
            ? 1.25
            : 1.5;
    gl.setPixelRatio(
      Math.min(maxDpr * aaBoost, quality.mode === "full" ? 2.5 : 1.75),
    );
    gl.shadowMap.enabled = true;
    gl.shadowMap.type = THREE.PCFSoftShadowMap;
  }, [gl, quality, renderJobActive]);

  return null;
}

/**
 * Progressive high-res offscreen capture driven by renderJob / local queue.
 * Honesty: WebGL `toDataURL` snapshot — not Cycles / Red.
 */
function RenderCaptureController() {
  const { gl, camera, size } = useThree();
  const renderJobActive = usePerspectiveStore((s) => s.renderJob.active);
  const updateRenderJob = usePerspectiveStore((s) => s.updateRenderJob);
  const completeActiveQueueJob = usePerspectiveStore(
    (s) => s.completeActiveQueueJob,
  );
  const failActiveQueueJob = usePerspectiveStore((s) => s.failActiveQueueJob);
  const showToast = usePerspectiveStore((s) => s.showToast);
  const runningRef = useRef(false);

  useEffect(() => {
    if (!renderJobActive || runningRef.current) return;
    let cancelled = false;
    runningRef.current = true;

    const run = async () => {
      const {
        renderSettings: rs,
        renderJob,
        renderQueue,
      } = usePerspectiveStore.getState();
      const queueJob = renderJob.queueJobId
        ? renderQueue.find((j) => j.id === renderJob.queueJobId)
        : undefined;
      /* Prefer frozen settings from the queue job when present. */
      const effective = queueJob?.settings ?? rs;
      const w = Math.max(
        320,
        Math.min(7680, Math.round(effective.width) || 1920),
      );
      const h = Math.max(
        240,
        Math.min(4320, Math.round(effective.height) || 1080),
      );
      const samples = Math.max(
        1,
        Math.min(32, Math.round(effective.samples) || 1),
      );
      const format = effective.format === "jpg" ? "jpg" : "png";
      const persp = camera as THREE.PerspectiveCamera;
      const prevPr = gl.getPixelRatio();
      const prevAspect = persp.aspect;

      try {
        /* Allow viewpoint camera command from beginNextQueuedRender to settle. */
        if (queueJob?.viewpointId) {
          updateRenderJob({
            progress: 2,
            phase: `Framing ${queueJob.viewpointName ?? "viewpoint"}…`,
          });
          await waitAnimationFrames(4);
        }
        if (cancelled) return;
        if (
          usePerspectiveStore.getState().renderJob.queueJobId ===
            renderJob.queueJobId &&
          queueJob &&
          usePerspectiveStore
            .getState()
            .renderQueue.find((j) => j.id === queueJob.id)?.status ===
            "cancelled"
        ) {
          return;
        }

        updateRenderJob({
          progress: 4,
          phase: "Preparing WebGL buffer (not Cycles)…",
        });
        gl.setPixelRatio(1);
        gl.setSize(w, h, false);
        persp.aspect = w / h;
        persp.updateProjectionMatrix();

        for (let i = 0; i < samples; i++) {
          if (cancelled) return;
          const pct = 8 + Math.round(((i + 1) / samples) * 80);
          updateRenderJob({
            progress: pct,
            phase: `WebGL snapshot… sample ${i + 1}/${samples}`,
          });
          // Let R3F + SoftShadows / ContactShadows compose a frame at the new size.
          await waitAnimationFrames(2);
        }

        if (cancelled) return;
        updateRenderJob({ progress: 94, phase: "Encoding PNG/JPG…" });
        await waitAnimationFrames(1);
        const mime = format === "jpg" ? "image/jpeg" : "image/png";
        const dataUrl = gl.domElement.toDataURL(
          mime,
          format === "jpg" ? 0.92 : undefined,
        );
        const slug = (queueJob?.viewpointName ?? "view")
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-|-$/g, "")
          .slice(0, 32);
        const filename = `render-${slug || "view"}-${w}x${h}-${Date.now()}.${format}`;
        downloadDataUrl(dataUrl, filename);
        completeActiveQueueJob({ resultDataUrl: dataUrl, filename });
        showToast(`Saved ${filename} (WebGL snapshot)`);
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Render failed";
        failActiveQueueJob(msg);
      } finally {
        if (!cancelled) {
          gl.setPixelRatio(prevPr);
          gl.setSize(size.width, size.height, false);
          persp.aspect = prevAspect;
          persp.updateProjectionMatrix();
        }
        runningRef.current = false;
      }
    };

    void run();
    return () => {
      cancelled = true;
    };
  }, [
    renderJobActive,
    gl,
    camera,
    size.width,
    size.height,
    updateRenderJob,
    completeActiveQueueJob,
    failActiveQueueJob,
    showToast,
  ]);

  return null;
}

function KitchenScene({
  controlsRef,
}: {
  controlsRef: MutableRefObject<{
    target: THREE.Vector3;
    update: () => void;
    minDistance: number;
    maxDistance: number;
  } | null>;
}) {
  const scene = useCadScene();
  const editMode = useEditStore((s) => s.mode);
  const roomObjectPlace = useEditStore((s) => s.roomObjectPlace);
  const installPlaceKind = useEditStore((s) => s.installPlaceKind);
  const setEditMode = useEditStore((s) => s.setMode);
  const visibility = usePerspectiveStore((s) => s.visibility);
  const vrMode = usePerspectiveStore((s) => s.vrMode);
  const showcasePlaying = usePerspectiveStore((s) => s.showcasePlaying);
  const cameraPathPlaying = usePerspectiveStore((s) => s.cameraPathPlaying);
  const preview360Active = usePerspectiveStore((s) => s.preview360Active);
  const lightingPreset = usePerspectiveStore((s) => s.lightingPreset);
  const customProfile = usePerspectiveStore((s) => s.customProfile);
  const softShadows = usePerspectiveStore((s) => s.renderSettings.softShadows);
  const ssao = usePerspectiveStore((s) => s.renderSettings.ssao);
  const qualityMode = usePerspectiveStore((s) => s.quality.mode);
  const renderJobActive = usePerspectiveStore((s) => s.renderJob.active);
  const recipe = useMemo(
    () => getLightingRecipe(lightingPreset, customProfile),
    [lightingPreset, customProfile],
  );
  const mood = lightingMood(lightingPreset);
  const contactAo =
    ssao && (qualityMode === "full" || renderJobActive || mood === "night");
  const bounds = useMemo(() => roomBounds(scene), [scene]);
  const cx = ((bounds.minX + bounds.maxX) / 2) * MM;
  const cz = ((bounds.minY + bounds.maxY) / 2) * MM;
  const roomW = (bounds.maxX - bounds.minX) * MM;
  const roomD = (bounds.maxY - bounds.minY) * MM;
  const roomH = scene.roomHeightMm * MM;
  const roomBoundary = useMemo(() => getRoomBoundary(scene.walls).polygon, [scene.walls]);
  const floorShape = useMemo(() => {
    if (!roomBoundary) return null;
    const shape = new THREE.Shape();
    roomBoundary.forEach((point, index) => {
      const x = point.x * MM - cx;
      const y = cz - point.y * MM;
      if (index === 0) shape.moveTo(x, y);
      else shape.lineTo(x, y);
    });
    shape.closePath();
    return shape;
  }, [roomBoundary, cx, cz]);
  const span = Math.max(roomW, roomD);
  const frame = useMemo(
    () => framePerspectiveCamera(cx, cz, roomW, roomD, roomH),
    [cx, cz, roomW, roomD, roomH],
  );
  const orbitOwned = vrMode || showcasePlaying || cameraPathPlaying;
  const orbitEnabled = !orbitOwned;

  return (
    <>
      <SceneLighting
        cx={cx}
        cz={cz}
        roomH={roomH}
        fixtures={scene.objects.filter((o) => isLightFixtureKind(o.kind))}
        lightsVisible={visibility.lights !== false}
      />
      {softShadows ? (
        <SoftShadows size={28} focus={0.45} samples={12} />
      ) : null}
      <ToneMappingSync />
      <QualitySync />
      <RenderCaptureController />
      <CameraCommandHandler
        controlsRef={controlsRef}
        cx={cx}
        cz={cz}
        roomW={roomW}
        roomD={roomD}
        roomH={roomH}
      />

      <OrbitControls
        ref={controlsRef as never}
        makeDefault={!vrMode}
        enabled={orbitEnabled}
        target={frame.target}
        enableDamping
        dampingFactor={0.08}
        minDistance={preview360Active ? 0.05 : 1.5}
        maxDistance={preview360Active ? 0.05 : Math.max(14, span * 3.5)}
        maxPolarAngle={preview360Active ? Math.PI : Math.PI * 0.495}
        minPolarAngle={preview360Active ? 0 : 0.08}
        enablePan={
          !preview360Active && !showcasePlaying && !cameraPathPlaying
        }
      />

      <WalkthroughControls
        enabled={vrMode}
        cx={cx}
        cz={cz}
        roomW={roomW}
        roomD={roomD}
        controlsRef={controlsRef}
      />

      <ShowcaseOrbitPath
        enabled={showcasePlaying && !vrMode && !cameraPathPlaying}
        cx={cx}
        cz={cz}
        roomW={roomW}
        roomD={roomD}
        roomH={roomH}
        controlsRef={controlsRef}
      />

      <CameraPathPlayer
        enabled={cameraPathPlaying && !vrMode && !showcasePlaying}
        cx={cx}
        cz={cz}
        roomH={roomH}
        controlsRef={controlsRef}
      />

      <Preview360Rig
        enabled={
          preview360Active &&
          !vrMode &&
          !showcasePlaying &&
          !cameraPathPlaying
        }
        cx={cx}
        cz={cz}
        roomH={roomH}
        controlsRef={controlsRef}
      />

      {floorShape ? (() => {
        const room = scene.roomFinishes ?? createDefaultRoomFinishes();
        const floorPbr = pbrFromFinish(room.floor, {
          color: recipe.floorColor,
          roughness: mood === "night" ? 0.72 : 0.9,
          metalness: mood === "night" ? 0.06 : 0,
        });
        return (
          <mesh
            rotation={[-Math.PI / 2, 0, 0]}
            position={[cx, 0, cz]}
            receiveShadow
            onClick={(e) => {
              e.stopPropagation();
              if (editMode === "place-room-object") {
                const xMm = e.point.x / MM;
                const yMm = e.point.z / MM;
                addFloorCeilingObjectAt(
                  roomObjectPlace.surface,
                  roomObjectPlace.subtype,
                  xMm,
                  yMm,
                );
                setEditMode("select");
                return;
              }
              if (editMode === "place-install") {
                const xMm = e.point.x / MM;
                const yMm = e.point.z / MM;
                addInstallSymbolAt(installPlaceKind, xMm, yMm);
                setEditMode("select");
                return;
              }
              if (editMode === "place-corner-cabinet") {
                const xMm = e.point.x / MM;
                const yMm = e.point.z / MM;
                placeCornerCabinetAt(xMm, yMm);
                setEditMode("select");
                return;
              }
              if (editMode === "place-island-run") {
                const xMm = e.point.x / MM;
                const yMm = e.point.z / MM;
                const spec = useEditStore.getState().islandPlaceSpec;
                placeIslandRunAt(xMm, yMm, spec);
                setEditMode("select");
                return;
              }
              setSelectedId(null);
            }}
          >
            <shapeGeometry args={[floorShape]} />
            <meshStandardMaterial
              color={floorPbr.color}
              roughness={floorPbr.roughness}
              metalness={floorPbr.metalness}
              envMapIntensity={recipe.envIntensity * 0.5}
            />
          </mesh>
        );
      })() : null}

      <ContactShadows
        position={[cx, 0.002, cz]}
        opacity={
          contactAo
            ? Math.min(0.95, recipe.contactOpacity * 1.35)
            : recipe.contactOpacity * 0.55
        }
        scale={Math.max(roomW, roomD) * 1.35}
        blur={contactAo ? 2.8 : 1.8}
        far={contactAo ? 6 : 3.5}
        resolution={contactAo ? 1024 : 512}
        frames={1}
        color={mood === "night" ? "#000000" : "#1a1510"}
      />

      {visibility.ceiling && floorShape
        ? (() => {
            const room = scene.roomFinishes ?? createDefaultRoomFinishes();
            const ceilPbr = pbrFromFinish(room.ceiling, {
              color: recipe.ceilingColor,
              roughness: 1,
              metalness: 0,
            });
            // Heightfield when zones exist and/or ceiling is pitched so
            // flat height regions show as stepped undersides in 3D (W13-D).
            if (ceilingUsesHeightfield(scene)) {
              return (
                <SlopingCeilingMesh
                  scene={scene}
                  color={ceilPbr.color}
                  roughness={ceilPbr.roughness}
                  metalness={ceilPbr.metalness}
                  envMapIntensity={recipe.envIntensity * 0.25}
                />
              );
            }
            return (
              <mesh rotation={[-Math.PI / 2, 0, 0]} position={[cx, roomH, cz]}>
                <shapeGeometry args={[floorShape]} />
                <meshStandardMaterial
                  color={ceilPbr.color}
                  roughness={ceilPbr.roughness}
                  metalness={ceilPbr.metalness}
                  envMapIntensity={recipe.envIntensity * 0.25}
                  side={THREE.DoubleSide}
                />
              </mesh>
            );
          })()
        : null}

      <VrFootprints cx={cx} cz={cz} roomW={roomW} roomD={roomD} />

      {/* South wall cutaway (Winner Flex Day view) — keep other walls solid. */}
      {visibility.walls
        ? scene.walls
            .filter((wall) => wall.id !== "wall-south" && wall.boundary !== "virtual")
            .map((wall) => {
              const room = scene.roomFinishes ?? createDefaultRoomFinishes();
              const wf = wallFinish(wall, room);
              const pbr = pbrFromFinish(wf, { color: recipe.wallColor });
              return (
                <WallMesh
                  key={wall.id}
                  wall={wall}
                  selected={isIdSelected(wall.id)}
                  objects={scene.objects}
                  finishColorHex={pbr.color}
                  finishRoughness={pbr.roughness}
                  finishMetalness={pbr.metalness}
                />
              );
            })
        : null}

      {(scene.layers.tiles !== false ? scene.tileAreas ?? [] : []).map(
        (tile) => {
          if (isFloorTile(tile)) {
            return (
              <FloorTileMesh
                key={tile.id}
                tile={tile}
                selected={isIdSelected(tile.id)}
              />
            );
          }
          if (tile.wallId === "wall-south") return null;
          const wall = scene.walls.find((w) => w.id === tile.wallId);
          if (!wall) return null;
          return (
            <TileAreaMesh
              key={tile.id}
              tile={tile}
              wall={wall}
              selected={isIdSelected(tile.id)}
            />
          );
        },
      )}

      {(scene.layers.wallFeatures !== false
        ? scene.wallFeatures ?? []
        : []
      ).map((feat) => {
        if (feat.wallId === "wall-south") return null;
        const wall = scene.walls.find((w) => w.id === feat.wallId);
        if (!wall) return null;
        return (
          <WallFeatureMesh
            key={feat.id}
            feature={feat}
            wall={wall}
            objects={scene.objects}
            selected={isIdSelected(feat.id)}
          />
        );
      })}

      {scene.objects
        .filter((obj) => {
          if (
            isFloorCeilingKind(obj.kind) &&
            scene.layers.floorCeiling === false
          ) {
            return false;
          }
          return objectVisible(obj, visibility);
        })
        .map((obj) => (
          <SceneObjectMesh
            key={obj.id}
            obj={obj}
            selected={isIdSelected(obj.id)}
            suppressFakeCounter={scene.objects.some((o) => o.kind === "worktop")}
          />
        ))}

      {scene.layers.install !== false
        ? (scene.installSymbols ?? []).map((sym) => (
            <InstallSymbolCue
              key={sym.id}
              sym={sym}
              walls={scene.walls}
              roomHeightMm={scene.roomHeightMm}
              selected={isIdSelected(sym.id)}
            />
          ))
        : null}

      {scene.layers.install !== false
        ? (scene.pipeRuns ?? []).map((pipe) => (
            <PipeRunCue
              key={pipe.id}
              pipe={pipe}
              selected={isIdSelected(pipe.id)}
            />
          ))
        : null}
    </>
  );
}

/**
 * Perspective window — React Three Fiber viewport synced to shared CAD scene.
 */
export function PerspectiveViewport() {
  const scene = useCadScene();
  const lightingPreset = usePerspectiveStore((s) => s.lightingPreset);
  const customProfile = usePerspectiveStore((s) => s.customProfile);
  const sceneRemountKey = usePerspectiveStore((s) => s.sceneRemountKey);
  const fullscreenRequest = usePerspectiveStore((s) => s.fullscreenRequest);
  const vrMode = usePerspectiveStore((s) => s.vrMode);
  const showcasePlaying = usePerspectiveStore((s) => s.showcasePlaying);
  const cameraPathPlaying = usePerspectiveStore((s) => s.cameraPathPlaying);
  const cameraPathPlayMode = usePerspectiveStore((s) => s.cameraPathPlayMode);
  const stopCameraPath = usePerspectiveStore((s) => s.stopCameraPath);
  const preview360Active = usePerspectiveStore((s) => s.preview360Active);
  const presentationMode = usePerspectiveStore((s) => s.presentationMode);
  const presentationShowBranding = usePerspectiveStore(
    (s) => s.presentationShowBranding,
  );
  const viewpoints = usePerspectiveStore((s) => s.viewpoints);
  const activeViewpointId = usePerspectiveStore((s) => s.activeViewpointId);
  const cycleViewpoint = usePerspectiveStore((s) => s.cycleViewpoint);
  const goToViewpoint = usePerspectiveStore((s) => s.goToViewpoint);
  const setPresentationMode = usePerspectiveStore((s) => s.setPresentationMode);
  const quality = usePerspectiveStore((s) => s.quality);
  const branding = useShellModulesStore((s) => s.branding);
  const orgName = useShellModulesStore((s) => s.orgPrefs.orgName);
  const rootRef = useRef<HTMLDivElement>(null);
  const controlsRef = useRef<{
    target: THREE.Vector3;
    update: () => void;
    minDistance: number;
    maxDistance: number;
  } | null>(null);

  const bounds = useMemo(() => roomBounds(scene), [scene]);
  const camFrame = useMemo(() => {
    const cx = ((bounds.minX + bounds.maxX) / 2) * MM;
    const cz = ((bounds.minY + bounds.maxY) / 2) * MM;
    const roomW = (bounds.maxX - bounds.minX) * MM;
    const roomD = (bounds.maxY - bounds.minY) * MM;
    const roomH = scene.roomHeightMm * MM;
    return framePerspectiveCamera(cx, cz, roomW, roomD, roomH);
  }, [bounds, scene.roomHeightMm]);

  const activeVp =
    viewpoints.find((v) => v.id === activeViewpointId) ?? viewpoints[0] ?? null;

  const badgeLabel =
    lightingPreset === "custom"
      ? `1: ${customProfile.name}`
      : `1: ${LIGHTING_PRESET_LABELS[lightingPreset]}`;

  useEffect(() => {
    if (fullscreenRequest <= 0) return;
    const el = rootRef.current;
    if (!el) return;
    if (document.fullscreenElement === el) {
      void document.exitFullscreen();
    } else {
      void el.requestFullscreen?.();
    }
  }, [fullscreenRequest]);

  useEffect(() => {
    if (!presentationMode) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        setPresentationMode(false);
        return;
      }
      if (e.key === "ArrowRight" || e.key === "PageDown" || e.key === " ") {
        e.preventDefault();
        cycleViewpoint("next");
        return;
      }
      if (e.key === "ArrowLeft" || e.key === "PageUp") {
        e.preventDefault();
        cycleViewpoint("prev");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [presentationMode, cycleViewpoint, setPresentationMode]);

  useEffect(() => {
    if (!cameraPathPlaying || presentationMode) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        stopCameraPath();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [cameraPathPlaying, presentationMode, stopCameraPath]);

  const dpr: [number, number] =
    quality.mode === "full" ? [1, 2] : [1, 1.5];

  const modeClass = [
    vrMode ? "vr-on" : "",
    showcasePlaying ? "showcase-on" : "",
    cameraPathPlaying ? "camerapath-on" : "",
    preview360Active ? "preview360-on" : "",
    presentationMode ? "presentation-on" : "",
  ]
    .filter(Boolean)
    .join(" ");

  let hint = "Orbit drag · scroll zoom · click to select";
  if (presentationMode) {
    hint = "Presentation · ← → cycle viewpoints · Esc exit";
  } else if (vrMode) {
    hint =
      "VR walkthrough · WASD move · click look · footprints teleport · Ctrl+M exit";
  } else if (cameraPathPlaying) {
    hint = `Camera path (${cameraPathPlayMode}) · local WebGL not Flex Cloud · Esc/Perspective menu stop`;
  } else if (showcasePlaying) {
    hint = "Showcase orbit · auto camera path · stop from Perspective / Additional modules";
  } else if (preview360Active) {
    hint = "360° preview · drag to look · Capture cubemap / equirect from menu";
  }

  const showPresentationBrand =
    presentationMode &&
    presentationShowBranding &&
    branding.showOnPresentation;
  const presentationLogoSrc = showPresentationBrand
    ? resolveBrandingLogoSrc(branding)
    : null;
  const presentationShopName =
    branding.shopName.trim() || orgName.trim() || "StudioCAD";
  const presentationFooter = branding.footer.trim();

  return (
    <div
      className={`cad-viewport cad-perspective${modeClass ? ` ${modeClass}` : ""}`}
      id="perspective-viewport"
      ref={rootRef}
    >
      {!presentationMode ? (
        <div className="cad-viewport-titlebar">
          <span id="perspective-viewport-title-label">
            Perspective - 1 : {badgeLabel}
          </span>
          <span className="cad-viewport-badge" id="perspective-lighting-badge">
            {badgeLabel}
          </span>
          {showcasePlaying ? (
            <span
              className="cad-viewport-badge cad-viewport-badge-showcase"
              id="perspective-showcase-badge"
            >
              Showcase
            </span>
          ) : null}
          {cameraPathPlaying ? (
            <button
              type="button"
              className="cad-viewport-badge cad-viewport-badge-camerapath"
              id="perspective-camera-path-badge"
              title="Stop local camera path"
              onClick={() => stopCameraPath()}
            >
              Path · {cameraPathPlayMode}
            </button>
          ) : null}
          {preview360Active ? (
            <span
              className="cad-viewport-badge cad-viewport-badge-360"
              id="perspective-360-badge"
            >
              360°
            </span>
          ) : null}
        </div>
      ) : null}
      <div className="cad-perspective-canvas" id="perspective-r3f-root">
        <Canvas
          key={sceneRemountKey}
          shadows
          dpr={dpr}
          camera={{
            position: camFrame.position,
            fov: vrMode
              ? 68
              : preview360Active
                ? 75
                : (activeVp?.fov ?? 42),
            // Scene is in meters; keep near far enough to avoid wall clipping
            // when orbiting near cabinets, without eating into the room.
            near: 0.12,
            far: 120,
          }}
          gl={{
            antialias: quality.antiAliasing > 0,
            preserveDrawingBuffer: true,
            toneMapping: THREE.ACESFilmicToneMapping,
            outputColorSpace: THREE.SRGBColorSpace,
          }}
        >
          <KitchenScene controlsRef={controlsRef} />
        </Canvas>
      </div>
      {presentationMode ? (
        <div
          className="cad-presentation-chrome"
          id="perspective-presentation-chrome"
        >
          {showPresentationBrand ? (
            <div
              className="cad-presentation-brand"
              id="perspective-presentation-brand"
            >
              {presentationLogoSrc ? (
                <img
                  className="cad-presentation-logo"
                  src={presentationLogoSrc}
                  alt=""
                />
              ) : null}
              <div className="cad-presentation-brand-text">
                <span className="cad-presentation-shop">
                  {presentationShopName}
                </span>
                {presentationFooter ? (
                  <span className="cad-presentation-footer">
                    {presentationFooter}
                  </span>
                ) : null}
              </div>
            </div>
          ) : null}
          <div className="cad-presentation-top">
            <span className="cad-presentation-title">
              {activeVp?.name ?? "Presentation"}
            </span>
            <span className="cad-presentation-count">
              {viewpoints.length === 0
                ? "0 viewpoints"
                : `${Math.max(1, viewpoints.findIndex((v) => v.id === activeViewpointId) + 1)} / ${viewpoints.length}`}
            </span>
            <button
              type="button"
              className="cad-presentation-exit"
              id="btn-presentation-exit"
              onClick={() => setPresentationMode(false)}
            >
              Exit
            </button>
          </div>
          <div className="cad-presentation-nav">
            <button
              type="button"
              id="btn-presentation-prev"
              disabled={viewpoints.length === 0}
              onClick={() => cycleViewpoint("prev")}
            >
              ← Prev
            </button>
            <ul className="cad-presentation-list" id="presentation-viewpoint-list">
              {viewpoints.map((vp) => (
                <li key={vp.id}>
                  <button
                    type="button"
                    className={
                      vp.id === activeViewpointId
                        ? "cad-presentation-vp active"
                        : "cad-presentation-vp"
                    }
                    onClick={() => goToViewpoint(vp.id)}
                  >
                    {vp.name}
                  </button>
                </li>
              ))}
            </ul>
            <button
              type="button"
              id="btn-presentation-next"
              disabled={viewpoints.length === 0}
              onClick={() => cycleViewpoint("next")}
            >
              Next →
            </button>
          </div>
        </div>
      ) : (
        <div className="cad-viewport-hint">{hint}</div>
      )}
    </div>
  );
}
