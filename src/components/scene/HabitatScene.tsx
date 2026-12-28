import {
  Component,
  Suspense,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { ErrorInfo, ReactNode } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { OrbitControls, useGLTF, useTexture } from "@react-three/drei";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import {
  BARK_TEXTURE_URLS,
  ENVIRONMENT_HDRI_URL,
  extendMeshoptLoader,
  FOREST_ENVIRONMENT_URL,
  FOREST_FLOOR_URLS,
  getHabitatFlowerSpecs,
  GRASS_SURFACE_URLS,
  loadCoreFloraLibrary,
  loadFlowerBatch,
  loadTallWildGrassPrototypes,
  loadWoodlandLibrary,
  MOUNTAIN_PANORAMA_URL,
  SOIL_TEXTURE_URLS,
  type FloraPrototype,
  type LoadedFlowerSpecies,
} from "@/components/scene/habitatAssets";
import {
  ACESFilmicToneMapping,
  AdditiveBlending,
  BackSide,
  Box3,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  CatmullRomCurve3,
  Color,
  DepthTexture,
  DirectionalLight,
  DoubleSide,
  EquirectangularReflectionMapping,
  Euler,
  Group,
  HalfFloatType,
  IcosahedronGeometry,
  InstancedMesh,
  MathUtils,
  Matrix3,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  NearestFilter,
  Object3D,
  OrthographicCamera,
  PlaneGeometry,
  PMREMGenerator,
  Quaternion,
  Raycaster,
  RepeatWrapping,
  Scene,
  ShaderMaterial,
  SRGBColorSpace,
  UnsignedIntType,
  Vector2,
  Vector3,
  WebGLRenderTarget,
} from "three";
import type { Texture } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { HDRLoader } from "three/examples/jsm/loaders/HDRLoader.js";
import { TubeGeometry } from "three";
import { acceleratedRaycast, MeshBVH } from "three-mesh-bvh";
import type { Habitat, RotaTipi, Tur } from "@/data";
import { HABITAT_ORTAMI, getKonumAyar } from "@/habitat";
import {
  isSceneAudioMuted,
  setSceneAudioMuted,
  startSceneAudio,
  stopSceneAudio,
  triggerWingFlapSound,
} from "@/audio";
import {
  createButterflyRig,
  type ButterflyPose,
  type ButterflyRigInstance,
} from "@/components/scene/butterflyRig";
import { sampleGroundHeight, SceneColliders } from "@/components/scene/sceneColliders";

interface HabitatSceneProps {
  tur: Tur;
  onClose?: () => void;
  onFullscreen: () => void;
  embedded?: boolean;
  onPrevSpecies?: () => void;
  onNextSpecies?: () => void;
  prevLabel?: string;
  nextLabel?: string;
  isFullscreen?: boolean;
  audioActive?: boolean;
}

interface BoundaryProps {
  children: ReactNode;
  fallback: ReactNode;
  onError?: () => void;
}

interface ErrorState {
  failed: boolean;
}

const FOREST_SCALE = 0.5;

// Görsel olarak doğrulanmış taşlık-kayalık noktalar (scale=0.5 sonrası koordinatlar)
const ROCKY_ANCHORS = [
  new Vector3(31.0, 85.93, 27.0), // #4 geniş kayalık plato
  new Vector3(31.0, 85.93, 27.0), // #4
  new Vector3(-1.0, 86.83, 39.0), // #2 kayalık sırt
  new Vector3(19.0, 87.03, 27.0), // #0 kayalık çıkıntı
];

/**
 * Sahne GLB'sinden ölçülen oynanabilir alan sınırları (anchor'a göre yerel x,z).
 * Dış sınır: tel çit hattı (açıklığın merkez (0,0) tarafı "iç"tir) + yarıçap.
 * Zemin sınırı: açıklık merkezine göre yükseklik penceresi; yamaç uçurumları
 * ve çitin arkasındaki orman tabanı bu pencereyle dışarıda kalır.
 */
interface MapBounds {
  maxRadius: number;
  minRelH: number;
  maxRelH: number;
  fence: Array<[number, number]>;
}

const MAP_BOUNDS: MapBounds[] = [
  {
    // #4 geniş kayalık plato (tüm sahne keşfi)
    maxRadius: 10.5,
    minRelH: -1.35,
    maxRelH: 1.85,
    fence: [
      [-21.28, -0.61],
      [-17.44, -2.24],
      [-14.76, -3.03],
      [-13.41, -3.46],
      [-12.04, -3.58],
      [-10.6, -3.72],
      [-9.27, -3.9],
      [-7.9, -3.98],
      [-6.48, -4.0],
      [-5.11, -3.87],
      [-3.72, -3.89],
      [-2.34, -3.9],
      [-0.96, -3.61],
      [0.4, -3.43],
      [1.77, -3.11],
      [3.15, -2.12],
      [4.5, -1.42],
    ],
  },
  {
    // #4 (aynı anchor)
    maxRadius: 10.5,
    minRelH: -1.35,
    maxRelH: 1.85,
    fence: [
      [-21.28, -0.61],
      [-17.44, -2.24],
      [-14.76, -3.03],
      [-13.41, -3.46],
      [-12.04, -3.58],
      [-10.6, -3.72],
      [-9.27, -3.9],
      [-7.9, -3.98],
      [-6.48, -4.0],
      [-5.11, -3.87],
      [-3.72, -3.89],
      [-2.34, -3.9],
      [-0.96, -3.61],
      [0.4, -3.43],
      [1.77, -3.11],
      [3.15, -2.12],
      [4.5, -1.42],
    ],
  },
  {
    // #2 kayalık sırt
    maxRadius: 9.2,
    minRelH: -1.25,
    maxRelH: 1.65,
    fence: [
      [-13.7, 5.4],
      [-12.72, 4.26],
      [-11.77, 3.41],
      [-10.6, 2.5],
      [-9.35, 1.58],
      [-8.26, 0.72],
      [-7.1, -0.13],
      [-6.25, -0.98],
      [-5.26, -1.82],
      [-3.98, -2.66],
      [-3.03, -3.49],
      [-2.14, -4.32],
      [-1.18, -5.14],
      [-0.14, -5.94],
      [1.22, -6.66],
      [2.57, -7.41],
      [3.66, -8.24],
      [4.71, -9.03],
      [5.87, -9.65],
    ],
  },
  {
    // #0 kayalık çıkıntı
    maxRadius: 9.2,
    minRelH: -1.25,
    maxRelH: 1.65,
    fence: [
      [-16.34, 3.76],
      [-15.27, 2.96],
      [-14.13, 2.35],
      [-12.94, 1.71],
      [-11.74, 0.91],
      [-10.52, 0.25],
      [-9.28, -0.61],
      [-8.02, -1.2],
      [-6.74, -1.8],
      [-5.44, -2.24],
      [-4.11, -2.66],
      [-2.76, -3.03],
      [-1.41, -3.46],
      [-0.04, -3.58],
      [1.42, -3.71],
      [2.73, -3.9],
      [4.12, -3.98],
      [5.51, -4.0],
      [6.89, -3.87],
      [8.26, -3.89],
      [9.64, -3.89],
      [11.0, -3.61],
      [12.4, -3.45],
      [13.75, -3.1],
      [15.15, -2.12],
      [16.5, -1.42],
    ],
  },
];

// Makro ölçek: kelebeğin kanat açıklığına orantılı (~8–13 cm)
const MACRO_SPAN_FACTOR = 0.026;

const CAMERA_CFG = {
  introDistance: 0.42,
  targetDistance: 0.42,
  initialHeight: 0.14,
  minDistance: 0.3,
  maxDistance: 0.68,
  minPolarAngle: 0.25,
  maxPolarAngle: Math.PI * 0.48,
  groundClearance: 0.16,
  maxAltitudeAboveBase: 3.6,
  fenceMargin: 0.36,
  radialMargin: 0.36,
  followSharpness: 10.5,
  armPullInSharpness: 18.0,
  armReleaseSharpness: 3.0,
  lookAheadScale: 0.02,
  near: 0.01,
  far: 240,
};

const FLIGHT_CFG = {
  maxFrameDelta: 0.06,
  rotationSmoothing: 6.2,
  cruiseMinDuration: 6.5,
  cruiseMaxDuration: 12.5,
  approachDuration: 1.5,
  landingDuration: 0.95,
  perchedMinDuration: 2.6,
  perchedMaxDuration: 5.5,
  takeoffDuration: 1.15,
  cruiseSpeed: 0.52,
  maxFlightSpeed: 0.72,
  acceleration: 1.55,
};

const ROAM_CFG = {
  minRadius: 0.35,
  minCruiseClearance: 0.26,
  maxCruiseHeight: 1.65,
  clearingMaxRadius: 3.8,
  recentPerchMemory: 16,
  preferredMinHopDist: 1.8,
  /** Her uçuş turunda iniş yapmadan kesintisiz devam etme olasılığı */
  cruiseSkipChance: 0.42,
};

type FlightState =
  | "CRUISING"
  | "APPROACH"
  | "SOFT_LANDING"
  | "PERCHED"
  | "GENTLE_TAKEOFF";

type PerchKind =
  | "flower"
  | "flower-stem"
  | "grass"
  | "grass-stem"
  | "rock"
  | "tree"
  | "treetop";

interface PerchTarget {
  id: string;
  x: number;
  y: number;
  z: number;
  normal: Vector3;
  kind: PerchKind;
  plant?: Group;
  contactLocal?: Vector3;
  localNormal?: Vector3;
}

interface ObstacleCylinder {
  x: number;
  z: number;
  minY: number;
  maxY: number;
  radius: number;
}

interface ButterflyMotionState {
  position: Vector3;
  velocity: Vector3;
  heading: Vector3;
  downwash: number;
  contactPlant: Group | null;
  contactPoint: Vector3;
  contactLoad: number;
  landingImpulse: Vector3;
  landingImpulseStrength: number;
}

const WORLD_UP = new Vector3(0, 1, 0);

interface RockSurface {
  y: number;
  normal: Vector3;
  vegetation: boolean;
  grassOk: boolean;
}

interface TerrainHeightGrid {
  size: number;
  halfExtent: number;
  cellSize: number;
  baseY: number;
  heights: Float32Array;
  normals: Float32Array;
  vegetation: Uint8Array;
  grassCover: Uint8Array;
}

function bakeTerrainHeightGrid(
  groundMeshes: Object3D[],
  bounds: MapBounds,
  baseGroundY: number,
  raycaster: Raycaster,
  origin: Vector3,
  dir: Vector3,
): TerrainHeightGrid {
  const size = 160;
  const halfExtent = Math.max(30, bounds.maxRadius + 16);
  const cellSize = (halfExtent * 2) / (size - 1);
  const heights = new Float32Array(size * size);
  const normals = new Float32Array(size * size * 3);
  const vegetation = new Uint8Array(size * size);
  const grassCover = new Uint8Array(size * size);

  for (let iz = 0; iz < size; iz++) {
    const z = -halfExtent + iz * cellSize;
    for (let ix = 0; ix < size; ix++) {
      const x = -halfExtent + ix * cellSize;
      const idx = iz * size + ix;
      const s = sampleRockSurface(
        x,
        z,
        groundMeshes,
        raycaster,
        origin,
        dir,
        Number.NaN,
      );
      if (Number.isFinite(s.y)) {
        heights[idx] = s.y;
        vegetation[idx] = s.vegetation && s.normal.y > 0.56 ? 1 : 0;
        grassCover[idx] = s.grassOk && s.normal.y > 0.44 ? 1 : 0;
        normals[idx * 3] = s.normal.x;
        normals[idx * 3 + 1] = s.normal.y;
        normals[idx * 3 + 2] = s.normal.z;
      } else {
        heights[idx] = baseGroundY;
        normals[idx * 3] = 0;
        normals[idx * 3 + 1] = 1;
        normals[idx * 3 + 2] = 0;
      }
    }
  }

  return { size, halfExtent, cellSize, baseY: baseGroundY, heights, normals, vegetation, grassCover };
}

function isVegetationSpot(grid: TerrainHeightGrid | null, x: number, z: number, radius = 0.2) {
  if (!grid) return false;
  const { size, halfExtent, cellSize, vegetation } = grid;
  const x0 = Math.floor((x - radius + halfExtent) / cellSize);
  const x1 = Math.ceil((x + radius + halfExtent) / cellSize);
  const z0 = Math.floor((z - radius + halfExtent) / cellSize);
  const z1 = Math.ceil((z + radius + halfExtent) / cellSize);
  if (x0 < 0 || z0 < 0 || x1 >= size || z1 >= size) return false;
  for (let iz = z0; iz <= z1; iz++) {
    for (let ix = x0; ix <= x1; ix++) {
      if (!vegetation[iz * size + ix]) return false;
    }
  }
  return true;
}

function isGrassSpot(grid: TerrainHeightGrid | null, x: number, z: number, radius = 0.16) {
  if (!grid) return false;
  const { size, halfExtent, cellSize, grassCover } = grid;
  const x0 = Math.floor((x - radius + halfExtent) / cellSize);
  const x1 = Math.ceil((x + radius + halfExtent) / cellSize);
  const z0 = Math.floor((z - radius + halfExtent) / cellSize);
  const z1 = Math.ceil((z + radius + halfExtent) / cellSize);
  if (x0 < 0 || z0 < 0 || x1 >= size || z1 >= size) return false;
  for (let iz = z0; iz <= z1; iz++) {
    for (let ix = x0; ix <= x1; ix++) {
      if (!grassCover[iz * size + ix]) return false;
    }
  }
  return true;
}

/** Çimenli alanlarda kelebeğin içine gömülmemesi için yaklaşık çimen/çiçek tepe yüksekliği. */
function getMeadowCanopyY(
  grid: TerrainHeightGrid | null,
  x: number,
  z: number,
  groundY: number,
): number {
  return isGrassSpot(grid, x, z, 0.26) ? groundY + 0.195 : groundY + 0.015;
}

/** InstancedMesh için güvenli sınır küresi + frustum culling etkinleştirici. */
function enableInstancedFrustumCulling(mesh: InstancedMesh, padRadius = 1.0) {
  mesh.computeBoundingSphere();
  if (mesh.boundingSphere) {
    mesh.boundingSphere.radius += padRadius;
  }
  mesh.frustumCulled = true;
}

/** Kalabalık InstancedMesh kümelerini 4 mekansal çeyreğe ayırarak GPU frustum elemesini etkinleştirir. */
function splitByQuadrant<T extends { x: number; z: number }>(
  items: T[],
  minSplitCount = 24,
): T[][] {
  if (items.length < minSplitCount) return [items];
  const buckets: T[][] = [[], [], [], []];
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    const q = (it.x >= 0 ? 0 : 1) + (it.z >= 0 ? 0 : 2);
    buckets[q].push(it);
  }
  return buckets.filter((b) => b.length > 0);
}

function sampleTerrainGrid(
  grid: TerrainHeightGrid | null,
  x: number,
  z: number,
  fallbackY: number,
  outNormal?: Vector3,
): number {
  if (!grid) {
    if (outNormal) outNormal.set(0, 1, 0);
    return fallbackY;
  }
  const { size, halfExtent, cellSize, heights, normals } = grid;
  const gx = MathUtils.clamp((x + halfExtent) / cellSize, 0, size - 1.0001);
  const gz = MathUtils.clamp((z + halfExtent) / cellSize, 0, size - 1.0001);
  const ix = Math.floor(gx);
  const iz = Math.floor(gz);
  const fx = gx - ix;
  const fz = gz - iz;
  const i00 = iz * size + ix;
  const i10 = i00 + 1;
  const i01 = i00 + size;
  const i11 = i01 + 1;

  const h0 = heights[i00] + (heights[i10] - heights[i00]) * fx;
  const h1 = heights[i01] + (heights[i11] - heights[i01]) * fx;
  const h = h0 + (h1 - h0) * fz;

  if (outNormal) {
    const o00 = i00 * 3;
    const o10 = i10 * 3;
    const o01 = i01 * 3;
    const o11 = i11 * 3;
    const nx0 = normals[o00] + (normals[o10] - normals[o00]) * fx;
    const nx1 = normals[o01] + (normals[o11] - normals[o01]) * fx;
    const ny0 = normals[o00 + 1] + (normals[o10 + 1] - normals[o00 + 1]) * fx;
    const ny1 = normals[o01 + 1] + (normals[o11 + 1] - normals[o01 + 1]) * fx;
    const nz0 = normals[o00 + 2] + (normals[o10 + 2] - normals[o00 + 2]) * fx;
    const nz1 = normals[o01 + 2] + (normals[o11 + 2] - normals[o01 + 2]) * fx;
    outNormal.set(
      nx0 + (nx1 - nx0) * fz,
      ny0 + (ny1 - ny0) * fz,
      nz0 + (nz1 - nz0) * fz,
    );
    if (outNormal.lengthSq() > 1e-6) outNormal.normalize();
    else outNormal.set(0, 1, 0);
  }

  return h;
}

function quinticEase(t: number) {
  const c = MathUtils.clamp(t, 0, 1);
  return c * c * c * (c * (c * 6 - 15) + 10);
}

function seededRand(seed: number) {
  const v = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return v - Math.floor(v);
}

function isGroundMeshName(name: string) {
  const lower = name.toLowerCase();
  return /sloped_rock|broken_rocks|rock_decal|ground_dirt|dirt_road|terrain_far|fallen_.*leaves|cobblestone|grass_close|aerial_grass|mud_pile|road_edge_gravel/.test(
    lower,
  );
}

function isVerticalPerch(kind: PerchKind) {
  return kind === "tree" || kind === "flower-stem" || kind === "grass-stem";
}

// useFrame içindeki sıcak yollarda sıfır tahsisat için paylaşılan dönüş tamponları.
// Bu nesneler her çağrıda üzerine yazılır; yalnızca hemen tüketilmeli, saklanmamalıdır.
const ROCK_SURFACE_SCRATCH: RockSurface = {
  y: 0,
  normal: new Vector3(0, 1, 0),
  vegetation: false,
  grassOk: false,
};
const ROCK_NORMAL_MATRIX = new Matrix3();
const ROCK_DOWN_DIR = new Vector3(0, -1, 0);
const FENCE_CLAMP_SCRATCH = { x: 0, z: 0 };
const CONSTRAIN_TO_MAP_SCRATCH = { x: 0, z: 0, valid: false };
const CONSTRAIN_TO_MAP_GRID_SCRATCH = { x: 0, z: 0, valid: false };

function sampleRockSurface(
  x: number,
  z: number,
  groundMeshes: Object3D[],
  raycaster: Raycaster,
  origin: Vector3,
  dir: Vector3,
  fallbackY = 0,
): RockSurface {
  const surface = ROCK_SURFACE_SCRATCH;
  const normal = surface.normal;
  normal.set(0, 1, 0);
  surface.y = fallbackY;
  surface.vegetation = false;
  surface.grassOk = false;
  if (groundMeshes.length === 0) return surface;
  origin.set(x, 12, z);
  raycaster.set(origin, dir);
  raycaster.far = 30;
  const hits = raycaster.intersectObjects(groundMeshes, false);
  let hitIndex = -1;
  for (let i = 0; i < hits.length; i++) {
    const h = hits[i];
    if (h.object.visible && h.face) {
      hitIndex = i;
      break;
    }
  }
  if (hitIndex < 0) return surface;
  const hit = hits[hitIndex];
  if (!hit.face) return surface;
  ROCK_NORMAL_MATRIX.getNormalMatrix(hit.object.matrixWorld);
  normal.copy(hit.face.normal).applyMatrix3(ROCK_NORMAL_MATRIX).normalize();
  if (normal.y < 0) normal.negate();
  let road = false;
  for (let i = 0; i < hits.length; i++) {
    const h = hits[i];
    if (
      h.object.visible &&
      /dirt_road|cobblestone|road_edge/.test(h.object.name.toLowerCase()) &&
      Math.abs(h.point.y - hit.point.y) < 0.2
    ) {
      road = true;
      break;
    }
  }
  const nameAllowsVeg = /grass_close|aerial_grass|ground_dirt|mud_pile|terrain_far/.test(
    hit.object.name.toLowerCase(),
  );
  surface.y = hit.point.y;
  surface.vegetation = !road && (nameAllowsVeg || normal.y > 0.78);
  surface.grassOk = !road && normal.y > 0.44;
  return surface;
}

function isInsideAnyCylinder(
  x: number,
  z: number,
  cylinders: ObstacleCylinder[],
  margin: number,
): boolean {
  for (let i = 0; i < cylinders.length; i++) {
    const c = cylinders[i];
    const r = c.radius + margin;
    const dx = x - c.x;
    const dz = z - c.z;
    if (dx * dx + dz * dz < r * r) return true;
  }
  return false;
}

/**
 * Noktayı çit hattının açıklık merkezi (0,0) tarafında, hattan en az `margin`
 * uzaklıkta tutar; çit dışına taşan noktayı içeri geri iter.
 */
function fenceClamp(
  x: number,
  z: number,
  fence: Array<[number, number]>,
  margin: number,
): { x: number; z: number } {
  let px = x;
  let pz = z;
  for (let pass = 0; pass < 3; pass++) {
    let moved = false;
    for (let i = 0; i < fence.length - 1; i++) {
      const ax = fence[i][0];
      const az = fence[i][1];
      const bx = fence[i + 1][0];
      const bz = fence[i + 1][1];
      const dx = bx - ax;
      const dz = bz - az;
      const lenSq = dx * dx + dz * dz;
      if (lenSq < 1e-8) continue;
      const len = Math.sqrt(lenSq);
      const t = ((px - ax) * dx + (pz - az) * dz) / lenSq;
      const nx = -dz / len;
      const nz = dx / len;
      const side = nx * -ax + nz * -az >= 0 ? 1 : -1;
      const unx = nx * side;
      const unz = nz * side;
      if (t > 0.001 && t < 0.999) {
        const signed = (px - ax) * unx + (pz - az) * unz;
        if (signed < margin) {
          px += (margin - signed) * unx;
          pz += (margin - signed) * unz;
          moved = true;
        }
      } else {
        const ex = t <= 0.001 ? ax : bx;
        const ez = t <= 0.001 ? az : bz;
        const vx = px - ex;
        const vz = pz - ez;
        const d = Math.hypot(vx, vz);
        if (d < margin) {
          if (d > 1e-4) {
            px = ex + (vx / d) * margin;
            pz = ez + (vz / d) * margin;
          } else {
            px = ex + unx * margin;
            pz = ez + unz * margin;
          }
          moved = true;
        }
      }
    }
    if (!moved) break;
  }
  FENCE_CLAMP_SCRATCH.x = px;
  FENCE_CLAMP_SCRATCH.z = pz;
  return FENCE_CLAMP_SCRATCH;
}

/** Nokta (yarıçap + çit) sınırlarının içinde ve kenardan en az `margin` uzakta mı? */
function isInsideBoundsXZ(
  x: number,
  z: number,
  bounds: MapBounds,
  margin: number,
): boolean {
  if (Math.hypot(x, z) > bounds.maxRadius - margin) return false;
  const fence = bounds.fence;
  for (let i = 0; i < fence.length - 1; i++) {
    const ax = fence[i][0];
    const az = fence[i][1];
    const bx = fence[i + 1][0];
    const bz = fence[i + 1][1];
    const dx = bx - ax;
    const dz = bz - az;
    const lenSq = dx * dx + dz * dz;
    if (lenSq < 1e-8) continue;
    const len = Math.sqrt(lenSq);
    const t = ((x - ax) * dx + (z - az) * dz) / lenSq;
    const nx = -dz / len;
    const nz = dx / len;
    const side = nx * -ax + nz * -az >= 0 ? 1 : -1;
    if (t > 0.001 && t < 0.999) {
      if ((x - ax) * nx * side + (z - az) * nz * side < margin) return false;
    } else {
      const ex = t <= 0.001 ? ax : bx;
      const ez = t <= 0.001 ? az : bz;
      if (Math.hypot(x - ex, z - ez) < margin) return false;
    }
  }
  return true;
}

/**
 * Noktayı oynanabilir alana (çit + yarıçap + zemin yükseklik penceresi)
 * yerleştirir. Zemin çok dik/düşükse veya uçurum kenarındaysa noktayı
 * açıklık merkezine doğru kademeli geri çeker.
 */
function constrainToMap(
  x: number,
  z: number,
  bounds: MapBounds,
  margin: number,
  groundMeshes: Object3D[],
  raycaster: Raycaster,
  origin: Vector3,
  dir: Vector3,
  baseGroundY: number,
): { x: number; z: number; valid: boolean } {
  let px = x;
  let pz = z;
  const radialLimit = Math.max(0.3, bounds.maxRadius - margin);
  for (let i = 0; i < 9; i++) {
    const f = fenceClamp(px, pz, bounds.fence, margin);
    px = f.x;
    pz = f.z;
    const r = Math.hypot(px, pz);
    if (r > radialLimit) {
      px *= radialLimit / r;
      pz *= radialLimit / r;
    }
    const s = sampleRockSurface(
      px,
      pz,
      groundMeshes,
      raycaster,
      origin,
      dir,
      Number.NaN,
    );
    if (Number.isFinite(s.y)) {
      const rel = s.y - baseGroundY;
      if (rel >= bounds.minRelH && rel <= bounds.maxRelH) {
        CONSTRAIN_TO_MAP_SCRATCH.x = px;
        CONSTRAIN_TO_MAP_SCRATCH.z = pz;
        CONSTRAIN_TO_MAP_SCRATCH.valid = true;
        return CONSTRAIN_TO_MAP_SCRATCH;
      }
    }
    px *= 0.84;
    pz *= 0.84;
  }
  CONSTRAIN_TO_MAP_SCRATCH.x = px;
  CONSTRAIN_TO_MAP_SCRATCH.z = pz;
  CONSTRAIN_TO_MAP_SCRATCH.valid = false;
  return CONSTRAIN_TO_MAP_SCRATCH;
}

/** O(1) TerrainHeightGrid kullanarak noktayı oynanabilir alana yerleştirir (raycast yok). */
function constrainToMapGrid(
  x: number,
  z: number,
  bounds: MapBounds,
  margin: number,
  grid: TerrainHeightGrid | null,
): { x: number; z: number; valid: boolean } {
  let px = x;
  let pz = z;
  const baseGroundY = grid?.baseY ?? 0;
  const radialLimit = Math.max(0.3, bounds.maxRadius - margin);
  for (let i = 0; i < 9; i++) {
    const f = fenceClamp(px, pz, bounds.fence, margin);
    px = f.x;
    pz = f.z;
    const r = Math.hypot(px, pz);
    if (r > radialLimit) {
      px *= radialLimit / r;
      pz *= radialLimit / r;
    }
    const y = sampleTerrainGrid(grid, px, pz, baseGroundY);
    const rel = y - baseGroundY;
    if (rel >= bounds.minRelH && rel <= bounds.maxRelH) {
      CONSTRAIN_TO_MAP_GRID_SCRATCH.x = px;
      CONSTRAIN_TO_MAP_GRID_SCRATCH.z = pz;
      CONSTRAIN_TO_MAP_GRID_SCRATCH.valid = true;
      return CONSTRAIN_TO_MAP_GRID_SCRATCH;
    }
    px *= 0.84;
    pz *= 0.84;
  }
  CONSTRAIN_TO_MAP_GRID_SCRATCH.x = px;
  CONSTRAIN_TO_MAP_GRID_SCRATCH.z = pz;
  CONSTRAIN_TO_MAP_GRID_SCRATCH.valid = false;
  return CONSTRAIN_TO_MAP_GRID_SCRATCH;
}

function buildPerchQuaternion(
  normal: Vector3,
  headingHint: Vector3,
  vertical: boolean,
  restAngle: number,
  outQuat: Quaternion,
  tmpForward: Vector3,
  tmpRight: Vector3,
  tmpMat: Matrix4,
) {
  const n = normal.lengthSq() > 1e-6 ? normal : WORLD_UP;
  if (vertical) {
    // Ağaç gövdesi ve bitki saplarında kelebek başı yukarı ağırlıklı doğal açıyla tutunur
    tmpForward.copy(WORLD_UP).addScaledVector(n, -WORLD_UP.dot(n));
    if (tmpForward.lengthSq() < 1e-5) {
      tmpForward.copy(headingHint).addScaledVector(n, -headingHint.dot(n));
    }
    if (tmpForward.lengthSq() < 1e-5) tmpForward.set(0, 0, 1);
    tmpForward.normalize();
    tmpRight.crossVectors(n, tmpForward).normalize();
    const cs = Math.cos(restAngle);
    const sn = Math.sin(restAngle);
    tmpForward.multiplyScalar(cs).addScaledVector(tmpRight, sn).normalize();
    tmpRight.crossVectors(n, tmpForward).normalize();
  } else {
    tmpForward.copy(headingHint).addScaledVector(n, -headingHint.dot(n));
    if (tmpForward.lengthSq() < 1e-5) {
      tmpForward.set(0, 0, 1).addScaledVector(n, -n.z);
    }
    if (tmpForward.lengthSq() < 1e-5) tmpForward.set(1, 0, 0);
    tmpForward.normalize();
    tmpRight.crossVectors(n, tmpForward).normalize();
    tmpForward.crossVectors(tmpRight, n).normalize();
  }
  tmpMat.makeBasis(tmpRight, n, tmpForward);
  outQuat.setFromRotationMatrix(tmpMat);
}

class SceneErrorBoundary extends Component<BoundaryProps, ErrorState> {
  state: ErrorState = { failed: false };

  static getDerivedStateFromError(): ErrorState {
    return { failed: true };
  }

  componentDidCatch(error: Error, _info: ErrorInfo) {
    console.error("3B habitat sahnesi oluşturulamadı.", error);
    this.props.onError?.();
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

const SKY_DOME_ROTATION = 1.1;
/** Yön ışığının (güneşin) sahnedeki yönü: gölge ışığı root + (1.1, 1.8, 0.9) */
const SUN_DIR = new Vector3(1.1, 1.8, 0.9).normalize();

const SKY_VERTEX_SHADER = /* glsl */ `
varying vec3 vWorldDir;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldDir = wp.xyz - cameraPosition;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

// Equirect panoramayı örnekler; Rayleigh güneş ışığı, disk, sıcak hale ve alt yarımküre sis karışımı ekler
const SKY_FRAGMENT_SHADER = /* glsl */ `
uniform sampler2D uMap;
uniform float uDomeRot;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uHorizonColor;
uniform vec3 uFogColor;
varying vec3 vWorldDir;
void main() {
  vec3 d = normalize(vWorldDir);
  float c = cos(uDomeRot);
  float s = sin(uDomeRot);
  vec3 ld = vec3(c * d.x - s * d.z, d.y, s * d.x + c * d.z);
  float u = atan(ld.z, ld.x) * 0.15915494 + 0.5;
  float v = asin(clamp(ld.y, -1.0, 1.0)) * 0.31830989 + 0.5;
  vec3 col = texture2D(uMap, vec2(u, v)).rgb;

  // Rayleigh / Mie atmosferik güneş ışığı ve hale
  float sunAmount = max(dot(d, uSunDir), 0.0);
  float zenith = clamp(d.y, 0.0, 1.0);
  vec3 rayleighTint = mix(uHorizonColor, vec3(0.45, 0.68, 0.96), pow(zenith, 0.6));
  col = mix(col, rayleighTint, 0.14 * (1.0 - zenith * 0.65));
  col += uSunColor * (pow(sunAmount, 4.0) * 0.22 + pow(sunAmount, 28.0) * 0.52);
  col += uSunColor * smoothstep(0.9992, 0.9997, sunAmount) * 2.6;

  // Ufuk pusu ve dağ eteği koyu orman yeşili harmanlaması
  float horizon = pow(1.0 - clamp(abs(d.y), 0.0, 1.0), 4.2);
  vec3 mistColor = mix(uFogColor, uHorizonColor, 0.36 + 0.24 * pow(sunAmount, 3.0));
  col = mix(col, mistColor, horizon * 0.38);
  vec3 foothillForest = mix(vec3(0.11, 0.20, 0.11), uFogColor, 0.34);
  float skirtBand = smoothstep(-0.04, 0.05, d.y) * (1.0 - smoothstep(0.05, 0.15, d.y));
  col = mix(col, foothillForest, skirtBand * 0.58);
  float lowMask = smoothstep(-0.04, 0.15, d.y);
  col = mix(mix(foothillForest, uFogColor, 0.42), col, lowMask);

  float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col = mix(vec3(luma), col, 1.08);
  gl_FragColor = vec4(col, 1.0);
}
`;

/** 360° HD fotografik dağ panoraması + gerçek Poly Haven HDRI çevre aydınlatması + güneş/ufuk shader */
function MountainSkyDome({ fogColor }: { fogColor: string }) {
  const { gl, scene } = useThree();
  const texture = useTexture(MOUNTAIN_PANORAMA_URL, (tex) => {
    const img = Array.isArray(tex) ? tex[0] : tex;
    img.colorSpace = SRGBColorSpace;
    img.wrapS = RepeatWrapping;
    img.mapping = EquirectangularReflectionMapping;
    img.needsUpdate = true;
  });

  useEffect(() => {
    let cancelled = false;
    const prevEnv = scene.environment;
    const pmrem = new PMREMGenerator(gl);
    pmrem.compileEquirectangularShader();
    let hdrTex: Texture | null = null;
    let envRT: WebGLRenderTarget | null = null;

    const loader = new HDRLoader();
    loader.load(
      ENVIRONMENT_HDRI_URL,
      (loaded) => {
        if (cancelled) {
          loaded.dispose();
          return;
        }
        hdrTex = loaded;
        hdrTex.mapping = EquirectangularReflectionMapping;
        envRT = pmrem.fromEquirectangular(hdrTex);
        scene.environment = envRT.texture;
        scene.environmentRotation.set(0, SKY_DOME_ROTATION, 0);
      },
      undefined,
      (err) => {
        console.warn("HDRI çevre haritası yüklenemedi, panorama kullanılıyor:", err);
      },
    );

    return () => {
      cancelled = true;
      if (scene.environment === envRT?.texture) {
        scene.environment = prevEnv;
      }
      envRT?.dispose();
      hdrTex?.dispose();
      pmrem.dispose();
    };
  }, [gl, scene]);

  const material = useMemo(
    () =>
      new ShaderMaterial({
        uniforms: {
          uMap: { value: texture },
          uDomeRot: { value: SKY_DOME_ROTATION },
          uSunDir: { value: SUN_DIR.clone() },
          uSunColor: { value: new Color("#ffe6b8") },
          uHorizonColor: { value: new Color("#f7dcb0") },
          uFogColor: { value: new Color(fogColor) },
        },
        vertexShader: SKY_VERTEX_SHADER,
        fragmentShader: SKY_FRAGMENT_SHADER,
        side: BackSide,
        depthWrite: false,
      }),
    [texture, fogColor],
  );
  useEffect(() => () => material.dispose(), [material]);

  return (
    <>
      <primitive object={texture} attach="environment" />
      <mesh
        position={[0, -4, 0]}
        rotation={[0, SKY_DOME_ROTATION, 0]}
        material={material}
        renderOrder={-10}
      >
        <sphereGeometry args={[145, 40, 24]} />
      </mesh>
    </>
  );
}

const GRADE_VERTEX_SHADER = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

// Tek geçişli hızlı post-processing: 6-tap adaptif SSAO + koşullu 8-tap Vogel DoF +
// 6-tap hafif Bloom + 4-tap god rays + ACES Filmic + luma-kapılı 4-komşu FXAA
const GRADE_FRAGMENT_SHADER = /* glsl */ `
uniform sampler2D tScene;
uniform sampler2D tDepth;
uniform vec2 uTexel;
uniform vec2 uSunScreenPos;
uniform float uSunVisible;
uniform vec3 uSunColor;
uniform float uCameraNear;
uniform float uCameraFar;
uniform float uFocusDist;
uniform float uFocalRange;
uniform float uMaxBlur;
uniform float uAoStrength;
varying vec2 vUv;

vec3 acesFilm(vec3 x) {
  const float a = 2.51;
  const float b = 0.03;
  const float c = 2.43;
  const float d = 0.59;
  const float e = 0.14;
  return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
}

vec3 linearToSRGB(vec3 c) {
  vec3 cc = max(c, vec3(0.0));
  return mix(cc * 12.92, 1.055 * pow(cc, vec3(0.41666667)) - 0.055, step(vec3(0.0031308), cc));
}

float luma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }

float linearizeDepth(float d) {
  float z = d * 2.0 - 1.0;
  return (2.0 * uCameraNear * uCameraFar) / max(uCameraFar + uCameraNear - z * (uCameraFar - uCameraNear), 0.0001);
}

void main() {
  float rawDepth = texture2D(tDepth, vUv).r;
  float depthC = linearizeDepth(rawDepth);
  vec3 col = texture2D(tScene, vUv).rgb;

  // 1. 6-tap adaptif Screen-Space Ambient Occlusion (sadece depthC < 26m)
  if (depthC < 26.0 && uAoStrength > 0.01) {
    float aoRadiusPx = clamp(13.0 / max(depthC, 0.25), 3.0, 15.0);
    float rangeMax = clamp(0.14 + depthC * 0.055, 0.14, 1.15);
    float bias = 0.008 + depthC * 0.004;
    float occ = 0.0;
    for (int i = 0; i < 6; i++) {
      float fi = float(i);
      float ang = fi * 2.3999632 + 0.35;
      float rad = (0.34 + 0.66 * ((fi + 0.5) / 6.0)) * aoRadiusPx;
      vec2 aUv = clamp(vUv + vec2(cos(ang), sin(ang)) * rad * uTexel, vec2(0.0), vec2(1.0));
      float dS = linearizeDepth(texture2D(tDepth, aUv).r);
      float diff = depthC - dS;
      if (diff > bias && diff < rangeMax) {
        occ += 1.0 - smoothstep(rangeMax * 0.3, rangeMax, diff);
      }
    }
    float distFade = 1.0 - smoothstep(14.0, 26.0, depthC);
    float ao = 1.0 - clamp((occ / 6.0) * uAoStrength * distFade, 0.0, 0.48);
    col *= ao;
  }

  // 2. Koşullu hafif arka plan Depth of Field (ön plan ve orta açıklık daima keskin)
  float cocRaw = (depthC - uFocusDist) / max(uFocalRange + max(uFocusDist, 0.25) * 0.65, 0.18);
  float coc = clamp(abs(cocRaw), 0.0, 1.0);
  if (depthC > 4.5 && coc > 0.12 && uMaxBlur > 0.01) {
    float blurPx = coc * uMaxBlur;
    vec3 dofSum = col;
    float dofW = 1.0;
    for (int i = 0; i < 8; i++) {
      float fi = float(i);
      float ang = fi * 2.3999632;
      float r = sqrt((fi + 0.5) / 8.0) * blurPx;
      vec2 sUv = clamp(vUv + vec2(cos(ang), sin(ang)) * r * uTexel, vec2(0.0), vec2(1.0));
      float dS = linearizeDepth(texture2D(tDepth, sUv).r);
      float w = (dS >= depthC - 0.12) ? 1.0 : 0.25;
      dofSum += texture2D(tScene, sUv).rgb * w;
      dofW += w;
    }
    col = dofSum / dofW;
  }

  // 3. 6-tap altın açı çok yüksek eşikli hafif Bloom (parlamayı kontrol altında tutar)
  vec3 bloom = vec3(0.0);
  float bwSum = 0.0;
  float threshold = 1.45;
  float knee = 0.22;
  for (int i = 0; i < 6; i++) {
    float fi = float(i);
    float ang = fi * 2.3999632;
    float rad = 2.6 + sqrt((fi + 0.5) / 6.0) * 9.0;
    vec2 off = vec2(cos(ang), sin(ang)) * rad * uTexel;
    vec3 s = texture2D(tScene, clamp(vUv + off, vec2(0.0), vec2(1.0))).rgb;
    float br = max(max(s.r, s.g), s.b);
    float soft = clamp(br - threshold + knee, 0.0, 2.0 * knee);
    soft = (soft * soft) / max(4.0 * knee, 0.0001);
    float contrib = max(soft, br - threshold) / max(br, 0.0001);
    float w = 1.0 + fi * 0.08;
    bloom += s * max(contrib, 0.0) * w;
    bwSum += w;
  }
  col += (bloom / bwSum) * vec3(1.0, 0.90, 0.74) * 0.10;

  // 4. 4-tap hafif crepuscular güneş ışınları (sütlü sis etkisini önler)
  if (uSunVisible > 0.02) {
    vec2 deltaRay = (uSunScreenPos - vUv) * (0.54 / 4.0);
    vec2 rayUv = vUv;
    float rays = 0.0;
    float decay = 1.0;
    for (int i = 0; i < 4; i++) {
      rayUv += deltaRay;
      float sampleLuma = luma(texture2D(tScene, clamp(rayUv, vec2(0.0), vec2(1.0))).rgb);
      rays += smoothstep(0.85, 1.55, sampleLuma) * decay;
      decay *= 0.78;
    }
    vec2 sunDistVec = (vUv - uSunScreenPos) * vec2(1.35, 1.0);
    float mieHalo = exp(-length(sunDistVec) * 3.8) * 0.06;
    col += uSunColor * (rays * 0.020 + mieHalo) * uSunVisible;
  }

  // 5. Netleştirme (unsharp mask) + sadece sert merdivenleşmeye hafif yönlü AA
  vec3 cN = texture2D(tScene, clamp(vUv + vec2(0.0, uTexel.y), vec2(0.0), vec2(1.0))).rgb;
  vec3 cS = texture2D(tScene, clamp(vUv - vec2(0.0, uTexel.y), vec2(0.0), vec2(1.0))).rgb;
  vec3 cE = texture2D(tScene, clamp(vUv + vec2(uTexel.x, 0.0), vec2(0.0), vec2(1.0))).rgb;
  vec3 cW = texture2D(tScene, clamp(vUv - vec2(uTexel.x, 0.0), vec2(0.0), vec2(1.0))).rgb;
  vec3 avg = (cN + cS + cE + cW) * 0.25;
  float lC = luma(col);
  float lMin = min(lC, min(min(luma(cN), luma(cS)), min(luma(cE), luma(cW))));
  float lMax = max(lC, max(max(luma(cN), luma(cS)), max(luma(cE), luma(cW))));
  float lRange = lMax - lMin;
  float sharpAmt = 0.28 * (1.0 - smoothstep(12.0, 45.0, depthC));
  vec3 sharpened = max(col + (col - avg) * sharpAmt, vec3(0.0));
  if (lRange > 0.14) {
    float gH = abs(luma(cE) - luma(cW));
    float gV = abs(luma(cN) - luma(cS));
    vec3 dirAvg = gH > gV ? (cN + cS) * 0.5 : (cE + cW) * 0.5;
    col = mix(sharpened, dirAvg, clamp((lRange - 0.14) * 0.45, 0.0, 0.18));
  } else {
    col = sharpened;
  }

  // 6. ACES Filmic Color Grading (dengeli pozlama, doğal kontrast) + yumuşak vinyet
  col = acesFilm(col * 0.78);
  float l = luma(col);
  col += vec3(-0.006, 0.0, 0.012) * (1.0 - smoothstep(0.0, 0.48, l));
  col += vec3(0.010, 0.004, -0.005) * smoothstep(0.55, 1.0, l);
  vec3 sCurve = col * col * (3.0 - 2.0 * col);
  col = mix(col, sCurve, 0.16);
  float l2 = luma(col);
  col = mix(vec3(l2), col, 1.08);

  vec2 q = (vUv - 0.5) * vec2(1.0, 0.82);
  float vig = smoothstep(0.46, 0.92, length(q) * 1.28);
  col *= mix(1.0, 0.82, vig);

  gl_FragColor = vec4(linearToSRGB(col), 1.0);
}
`;

/**
 * Sahneyi tam yerel çözünürlükte HDR (multisampling = 0) + donanım DepthTexture hedefine çizer.
 * Tek tam ekran geçişte adaptif SSAO, uzak plan DoF, hafif Bloom,
 * god rays, netleştirme + yönlü AA ve ACES Filmic uygulayıp doğrudan ekrana basar.
 */
function PostGrade({
  butterflyRootRef,
}: {
  butterflyRootRef: { current: Group | null };
}) {
  const fwdRef = useRef(new Vector3());
  const sunWorldRef = useRef(new Vector3());
  const focusPosRef = useRef(new Vector3());
  const focusDistRef = useRef(0.55);

  const pipeline = useMemo(() => {
    const depthTexture = new DepthTexture(2, 2, UnsignedIntType);
    depthTexture.minFilter = NearestFilter;
    depthTexture.magFilter = NearestFilter;
    const target = new WebGLRenderTarget(2, 2, {
      type: HalfFloatType,
      samples: 0,
      depthTexture,
    });
    const material = new ShaderMaterial({
      uniforms: {
        tScene: { value: target.texture },
        tDepth: { value: depthTexture },
        uTexel: { value: new Vector2(0.5, 0.5) },
        uSunScreenPos: { value: new Vector2(0.5, 0.5) },
        uSunVisible: { value: 0 },
        uSunColor: { value: new Color("#ffe3b0") },
        uCameraNear: { value: CAMERA_CFG.near },
        uCameraFar: { value: CAMERA_CFG.far },
        uFocusDist: { value: 0.55 },
        uFocalRange: { value: 2.2 },
        uMaxBlur: { value: 0.72 },
        uAoStrength: { value: 0.4 },
      },
      vertexShader: GRADE_VERTEX_SHADER,
      fragmentShader: GRADE_FRAGMENT_SHADER,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    });
    const quadGeometry = new PlaneGeometry(2, 2);
    const quad = new Mesh(quadGeometry, material);
    quad.frustumCulled = false;
    const quadScene = new Scene();
    quadScene.add(quad);
    const quadCamera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
    return { target, depthTexture, material, quadGeometry, quadScene, quadCamera };
  }, []);

  const pipelineRef = useRef(pipeline);
  useEffect(() => {
    pipelineRef.current = pipeline;
    return () => {
      pipeline.depthTexture.dispose();
      pipeline.target.dispose();
      pipeline.material.dispose();
      pipeline.quadGeometry.dispose();
    };
  }, [pipeline]);

  useFrame(({ gl: renderer, scene, camera, size }, rawDelta) => {
    const p = pipelineRef.current;
    const delta = Math.min(rawDelta, 0.06);
    const dpr = renderer.getPixelRatio();
    const w = Math.max(2, Math.round(size.width * dpr));
    const h = Math.max(2, Math.round(size.height * dpr));
    if (p.target.width !== w || p.target.height !== h) {
      p.target.setSize(w, h);
      p.material.uniforms.uTexel.value.set(1 / w, 1 / h);
    }

    const root = butterflyRootRef.current;
    let targetFocus = 0.55;
    if (root) {
      root.getWorldPosition(focusPosRef.current);
      targetFocus = MathUtils.clamp(camera.position.distanceTo(focusPosRef.current), 0.16, 8.0);
    }
    focusDistRef.current = MathUtils.lerp(
      focusDistRef.current,
      targetFocus,
      1 - Math.exp(-delta * 10),
    );
    p.material.uniforms.uFocusDist.value = focusDistRef.current;
    p.material.uniforms.uCameraNear.value = camera.near;
    p.material.uniforms.uCameraFar.value = camera.far;

    camera.getWorldDirection(fwdRef.current);
    const sunDot = fwdRef.current.dot(SUN_DIR);
    const sunVis = MathUtils.smoothstep(sunDot, 0.12, 0.62);
    p.material.uniforms.uSunVisible.value = sunVis;
    if (sunVis > 0.02) {
      sunWorldRef.current
        .copy(camera.position)
        .addScaledVector(SUN_DIR, 100)
        .project(camera);
      p.material.uniforms.uSunScreenPos.value.set(
        sunWorldRef.current.x * 0.5 + 0.5,
        sunWorldRef.current.y * 0.5 + 0.5,
      );
    }

    renderer.setRenderTarget(p.target);
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    renderer.render(p.quadScene, p.quadCamera);
  }, 1);

  return null;
}

const MOTE_VERTEX_SHADER = /* glsl */ `
attribute float aPhase;
uniform float uTime;
uniform float uSpeed;
uniform float uDrift;
uniform float uSize;
uniform float uPixelRatio;
varying float vTwinkle;
void main() {
  vec3 pos = position;
  pos.x += sin(uTime * uSpeed + aPhase) * uDrift;
  pos.y += sin(uTime * (uSpeed * 1.4) + aPhase * 0.7) * uDrift * 0.6;
  pos.z += cos(uTime * (uSpeed * 0.86) + aPhase * 1.3) * uDrift;
  vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
  gl_Position = projectionMatrix * mvPos;
  gl_PointSize = uSize * uPixelRatio * (300.0 / max(-mvPos.z, 0.4));
  vTwinkle = 0.68 + 0.32 * sin(uTime * (uSpeed * 2.1) + aPhase * 2.3);
}
`;

const MOTE_FRAGMENT_SHADER = /* glsl */ `
uniform sampler2D uMap;
uniform float uOpacity;
varying float vTwinkle;
void main() {
  vec4 tex = texture2D(uMap, gl_PointCoord);
  gl_FragColor = vec4(tex.rgb * 1.45, tex.a * uOpacity * vTwinkle);
}
`;

/** Güneş ışığında süzülen GPU-animasyonlu polen/toz parçacıkları (sıfır CPU döngüsü) */
function SunlitMotes({ seed }: { seed: number }) {
  const { gl } = useThree();
  const spriteTex = useMemo(() => {
    const size = 32;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      const grad = ctx.createRadialGradient(16, 16, 1, 16, 16, 15);
      grad.addColorStop(0, "rgba(255, 246, 214, 0.95)");
      grad.addColorStop(0.45, "rgba(255, 238, 192, 0.35)");
      grad.addColorStop(1, "rgba(255, 238, 192, 0)");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, size, size);
    }
    const tex = new CanvasTexture(canvas);
    tex.needsUpdate = true;
    return tex;
  }, []);

  const layers = useMemo(() => {
    const build = (
      count: number,
      seedOffset: number,
      spread: number,
      yMin: number,
      yRange: number,
      speed: number,
      drift: number,
      size: number,
      opacity: number,
    ) => {
      const positions = new Float32Array(count * 3);
      const phases = new Float32Array(count);
      for (let i = 0; i < count; i++) {
        const s = seed * 100 + seedOffset + i * 3;
        positions[i * 3] = (seededRand(s + 1) - 0.5) * spread;
        positions[i * 3 + 1] = yMin + seededRand(s + 2) * yRange;
        positions[i * 3 + 2] = (seededRand(s + 3) - 0.5) * spread;
        phases[i] = seededRand(s + 4) * Math.PI * 2;
      }
      const geometry = new BufferGeometry();
      geometry.setAttribute("position", new BufferAttribute(positions, 3));
      geometry.setAttribute("aPhase", new BufferAttribute(phases, 1));
      const material = new ShaderMaterial({
        uniforms: {
          uMap: { value: spriteTex },
          uTime: { value: 0 },
          uSpeed: { value: speed },
          uDrift: { value: drift },
          uSize: { value: size },
          uOpacity: { value: opacity },
          uPixelRatio: { value: Math.min(1.5, gl.getPixelRatio()) },
        },
        vertexShader: MOTE_VERTEX_SHADER,
        fragmentShader: MOTE_FRAGMENT_SHADER,
        transparent: true,
        blending: AdditiveBlending,
        depthWrite: false,
      });
      return { geometry, material };
    };
    return {
      dust: build(72, 0, 8.2, 0.08, 2.4, 0.28, 0.16, 0.02, 0.44),
      bokeh: build(20, 1000, 9.0, 0.2, 2.6, 0.13, 0.1, 0.056, 0.17),
    };
  }, [gl, seed, spriteTex]);

  const dustMatRef = useRef<ShaderMaterial | null>(null);
  const bokehMatRef = useRef<ShaderMaterial | null>(null);

  useEffect(() => {
    dustMatRef.current = layers.dust.material;
    bokehMatRef.current = layers.bokeh.material;
    return () => {
      dustMatRef.current = null;
      bokehMatRef.current = null;
      spriteTex.dispose();
      layers.dust.geometry.dispose();
      layers.dust.material.dispose();
      layers.bokeh.geometry.dispose();
      layers.bokeh.material.dispose();
    };
  }, [layers, spriteTex]);

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    if (dustMatRef.current) dustMatRef.current.uniforms.uTime.value = t;
    if (bokehMatRef.current) bokehMatRef.current.uniforms.uTime.value = t;
  });

  return (
    <>
      <points geometry={layers.dust.geometry} material={layers.dust.material} />
      <points
        geometry={layers.bokeh.geometry}
        material={layers.bokeh.material}
      />
    </>
  );
}

const SUN_SHAFT_VERT = /* glsl */ `
varying vec2 vUv;
varying vec3 vNormalView;
varying vec3 vViewDir;
varying float vCamDist;
void main() {
  vUv = uv;
  vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
  vNormalView = normalize(normalMatrix * normal);
  vViewDir = normalize(-mvPos.xyz);
  vCamDist = -mvPos.z;
  gl_Position = projectionMatrix * mvPos;
}
`;

const SUN_SHAFT_FRAG = /* glsl */ `
uniform vec3 uColor;
uniform float uTime;
varying vec2 vUv;
varying vec3 vNormalView;
varying vec3 vViewDir;
varying float vCamDist;
void main() {
  // Kenarları tamamen görünmez yapan yumuşak yatay/dikey sönümleme (blok hissi olmaz)
  float hMask = sin(vUv.x * 3.14159265);
  hMask = pow(max(hMask, 0.0), 3.6);
  float vMask = smoothstep(0.0, 0.34, vUv.y) * (1.0 - smoothstep(0.50, 1.0, vUv.y));

  // Yaprak gölgesi dalgalanması (canopy dapple)
  float dapple = 0.68
    + 0.20 * sin(vUv.x * 15.0 + uTime * 0.42 + vUv.y * 4.5)
    + 0.12 * cos(vUv.x * 26.0 - uTime * 0.28);

  // Kamera açısı Fresnel yumuşatma + geniş yakın mesafe solma
  float fresnel = pow(abs(dot(normalize(vNormalView), normalize(vViewDir))), 2.1);
  float nearFade = smoothstep(1.8, 4.4, vCamDist);

  float alpha = hMask * vMask * dapple * fresnel * nearFade * 0.11;
  gl_FragColor = vec4(uColor, alpha);
}
`;

const SHAFT_PLACEMENTS: ReadonlyArray<{
  pos: [number, number, number];
  scale: [number, number, number];
  yaw: number;
}> = [
  { pos: [2.8, 3.8, -5.8], scale: [2.6, 9.2, 1], yaw: -0.35 },
  { pos: [-1.4, 4.2, -7.2], scale: [3.1, 10.0, 1], yaw: 0.28 },
  { pos: [4.8, 4.1, -2.2], scale: [2.4, 8.8, 1], yaw: -0.9 },
  { pos: [-3.8, 3.9, -4.4], scale: [2.8, 9.0, 1], yaw: 0.65 },
  { pos: [0.6, 4.6, -8.5], scale: [3.4, 10.8, 1], yaw: 0.05 },
  { pos: [6.4, 4.2, -5.6], scale: [2.9, 9.8, 1], yaw: -0.55 },
  { pos: [-6.0, 4.0, -3.2], scale: [2.8, 9.4, 1], yaw: 0.95 },
];

/** Güneş yönüne hizalanmış 5 adet hacimsel (volumetric) GLSL ışık huzmesi */
function SunShafts({ sunColor }: { sunColor: string }) {
  const geometry = useMemo(() => new PlaneGeometry(1, 1), []);
  const material = useMemo(
    () =>
      new ShaderMaterial({
        uniforms: {
          uColor: { value: new Color(sunColor) },
          uTime: { value: 0 },
        },
        vertexShader: SUN_SHAFT_VERT,
        fragmentShader: SUN_SHAFT_FRAG,
        transparent: true,
        blending: AdditiveBlending,
        depthWrite: false,
        side: DoubleSide,
      }),
    [sunColor],
  );

  const shaftQuats = useMemo(() => {
    const tilt = new Quaternion().setFromUnitVectors(WORLD_UP, SUN_DIR);
    return SHAFT_PLACEMENTS.map((s) =>
      tilt.clone().multiply(
        new Quaternion().setFromAxisAngle(WORLD_UP, s.yaw),
      ),
    );
  }, []);

  const matRef = useRef<ShaderMaterial | null>(null);

  useEffect(() => {
    matRef.current = material;
    return () => {
      matRef.current = null;
      geometry.dispose();
      material.dispose();
    };
  }, [geometry, material]);

  useFrame(({ clock }) => {
    if (matRef.current) {
      matRef.current.uniforms.uTime.value = clock.getElapsedTime();
    }
  });

  return (
    <group>
      {SHAFT_PLACEMENTS.map((s, idx) => (
        <mesh
          key={idx}
          position={s.pos}
          quaternion={shaftQuats[idx]}
          scale={s.scale}
          geometry={geometry}
          material={material}
        />
      ))}
    </group>
  );
}

/** Doku netliği üst sınırı: açılı yüzeyler bulanıklaşmasın ama anizotropik örnekleme belleği şişmesin. */
const MAX_ANISOTROPY = 4;

/** Zemin, çimen, ağaç ve kelebek dokuları için anizotropi: min(gl.capabilities.getMaxAnisotropy(), 4). */
function getAnisotropyCap(gl: { capabilities: { getMaxAnisotropy: () => number } }): number {
  return Math.min(gl.capabilities.getMaxAnisotropy(), MAX_ANISOTROPY);
}

function applyMaterialAnisotropy(mat: unknown, maxAniso: number) {
  if (!(mat instanceof MeshStandardMaterial)) return;
  const maps = [
    mat.map,
    mat.normalMap,
    mat.roughnessMap,
    mat.metalnessMap,
    mat.aoMap,
    mat.alphaMap,
    mat.emissiveMap,
  ];
  for (const tex of maps) {
    if (tex && tex.anisotropy !== maxAniso) {
      tex.anisotropy = maxAniso;
      tex.needsUpdate = true;
    }
  }
}

function applyTextureAnisotropy(mesh: Mesh, maxAniso: number) {
  const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
  for (const mat of mats) applyMaterialAnisotropy(mat, maxAniso);
}

const enhancedGroundMats = new WeakSet<MeshStandardMaterial>();

/**
 * Düşük poligonlu toprak ve kaya yüzeylerine ekstra indirme gerektirmeden
 * dünya-uzayı prosedürel mikro-toprak/çakıl bump normali, organik ton zenginliği
 * ve nemli yansıma cepleri (specular sheen) ekler.
 */
const SOIL_UV_SCALE = 1 / 1.3;

function createSoilGeometry(source: BufferGeometry, worldMatrix: Matrix4, heightMap: ImageData) {
  const original = source.getAttribute("position");
  const positions: number[] = [];
  for (let i = 0; i < original.count; i++) {
    positions.push(original.getX(i), original.getY(i), original.getZ(i));
  }
  const originalIndex = source.getIndex();
  let indices = originalIndex
    ? Array.from(originalIndex.array)
    : Array.from({ length: original.count }, (_, i) => i);
  for (let level = 0; level < 2; level++) {
    const midpoints = new Map<string, number>();
    const midpoint = (a: number, b: number) => {
      const key = a < b ? `${a},${b}` : `${b},${a}`;
      const cached = midpoints.get(key);
      if (cached !== undefined) return cached;
      const vertex = positions.length / 3;
      for (let axis = 0; axis < 3; axis++) {
        positions.push((positions[a * 3 + axis] + positions[b * 3 + axis]) * 0.5);
      }
      midpoints.set(key, vertex);
      return vertex;
    };
    const subdivided: number[] = [];
    for (let i = 0; i < indices.length; i += 3) {
      const a = indices[i], b = indices[i + 1], c = indices[i + 2];
      const ab = midpoint(a, b), bc = midpoint(b, c), ca = midpoint(c, a);
      subdivided.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca);
    }
    indices = subdivided;
  }
  const inverse = worldMatrix.clone().invert();
  const point = new Vector3();
  const uvs: number[] = [];
  const { data, width, height } = heightMap;
  const pixel = (x: number, y: number) => {
    const ix = ((x % width) + width) % width;
    const iy = ((y % height) + height) % height;
    return data[(iy * width + ix) * 4] / 255;
  };
  for (let i = 0; i < positions.length; i += 3) {
    point.set(positions[i], positions[i + 1], positions[i + 2]).applyMatrix4(worldMatrix);
    const u = point.x * SOIL_UV_SCALE, v = point.z * SOIL_UV_SCALE;
    uvs.push(u, v);
    const x = (u - Math.floor(u)) * width - 0.5;
    const y = (1 - (v - Math.floor(v))) * height - 0.5;
    const x0 = Math.floor(x), y0 = Math.floor(y);
    const sample = MathUtils.lerp(
      MathUtils.lerp(pixel(x0, y0), pixel(x0 + 1, y0), x - x0),
      MathUtils.lerp(pixel(x0, y0 + 1), pixel(x0 + 1, y0 + 1), x - x0),
      y - y0,
    );
    const detail = 1 - MathUtils.smoothstep(Math.hypot(point.x, point.z), 12, 16);
    point.y += (sample - 0.5) * 0.012 * detail;
    point.applyMatrix4(inverse);
    positions[i] = point.x; positions[i + 1] = point.y; positions[i + 2] = point.z;
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(new Float32Array(positions), 3));
  geometry.setAttribute("uv", new BufferAttribute(new Float32Array(uvs), 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  geometry.userData = { source: "https://polyhaven.com/a/brown_mud_02", license: "CC0-1.0", subdivisions: 2 };
  return geometry;
}

function enhanceGroundMaterial(
  mat: MeshStandardMaterial,
  kind: "soil" | "rock" | "grass" | "forestFloor",
  surfaceTextures?: Texture[],
) {
  if (enhancedGroundMats.has(mat)) return;
  enhancedGroundMats.add(mat);

  const isRock = kind === "rock";
  const isGrass = kind === "grass";
  const isForestFloor = kind === "forestFloor";
  const uvScale = isGrass ? 1 / 2.2 : isForestFloor ? 1 / 2.6 : SOIL_UV_SCALE;

  mat.roughness = isRock ? 0.72 : isGrass ? 0.92 : isForestFloor ? 0.94 : 0.88;
  mat.metalness = isRock ? 0.05 : 0;
  mat.envMapIntensity = isRock ? 0.85 : isGrass || isForestFloor ? 0.15 : 0.16;
  if (!isRock && surfaceTextures) {
    [mat.map, mat.normalMap, mat.roughnessMap] = surfaceTextures;
    mat.color.set(isGrass ? "#799254" : isForestFloor ? "#505d40" : "#d6ccc0");
    mat.vertexColors = false;
    const ns = isGrass ? 0.9 : isForestFloor ? 1.0 : 0.8;
    mat.normalScale.set(ns, ns);
    mat.metalness = 0;
    mat.alphaMap = null;
    mat.alphaTest = 0;
    mat.transparent = false;
    mat.depthWrite = true;
    mat.side = DoubleSide;
    mat.polygonOffset = true;
    mat.polygonOffsetFactor = -1;
    mat.polygonOffsetUnits = -1;
  }

  const baseScale = isRock ? 6.5 : 11.0;
  const fineScale = isRock ? 26.0 : 42.0;
  const bumpStrength = isRock ? 0.34 : isGrass || isForestFloor ? 0.06 : 0.04;

  const toneFragment = isRock
    ? "diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.04, 1.01, 0.96), smoothstep(0.55, 0.85, sH) * 0.28);"
    : isGrass
      ? `diffuseColor.rgb = mix(diffuseColor.rgb * vec3(0.92, 0.96, 0.86), diffuseColor.rgb * vec3(1.06, 1.05, 0.94), smoothstep(0.28, 0.80, sH));
float gWoodMix = smoothstep(16.0, 34.0, length(vSoilWorldPos.xz));
diffuseColor.rgb *= mix(vec3(1.0), vec3(0.46, 0.52, 0.44), gWoodMix);`
      : isForestFloor
        ? "diffuseColor.rgb = mix(diffuseColor.rgb * vec3(0.84, 0.88, 0.80), diffuseColor.rgb * vec3(1.02, 1.04, 0.94), smoothstep(0.25, 0.80, sH));"
        : "diffuseColor.rgb = mix(diffuseColor.rgb * vec3(0.93, 0.88, 0.82), diffuseColor.rgb * vec3(1.05, 1.00, 0.92), smoothstep(0.30, 0.78, sH));";

  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
varying vec3 vSoilWorldPos;`,
      )
      .replace(
        "#include <worldpos_vertex>",
        `#include <worldpos_vertex>
vSoilWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
${!isRock && surfaceTextures ? `
#ifdef USE_MAP
vMapUv = vSoilWorldPos.xz * ${uvScale.toFixed(8)};
#endif
#ifdef USE_NORMALMAP
vNormalMapUv = vSoilWorldPos.xz * ${uvScale.toFixed(8)};
#endif
#ifdef USE_ROUGHNESSMAP
vRoughnessMapUv = vSoilWorldPos.xz * ${uvScale.toFixed(8)};
#endif` : ""}`,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
varying vec3 vSoilWorldPos;

float soilHash(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

float soilNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(soilHash(i), soilHash(i + vec2(1.0, 0.0)), u.x),
    mix(soilHash(i + vec2(0.0, 1.0)), soilHash(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float soilHeight(vec2 p) {
  float macro = soilNoise(p * ${baseScale.toFixed(1)});
  float grit = soilNoise(p * ${fineScale.toFixed(1)});
  float pebbles = smoothstep(0.62, 0.90, grit);
  return macro * 0.58 + grit * 0.28 + pebbles * 0.14;
}`,
      )
      .replace(
        "#include <map_fragment>",
        `#include <map_fragment>
float sH = soilHeight(vSoilWorldPos.xz);
float sMacro = soilNoise(vSoilWorldPos.xz * 2.2);
// Organik toprak / humus koyulaşması ve ince çakıl parlaması
float creviceAO = mix(0.84, 1.12, smoothstep(0.18, 0.85, sH));
float toneShift = mix(0.92, 1.06, sMacro);
diffuseColor.rgb *= creviceAO * toneShift;
${toneFragment}`,
      )
      .replace(
        "#include <normal_fragment_maps>",
        `#include <normal_fragment_maps>
float sEps = 0.012;
float sHc = soilHeight(vSoilWorldPos.xz);
float sHx = soilHeight(vSoilWorldPos.xz + vec2(sEps, 0.0));
float sHz = soilHeight(vSoilWorldPos.xz + vec2(0.0, sEps));
vec3 sBumpWorld = vec3((sHc - sHx) * ${bumpStrength.toFixed(2)}, 0.0, (sHc - sHz) * ${bumpStrength.toFixed(2)});
vec3 sBumpView = normalize(normal + mat3(viewMatrix) * sBumpWorld);
normal = sBumpView;`,
      )
      .replace(
        "#include <roughnessmap_fragment>",
        `#include <roughnessmap_fragment>
float sDamp = smoothstep(0.62, 0.88, soilNoise(vSoilWorldPos.xz * 1.65));
roughnessFactor = mix(roughnessFactor, ${isRock ? "0.34" : "0.62"}, sDamp * ${isRock ? "0.55" : isGrass || isForestFloor ? "0.08" : "0.16"});`,
      );
  };

  mat.customProgramCacheKey = () => `kanat-ground-${kind}-v2-${mat.uuid}`;
  mat.needsUpdate = true;
}

/** Orman GLB'sindeki yarı saydam kart bloklarını giderir, toprak/çayır/orman tabanı ve kaya dokusu ekler. */
function optimizeForestMeshMaterials(
  mesh: Mesh,
  lower: string,
  soilTextures: Texture[],
  grassSurfaceTextures: Texture[],
  forestFloorTextures: Texture[],
) {
  // Dikkat: GLB'deki tüm düğüm adları "Background_Tree_Atlas.0xx_..." önekiyle başlar.
  // Yalnızca gerçek yaprak/ağaç kart materyallerini eşleştir ki kaya ve toprak PBR haritaları korunsun.
  const isFoliageCutout =
    /_background_tree_atlas_0(?:_\d+)?$|forest_bush|grass_vegetation|fallen_.*_leaves/.test(
      lower,
    );
  const isMetalFence = /metal_fence/.test(lower);
  const isPuddle = /puddle_streaks/.test(lower);
  const isGroundDecal =
    /rock_decal|dirt_road_trails|road_edge_gravel/.test(lower);
  const isRockSurface = /sloped_rock|broken_rocks|cobblestone/.test(lower);
  const isDirtRoadSurface =
    /ground_dirt|dirt_road_bare|_dirt_road_0$|mud_pile/.test(lower);
  const isGrassGroundSurface = /grass_close|aerial_grass/.test(lower);
  const isForestFloorSurface = /terrain_far/.test(lower);

  const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
  for (const mat of mats) {
    if (!(mat instanceof MeshStandardMaterial)) continue;

    if (isFoliageCutout) {
      // alpha-blend kart sıralama bloklarını önler + WebGL MAX_TEXTURE_IMAGE_UNITS(16) sınırını korur
      mat.transparent = false;
      mat.alphaTest = 0.62;
      mat.depthWrite = true;
      mat.side = DoubleSide;
      mat.normalMap = null;
      mat.roughnessMap = null;
      mat.metalnessMap = null;
      mat.aoMap = null;
      mat.envMapIntensity = 0.22;
      mat.roughness = Math.max(mat.roughness, 0.88);
      mat.needsUpdate = true;
    } else if (isMetalFence) {
      mat.transparent = false;
      mat.alphaTest = 0.35;
      mat.depthWrite = true;
      mat.side = DoubleSide;
      mat.normalMap = null;
      mat.roughnessMap = null;
      mat.metalnessMap = null;
      mat.aoMap = null;
      mat.envMapIntensity = 0.25;
      mat.roughness = 0.52;
      mat.metalness = 0.5;
      mat.needsUpdate = true;
    } else if (isPuddle) {
      // Su birikintilerinde gerçekçi gökyüzü ve güneş yansıması
      mat.roughness = 0.08;
      mat.metalness = 0.14;
      mat.envMapIntensity = 2.0;
      mat.depthWrite = false;
      mat.polygonOffset = true;
      mat.polygonOffsetFactor = -2;
      mat.polygonOffsetUnits = -2;
      mat.needsUpdate = true;
    } else if (isGroundDecal) {
      // Zemin çıkartmalarında z-fighting ve dikdörtgen kenar bloklarını gider
      mat.depthWrite = false;
      mat.polygonOffset = true;
      mat.polygonOffsetFactor = -1;
      mat.polygonOffsetUnits = -1;
      mat.needsUpdate = true;
    } else if (isRockSurface) {
      mat.aoMap = null;
      mat.metalnessMap = null;
      enhanceGroundMaterial(mat, "rock");
    } else if (isDirtRoadSurface) {
      mat.aoMap = null;
      mat.metalnessMap = null;
      enhanceGroundMaterial(mat, "soil", soilTextures);
    } else if (isGrassGroundSurface) {
      mat.aoMap = null;
      mat.metalnessMap = null;
      enhanceGroundMaterial(mat, "grass", grassSurfaceTextures);
    } else if (isForestFloorSurface) {
      mat.aoMap = null;
      mat.metalnessMap = null;
      enhanceGroundMaterial(mat, "forestFloor", forestFloorTextures);
    }
  }
}

interface TrunkCluster {
  x: number;
  z: number;
  minY: number;
  maxY: number;
  radius: number;
  kind: "birch" | "oak";
}

interface CachedForestAnalysis {
  scene: Group;
  ground: Object3D[];
  trunks: Object3D[];
  occluders: Object3D[];
  terrainGrid: TerrainHeightGrid;
  cylinders: ObstacleCylinder[];
  treePerches: PerchTarget[];
  rockPerches: PerchTarget[];
  trunkClusters: TrunkCluster[];
}

const forestCache = new Map<string, CachedForestAnalysis>();
const trunkClustersCache = new Map<string, TrunkCluster[]>();

function extractTrunkClusters(scene: Object3D): TrunkCluster[] {
  scene.updateMatrixWorld(true);
  const clusters: TrunkCluster[] = [];
  const point = new Vector3();

  scene.traverse((object) => {
    if (!(object instanceof Mesh)) return;
    const lower = object.name.toLowerCase();
    if (!lower.includes("trunk_oak") && !lower.includes("trunk_birch")) return;
    const kind: "birch" | "oak" = lower.includes("birch") ? "birch" : "oak";
    const source = object.geometry;
    const position = source.getAttribute("position");
    const index = source.getIndex();
    if (!position || !index) return;

    const parent = Int32Array.from({ length: position.count }, (_, i) => i);
    const root = (i: number): number => {
      while (parent[i] !== i) {
        parent[i] = parent[parent[i]];
        i = parent[i];
      }
      return i;
    };
    const welds = new Map<string, number>();
    for (let i = 0; i < position.count; i++) {
      const key = `${Math.round(position.getX(i) * 500)},${Math.round(position.getY(i) * 500)},${Math.round(position.getZ(i) * 500)}`;
      const previous = welds.get(key);
      if (previous === undefined) welds.set(key, i);
      else parent[root(i)] = root(previous);
    }
    for (let i = 0; i < index.count; i += 3) {
      const a = root(index.getX(i));
      parent[root(index.getX(i + 1))] = a;
      parent[root(index.getX(i + 2))] = a;
    }

    const boxes = new Map<number, Box3>();
    for (let i = 0; i < position.count; i++) {
      const k = root(i);
      point.fromBufferAttribute(position, i).applyMatrix4(object.matrixWorld);
      const box = boxes.get(k);
      if (box) box.expandByPoint(point);
      else boxes.set(k, new Box3(point.clone(), point.clone()));
    }

    const size = new Vector3();
    const center = new Vector3();
    for (const box of boxes.values()) {
      box.getSize(size);
      if (size.y < 1.8) continue;
      box.getCenter(center);
      const radius = MathUtils.clamp(Math.min(size.x, size.z) * 0.24, 0.12, 0.34);
      if (clusters.some((c) => Math.hypot(c.x - center.x, c.z - center.z) < 0.9)) continue;
      clusters.push({
        x: center.x,
        z: center.z,
        minY: box.min.y,
        maxY: box.max.y,
        radius,
        kind,
      });
    }
  });

  return clusters;
}

function repairFenceWires(scene: Object3D) {
  const posts: Box3[] = [];
  const wireMeshes: Mesh[] = [];
  const point = new Vector3();
  scene.traverse((object) => {
    if (!(object instanceof Mesh)) return;
    if (/metal_fence/i.test(object.name)) wireMeshes.push(object);
    if (!/wood_log/i.test(object.name)) return;
    const position = object.geometry.getAttribute("position");
    for (let i = 0; i < position.count; i++) {
      point.fromBufferAttribute(position, i).applyMatrix4(object.matrixWorld);
      const cluster = posts.find((box) => point.x >= box.min.x - 0.16 && point.x <= box.max.x + 0.16 && point.z >= box.min.z - 0.16 && point.z <= box.max.z + 0.16);
      if (cluster) cluster.expandByPoint(point);
      else posts.push(new Box3(point.clone(), point.clone()));
    }
  });
  const poles = posts.filter((box) => box.max.y - box.min.y > 0.4 && box.max.x - box.min.x < 0.22 && box.max.z - box.min.z < 0.28)
    .map((box) => ({ box, center: box.getCenter(new Vector3()) })).sort((a, b) => a.center.x - b.center.x);
  const pieces: BufferGeometry[] = [];
  let spans = 0;
  for (let i = 1; i < poles.length; i++) {
    const a = poles[i - 1];
    const b = poles[i];
    const distance = Math.hypot(b.center.x - a.center.x, b.center.z - a.center.z);
    if (distance < 0.5 || distance > 1.9 || Math.abs(b.center.y - a.center.y) > 0.65) continue;
    spans++;
    for (const height of [0.14, 0.32, 0.50]) {
      const start = new Vector3(a.center.x, a.box.min.y + height, a.center.z);
      const end = new Vector3(b.center.x, b.box.min.y + height, b.center.z);
      const mid = start.clone().lerp(end, 0.5);
      mid.y -= distance * 0.022;
      pieces.push(new TubeGeometry(new CatmullRomCurve3([start, mid, end]), 10, 0.0035, 5, false));
    }
  }
  if (!pieces.length) return;
  const geometry = mergeGeometries(pieces)!;
  pieces.forEach((piece) => piece.dispose());
  const wires = new Mesh(geometry, new MeshStandardMaterial({ color: "#797967", metalness: 0.58, roughness: 0.68 }));
  wires.name = "Metal_Fence_Continuous_Wires";
  wires.receiveShadow = false;
  wires.userData = { posts: poles.length, spans, wireRows: 3, originalWireVertices: wireMeshes.reduce((sum, mesh) => sum + mesh.geometry.getAttribute("position").count, 0) };
  scene.updateWorldMatrix(true, false);
  geometry.applyMatrix4(scene.matrixWorld.clone().invert());
  wireMeshes.forEach((mesh) => { mesh.visible = false; });
  scene.add(wires);
}

function ForestEnvironment({
  anchor,
  bounds,
  seed,
  groundMeshesRef,
  trunkMeshesRef,
  occluderMeshesRef,
  terrainGridRef,
  obstacleCylindersRef,
  treePerchesRef,
  rockPerchesRef,
  onPerchesUpdated,
  onLoaded,
  colliders,
}: {
  anchor: Vector3;
  bounds: MapBounds;
  seed: number;
  groundMeshesRef: { current: Object3D[] };
  trunkMeshesRef: { current: Object3D[] };
  occluderMeshesRef: { current: Object3D[] };
  terrainGridRef: { current: TerrainHeightGrid | null };
  obstacleCylindersRef: { current: ObstacleCylinder[] };
  treePerchesRef: { current: PerchTarget[] };
  rockPerchesRef: { current: PerchTarget[] };
  onPerchesUpdated: () => void;
  onLoaded?: () => void;
  colliders: SceneColliders;
}) {
  const gltf = useGLTF(
    FOREST_ENVIRONMENT_URL,
    false,
    false,
    extendMeshoptLoader,
  );
  const { gl } = useThree();
  const maxAniso = useMemo(() => getAnisotropyCap(gl), [gl]);
  const soilTextures = useTexture(SOIL_TEXTURE_URLS, (loaded) => {
    const textures = Array.isArray(loaded) ? loaded : [loaded];
    textures.forEach((texture, index) => {
      texture.wrapS = texture.wrapT = RepeatWrapping;
      if (index === 0) texture.colorSpace = SRGBColorSpace;
      texture.anisotropy = maxAniso;
      texture.userData.source = "https://polyhaven.com/a/brown_mud_02";
      texture.userData.license = "CC0-1.0";
      texture.userData.author = "Rob Tuytel";
      texture.needsUpdate = true;
    });
  });
  const grassSurfaceTextures = useTexture(GRASS_SURFACE_URLS, (loaded) => {
    const textures = Array.isArray(loaded) ? loaded : [loaded];
    textures.forEach((texture, index) => {
      texture.wrapS = texture.wrapT = RepeatWrapping;
      if (index === 0) texture.colorSpace = SRGBColorSpace;
      texture.anisotropy = maxAniso;
      texture.needsUpdate = true;
    });
  });
  const forestFloorTextures = useTexture(FOREST_FLOOR_URLS, (loaded) => {
    const textures = Array.isArray(loaded) ? loaded : [loaded];
    textures.forEach((texture, index) => {
      texture.wrapS = texture.wrapT = RepeatWrapping;
      if (index === 0) texture.colorSpace = SRGBColorSpace;
      texture.anisotropy = maxAniso;
      texture.needsUpdate = true;
    });
  });
  const anchorKey = `${anchor.x},${anchor.y},${anchor.z}`;
  const scene = useMemo(() => {
    const cached = forestCache.get(anchorKey);
    if (cached) return cached.scene;
    const clone = gltf.scene.clone(true);
    clone.scale.setScalar(FOREST_SCALE);
    clone.position.set(-anchor.x, -anchor.y, -anchor.z);
    clone.updateMatrixWorld(true);
    const image = soilTextures[3].image as HTMLImageElement;
    const canvas = document.createElement("canvas");
    canvas.width = image.width; canvas.height = image.height;
    const context = canvas.getContext("2d", { willReadFrequently: true })!;
    context.drawImage(image, 0, 0);
    const soilHeightMap = context.getImageData(0, 0, canvas.width, canvas.height);
    clone.traverse((child) => {
      if (!(child instanceof Mesh)) return;
      const lower = child.name.toLowerCase();
      // Pikselli ağaç kartları, düşük çözünürlüklü gövdeler ve düz yaprak/çalı yamalarını gizle
      if (
        lower.includes("tall_cliff") ||
        lower.includes("forest_bush") ||
        lower.includes("grass_vegetation_dry") ||
        lower.includes("grass_vegetation_green") ||
        lower.includes("rock_decal") ||
        lower.includes("fallen_generic_leaves") ||
        lower.includes("fallen_maple_leaves") ||
        lower.includes("road_edge_gravel_dusty") ||
        lower.includes("dirt_road_trails") ||
        /_background_tree_atlas_0(?:_\d+)?$/i.test(child.name) ||
        lower.includes("trunk_oak") ||
        lower.includes("trunk_birch")
      ) {
        child.visible = false;
        return;
      }
      // Gölge yalnızca zemin ve en yakın kütüklerde aktif; orta/uzak ağaç gövdeleri ve
      // diğer objelerde castShadow/receiveShadow tamamen kapalı (gölge haritası maliyeti düşük kalır)
      let nearWoodLog = false;
      if (/wood_log/.test(lower)) {
        const logBox = new Box3().setFromObject(child);
        const logCenter = new Vector3();
        logBox.getCenter(logCenter);
        nearWoodLog = Math.hypot(logCenter.x, logCenter.z) < 2.6;
      }
      child.castShadow = nearWoodLog;
      child.receiveShadow = isGroundMeshName(lower) || nearWoodLog;
      child.frustumCulled = true;
      const materials = Array.isArray(child.material) ? child.material : [child.material];
      child.material = Array.isArray(child.material) ? materials.map((material) => material.clone()) : materials[0].clone();
      applyTextureAnisotropy(child, maxAniso);
      optimizeForestMeshMaterials(
        child,
        lower,
        soilTextures,
        grassSurfaceTextures,
        forestFloorTextures,
      );
      if (/ground_dirt|dirt_road_bare|_dirt_road_0$|mud_pile|grass_close|aerial_grass|terrain_far/.test(lower)) {
        child.geometry = createSoilGeometry(child.geometry, child.matrixWorld, soilHeightMap);
      }
      if (isGroundMeshName(lower)) {
        const geometry = child.geometry as BufferGeometry & { boundsTree?: MeshBVH };
        const options = { indirect: true, maxLeafTris: 12 };
        geometry.boundsTree ??= new MeshBVH(geometry, options);
        child.raycast = acceleratedRaycast;
      }
    });
    repairFenceWires(clone);
    trunkClustersCache.set(anchorKey, extractTrunkClusters(clone));
    return clone;
  }, [anchor, anchorKey, forestFloorTextures, gltf.scene, grassSurfaceTextures, maxAniso, soilTextures]);

  const onLoadedRef = useRef(onLoaded);
  const onPerchesUpdatedRef = useRef(onPerchesUpdated);
  useEffect(() => {
    onLoadedRef.current = onLoaded;
    onPerchesUpdatedRef.current = onPerchesUpdated;
  }, [onLoaded, onPerchesUpdated]);

  useEffect(() => colliders.addTree(scene), [colliders, scene]);

  useEffect(() => {
    const cached = forestCache.get(anchorKey);
    if (cached) {
      groundMeshesRef.current = cached.ground;
      trunkMeshesRef.current = cached.trunks;
      occluderMeshesRef.current = cached.occluders;
      terrainGridRef.current = cached.terrainGrid;
      obstacleCylindersRef.current = cached.cylinders;
      treePerchesRef.current = cached.treePerches;
      rockPerchesRef.current = cached.rockPerches;
      onPerchesUpdatedRef.current();
      const loadedTimer = window.setTimeout(() => onLoadedRef.current?.(), 0);
      return () => {
        window.clearTimeout(loadedTimer);
      };
    }

    scene.updateMatrixWorld(true);
    const ground: Object3D[] = [];
    const trunkMeshes: Mesh[] = [];
    const logMeshes: Mesh[] = [];
    const occluderMeshes: Object3D[] = [];
    const cylinders: ObstacleCylinder[] = [];
    const treePerches: PerchTarget[] = [];
    const rockPerches: PerchTarget[] = [];

    const raycaster = new Raycaster();
    const rayOrigin = new Vector3();
    const rayDir = new Vector3(0, -1, 0);
    const normalMatrix = new Matrix3();
    const tmpBox = new Box3();
    const tmpSize = new Vector3();
    const tmpCenter = new Vector3();

    scene.traverse((child) => {
      if (!(child instanceof Mesh) || !child.visible) return;
      const lower = child.name.toLowerCase();
      if (isGroundMeshName(lower)) {
        ground.push(child);
        occluderMeshes.push(child);
      }
      if (lower.includes("trunk")) {
        trunkMeshes.push(child);
        occluderMeshes.push(child);
        tmpBox.setFromObject(child);
        tmpBox.getSize(tmpSize);
        tmpBox.getCenter(tmpCenter);
        // Tekil ağaç gövdelerini alt kısımdaki gerçek gövde çapıyla silindir engel yap
        if (tmpSize.x < 3.2 && tmpSize.z < 3.2) {
          const r = MathUtils.clamp(
            Math.min(tmpSize.x, tmpSize.z) * 0.24,
            0.06,
            0.22,
          );
          cylinders.push({
            x: tmpCenter.x,
            z: tmpCenter.z,
            minY: tmpBox.min.y,
            maxY: tmpBox.max.y,
            radius: r,
          });
        }
      } else if (/wood_log/.test(lower)) {
        logMeshes.push(child);
        occluderMeshes.push(child);
      } else if (/wood_fence|metal_fence/.test(lower)) {
        occluderMeshes.push(child);
        tmpBox.setFromObject(child);
        tmpBox.getSize(tmpSize);
        tmpBox.getCenter(tmpCenter);
        if (tmpSize.x < 2.5 && tmpSize.z < 2.5) {
          cylinders.push({
            x: tmpCenter.x,
            z: tmpCenter.z,
            minY: tmpBox.min.y,
            maxY: tmpBox.max.y,
            radius: MathUtils.clamp(
              Math.max(tmpSize.x, tmpSize.z) * 0.45,
              0.04,
              0.12,
            ),
          });
        }
      }
    });

    // Ağaç gövde konaklarını açık ve güneşli çayırlık sınırının içinde tut
    const treeBounds: MapBounds = {
      ...bounds,
      maxRadius: Math.min(4.4, Math.max(2.2, bounds.maxRadius - 0.35)),
    };

    const baseGroundY = sampleRockSurface(
      0,
      0,
      ground,
      raycaster,
      rayOrigin,
      rayDir,
      0,
    ).y;

    terrainGridRef.current = bakeTerrainHeightGrid(
      ground,
      bounds,
      baseGroundY,
      raycaster,
      rayOrigin,
      rayDir,
    );

    const addUniqueTreePerch = (
      point: Vector3,
      normal: Vector3,
      idPrefix: string,
    ) => {
      const distFromOrigin = Math.hypot(point.x, point.z);
      if (distFromOrigin < 0.42 || distFromOrigin > treeBounds.maxRadius)
        return;
      if (!isInsideBoundsXZ(point.x, point.z, treeBounds, 0.02)) return;
      const gY = sampleTerrainGrid(
        terrainGridRef.current,
        point.x,
        point.z,
        baseGroundY,
      );
      const relH = point.y - gY;
      if (relH < 0.35 || relH > 1.85) return;
      for (let i = 0; i < treePerches.length; i++) {
        const tp = treePerches[i];
        if (
          Math.hypot(tp.x - point.x, tp.y - point.y, tp.z - point.z) < 0.42
        ) {
          return;
        }
      }
      treePerches.push({
        id: `${idPrefix}-${treePerches.length}`,
        x: point.x + normal.x * 0.004,
        y: point.y + normal.y * 0.004,
        z: point.z + normal.z * 0.004,
        normal: normal.clone(),
        kind: "tree",
      });

      // Birleşik gövde mesh'lerinde eksik kalan engel silindirini raycast noktasının arkasına ekle
      const behindX = point.x - normal.x * 0.11;
      const behindZ = point.z - normal.z * 0.11;
      const hasNearbyCyl = cylinders.some(
        (c) => Math.hypot(c.x - behindX, c.z - behindZ) < c.radius + 0.22,
      );
      if (!hasNearbyCyl) {
        cylinders.push({
          x: behindX,
          z: behindZ,
          minY: gY - 0.1,
          maxY: gY + 3.6,
          radius: 0.11,
        });
      }
    };

    // 1. Açıklık merkezinden ve iç halkadan ağaç gövdelerine yatay raycast
    if (trunkMeshes.length > 0) {
      const scanOrigins: Array<[number, number]> = [[0, 0]];
      for (let k = 0; k < 4; k++) {
        const a = (k / 4) * Math.PI * 2;
        scanOrigins.push([Math.cos(a) * 1.8, Math.sin(a) * 1.8]);
      }
      const heights = [0.7, 1.45];
      const hDir = new Vector3();
      for (const [ox, oz] of scanOrigins) {
        const gY = sampleTerrainGrid(
          terrainGridRef.current,
          ox,
          oz,
          baseGroundY,
        );
        for (const h of heights) {
          for (let aIdx = 0; aIdx < 10; aIdx++) {
            const ang = (aIdx / 10) * Math.PI * 2 + h * 0.35;
            hDir.set(Math.cos(ang), 0, Math.sin(ang));
            rayOrigin.set(ox, gY + h, oz);
            raycaster.set(rayOrigin, hDir);
            raycaster.far = 5.6;
            const hits = raycaster.intersectObjects(trunkMeshes, false);
            const hit = hits.find((item) => item.face);
            if (!hit || !hit.face) continue;
            normalMatrix.getNormalMatrix(hit.object.matrixWorld);
            const n = hit.face.normal
              .clone()
              .applyMatrix3(normalMatrix)
              .normalize();
            if (n.dot(hDir) > 0) n.negate();
            if (Math.abs(n.y) < 0.56) {
              addUniqueTreePerch(hit.point, n, "tree-scan");
            }
          }
        }
      }

      // 2. Yakındaki tekil ağaç gövdelerinin tüm yüzlerine doğrudan içe dönük raycast
      for (let tIdx = 0; tIdx < trunkMeshes.length; tIdx++) {
        const mesh = trunkMeshes[tIdx];
        tmpBox.setFromObject(mesh);
        tmpBox.getSize(tmpSize);
        tmpBox.getCenter(tmpCenter);
        if (tmpSize.x >= 3.2 || tmpSize.z >= 3.2) continue;
        const dist = Math.hypot(tmpCenter.x, tmpCenter.z);
        if (dist < 0.45 || dist > bounds.maxRadius - 0.5) continue;
        const g = sampleRockSurface(
          tmpCenter.x,
          tmpCenter.z,
          ground,
          raycaster,
          rayOrigin,
          ROCK_DOWN_DIR,
          tmpBox.min.y,
        );
        const probeRadius = Math.max(tmpSize.x, tmpSize.z) * 0.75 + 0.65;
        for (const h of [0.65, 1.25]) {
          for (let s = 0; s < 5; s++) {
            const ang = (s / 5) * Math.PI * 2 + tIdx * 0.7;
            rayOrigin.set(
              tmpCenter.x + Math.cos(ang) * probeRadius,
              g.y + h,
              tmpCenter.z + Math.sin(ang) * probeRadius,
            );
            hDir.set(-Math.cos(ang), 0, -Math.sin(ang));
            raycaster.set(rayOrigin, hDir);
            raycaster.far = probeRadius + 0.4;
            const hits = raycaster.intersectObject(mesh, false);
            const hit = hits.find((item) => item.face);
            if (!hit || !hit.face) continue;
            normalMatrix.getNormalMatrix(hit.object.matrixWorld);
            const n = hit.face.normal
              .clone()
              .applyMatrix3(normalMatrix)
              .normalize();
            if (n.dot(hDir) > 0) n.negate();
            if (Math.abs(n.y) < 0.56) {
              addUniqueTreePerch(hit.point, n, "tree-direct");
            }
          }
        }
      }
    }

    // 3. Düşmüş kütüklerin (wood_log) üst yüzeyi
    if (logMeshes.length > 0) {
      for (let i = 0; i < logMeshes.length; i++) {
        const mesh = logMeshes[i];
        tmpBox.setFromObject(mesh);
        tmpBox.getCenter(tmpCenter);
        if (Math.hypot(tmpCenter.x, tmpCenter.z) > bounds.maxRadius) continue;
        rayOrigin.set(tmpCenter.x, tmpBox.max.y + 0.8, tmpCenter.z);
        raycaster.set(rayOrigin, rayDir);
        raycaster.far = 2.0;
        const hits = raycaster.intersectObject(mesh, false);
        const hit = hits.find((item) => item.face);
        if (!hit || !hit.face) continue;
        normalMatrix.getNormalMatrix(hit.object.matrixWorld);
        const n = hit.face.normal
          .clone()
          .applyMatrix3(normalMatrix)
          .normalize();
        if (n.y < 0) n.negate();
        if (n.y >= 0.35) {
          treePerches.push({
            id: `log-${i}`,
            x: hit.point.x + n.x * 0.008,
            y: hit.point.y + n.y * 0.008,
            z: hit.point.z + n.z * 0.008,
            normal: n,
            kind: "rock",
          });
        }
      }
    }

    // 3.5. Birleşik gövde mesh'lerini ağaç ağaç kümele: engel silindiri + gövde konakları
    {
      const clusters: Array<{
        cx: number;
        cz: number;
        minY: number;
        maxY: number;
        verts: number[];
      }> = [];
      const grid = new Map<string, number[]>();
      const cell = 0.45;
      const v = new Vector3();
      const limitR = bounds.maxRadius + 0.4;
      for (let mIdx = 0; mIdx < trunkMeshes.length; mIdx++) {
        const mesh = trunkMeshes[mIdx];
        const pos = mesh.geometry.getAttribute("position");
        if (!pos) continue;
        const stride = pos.count > 20000 ? 2 : 1;
        for (let i = 0; i < pos.count; i += stride) {
          v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
          if (Math.hypot(v.x, v.z) > limitR) continue;
          if (v.y < baseGroundY - 1.2 || v.y > baseGroundY + 12) continue;
          const gx = Math.round(v.x / cell);
          const gz = Math.round(v.z / cell);
          let found = -1;
          for (let dx = -1; dx <= 1 && found < 0; dx++) {
            for (let dz = -1; dz <= 1 && found < 0; dz++) {
              const list = grid.get(`${gx + dx},${gz + dz}`);
              if (!list) continue;
              for (let k = 0; k < list.length; k++) {
                const c = clusters[list[k]];
                if (Math.hypot(c.cx - v.x, c.cz - v.z) < 0.38) {
                  found = list[k];
                  break;
                }
              }
            }
          }
          if (found < 0) {
            found = clusters.length;
            clusters.push({
              cx: v.x,
              cz: v.z,
              minY: v.y,
              maxY: v.y,
              verts: [],
            });
            const key = `${gx},${gz}`;
            const list = grid.get(key);
            if (list) list.push(found);
            else grid.set(key, [found]);
          }
          const c = clusters[found];
          c.verts.push(v.x, v.y, v.z);
          if (v.y < c.minY) c.minY = v.y;
          if (v.y > c.maxY) c.maxY = v.y;
        }
      }
      for (const c of clusters) {
        if (c.verts.length / 3 < 24) continue;
        // Önce orta gövde bandından merkez tahmin et, sonra zemin yüksekliğini örnekleyip rafine et
        let gx0 = 0;
        let gz0 = 0;
        let gc0 = 0;
        for (let i = 0; i < c.verts.length; i += 3) {
          if (c.verts[i + 1] < c.minY + 0.7) {
            gx0 += c.verts[i];
            gz0 += c.verts[i + 2];
            gc0++;
          }
        }
        if (gc0 === 0) continue;
        const approxX = gx0 / gc0;
        const approxZ = gz0 / gc0;
        const g = sampleRockSurface(
          approxX,
          approxZ,
          ground,
          raycaster,
          rayOrigin,
          rayDir,
          Number.NaN,
        );
        if (!Number.isFinite(g.y)) continue;
        const relG = g.y - baseGroundY;
        if (relG < bounds.minRelH + 0.15 || relG > bounds.maxRelH - 0.15)
          continue;
        if (c.maxY - g.y < 1.6) continue;

        let sx = 0;
        let sz = 0;
        let sc = 0;
        const midLo = g.y + 0.5;
        const midHi = g.y + 2.2;
        for (let i = 0; i < c.verts.length; i += 3) {
          const vy = c.verts[i + 1];
          if (vy >= midLo && vy <= midHi) {
            sx += c.verts[i];
            sz += c.verts[i + 2];
            sc++;
          }
        }
        const cx = sc >= 4 ? sx / sc : approxX;
        const cz = sc >= 4 ? sz / sc : approxZ;
        if (!isInsideBoundsXZ(cx, cz, treeBounds, 0)) continue;

        let rSum = 0;
        let rc = 0;
        for (let i = 0; i < c.verts.length; i += 3) {
          const vy = c.verts[i + 1];
          if (sc >= 4 ? vy < midLo || vy > midHi : vy > g.y + 0.9) continue;
          rSum += Math.hypot(c.verts[i] - cx, c.verts[i + 2] - cz);
          rc++;
        }
        const radius = MathUtils.clamp(
          (rSum / Math.max(1, rc)) * 0.88,
          0.06,
          0.22,
        );
        const hasCylinder = cylinders.some(
          (cy) =>
            Math.hypot(cy.x - cx, cy.z - cz) <
            Math.max(cy.radius, radius) + 0.22,
        );
        if (!hasCylinder) {
          cylinders.push({
            x: cx,
            z: cz,
            minY: g.y - 0.15,
            maxY: Math.min(c.maxY, g.y + 5.5),
            radius,
          });
        }
        const dirLen = Math.hypot(cx, cz);
        const dirX = dirLen > 1e-4 ? -cx / dirLen : 1;
        const dirZ = dirLen > 1e-4 ? -cz / dirLen : 0;
        for (const h of [0.6, 1.15, 1.7, 2.1]) {
          const hy = g.y + h;
          if (hy > c.maxY - 0.3) continue;
          let projMax = -Infinity;
          let band = 0;
          for (let i = 0; i < c.verts.length; i += 3) {
            if (Math.abs(c.verts[i + 1] - hy) > 0.3) continue;
            const proj =
              (c.verts[i] - cx) * dirX + (c.verts[i + 2] - cz) * dirZ;
            if (proj > projMax) projMax = proj;
            band++;
          }
          if (band < 3 || projMax > 0.9 || projMax < 0.02) continue;
          addUniqueTreePerch(
            new Vector3(
              cx + dirX * (projMax - 0.012),
              hy,
              cz + dirZ * (projMax - 0.012),
            ),
            new Vector3(dirX, 0, dirZ),
            "trunk",
          );
        }
      }
    }

    // Pikselli gövdeler gizlendiği için yalnızca açıklık dışı (r >= 4.2m) ağaç konumlarını engel silindirlerine ekle;
    // gizli eski ağaç gövdelerine hayalet konma noktası ekleme (yeni ağaç/çalı konaklarını WoodlandField sağlar).
    const extractedClusters = trunkClustersCache.get(anchorKey) ?? [];
    for (const tc of extractedClusters) {
      const dist = Math.hypot(tc.x, tc.z);
      if (dist < 4.2 || dist > 28) continue;
      const gY = sampleRockSurface(tc.x, tc.z, ground, raycaster, rayOrigin, rayDir, baseGroundY).y;
      if (!cylinders.some((cy) => Math.hypot(cy.x - tc.x, cy.z - tc.z) < 0.45)) {
        cylinders.push({
          x: tc.x,
          z: tc.z,
          minY: gY - 0.2,
          maxY: gY + Math.max(4.5, tc.maxY - tc.minY),
          radius: MathUtils.clamp(tc.radius, 0.14, 0.34),
        });
      }
    }

    // 4. Açık ve güneşli çayırlık alan içindeki kaya/zemin konakları
    const rockTargets: Array<[number, number]> = [
      [-0.08, -0.06],
      [-0.44, -0.28],
    ];
    const scatterR = Math.min(ROAM_CFG.clearingMaxRadius, Math.max(1.2, bounds.maxRadius - 0.65));
    for (let i = 0; i < 40; i++) {
      const ang = (i / 40) * Math.PI * 2 + seededRand(seed * 53 + i * 11) * 0.8;
      const dist =
        0.55 + Math.sqrt(seededRand(seed * 61 + i * 17)) * (scatterR - 0.55);
      rockTargets.push([Math.cos(ang) * dist, Math.sin(ang) * dist]);
    }
    for (let i = 0; i < rockTargets.length; i++) {
      const [tx, tz] = rockTargets[i];
      const c = constrainToMapGrid(
        tx,
        tz,
        bounds,
        0.5,
        terrainGridRef.current,
      );
      if (!c.valid) continue;
      if (isInsideAnyCylinder(c.x, c.z, cylinders, 0.12)) continue;
      if (
        rockPerches.some((p) => Math.hypot(p.x - c.x, p.z - c.z) < 0.5)
      )
        continue;
      const s = sampleRockSurface(
        c.x,
        c.z,
        ground,
        raycaster,
        rayOrigin,
        rayDir,
        baseGroundY,
      );
      if (s.normal.y < 0.86) continue;
      if (isGrassSpot(terrainGridRef.current, c.x, c.z, 0.28)) continue;
      rockPerches.push({
        id: `rock-${rockPerches.length}`,
        x: c.x + s.normal.x * 0.008,
        y: s.y + s.normal.y * 0.008,
        z: c.z + s.normal.z * 0.008,
        normal: s.normal.clone(),
        kind: "rock",
      });
    }

    if (terrainGridRef.current) {
      forestCache.set(anchorKey, {
        scene,
        ground,
        trunks: trunkMeshes,
        occluders: occluderMeshes,
        terrainGrid: terrainGridRef.current,
        cylinders,
        treePerches,
        rockPerches,
        trunkClusters: trunkClustersCache.get(anchorKey) ?? [],
      });
    }

    groundMeshesRef.current = ground;
    trunkMeshesRef.current = trunkMeshes;
    occluderMeshesRef.current = occluderMeshes;
    obstacleCylindersRef.current = cylinders;
    treePerchesRef.current = treePerches;
    rockPerchesRef.current = rockPerches;
    onPerchesUpdatedRef.current();

    const loadedTimer = window.setTimeout(() => onLoadedRef.current?.(), 0);
    return () => {
      window.clearTimeout(loadedTimer);
    };
  }, [
    anchorKey,
    bounds,
    groundMeshesRef,
    obstacleCylindersRef,
    occluderMeshesRef,
    rockPerchesRef,
    scene,
    seed,
    terrainGridRef,
    treePerchesRef,
    trunkMeshesRef,
  ]);

  return <primitive object={scene} dispose={null} />;
}

interface FloraItem {
  object: Group;
  phase: number;
  baseRotX: number;
  baseRotZ: number;
  yaw: number;
  kind: "flower" | "grass";
  baseY: number;
  worldX: number;
  worldZ: number;
  radius: number;
  height: number;
  stiffness: number;
  damping: number;
  bendX: number;
  bendZ: number;
  bendVelX: number;
  bendVelZ: number;
  crush: number;
  crushVel: number;
  crushHold: number;
  /** Holder-local (pre-bend, scaled, wrapper ofseti dahil) zemin temas noktaları */
  probes: Float32Array;
}

/**
 * Verilen eğilme çarpanı ve ezilme ölçeğiyle, probe noktalarının holder-local
 * en düşük y değerini döndürür (Euler sırası 'XYZ': R = Rx * Ry(yaw) * Rz).
 */
function probeMinLocalY(
  it: FloraItem,
  bendScale: number,
  scaleXZ: number,
  scaleY: number,
): number {
  const rx = it.baseRotX + it.bendX * bendScale;
  const rz = it.baseRotZ + it.bendZ * bendScale;
  const a = Math.cos(rx);
  const b = Math.sin(rx);
  const c = Math.cos(it.yaw);
  const d = Math.sin(it.yaw);
  const e = Math.cos(rz);
  const f = Math.sin(rz);
  // Dönme matrisinin ikinci satırı (dünya/holder y bileşeni)
  const r10 = a * f + b * e * d;
  const r11 = a * e - b * f * d;
  const r12 = -b * c;
  const probes = it.probes;
  let minY = Infinity;
  for (let k = 0; k < probes.length; k += 3) {
    const y =
      r10 * probes[k] * scaleXZ +
      r11 * probes[k + 1] * scaleY +
      r12 * probes[k + 2] * scaleXZ;
    if (y < minY) minY = y;
  }
  return minY;
}

/**
 * Poly Haven çimen ve kır çiçeklerini yerleştirir; kelebeğin konması,
 * yakın geçişi, kanat aşağı akımı (downwash) ve iniş/kalkış darbelerine
 * gerçekçi yay-sönümleyici eğilme ve ezilme/yavaş doğrulma fiziği uygular.
 */
function estimateProtoTris(proto: FloraPrototype): number {
  let tris = 0;
  for (const part of proto.meshParts) {
    const idx = part.geometry.getIndex();
    const pos = part.geometry.getAttribute("position");
    tris += idx ? idx.count / 3 : pos ? pos.count / 3 : 0;
  }
  return tris;
}

function FloraField({
  bounds,
  habitat,
  seed,
  windStrength,
  envReady,
  groundMeshesRef,
  terrainGridRef,
  obstacleCylindersRef,
  floraPerchesRef,
  butterflyMotionRef,
  onPerchesUpdated,
  colliders,
}: {
  bounds: MapBounds;
  habitat: Habitat;
  seed: number;
  windStrength: number;
  envReady: boolean;
  groundMeshesRef: { current: Object3D[] };
  terrainGridRef: { current: TerrainHeightGrid | null };
  obstacleCylindersRef: { current: ObstacleCylinder[] };
  floraPerchesRef: { current: PerchTarget[] };
  butterflyMotionRef: { current: ButterflyMotionState };
  onPerchesUpdated: () => void;
  colliders: SceneColliders;
}) {
  const { gl } = useThree();
  const maxAniso = useMemo(
    () => Math.min(8, gl.capabilities.getMaxAnisotropy()),
    [gl],
  );
  const groupRef = useRef<Group>(null);
  const instancedGroupRef = useRef<Group>(null);
  const itemsRef = useRef<FloraItem[]>([]);
  const grassTimeRef = useRef({ value: 0 });
  const butterflyPosRef = useRef({ value: new Vector3(0, -100, 0) });
  const butterflyPushRef = useRef({ value: 0 });
  const onPerchesUpdatedRef = useRef(onPerchesUpdated);
  useEffect(() => {
    onPerchesUpdatedRef.current = onPerchesUpdated;
  }, [onPerchesUpdated]);

  useEffect(() => {
    const container = groupRef.current;
    const instContainer = instancedGroupRef.current;
    if (!container || !instContainer || !envReady || groundMeshesRef.current.length === 0) return;
    let cancelled = false;
    const removeColliders: Array<() => void> = [];
    const disposableMeshes: InstancedMesh[] = [];
    const disposableMaterials: MeshStandardMaterial[] = [];
    while (container.children.length > 0) {
      container.remove(container.children[0]);
    }
    while (instContainer.children.length > 0) {
      instContainer.remove(instContainer.children[0]);
    }

    const injectDesaturationFragment = (
      shader: { fragmentShader: string },
      sat = 0.82,
      tintR = 0.95,
      tintG = 0.95,
      tintB = 0.93,
    ) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        "#include <color_fragment>",
        `#include <color_fragment>
float floraLuma = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
diffuseColor.rgb = mix(vec3(floraLuma), diffuseColor.rgb, ${sat.toFixed(2)});
diffuseColor.rgb *= vec3(${tintR.toFixed(2)}, ${tintG.toFixed(2)}, ${tintB.toFixed(2)});`,
      );
    };

    const buildWindGrassMaterial = (base: MeshStandardMaterial) => {
      const mat = base.clone();
      mat.side = DoubleSide;
      mat.roughness = 0.8;
      mat.metalness = 0;
      mat.envMapIntensity = 0.2;
      if (mat.map) mat.map.anisotropy = maxAniso;
      if (base.alphaTest > 0 || base.transparent) {
        mat.alphaTest = 0.52;
        mat.transparent = false;
        mat.depthWrite = true;
      }
      mat.onBeforeCompile = (shader) => {
        shader.uniforms.uGrassTime = grassTimeRef.current;
        shader.uniforms.uGrassWind = { value: windStrength };
        shader.uniforms.uButterflyPos = butterflyPosRef.current;
        shader.uniforms.uButterflyPush = butterflyPushRef.current;
        shader.vertexShader = shader.vertexShader
          .replace(
            "#include <common>",
            `#include <common>
uniform float uGrassTime;
uniform float uGrassWind;
uniform vec3 uButterflyPos;
uniform float uButterflyPush;`,
          )
          .replace(
            "#include <begin_vertex>",
            `#include <begin_vertex>
vec3 gOrigin = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
float gWave = sin(uGrassTime * 1.4 + gOrigin.x * 0.72 + gOrigin.z * 0.65);
float gTip = smoothstep(0.02, 0.22, position.y);
transformed.x += gWave * gTip * gTip * (0.025 + uGrassWind * 0.075);
transformed.z += cos(uGrassTime * 1.1 + gOrigin.z * 0.78) * gTip * gTip * 0.022;
vec4 gInstWorld = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
gInstWorld = instanceMatrix * gInstWorld;
#endif
vec3 gVertWorld = (modelMatrix * gInstWorld).xyz;
vec2 gToBlade = gVertWorld.xz - uButterflyPos.xz;
float gDist = length(gToBlade);
float gVertMask = 1.0 - smoothstep(0.02, 0.44, abs(uButterflyPos.y - gVertWorld.y));
float gProx = (1.0 - smoothstep(0.03, 0.46, gDist)) * gVertMask * uButterflyPush;
float gBendTip = smoothstep(0.015, 0.16, position.y);
float gBend = gProx * gBendTip * gBendTip;
if (gBend > 0.0005) {
  vec2 gDirXZ = gDist > 0.004 ? gToBlade / gDist : vec2(0.707, 0.707);
  vec3 gPushW = vec3(gDirXZ.x, 0.0, gDirXZ.y);
  #ifdef USE_INSTANCING
  float gScaleSq = max(dot(instanceMatrix[0].xyz, instanceMatrix[0].xyz), 0.0001);
  vec2 gLocalXZ = vec2(
    dot(gPushW, instanceMatrix[0].xyz),
    dot(gPushW, instanceMatrix[2].xyz)
  ) / gScaleSq;
  transformed.xz += gLocalXZ * gBend * 0.15;
  #else
  transformed.xz += gDirXZ * gBend * 0.15;
  #endif
  transformed.y -= gBend * 0.095;
}`,
          );
        injectDesaturationFragment(shader, 0.82, 0.94, 0.95, 0.92);
      };
      mat.customProgramCacheKey = () => "kanat-grass-wind-v4";
      mat.needsUpdate = true;
      disposableMaterials.push(mat);
      return mat;
    };

    const mountInstancedProto = (
      proto: FloraPrototype,
      placements: Array<{ x: number; y: number; z: number; yaw: number; scale: number; nx: number; nz: number; tint?: Color }>,
      useWind: boolean,
      label: string,
      sinkY = 0.004,
      slopeTiltFactor = 0.25,
      receiveShadow = false,
    ) => {
      if (placements.length === 0 || proto.meshParts.length === 0) return;
      const pivotMat = new Matrix4();
      const instMat = new Matrix4();
      const tempObj = new Object3D();
      const localShift = new Matrix4();
      const chunks = splitByQuadrant(placements, 28);

      for (const part of proto.meshParts) {
        const mat = useWind ? buildWindGrassMaterial(part.material) : part.material.clone();
        if (!useWind) {
          mat.side = DoubleSide;
          if (part.material.alphaTest > 0 || part.material.transparent) {
            mat.alphaTest = Math.max(part.material.alphaTest, 0.42);
            mat.transparent = false;
            mat.depthWrite = true;
          }
          const isFern = label.includes("Fern");
          mat.onBeforeCompile = (shader) => {
            injectDesaturationFragment(shader, isFern ? 0.84 : 0.82, 0.95, 0.95, 0.93);
          };
          mat.customProgramCacheKey = () => (isFern ? "kanat-fern-tone-v1" : "kanat-flower-tone-v1");
          mat.needsUpdate = true;
          disposableMaterials.push(mat);
        }
        localShift.makeTranslation(-proto.cx, -proto.minY - sinkY, -proto.cz);
        pivotMat.multiplyMatrices(localShift, part.localMatrix);

        chunks.forEach((chunk, qIdx) => {
          const im = new InstancedMesh(part.geometry, mat, chunk.length);
          im.name = chunks.length > 1 ? `${label}_Q${qIdx}` : label;
          im.receiveShadow = receiveShadow;
          im.castShadow = false;

          for (let i = 0; i < chunk.length; i++) {
            const pl = chunk[i];
            tempObj.position.set(pl.x, pl.y, pl.z);
            const maxTilt = slopeTiltFactor > 0.3 ? 0.35 : 0.2;
            tempObj.rotation.set(
              MathUtils.clamp(pl.nz * slopeTiltFactor, -maxTilt, maxTilt),
              pl.yaw,
              MathUtils.clamp(-pl.nx * slopeTiltFactor, -maxTilt, maxTilt),
            );
            tempObj.scale.setScalar(pl.scale);
            tempObj.updateMatrix();
            instMat.multiplyMatrices(tempObj.matrix, pivotMat);
            im.setMatrixAt(i, instMat);
            if (pl.tint) im.setColorAt(i, pl.tint);
          }
          im.instanceMatrix.needsUpdate = true;
          if (im.instanceColor) im.instanceColor.needsUpdate = true;
          enableInstancedFrustumCulling(im, useWind ? 0.8 : 0.4);
          instContainer.add(im);
          disposableMeshes.push(im);
        });
      }
    };

    const run = async () => {
      const lib = await loadCoreFloraLibrary();
      if (cancelled) return;
      const ground = groundMeshesRef.current;
      const cylinders = obstacleCylindersRef.current;
      const grid = terrainGridRef.current;
      if (ground.length === 0 || !grid) return;

      const raycaster = new Raycaster();
      const origin = new Vector3();
      const dir = new Vector3(0, -1, 0);
      const sideDir = new Vector3();
      const sideOrigin = new Vector3();
      const placed: FloraItem[] = [];
      const perches: PerchTarget[] = [];
      const tmpNormal = new Vector3();

      const placeFlora = (
        proto: FloraPrototype,
        x: number,
        z: number,
        targetHeight: number,
        yaw: number,
        phase: number,
        kind: "flower" | "grass",
        registerTop: boolean,
        registerStem: boolean,
        maxFootprintOverride?: number,
        allowRockyGrass = false,
        allowShadowCast = false,
      ) => {
        const spotOk = allowRockyGrass
          ? isGrassSpot(grid, x, z, 0.14)
          : isVegetationSpot(grid, x, z, 0.2);
        if (!spotOk) return;
        if (isInsideAnyCylinder(x, z, cylinders, 0.06)) return;

        const surface = sampleRockSurface(
          x,
          z,
          ground,
          raycaster,
          origin,
          dir,
          grid.baseY,
        );
        if (allowRockyGrass ? !surface.grassOk : !surface.vegetation) return;
        if (surface.normal.y < (allowRockyGrass ? 0.52 : 0.56)) return;

        const holder = new Group();
        const clone = proto.scene.clone(true);
        const maxFootprintRadius =
          maxFootprintOverride ?? (kind === "grass" ? 0.16 : 0.17);
        const s = Math.min(
          targetHeight / proto.height,
          maxFootprintRadius / Math.max(proto.radius, 0.001),
        );
        const actualHeight = Math.max(proto.height * s, 0.05);
        const wrapper = new Group();
        wrapper.add(clone);
        wrapper.scale.setScalar(s);
        wrapper.position.set(
          -proto.cx * s,
          -proto.minY * s - 0.001,
          -proto.cz * s,
        );
        const cloneMeshes: Mesh[] = [];
        clone.traverse((child) => {
          if (!(child instanceof Mesh)) return;
          child.castShadow = allowShadowCast && kind === "flower" && Math.hypot(x, z) < 1.4;
          child.receiveShadow = Math.hypot(x, z) < 2.2;
          const tuneInteractiveMat = (m: unknown) => {
            if (!(m instanceof MeshStandardMaterial)) return m;
            const cloned = m.clone();
            cloned.onBeforeCompile = (shader) => {
              if (kind === "grass") {
                injectDesaturationFragment(shader, 0.82, 0.94, 0.95, 0.92);
              } else {
                injectDesaturationFragment(shader, 0.82, 0.95, 0.95, 0.93);
              }
            };
            cloned.customProgramCacheKey = () =>
              kind === "grass" ? "kanat-interactive-grass-tone-v1" : "kanat-interactive-flower-tone-v1";
            cloned.needsUpdate = true;
            disposableMaterials.push(cloned);
            return cloned;
          };
          child.material = Array.isArray(child.material)
            ? child.material.map(tuneInteractiveMat)
            : tuneInteractiveMat(child.material);
          applyTextureAnisotropy(child, maxAniso);
          cloneMeshes.push(child);
        });
        holder.add(wrapper);
        holder.position.set(x, surface.y, z);
        holder.rotation.y = yaw;
        const tiltX = MathUtils.clamp(surface.normal.z * 0.22, -0.16, 0.16);
        const tiltZ = MathUtils.clamp(-surface.normal.x * 0.22, -0.16, 0.16);
        holder.rotation.x = tiltX;
        holder.rotation.z = tiltZ;
        holder.updateMatrixWorld(true);
        container.add(holder);
        removeColliders.push(colliders.addTree(holder, true));

        const scaledRadius = MathUtils.clamp(proto.radius * s, 0.04, 0.2);
        const probes = new Float32Array(proto.probes.length);
        for (let i = 0; i < proto.probes.length; i += 3) {
          probes[i] = proto.probes[i] * s;
          probes[i + 1] = proto.probes[i + 1] * s - 0.001;
          probes[i + 2] = proto.probes[i + 2] * s;
        }
        placed.push({
          object: holder,
          phase,
          baseRotX: tiltX,
          baseRotZ: tiltZ,
          yaw,
          kind,
          baseY: surface.y,
          worldX: x,
          worldZ: z,
          radius: scaledRadius,
          height: actualHeight,
          stiffness: kind === "grass" ? 20 : 26,
          damping: kind === "grass" ? 6.2 : 7.2,
          bendX: 0,
          bendZ: 0,
          bendVelX: 0,
          bendVelZ: 0,
          crush: 0,
          crushVel: 0,
          crushHold: 0,
          probes,
        });

        const idBase = `${kind}-${placed.length}`;
        if (registerTop) {
          const contactLocal = new Vector3(
            (proto.topX - proto.cx) * s,
            (proto.topY - proto.minY) * s + 0.004,
            (proto.topZ - proto.cz) * s,
          );
          const localNormal = new Vector3(0, 1, 0);
          const worldTop = holder.localToWorld(contactLocal.clone());
          const worldNormal = localNormal
            .clone()
            .applyQuaternion(holder.quaternion)
            .normalize();
          perches.push({
            id: `${idBase}-top`,
            x: worldTop.x,
            y: worldTop.y,
            z: worldTop.z,
            normal: worldNormal,
            kind,
            plant: holder,
            contactLocal,
            localNormal,
          });
        }
        if (registerStem && cloneMeshes.length > 0) {
          const stemAngle = yaw + seededRand(phase * 17.3) * Math.PI * 2;
          const targetWorldY = Math.max(
            surface.y + (proto.stemY - proto.minY) * s - 0.001,
            isGrassSpot(grid, x, z, 0.26) ? surface.y + 0.19 : surface.y + 0.05,
          );
          const probeR = scaledRadius + 0.14;
          sideOrigin.set(
            x + Math.cos(stemAngle) * probeR,
            targetWorldY,
            z + Math.sin(stemAngle) * probeR,
          );
          sideDir.set(-Math.cos(stemAngle), 0, -Math.sin(stemAngle));
          raycaster.set(sideOrigin, sideDir);
          raycaster.far = probeR + 0.08;
          const hits = raycaster.intersectObjects(cloneMeshes, false);
          const hit = hits.find((item) => item.face);
          let stemLocal: Vector3;
          let stemLocalNormal: Vector3;
          if (hit && hit.face) {
            const nm = new Matrix3().getNormalMatrix(hit.object.matrixWorld);
            const wn = hit.face.normal.clone().applyMatrix3(nm).normalize();
            if (wn.dot(sideDir) > 0) wn.negate();
            wn.y = Math.max(wn.y, kind === "grass" ? 0.35 : 0.22);
            wn.normalize();
            const contactWorld = hit.point.clone().addScaledVector(wn, 0.003);
            stemLocal = holder.worldToLocal(contactWorld);
            stemLocalNormal = wn
              .clone()
              .applyQuaternion(holder.quaternion.clone().invert())
              .normalize();
          } else {
            const offR = Math.max(proto.stemRadius * s, 0.014);
            const localDirX = Math.cos(stemAngle - yaw);
            const localDirZ = Math.sin(stemAngle - yaw);
            stemLocal = new Vector3(
              (proto.stemX - proto.cx) * s + localDirX * offR,
              (proto.stemY - proto.minY) * s - 0.001,
              (proto.stemZ - proto.cz) * s + localDirZ * offR,
            );
            stemLocalNormal = new Vector3(
              localDirX,
              kind === "grass" ? 0.48 : 0.3,
              localDirZ,
            ).normalize();
          }
          const worldStem = holder.localToWorld(stemLocal.clone());
          const worldNormal = stemLocalNormal
            .clone()
            .applyQuaternion(holder.quaternion)
            .normalize();
          perches.push({
            id: `${idBase}-stem`,
            x: worldStem.x,
            y: worldStem.y,
            z: worldStem.z,
            normal: worldNormal,
            kind: kind === "flower" ? "flower-stem" : "grass-stem",
            plant: holder,
            contactLocal: stemLocal,
            localNormal: stemLocalNormal,
          });
        }
      };

      // Yol-dışı toprak hücreleri (habitat kır çiçekleri için)
      type SoilSpot = { x: number; y: number; z: number; nx: number; nz: number };
      const nearSoilSpots: SoilSpot[] = [];
      const outerSoilSpots: SoilSpot[] = [];
      const flowerExtent = Math.min(7.5, grid.halfExtent - 0.7);
      const soilStep = 0.42;
      const soilCells = Math.floor((flowerExtent * 2) / soilStep);
      for (let iz = 0; iz < soilCells; iz++) {
        for (let ix = 0; ix < soilCells; ix++) {
          const sKey = iz * soilCells + ix;
          const sx = -flowerExtent + (ix + seededRand(seed * 19 + sKey * 3.7)) * soilStep;
          const sz = -flowerExtent + (iz + seededRand(seed * 23 + sKey * 5.1)) * soilStep;
          const r = Math.hypot(sx, sz);
          if (r > flowerExtent) continue;
          if (!isVegetationSpot(grid, sx, sz, 0.24)) continue;
          if (isInsideAnyCylinder(sx, sz, cylinders, 0.08)) continue;
          const sy = sampleTerrainGrid(grid, sx, sz, grid.baseY, tmpNormal);
          const spot: SoilSpot = { x: sx, y: sy, z: sz, nx: tmpNormal.x, nz: tmpNormal.z };
          if (r <= 4.0) nearSoilSpots.push(spot);
          else outerSoilSpots.push(spot);
        }
      }

      const shuffleDeterministic = <T,>(arr: T[], salt: number) => {
        for (let i = arr.length - 1; i > 0; i--) {
          const j = Math.floor(seededRand(seed * salt + i * 17.3) * (i + 1));
          const tmp = arr[i];
          arr[i] = arr[j];
          arr[j] = tmp;
        }
      };
      shuffleDeterministic(nearSoilSpots, 101);
      shuffleDeterministic(outerSoilSpots, 137);
      const allSoilSpots: SoilSpot[] = [...nearSoilSpots, ...outerSoilSpots];

      // 1. 30–45 FPS optimize edilmiş 3 kademeli gerçek 3B çimen halısı (realistic_grass_carpet.glb)
      const grassProtos: FloraPrototype[] = lib.grassCarpet;
      if (grassProtos.length > 0) {
        type GrassSpot = { x: number; y: number; z: number; nx: number; nz: number; key: number; tier: 1 | 2 | 3 };
        const tier1Spots: GrassSpot[] = [];
        const tier2Spots: GrassSpot[] = [];
        const tier3Spots: GrassSpot[] = [];
        const tier1Limit = 8.5;
        const tier2Limit = 17.5;
        const outerLimit = Math.min(28.5, grid.halfExtent - 0.8);

        const sampleGrassTier = (
          minR: number,
          maxR: number,
          step: number,
          seedOffset: number,
          tier: 1 | 2 | 3,
          out: GrassSpot[],
        ) => {
          if (maxR <= minR) return;
          const cells = Math.floor((maxR * 2) / step);
          for (let iz = 0; iz < cells; iz++) {
            for (let ix = 0; ix < cells; ix++) {
              const gKey = iz * cells + ix + seedOffset;
              const gx = -maxR + (ix + seededRand(gKey * 3.1 + seed)) * step;
              const gz = -maxR + (iz + seededRand(gKey * 7.3 + seed)) * step;
              const r = Math.hypot(gx, gz);
              if (r <= minR || r > maxR) continue;
              if (!isGrassSpot(grid, gx, gz, 0.44)) continue;
              if (isInsideAnyCylinder(gx, gz, cylinders, 0.08)) continue;
              const gy = sampleTerrainGrid(grid, gx, gz, grid.baseY, tmpNormal);
              out.push({ x: gx, y: gy, z: gz, nx: tmpNormal.x, nz: tmpNormal.z, key: gKey, tier });
            }
          }
        };

        sampleGrassTier(-1, Math.min(tier1Limit, outerLimit), 0.34, 5000, 1, tier1Spots);
        sampleGrassTier(tier1Limit, Math.min(tier2Limit, outerLimit), 0.9, 45000, 2, tier2Spots);
        sampleGrassTier(tier2Limit, outerLimit, 1.65, 95000, 3, tier3Spots);

        shuffleDeterministic(tier1Spots, 191);
        shuffleDeterministic(tier2Spots, 223);
        shuffleDeterministic(tier3Spots, 257);

        type GrassInstance = { x: number; y: number; z: number; yaw: number; scale: number; nx: number; nz: number; tint: Color };
        const nearBuckets = grassProtos.map(() => [] as GrassInstance[]);
        const farBuckets = grassProtos.map(() => [] as GrassInstance[]);

        const pushGrassList = (spots: GrassSpot[], maxCount: number, targetBuckets: GrassInstance[][]) => {
          const lim = Math.min(maxCount, spots.length);
          for (let i = 0; i < lim; i++) {
            const cand = spots[i];
            const gKey = cand.key;
            const bIdx = Math.floor(seededRand(gKey * 12.9) * grassProtos.length);
            const proto = grassProtos[bIdx];
            const targetH =
              cand.tier === 1
                ? 0.15 + seededRand(gKey * 13.3) * 0.07
                : cand.tier === 2
                  ? 0.24 + seededRand(gKey * 13.3) * 0.1
                  : 0.3 + seededRand(gKey * 13.3) * 0.14;
            const scale = targetH / Math.max(proto.height, 0.01);
            const tint = new Color().setHSL(
              0.25 + seededRand(gKey * 17.9) * 0.04,
              0.08 + seededRand(gKey * 19.1) * 0.08,
              (cand.tier === 3 ? 0.52 : cand.tier === 2 ? 0.55 : 0.58) + seededRand(gKey * 23.7) * 0.18,
            );
            targetBuckets[bIdx].push({
              x: cand.x,
              y: cand.y,
              z: cand.z,
              yaw: seededRand(gKey * 29.3) * Math.PI * 2,
              scale,
              nx: cand.nx,
              nz: cand.nz,
              tint,
            });
          }
        };

        pushGrassList(tier1Spots, 620, nearBuckets);
        pushGrassList(tier2Spots, 220, farBuckets);
        pushGrassList(tier3Spots, 90, farBuckets);

        grassProtos.forEach((proto, idx) => {
          // Yalnızca Tier 1 çimenler gölge alır (kelebeğin dar [-1.2, 1.2] gölge kutusu)
          mountInstancedProto(proto, nearBuckets[idx], true, `Lush_Grass_Near_${idx}`, 0.025, 0.45, true);
          mountInstancedProto(proto, farBuckets[idx], true, `Lush_Grass_Far_${idx}`, 0.025, 0.45, false);
        });

        // Yakın alandaki 12 etkileşimli çimen noktası (konulabilir + yay-sönümleyici eğilme)
        let placedInteractiveGrass = 0;
        for (let i = 0; i < 48 && placedInteractiveGrass < 12; i++) {
          const ang = (i / 12) * Math.PI * 2 + seededRand(seed * 7 + i * 5) * 0.4;
          const dist = 0.35 + seededRand(seed * 13 + i * 9) * 3.1;
          const cx = Math.cos(ang) * dist;
          const cz = Math.sin(ang) * dist;
          if (!isInsideBoundsXZ(cx, cz, bounds, 0.45)) continue;
          const proto = grassProtos[i % grassProtos.length];
          placeFlora(
            proto,
            cx,
            cz,
            0.19 + seededRand(seed * 37 + i * 5) * 0.05,
            seededRand(seed * 43 + i) * Math.PI * 2,
            i * 0.6,
            "grass",
            placedInteractiveGrass % 2 === 0,
            placedInteractiveGrass % 4 === 0,
            0.28,
            true,
            false,
          );
          placedInteractiveGrass++;
        }
      }

      // 2. Hafif eğrelti otu varyantı (784 üçgen)
      const isLushHabitat = habitat === "kiyi" || habitat === "orman" || habitat === "sulak";
      if (lib.fern.length > 0 && allSoilSpots.length > 0) {
        const fernProto = lib.fern[Math.min(2, lib.fern.length - 1)];
        const fernTarget = isLushHabitat ? 14 : 8;
        const fernPlacements = [];
        for (let i = 0; i < Math.min(fernTarget, allSoilSpots.length); i++) {
          const sp = allSoilSpots[(i * 7 + 3) % allSoilSpots.length];
          fernPlacements.push({
            x: sp.x,
            y: sp.y,
            z: sp.z,
            yaw: seededRand(seed * 73 + i * 11) * Math.PI * 2,
            scale: Math.min(0.28 / fernProto.height, 0.34 / Math.max(fernProto.radius, 0.001)),
            nx: sp.nx,
            nz: sp.nz,
          });
        }
        mountInstancedProto(fernProto, fernPlacements, false, "OffRoad_Ferns", 0.004, 0.25, false);
      }

      // 3. Kelebek habitatına göre seçilmiş 12 gerçek 3B Anadolu kır çiçeği
      let nearCursor = 0;
      let outerCursor = 0;
      const mountFlowerSpecies = (
        loaded: LoadedFlowerSpecies,
        speciesIdx: number,
        nearCount: number,
        outerCount: number,
      ) => {
        if (allSoilSpots.length === 0 || loaded.prototypes.length === 0) return;
        const proto = loaded.prototypes[speciesIdx % loaded.prototypes.length];
        const { spec } = loaded;
        const placements: Array<{ x: number; y: number; z: number; yaw: number; scale: number; nx: number; nz: number }> = [];

        const pushClusterFromSpot = (sp: SoilSpot, baseK: number, clusterSize: number) => {
          for (let c = 0; c < clusterSize; c++) {
            const k = baseK * 3 + c;
            const jitterR = c === 0 ? 0.02 : 0.12 + seededRand(speciesIdx * 31 + k * 13) * 0.16;
            const jitterA = seededRand(speciesIdx * 19 + k * 23) * Math.PI * 2;
            const fx = sp.x + Math.cos(jitterA) * jitterR;
            const fz = sp.z + Math.sin(jitterA) * jitterR;
            const minH = Math.max(spec.minHeight, 0.19);
            const maxH = Math.max(spec.maxHeight, 0.27);
            const targetH = minH + seededRand(speciesIdx * 53 + k * 7) * (maxH - minH);
            const scale = Math.min(
              targetH / proto.height,
              (spec.maxFootprint * 1.08) / Math.max(proto.radius, 0.001),
            );
            if (!isVegetationSpot(grid, fx, fz, 0.22)) {
              placements.push({
                x: sp.x,
                y: sp.y,
                z: sp.z,
                yaw: seededRand(speciesIdx * 41 + k * 17) * Math.PI * 2,
                scale,
                nx: sp.nx,
                nz: sp.nz,
              });
              continue;
            }
            const fy = sampleTerrainGrid(grid, fx, fz, sp.y, tmpNormal);
            placements.push({
              x: fx,
              y: fy,
              z: fz,
              yaw: seededRand(speciesIdx * 41 + k * 17) * Math.PI * 2,
              scale,
              nx: tmpNormal.x,
              nz: tmpNormal.z,
            });
          }
        };

        let placedNear = 0;
        let clusterIdx = 0;
        while (placedNear < nearCount) {
          const sp =
            nearSoilSpots.length > 0
              ? nearSoilSpots[nearCursor++ % nearSoilSpots.length]
              : outerSoilSpots[outerCursor++ % outerSoilSpots.length];
          const sz = Math.min(nearCount - placedNear, 2);
          pushClusterFromSpot(sp, clusterIdx++, sz);
          placedNear += sz;
        }
        let placedOuter = 0;
        while (placedOuter < outerCount) {
          const sp =
            outerSoilSpots.length > 0
              ? outerSoilSpots[outerCursor++ % outerSoilSpots.length]
              : nearSoilSpots[nearCursor++ % nearSoilSpots.length];
          pushClusterFromSpot(sp, clusterIdx++, 1);
          placedOuter += 1;
        }
        mountInstancedProto(proto, placements, false, `HabitatFlower_${spec.id}`, 0.004, 0.25, false);

        // Yeni yerleştirilen 3B kır çiçeklerinin gerçek üst yaprak noktalarını konma hedefi olarak kaydet
        const perchDummy = new Object3D();
        const localTop = new Vector3(
          proto.topX - proto.cx,
          proto.topY - proto.minY - 0.004,
          proto.topZ - proto.cz,
        );
        for (let i = 0; i < placements.length; i++) {
          const pl = placements[i];
          if (!isInsideBoundsXZ(pl.x, pl.z, bounds, 0.45)) continue;
          perchDummy.position.set(pl.x, pl.y, pl.z);
          perchDummy.rotation.set(
            MathUtils.clamp(pl.nz * 0.25, -0.2, 0.2),
            pl.yaw,
            MathUtils.clamp(-pl.nx * 0.25, -0.2, 0.2),
          );
          perchDummy.scale.setScalar(pl.scale);
          perchDummy.updateMatrix();
          const worldTop = localTop.clone().applyMatrix4(perchDummy.matrix);
          worldTop.y += 0.004;
          if (worldTop.y < pl.y + 0.16) continue;
          perches.push({
            id: `inst-flower-${spec.id}-${i}`,
            x: worldTop.x,
            y: worldTop.y,
            z: worldTop.z,
            normal: new Vector3(pl.nx * 0.25, 1, pl.nz * 0.25).normalize(),
            kind: "flower",
          });
        }
      };

      const habitatSpecs = getHabitatFlowerSpecs(habitat);
      const BATCH_SIZE = 6;
      let interactiveFlowersPlaced = 0;
      for (let start = 0; start < habitatSpecs.length; start += BATCH_SIZE) {
        if (cancelled) return;
        const batch = habitatSpecs.slice(start, start + BATCH_SIZE);
        const loadedBatch = await loadFlowerBatch(batch);
        if (cancelled) return;
        loadedBatch.forEach((loaded, offset) => {
          const idx = start + offset;
          const isPH = loaded.spec.source === "polyhaven";
          mountFlowerSpecies(loaded, idx, isPH ? 4 : 2, isPH ? 3 : 1);
          if (start === 0 && interactiveFlowersPlaced < 4) {
            const nearSpot = nearSoilSpots.find(
              (sp) =>
                Math.hypot(sp.x, sp.z) > 0.35 &&
                Math.hypot(sp.x, sp.z) < 3.4 &&
                isInsideBoundsXZ(sp.x, sp.z, bounds, 0.5) &&
                !placed.some((p) => Math.hypot(p.worldX - sp.x, p.worldZ - sp.z) < 0.45),
            );
            if (nearSpot) {
              placeFlora(
                loaded.prototypes[0],
                nearSpot.x,
                nearSpot.z,
                Math.max((loaded.spec.minHeight + loaded.spec.maxHeight) * 0.5, 0.22),
                seededRand(seed * 67 + idx * 13) * Math.PI * 2,
                idx * 1.1,
                "flower",
                true,
                idx % 2 === 0,
                loaded.spec.maxFootprint,
                false,
                isPH,
              );
              interactiveFlowersPlaced++;
            }
          }
        });
        if (start === 0) {
          itemsRef.current = placed;
        }
        floraPerchesRef.current = [...perches];
        onPerchesUpdatedRef.current();
      }
    };

    void run().catch((error) => {
      if (!cancelled) {
        console.error("Flora models failed to load:", error);
      }
    });

    return () => {
      cancelled = true;
      for (const remove of removeColliders) remove();
      itemsRef.current = [];
      floraPerchesRef.current = [];
      onPerchesUpdatedRef.current();
      while (container.children.length > 0) {
        container.remove(container.children[0]);
      }
      while (instContainer.children.length > 0) {
        instContainer.remove(instContainer.children[0]);
      }
      for (const m of disposableMeshes) m.dispose();
      for (const mat of disposableMaterials) mat.dispose();
    };
  }, [
    bounds,
    colliders,
    envReady,
    floraPerchesRef,
    groundMeshesRef,
    habitat,
    maxAniso,
    obstacleCylindersRef,
    seed,
    terrainGridRef,
    windStrength,
  ]);

  useFrame(({ clock }, rawDelta) => {
    const delta = Math.min(rawDelta, FLIGHT_CFG.maxFrameDelta);
    grassTimeRef.current.value += delta;
    const bm = butterflyMotionRef.current;
    butterflyPosRef.current.value.copy(bm.position);
    const targetPush = MathUtils.clamp(
      Math.max(bm.downwash, bm.contactLoad * 1.15, 0.58),
      0,
      1.35,
    );
    butterflyPushRef.current.value = MathUtils.lerp(
      butterflyPushRef.current.value,
      targetPush,
      1 - Math.exp(-delta * 10),
    );
    const items = itemsRef.current;
    if (items.length === 0) return;
    const t = clock.getElapsedTime();
    const bx = bm.position.x;
    const by = bm.position.y;
    const bz = bm.position.z;
    const bvx = bm.velocity.x;
    const bvz = bm.velocity.z;
    const windAmp = 0.022 + windStrength * 0.022;

    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      const isGrass = it.kind === "grass";

      const gust =
        0.55 + 0.45 * Math.sin(t * 0.44 + it.worldX * 0.55 + it.worldZ * 0.35);
      let targetBendX =
        Math.sin(t * 1.15 + it.phase + it.worldZ * 0.6) * windAmp * gust;
      let targetBendZ =
        Math.cos(t * 0.92 + it.phase * 1.2 + it.worldX * 0.5) *
        windAmp *
        0.85 *
        gust;
      let targetCrush = 0;

      const dx = it.worldX - bx;
      const dz = it.worldZ - bz;
      const horizDist = Math.hypot(dx, dz);
      const effectRadius = it.radius + 0.3;
      const heightAboveBase = by - it.baseY;

      if (
        horizDist < effectRadius &&
        heightAboveBase > -0.04 &&
        heightAboveBase < it.height + 0.48
      ) {
        const radFalloff = 1 - horizDist / effectRadius;
        const hAtten = MathUtils.clamp(
          1 - Math.max(0, heightAboveBase - it.height) / 0.48,
          0,
          1,
        );
        const wake = radFalloff * radFalloff * hAtten * bm.downwash;

        let pushDirX = 0;
        let pushDirZ = 0;
        if (horizDist > 0.005) {
          pushDirX = dx / horizDist;
          pushDirZ = dz / horizDist;
        } else {
          pushDirX = Math.cos(it.phase);
          pushDirZ = Math.sin(it.phase);
        }

        const pushX = pushDirX * wake * (isGrass ? 0.5 : 0.24) + bvx * wake * 0.28;
        const pushZ = pushDirZ * wake * (isGrass ? 0.5 : 0.24) + bvz * wake * 0.28;
        targetBendX += pushZ;
        targetBendZ -= pushX;

        if (heightAboveBase < it.height + 0.14) {
          const proximityCrush =
            radFalloff *
            MathUtils.clamp(
              1 - Math.max(0, heightAboveBase - it.height * 0.65) / 0.2,
              0,
              1,
            );
          targetCrush = Math.max(
            targetCrush,
            proximityCrush * (isGrass ? 0.58 : 0.16),
          );
        }
      }

      const isContact = bm.contactPlant === it.object && bm.contactLoad > 0.005;

      if (isContact) {
        const load = bm.contactLoad;
        let ox = bm.contactPoint.x - it.worldX;
        let oz = bm.contactPoint.z - it.worldZ;
        const oLen = Math.hypot(ox, oz);
        if (oLen < 0.012) {
          ox = bm.heading.x * 0.6;
          oz = bm.heading.z * 0.6;
        } else {
          ox /= oLen;
          oz /= oLen;
        }
        const lever = MathUtils.clamp(
          (bm.contactPoint.y - it.baseY) / Math.max(it.height, 0.08),
          0.35,
          1.15,
        );
        const leanAmp = (isGrass ? 0.68 : 0.34) * load * lever;
        targetBendX += oz * leanAmp;
        targetBendZ -= ox * leanAmp;
        targetCrush = Math.max(
          targetCrush,
          (isGrass ? 0.88 : 0.28) * load,
        );

        if (bm.landingImpulseStrength > 0.001) {
          const imp = bm.landingImpulseStrength;
          it.bendVelX += bm.landingImpulse.z * imp * (isGrass ? 10.5 : 7.0);
          it.bendVelZ -= bm.landingImpulse.x * imp * (isGrass ? 10.5 : 7.0);
          it.crushVel +=
            imp * (Math.abs(bm.landingImpulse.y) * 5.2 + 1.4) * (isGrass ? 1.25 : 0.55);
          bm.landingImpulseStrength = 0;
        }
      }

      const maxBend = isGrass ? 0.85 : 0.45;
      targetBendX = MathUtils.clamp(targetBendX, -maxBend, maxBend);
      targetBendZ = MathUtils.clamp(targetBendZ, -maxBend, maxBend);

      const accX =
        (targetBendX - it.bendX) * it.stiffness - it.bendVelX * it.damping;
      const accZ =
        (targetBendZ - it.bendZ) * it.stiffness - it.bendVelZ * it.damping;
      it.bendVelX += accX * delta;
      it.bendVelZ += accZ * delta;
      it.bendX = MathUtils.clamp(it.bendX + it.bendVelX * delta, -0.95, 0.95);
      it.bendZ = MathUtils.clamp(it.bendZ + it.bendVelZ * delta, -0.95, 0.95);

      if (targetCrush > it.crush + 0.04) {
        it.crushHold = isGrass ? 0.65 + targetCrush * 0.65 : 0.12;
      }
      if (it.crushHold > 0 && targetCrush < it.crush) {
        it.crushHold = Math.max(0, it.crushHold - delta);
      }
      const effectiveTargetCrush =
        targetCrush < it.crush && it.crushHold > 0
          ? Math.max(targetCrush, it.crush * 0.88)
          : targetCrush;
      const compressing = effectiveTargetCrush > it.crush;
      const cStiff = compressing ? 28 : isGrass ? 6.5 : 16;
      const cDamp = compressing ? 8.2 : isGrass ? 5.8 : 6.8;
      it.crushVel +=
        ((effectiveTargetCrush - it.crush) * cStiff - it.crushVel * cDamp) *
        delta;
      it.crush = MathUtils.clamp(it.crush + it.crushVel * delta, 0, 1);

      const scaleY = 1 - it.crush * (isGrass ? 0.42 : 0.14);
      const scaleXZ = 1 + it.crush * (isGrass ? 0.26 : 0.06);
      const minAllowedY = 0;
      let appliedBend = 1;
      let minLocalY = probeMinLocalY(it, 1, scaleXZ, scaleY);
      if (minLocalY < minAllowedY) {
        let lo = 0;
        let hi = 1;
        for (let k = 0; k < 5; k++) {
          const mid = (lo + hi) * 0.5;
          if (probeMinLocalY(it, mid, scaleXZ, scaleY) < minAllowedY) {
            hi = mid;
          } else {
            lo = mid;
          }
        }
        appliedBend = lo;
        minLocalY = probeMinLocalY(it, appliedBend, scaleXZ, scaleY);
      }
      it.object.rotation.x = it.baseRotX + it.bendX * appliedBend;
      it.object.rotation.z = it.baseRotZ + it.bendZ * appliedBend;
      it.object.position.y =
        it.baseY + Math.max(0, minAllowedY - minLocalY);
      it.object.scale.set(scaleXZ, scaleY, scaleXZ);

      if (isContact) {
        it.object.updateMatrixWorld(true);
      }
    }
  });

  return (
    <>
      <group ref={instancedGroupRef} />
      <group ref={groupRef} />
    </>
  );
}

function buildRoamingRoute(
  seed: number,
  tripIndex: number,
  rotaTipi: RotaTipi,
  startPos: Vector3 | null,
  startHeading: Vector3 | null,
  bounds: MapBounds,
  groundMeshes: Object3D[],
  _cylinders: ObstacleCylinder[],
  raycaster: Raycaster,
  origin: Vector3,
  dir: Vector3,
  baseGroundY: number,
): CatmullRomCurve3 {
  const safePt = (x: number, z: number, alt: number, allowHigh = false) => {
    // constrainToMap / sampleRockSurface paylaşılan tampon döndürür; değerleri hemen sayıya kopyala
    const c = constrainToMap(
      x,
      z,
      bounds,
      0.6,
      groundMeshes,
      raycaster,
      origin,
      dir,
      baseGroundY,
    );
    let px = c.x;
    let pz = c.z;
    if (!c.valid) {
      const cFallback = constrainToMap(
        x * 0.45,
        z * 0.45,
        bounds,
        0.6,
        groundMeshes,
        raycaster,
        origin,
        dir,
        baseGroundY,
      );
      px = cFallback.x;
      pz = cFallback.z;
    }
    const g0y = sampleRockSurface(px, pz, groundMeshes, raycaster, origin, dir, 0).y;
    const maxAlt = allowHigh ? 3.5 : ROAM_CFG.maxCruiseHeight;
    const clampedAlt = MathUtils.clamp(
      alt,
      ROAM_CFG.minCruiseClearance,
      maxAlt,
    );
    const c2 = constrainToMap(
      px,
      pz,
      bounds,
      0.5,
      groundMeshes,
      raycaster,
      origin,
      dir,
      baseGroundY,
    );
    const fx = c2.valid ? c2.x : px;
    const fz = c2.valid ? c2.z : pz;
    const g1y = sampleRockSurface(
      fx,
      fz,
      groundMeshes,
      raycaster,
      origin,
      dir,
      g0y,
    ).y;
    return new Vector3(
      fx,
      g1y + Math.max(ROAM_CFG.minCruiseClearance, clampedAlt),
      fz,
    );
  };

  const R = Math.min(ROAM_CFG.clearingMaxRadius, Math.max(1.4, bounds.maxRadius - 1.2));
  const dirSign =
    seededRand((seed + 3) * 57 + tripIndex * 89) > 0.5 ? 1 : -1;
  // Başlangıç yönü varsa keskin 180° dönüş yerine mevcut açıdan devam et
  const baseAngle =
    startPos && startHeading
      ? Math.atan2(startHeading.z, startHeading.x)
      : seededRand((seed + 1) * 73) * Math.PI * 2;
  const altBase =
    rotaTipi === "alcak-sicrama"
      ? 0.34
      : rotaTipi === "sirt-turu"
        ? 0.78
        : rotaTipi === "kayalik-devriye"
          ? 0.58
          : 0.5;

  const pts: Vector3[] = [];
  if (startPos && startHeading) {
    pts.push(startPos.clone());
    const fwd = startPos.clone().addScaledVector(startHeading, 0.72);
    pts.push(safePt(fwd.x, fwd.z, Math.max(altBase, startPos.y - baseGroundY)));
  } else {
    // Her tür açık çayırlık merkezinden güvenli ve tutarlı yükseklikte başlar (ışınlanma/uzak başlangıç yok)
    pts.push(safePt(0, 0, Math.max(altBase, 0.55)));
  }

  // Açık ve görüşü temiz çayırlık alanda pürüzsüz, ileri yönlü döngü rotası
  const count = 8;
  for (let i = 0; i < count; i++) {
    const rSeed = seed * 97 + tripIndex * 43 + i * 29;
    const stepFrac = (i + 1) / (count + 1);
    const ang =
      baseAngle +
      dirSign * stepFrac * Math.PI * 1.85 +
      (seededRand(rSeed) - 0.5) * 0.16;
    const radWave =
      rotaTipi === "sekiz"
        ? 0.45 + 0.42 * Math.abs(Math.sin(stepFrac * Math.PI * 2))
        : rotaTipi === "alcak-sicrama"
          ? i % 2 === 0
            ? 0.78
            : 0.32
          : 0.48 + 0.38 * seededRand(rSeed + 11);
    const dist = MathUtils.clamp(R * radWave, ROAM_CFG.minRadius + 0.25, R);
    const altJit = seededRand(rSeed + 23) * (rotaTipi === "alcak-sicrama" ? 0.35 : 0.65);
    pts.push(safePt(Math.cos(ang) * dist, Math.sin(ang) * dist, altBase + altJit));
  }

  return new CatmullRomCurve3(pts, false, "centripetal");
}

function createContactShadowTexture(): CanvasTexture {
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const grad = ctx.createRadialGradient(
      size / 2,
      size / 2,
      size * 0.06,
      size / 2,
      size / 2,
      size * 0.48,
    );
    grad.addColorStop(0, "rgba(10, 8, 6, 0.66)");
    grad.addColorStop(0.45, "rgba(10, 8, 6, 0.3)");
    grad.addColorStop(1, "rgba(10, 8, 6, 0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

function Butterfly({
  tur,
  bounds,
  envReady,
  butterflyRootRef,
  groundMeshesRef,
  terrainGridRef,
  obstacleCylindersRef,
  perchTargetsRef,
  activePerchRef,
  flightStateRef,
  butterflyMotionRef,
  shadowLightRef,
  onButterflyReady,
  colliders,
}: {
  tur: Tur;
  bounds: MapBounds;
  envReady: boolean;
  butterflyRootRef: { current: Group | null };
  groundMeshesRef: { current: Object3D[] };
  terrainGridRef: { current: TerrainHeightGrid | null };
  obstacleCylindersRef: { current: ObstacleCylinder[] };
  perchTargetsRef: { current: PerchTarget[] };
  activePerchRef: { current: PerchTarget | null };
  flightStateRef: { current: FlightState };
  butterflyMotionRef: { current: ButterflyMotionState };
  shadowLightRef: { current: DirectionalLight | null };
  onButterflyReady?: () => void;
  colliders: SceneColliders;
}) {
  const gltf = useGLTF(tur.model, false, false, extendMeshoptLoader);
  const { gl } = useThree();
  const butterflyAniso = useMemo(() => getAnisotropyCap(gl), [gl]);
  const speciesSpeedScale = tur.kanat.hiz / 4;
  const cruiseSpeed = FLIGHT_CFG.cruiseSpeed * speciesSpeedScale;
  const flapPhaseRef = useRef(0);
  const startleRef = useRef(false);
  const contactShadowRef = useRef<Group>(null);
  const initializedPosRef = useRef(false);
  const takeoffPushFiredRef = useRef(false);
  const contactShadowTex = useMemo(() => createContactShadowTexture(), []);
  useEffect(() => () => contactShadowTex.dispose(), [contactShadowTex]);

  const rig = useMemo<ButterflyRigInstance>(() => {
    const targetSpan = tur.aciklikCm * MACRO_SPAN_FACTOR;
    return createButterflyRig(gltf.scene, tur.yawOffset, targetSpan, butterflyAniso);
  }, [butterflyAniso, gltf.scene, tur.aciklikCm, tur.yawOffset]);

  const rigRef = useRef<ButterflyRigInstance>(rig);
  useEffect(() => {
    rigRef.current = rig;
    return () => rig.dispose();
  }, [rig]);

  const raycaster = useRef(new Raycaster());
  const rayOrigin = useRef(new Vector3());
  const rayDir = useRef(new Vector3(0, -1, 0));

  const curveRef = useRef<CatmullRomCurve3 | null>(null);
  const approachCurveRef = useRef<CatmullRomCurve3 | null>(null);
  const lastGroundRef = useRef<Object3D[] | null>(null);
  const baseGroundRef = useRef(0);

  const stateTimer = useRef(0);
  const flightProgress = useRef(0);
  const tripCounter = useRef(0);
  const targetCruiseDuration = useRef(6.2);
  const targetPerchedDuration = useRef(5.8);
  const approachDurationRef = useRef(FLIGHT_CFG.approachDuration);
  const recentPerchIds = useRef<string[]>([]);
  const lastPerchKind = useRef<PerchKind | null>(null);
  const flowerStreakRef = useRef(0);
  const skipFlightStreakRef = useRef(0);
  const perchRestAngle = useRef(0);

  const wingAir = useRef({
    delta: 0,
    velocity: new Vector3(), previous: new Vector3(), measured: new Vector3(),
    worldAcceleration: new Vector3(), airflow: new Vector3(),
    acceleration: new Vector3(), gravity: new Vector3(), inverse: new Quaternion(),
  });
  // Her karede yeni nesne ayırmamak için yeniden kullanılan poz tamponu
  const poseScratch = useRef<ButterflyPose>({
    wingOpen: 0,
    wingFlex: 0,
    wingTwist: 0,
    headYaw: 0,
    headPitch: 0,
    antLPitch: 0,
    antLYaw: 0,
    antRPitch: 0,
    antRYaw: 0,
    abdomenPitch: 0,
    legTuck: 1,
    legSquash: 0,
    bodySink: 0,
  });
  const prevFlapSin = useRef(0);
  const currentOpen = useRef(0);
  const prevOpen = useRef(0);
  const legTuckRef = useRef(1.0);
  const legSquashRef = useRef(0.0);
  const legSpringVelRef = useRef(0.0);
  const headYawRef = useRef(0);
  const headPitchRef = useRef(0);
  const simTime = useRef(0);

  const landingStartPos = useRef(new Vector3());
  const landingControl1 = useRef(new Vector3());
  const landingControl2 = useRef(new Vector3());
  const landingHorizDir = useRef(new Vector3(0, 0, 1));
  const activePerchPos = useRef(new Vector3());
  const activePerchNormal = useRef(new Vector3(0, 1, 0));
  const activePerchKind = useRef<PerchKind>("rock");

  const takeoffStartPos = useRef(new Vector3());
  const takeoffControl1 = useRef(new Vector3());
  const takeoffControl2 = useRef(new Vector3());
  const takeoffEndPos = useRef(new Vector3());
  const takeoffNormal = useRef(new Vector3(0, 1, 0));

  const targetPos = useRef(new Vector3());
  const prevPos = useRef(new Vector3());
  const collisionStart = useRef(new Vector3());
  const collisionGoal = useRef(new Vector3());
  const collisionResult = useRef(new Vector3());
  const collisionOffset = useRef(new Vector3());
  const flightVelocity = useRef(new Vector3());
  const flightWish = useRef(new Vector3());
  const blockedTime = useRef(0);
  const pathPos = useRef(new Vector3());
  const lookAheadPos = useRef(new Vector3());
  const desiredDir = useRef(new Vector3(0, 0, 1));
  const smoothedDir = useRef(new Vector3(0, 0, 1));
  const prevHeading = useRef(new Vector3(0, 0, 1));
  const targetQuat = useRef(new Quaternion());
  const slopeQuat = useRef(new Quaternion());
  const euler = useRef(new Euler());
  const tmpA = useRef(new Vector3());
  const tmpB = useRef(new Vector3());
  const tmpC = useRef(new Vector3());
  const tmpMat = useRef(new Matrix4());
  const shadowNormalRef = useRef(new Vector3(0, 1, 0));

  const getPerchWorldPosition = (perch: PerchTarget, out: Vector3) => {
    if (perch.plant && perch.contactLocal) {
      perch.plant.updateMatrixWorld(true);
      return out.copy(perch.contactLocal).applyMatrix4(perch.plant.matrixWorld);
    }
    return out.set(perch.x, perch.y, perch.z);
  };

  const getPerchWorldNormal = (
    perch: PerchTarget,
    out: Vector3,
    skipMatrixUpdate = false,
  ) => {
    if (perch.plant && perch.localNormal) {
      if (!skipMatrixUpdate) perch.plant.updateMatrixWorld(true);
      return out
        .copy(perch.localNormal)
        .applyQuaternion(perch.plant.quaternion)
        .normalize();
    }
    return out.copy(perch.normal);
  };

  const resolveNextPerch = useCallback(
    (fromPos: Vector3): PerchTarget => {
      const perches = perchTargetsRef.current;
      if (perches.length === 0) {
        return {
          id: "fallback-rock",
          x: 0,
          y: 0,
          z: 0,
          normal: WORLD_UP,
          kind: "rock",
        };
      }

      const recent = recentPerchIds.current;
      let pool = perches.filter((p) => !recent.includes(p.id));
      if (pool.length === 0) pool = perches;

      // Yeni 3B kır çiçeklerini önceliklendir: art arda 2 çiçek ziyaretine izin ver
      if (flowerStreakRef.current >= 2) {
        const nonFlower = pool.filter((p) => p.kind !== "flower");
        if (nonFlower.length > 0) pool = nonFlower;
      }

      // Farklı konumlara ve farklı yüzey tiplerine ağırlıklı seçim
      let totalW = 0;
      const weights = pool.map((p) => {
        const d = Math.hypot(p.x - fromPos.x, p.y - fromPos.y, p.z - fromPos.z);
        let w = 1.0;
        if (d >= ROAM_CFG.preferredMinHopDist) w *= 2.8;
        else if (d < 1.0) w *= 0.18;
        if (d >= 4.5) w *= 1.65;
        else if (d >= 2.8) w *= 1.3;
        if (lastPerchKind.current && p.kind !== lastPerchKind.current) w *= 2.0;
        switch (p.kind) {
          case "flower":
            w *= 2.4;
            break;
          case "flower-stem":
            w *= 1.15;
            break;
          case "grass-stem":
            w *= 0.85;
            break;
          case "grass":
            w *= 1.1;
            break;
          case "rock":
            w *= 0.85;
            break;
          case "tree":
            w *= 1.35;
            break;
          case "treetop":
            w *= 1.1;
            break;
        }
        totalW += w;
        return w;
      });

      let pick = Math.random() * totalW;
      let chosen = pool[pool.length - 1];
      for (let i = 0; i < pool.length; i++) {
        pick -= weights[i];
        if (pick <= 0) {
          chosen = pool[i];
          break;
        }
      }

      recent.push(chosen.id);
      if (recent.length > ROAM_CFG.recentPerchMemory) {
        recent.shift();
      }
      lastPerchKind.current = chosen.kind;
      flowerStreakRef.current =
        chosen.kind === "flower" ? flowerStreakRef.current + 1 : 0;
      return chosen;
    },
    [perchTargetsRef],
  );

  useFrame((_, rawDelta) => {
    const root = butterflyRootRef.current;
    if (!root) return;
    const delta = Math.min(rawDelta, FLIGHT_CFG.maxFrameDelta);
    simTime.current += delta;
    const t = simTime.current;

    const ground = groundMeshesRef.current;
    const cylinders = obstacleCylindersRef.current;
    const bm = butterflyMotionRef.current;

    // Yeni türün orman zemini hazır olana kadar eski konuma/rotaya göre hareket etme
    if (!envReady || ground.length === 0 || !terrainGridRef.current) {
      return;
    }

    if (!curveRef.current || lastGroundRef.current !== ground) {
      baseGroundRef.current = sampleRockSurface(
        0,
        0,
        ground,
        raycaster.current,
        rayOrigin.current,
        rayDir.current,
        terrainGridRef.current.baseY,
      ).y;
      tripCounter.current = 0;
      flightProgress.current = 0;
      flightVelocity.current.set(0, 0, 0);
      blockedTime.current = 0;
      stateTimer.current = 0;
      flightStateRef.current = "CRUISING";
      activePerchRef.current = null;
      skipFlightStreakRef.current = 0;
      targetCruiseDuration.current =
        FLIGHT_CFG.cruiseMinDuration +
        seededRand(tur.siraNo * 37) *
          (FLIGHT_CFG.cruiseMaxDuration - FLIGHT_CFG.cruiseMinDuration);
      curveRef.current = buildRoamingRoute(
        tur.siraNo,
        tripCounter.current,
        tur.rotaTipi,
        null,
        null,
        bounds,
        ground,
        cylinders,
        raycaster.current,
        rayOrigin.current,
        rayDir.current,
        baseGroundRef.current,
      );
      lastGroundRef.current = ground;
      curveRef.current.getPointAt(0, pathPos.current);
      curveRef.current.getTangentAt(0, desiredDir.current);
      if (desiredDir.current.lengthSq() > 1e-6) {
        desiredDir.current.normalize();
      } else {
        desiredDir.current.set(0, 0, 1);
      }
      smoothedDir.current.copy(desiredDir.current);
      prevHeading.current.copy(desiredDir.current);
      root.position.copy(pathPos.current);
      prevPos.current.copy(pathPos.current);
      bm.position.copy(pathPos.current);
      bm.velocity.set(0, 0, 0);
      bm.heading.copy(desiredDir.current);
      const initYaw = Math.atan2(desiredDir.current.x, desiredDir.current.z);
      euler.current.set(MathUtils.degToRad(-9), initYaw, 0, "YXZ");
      root.quaternion.setFromEuler(euler.current);
      initializedPosRef.current = true;
      onButterflyReady?.();
    }
    const flightPath = curveRef.current;
    prevPos.current.copy(root.position);

    stateTimer.current += delta;
    const state = flightStateRef.current;
    const wind = HABITAT_ORTAMI[tur.habitat].ruzgar;

    const glideCycle = (t * 0.52 + tur.siraNo * 0.7) % 1;
    const isGliding = state === "CRUISING" && glideCycle > 0.78 && glideCycle < 0.90;
    const speedRatio = MathUtils.clamp(bm.velocity.length() / cruiseSpeed, 0.65, 1.22);
    const stateBoost =
      state === "GENTLE_TAKEOFF"
        ? 1.18
        : state === "APPROACH"
          ? 1.08
          : state === "SOFT_LANDING"
            ? MathUtils.lerp(1.10, 0.60, MathUtils.clamp(stateTimer.current / FLIGHT_CFG.landingDuration, 0, 1))
            : 1.0;
    const flapFreq = tur.kanat.hiz * 1.28 * speedRatio * stateBoost;
    if (state !== "PERCHED" && !isGliding) flapPhaseRef.current += delta * flapFreq * Math.PI * 2;
    const flapPhase = flapPhaseRef.current;
    const rawSin = Math.sin(flapPhase);
    const asymmetricWave = 0.5 + 0.5 * Math.sin(flapPhase - 0.34 * Math.sin(flapPhase));
    let desiredOpen = 0;
    let bodyPitchOffset = 0;
    let desiredLegTuck = 1.0;
    let desiredHeadYaw = 0;
    let desiredHeadPitch = 0;
    let antLPitch = 0;
    let antLYaw = 0;
    let antRPitch = 0;
    let antRYaw = 0;
    let abdomenPitch = 0;
    let downwash = 0;
    const flightRadius = MathUtils.clamp(tur.aciklikCm * MACRO_SPAN_FACTOR * 0.42, 0.035, 0.1);

    // Accelerate toward a target rather than dragging the body along a curve.
    // Avoidance affects translation as well as the direction the body faces.
    // Kapatma (closure) ayırmamak için fonksiyon bildirimi olarak tanımlanır
    const rootObj = root;
    function advanceFlight(goal: Vector3, speed: number, avoid = true) {
      flightWish.current.subVectors(goal, rootObj.position);
      const distance = flightWish.current.length();
      if (distance < 1e-5) flightWish.current.copy(smoothedDir.current).multiplyScalar(0);
      else {
        flightWish.current.divideScalar(distance);
        collisionStart.current.copy(rootObj.position).addScaledVector(WORLD_UP, 0.025);
        if (avoid) colliders.steer(collisionStart.current, flightWish.current,
          tripCounter.current % 2 ? -1 : 1, flightRadius + 0.01);
        flightWish.current.multiplyScalar(Math.min(speed, distance / Math.max(delta, 0.001)));
      }
      flightWish.current.sub(flightVelocity.current);
      const change = flightWish.current.length();
      if (change > FLIGHT_CFG.acceleration * delta) {
        flightWish.current.multiplyScalar(FLIGHT_CFG.acceleration * delta / change);
      }
      flightVelocity.current.add(flightWish.current).clampLength(0, FLIGHT_CFG.maxFlightSpeed * speciesSpeedScale);
      rootObj.position.addScaledVector(flightVelocity.current, delta);
      if (flightVelocity.current.lengthSq() > 1e-5) desiredDir.current.copy(flightVelocity.current).normalize();
    }

    if (state === "CRUISING") {
      desiredOpen = isGliding ? 0.38 + Math.sin(t * 1.7) * 0.05 : -0.44 + Math.pow(asymmetricWave, 0.85) * 0.94;
      const routeLength = Math.max(0.1, flightPath.getLength());
      const speedMod = (0.94 + Math.sin(t * 0.55 + tur.siraNo) * 0.06) * (isGliding ? 0.88 : 1);
      const pathLag = root.position.distanceTo(pathPos.current);
      const nextProgress =
        flightProgress.current + delta * cruiseSpeed * speedMod / routeLength *
          MathUtils.clamp(1 - Math.max(0, pathLag - 0.25) * 1.5, 0, 1);
      if (!flightPath.closed && nextProgress >= 0.94) {
        // Açık rotanın sonunda başa ışınlanıp 180° dönmek yerine ileriye doğru yeni sürekli rota kur
        tripCounter.current += 1;
        curveRef.current = buildRoamingRoute(
          tur.siraNo,
          tripCounter.current,
          tur.rotaTipi,
          root.position,
          smoothedDir.current,
          bounds,
          ground,
          cylinders,
          raycaster.current,
          rayOrigin.current,
          rayDir.current,
          baseGroundRef.current,
        );
        flightProgress.current = 0;
        curveRef.current.getPointAt(0, pathPos.current);
        curveRef.current.getPointAt(0.04, lookAheadPos.current);
      } else {
        flightProgress.current = flightPath.closed
          ? nextProgress % 1
          : Math.min(0.94, nextProgress);
        flightPath.getPointAt(flightProgress.current, pathPos.current);
        const lookT = flightPath.closed
          ? (flightProgress.current + 0.18 / routeLength) % 1
          : Math.min(1, flightProgress.current + 0.18 / routeLength);
        flightPath.getPointAt(lookT, lookAheadPos.current);
      }

      const driftX =
        Math.sin(t * 0.62 + tur.lon) * 0.022 * wind +
        Math.sin(t * 1.15 + tur.lat) * 0.008;
      const driftZ =
        Math.cos(t * 0.52 + tur.lat) * 0.020 * wind +
        Math.cos(t * 0.98 + tur.lon) * 0.008;
      const flutterBob = isGliding
        ? -0.014 * Math.sin(((glideCycle - 0.78) / 0.12) * Math.PI)
        : Math.sin(flapPhase - 0.6) * 0.007;

      let fx = pathPos.current.x + driftX;
      let fz = pathPos.current.z + driftZ;
      // Sürüklenme kelebeği çit hattının veya harita yarıçapının dışına taşırmasın
      const driftClamped = fenceClamp(fx, fz, bounds.fence, 0.45);
      fx = driftClamped.x;
      fz = driftClamped.z;
      const driftR = Math.hypot(fx, fz);
      const driftMaxR = bounds.maxRadius - 0.45;
      if (driftR > driftMaxR) {
        fx *= driftMaxR / driftR;
        fz *= driftMaxR / driftR;
      }
      const hereY = sampleGroundHeight(
        ground,
        fx,
        fz,
        baseGroundRef.current,
      );
      const cruiseMinY = Math.max(
        getMeadowCanopyY(terrainGridRef.current, fx, fz, hereY) + 0.08,
        hereY + 0.26,
      );
      targetPos.current.set(fx, Math.max(cruiseMinY, pathPos.current.y + flutterBob), fz);
      // Aim a little ahead on the route while retaining a small lateral drift.
      targetPos.current.add(lookAheadPos.current).sub(pathPos.current);
      const aheadGround = sampleGroundHeight(ground, targetPos.current.x, targetPos.current.z, hereY);
      const aheadMinY = Math.max(
        getMeadowCanopyY(terrainGridRef.current, targetPos.current.x, targetPos.current.z, aheadGround) + 0.08,
        aheadGround + 0.26,
      );
      targetPos.current.y = Math.max(targetPos.current.y, aheadMinY);
      advanceFlight(targetPos.current, cruiseSpeed * speedMod);

      bodyPitchOffset =
        MathUtils.degToRad(-9) + (isGliding ? 0 : Math.sin(flapPhase) * 0.045);
      desiredLegTuck = 1.0;
      downwash = isGliding ? 0.35 : 0.75 + Math.max(0, rawSin) * 0.55;

      antLPitch = -0.14 + Math.sin(t * 2.2) * 0.04;
      antRPitch = -0.14 + Math.cos(t * 2.1) * 0.04;
      antLYaw = 0.06;
      antRYaw = -0.06;
      abdomenPitch = Math.sin(flapPhase - 0.8) * 0.07;
      bm.contactPlant = null;
      bm.contactLoad = 0;

      if (!isGliding && prevFlapSin.current < 0.65 && rawSin >= 0.65) {
        triggerWingFlapSound(0.55, tur.aciklikCm);
      }

      // Ara sıra hiç konmadan yeni bir tur rotasına devam et (kesintisiz uçuş)
      const skipFlight =
        stateTimer.current >= targetCruiseDuration.current &&
        tripCounter.current > 0 &&
        skipFlightStreakRef.current < 2 &&
        Math.random() < ROAM_CFG.cruiseSkipChance;
      if (skipFlight) {
        skipFlightStreakRef.current += 1;
        tripCounter.current += 1;
        targetCruiseDuration.current = 4.4 + Math.random() * 5.6;
        curveRef.current = buildRoamingRoute(
          tur.siraNo,
          tripCounter.current,
          tur.rotaTipi,
          root.position,
          smoothedDir.current,
          bounds,
          ground,
          cylinders,
          raycaster.current,
          rayOrigin.current,
          rayDir.current,
          baseGroundRef.current,
        );
        lastGroundRef.current = ground;
        flightProgress.current = 0;
        stateTimer.current = 0;
      } else if (stateTimer.current >= targetCruiseDuration.current) {
        skipFlightStreakRef.current = 0;
        const nextPerch = resolveNextPerch(root.position);
        activePerchRef.current = nextPerch;
        getPerchWorldPosition(nextPerch, activePerchPos.current);
        getPerchWorldNormal(nextPerch, activePerchNormal.current, true);
        activePerchKind.current = nextPerch.kind;
        perchRestAngle.current =
          (Math.random() - 0.5) *
          (nextPerch.kind === "tree" || nextPerch.kind === "treetop"
            ? 0.9
            : 0.4);

        // Kavisli yaklaşma rotası (asansör gibi dik üst noktaya gitmez!)
        const start = root.position.clone();
        const vertical = isVerticalPerch(nextPerch.kind);
        const sideSign = Math.random() < 0.5 ? -1 : 1;
        const pts: Vector3[] = [start];

        let entryPoint: Vector3;
        if (vertical) {
          // Ağaç/sap yüzeyinin önünde, yatay veya hafif aşağıdan yukarı doğru giriş kapısı
          entryPoint = activePerchPos.current
            .clone()
            .addScaledVector(activePerchNormal.current, 0.46);
          entryPoint.y -= 0.05;
          const toStartDot = tmpB.current
            .copy(start)
            .sub(activePerchPos.current)
            .dot(activePerchNormal.current);
          const sideVec = tmpC.current
            .crossVectors(WORLD_UP, activePerchNormal.current)
            .normalize();
          entryPoint.addScaledVector(sideVec, sideSign * 0.14);

          // Hedef ağacın arkasındaysa gövde içinden geçmek yerine yanından dolaş
          if (toStartDot < 0.08) {
            const detour = activePerchPos.current
              .clone()
              .addScaledVector(sideVec, sideSign * 0.72)
              .addScaledVector(activePerchNormal.current, 0.16);
            const dg = sampleRockSurface(
              detour.x,
              detour.z,
              ground,
              raycaster.current,
              rayOrigin.current,
              rayDir.current,
              0,
            );
            detour.y = Math.max(detour.y, dg.y + 0.34);
            pts.push(detour);
          } else {
            const mid = start.clone().lerp(entryPoint, 0.5);
            mid.addScaledVector(sideVec, sideSign * 0.24);
            mid.y += 0.1;
            const mg = sampleRockSurface(
              mid.x,
              mid.z,
              ground,
              raycaster.current,
              rayOrigin.current,
              rayDir.current,
              0,
            );
            mid.y = Math.max(mid.y, mg.y + 0.28);
            pts.push(mid);
          }
        } else {
          // Yatay hedeflere yandan kavisli, alçalan süzülme kapısı
          const horiz = tmpA.current.set(
            start.x - activePerchPos.current.x,
            0,
            start.z - activePerchPos.current.z,
          );
          if (horiz.lengthSq() < 0.04) horiz.set(-prevHeading.current.x, 0, -prevHeading.current.z);
          if (horiz.lengthSq() < 1e-5) horiz.set(0, 0, 1);
          horiz.normalize();
          const swirlAngle = sideSign * (0.52 + Math.random() * 0.45);
          const cs = Math.cos(swirlAngle);
          const sn = Math.sin(swirlAngle);
          const inX = horiz.x * cs - horiz.z * sn;
          const inZ = horiz.x * sn + horiz.z * cs;
          entryPoint = activePerchPos.current.clone();
          entryPoint.x += inX * 0.48;
          entryPoint.y += 0.14;
          entryPoint.z += inZ * 0.48;
          const mid = start.clone().lerp(entryPoint, 0.52);
          const perpX = -inZ * sideSign * 0.26;
          const perpZ = inX * sideSign * 0.26;
          mid.x += perpX;
          mid.z += perpZ;
          mid.y += 0.1;
          const mg = sampleRockSurface(
            mid.x,
            mid.z,
            ground,
            raycaster.current,
            rayOrigin.current,
            rayDir.current,
            0,
          );
          mid.y = Math.max(mid.y, mg.y + 0.24);
          pts.push(mid);
        }

        const eg = sampleRockSurface(
          entryPoint.x,
          entryPoint.z,
          ground,
          raycaster.current,
          rayOrigin.current,
          rayDir.current,
          0,
        );
        entryPoint.y = Math.max(
          entryPoint.y,
          getMeadowCanopyY(terrainGridRef.current, entryPoint.x, entryPoint.z, eg.y) + 0.045,
        );
        pts.push(entryPoint);

        // Uzak/ağaç tepesi hedeflerine daha uzun, süzgün yaklaşma süresi
        approachDurationRef.current = MathUtils.clamp(
          0.75 + start.distanceTo(activePerchPos.current) / cruiseSpeed * 1.1,
          FLIGHT_CFG.approachDuration,
          12,
        );
        approachCurveRef.current = new CatmullRomCurve3(
          pts,
          false,
          "centripetal",
        );
        flightStateRef.current = "APPROACH";
        stateTimer.current = 0;
      }
    } else if (state === "APPROACH") {
      // Kavisli süzülme yayı: hedefe dik üstten düşmek yerine yandan dolaşarak hız keser
      const p = MathUtils.clamp(
        stateTimer.current / approachDurationRef.current,
        0,
        1,
      );
      const ease = MathUtils.lerp(p, quinticEase(p), 0.35);
      const curve = approachCurveRef.current;
      if (curve) {
        curve.getPointAt(ease, targetPos.current);
        curve.getPointAt(Math.min(1, ease + 0.08), lookAheadPos.current);
      } else {
        targetPos.current.copy(root.position);
        lookAheadPos.current.copy(activePerchPos.current);
      }

      const activePerch = activePerchRef.current;
      if (activePerch) {
        getPerchWorldPosition(activePerch, activePerchPos.current);
        getPerchWorldNormal(activePerch, activePerchNormal.current, true);
      }

      // Canlı süzülme dalgalanması (rayda gibi görünmesini kırar) + gövde/zemin çarpışma koruması
      targetPos.current.y += Math.sin(t * 5.1) * 0.005 * (1 - p * 0.45);
      const appX = targetPos.current.x;
      const appZ = targetPos.current.z;
      const appGroundY = sampleGroundHeight(
        ground,
        appX,
        appZ,
        baseGroundRef.current,
      );
      const appCanopyY = getMeadowCanopyY(
        terrainGridRef.current,
        appX,
        appZ,
        appGroundY,
      );
      targetPos.current.set(
        appX,
        Math.max(appCanopyY + 0.045, targetPos.current.y),
        appZ,
      );
      advanceFlight(targetPos.current, cruiseSpeed * 0.85);

      bodyPitchOffset = MathUtils.degToRad(MathUtils.lerp(-8, 4, ease));
      const approachWave = 0.5 + 0.5 * Math.sin(flapPhase);
      desiredOpen = -0.36 + approachWave * 0.82;
      desiredLegTuck = MathUtils.lerp(1.0, 0.42, ease);
      downwash = 0.8 + Math.max(0, rawSin) * 0.45;
      bm.contactPlant = null;
      bm.contactLoad = 0;

      desiredHeadPitch = MathUtils.degToRad(12) * ease;
      desiredHeadYaw = Math.sin(t * 2.5) * 0.1;
      antLPitch = 0.2 + Math.sin(t * 5.0) * 0.09;
      antRPitch = 0.2 + Math.cos(t * 4.7) * 0.09;
      antLYaw = 0.12 + Math.sin(t * 3.5) * 0.07;
      antRYaw = -0.12 - Math.cos(t * 3.3) * 0.07;
      abdomenPitch = Math.sin(t * 3.0) * 0.05;

      if (prevFlapSin.current < 0.65 && rawSin >= 0.65) {
        triggerWingFlapSound(0.48, tur.aciklikCm);
      }

      if (p >= 1 && root.position.distanceTo(targetPos.current) < 0.035) {
        landingStartPos.current.copy(root.position);
        landingHorizDir.current.set(
          activePerchPos.current.x - root.position.x,
          0,
          activePerchPos.current.z - root.position.z,
        );
        if (landingHorizDir.current.lengthSq() > 1e-5) {
          landingHorizDir.current.normalize();
        } else {
          landingHorizDir.current.set(
            prevHeading.current.x,
            0,
            prevHeading.current.z,
          ).normalize();
        }
        landingControl1.current
          .copy(landingStartPos.current)
          .addScaledVector(smoothedDir.current, 0.16);
        flightStateRef.current = "SOFT_LANDING";
        stateTimer.current = 0;
      }
    } else if (state === "SOFT_LANDING") {
      // Sığ süzülme yayı + son anda yukarı kabarma (flare) ile frenli organik konma
      const p = MathUtils.clamp(
        stateTimer.current / FLIGHT_CFG.landingDuration,
        0,
        1,
      );
      const smooth = p * p * (3 - 2 * p);
      const decel = 1 - Math.pow(1 - p, 1.9);
      const u = MathUtils.lerp(smooth, decel, 0.58);
      const v = 1 - u;

      const activePerch = activePerchRef.current;
      if (activePerch) {
        getPerchWorldPosition(activePerch, activePerchPos.current);
        getPerchWorldNormal(activePerch, activePerchNormal.current, true);
      }

      const vertical = isVerticalPerch(activePerchKind.current);
      if (vertical) {
        // Ağaç gövdesi ve saplara alttan-dıştan yukarı doğru konma eğrisi
        landingControl2.current
          .copy(activePerchPos.current)
          .addScaledVector(activePerchNormal.current, 0.12);
        landingControl2.current.y -= 0.055;
      } else {
        // Çiçek, çimen ve kayalara ~20° sığ süzülme açısıyla konma (asansör inişi yok!)
        landingControl2.current
          .copy(activePerchPos.current)
          .addScaledVector(activePerchNormal.current, 0.055)
          .addScaledVector(landingHorizDir.current, -0.145);
      }

      targetPos.current
        .copy(landingStartPos.current)
        .multiplyScalar(v * v * v)
        .addScaledVector(landingControl1.current, 3 * v * v * u)
        .addScaledVector(landingControl2.current, 3 * v * u * u)
        .addScaledVector(activePerchPos.current, u * u * u);

      // Son temas öncesi hafif hava sallantısı + zemin içine girmeyi engelleyen kademeli alt sınır
      const fade = (1 - p) * (1 - p);
      targetPos.current.x += Math.sin(t * 7.8) * 0.008 * fade;
      targetPos.current.y += Math.sin(flapPhase) * 0.006 * fade;
      const landGroundY = sampleGroundHeight(
        ground,
        targetPos.current.x,
        targetPos.current.z,
        baseGroundRef.current,
      );
      const landCanopyY = getMeadowCanopyY(
        terrainGridRef.current,
        targetPos.current.x,
        targetPos.current.z,
        landGroundY,
      );
      const perchSafeY = activePerchRef.current ? activePerchPos.current.y : landCanopyY;
      const landFloorY = MathUtils.lerp(landCanopyY + 0.05, perchSafeY, p);
      if (
        !vertical &&
        targetPos.current.y < landFloorY &&
        activePerchPos.current.y >= landGroundY - 0.04
      ) {
        targetPos.current.y = landFloorY;
      }
      advanceFlight(targetPos.current, cruiseSpeed * 0.85,
        targetPos.current.distanceTo(activePerchPos.current) > 0.12);

      // Bezier türev vektörü (sıfır tahsisat!)
      tmpA.current
        .copy(landingControl1.current)
        .sub(landingStartPos.current)
        .multiplyScalar(3 * v * v);
      tmpB.current
        .copy(landingControl2.current)
        .sub(landingControl1.current)
        .multiplyScalar(6 * v * u);
      tmpC.current
        .copy(activePerchPos.current)
        .sub(landingControl2.current)
        .multiplyScalar(3 * u * u);
      desiredDir.current
        .copy(tmpA.current)
        .add(tmpB.current)
        .add(tmpC.current);
      if (desiredDir.current.lengthSq() > 1e-6) {
        desiredDir.current.normalize();
      }

      // Fren kanat çırpışı & gövde burun kaldırma (aerodinamik flare)
      const flare = Math.sin(MathUtils.clamp((p - 0.15) / 0.85, 0, 1) * Math.PI);
      const brakeWave = 0.5 + 0.5 * Math.sin(flapPhase);
      desiredOpen = MathUtils.lerp(-0.34 + brakeWave * 0.78, -0.38, Math.pow(p, 2));
      bodyPitchOffset = vertical
        ? MathUtils.lerp(0.05, 0.35, p)
        : MathUtils.degToRad(4 + flare * 20);
      desiredLegTuck = MathUtils.lerp(0.45, 0.0, MathUtils.smoothstep(p, 0.05, 0.65));
      downwash = MathUtils.lerp(0.95, 0.25, p * p);

      // Bitki sadece kelebek gerçekten son santimetrelere girdiğinde hafifçe eğilmeye başlar
      if (activePerch?.plant && p > 0.62) {
        bm.contactPlant = activePerch.plant;
        bm.contactPoint.copy(activePerchPos.current);
        bm.contactLoad = MathUtils.smoothstep(p, 0.62, 1.0) * 0.52;
      } else {
        bm.contactPlant = null;
        bm.contactLoad = 0;
      }

      desiredHeadPitch = MathUtils.degToRad(14) * (1 - p * 0.3);
      antLPitch = 0.18 + Math.sin(t * 4.4) * 0.08;
      antRPitch = 0.18 + Math.cos(t * 4.1) * 0.08;
      abdomenPitch = -0.06 * flare;

      if (p < 0.78 && prevFlapSin.current < 0.65 && rawSin >= 0.65) {
        triggerWingFlapSound(0.38 * (1 - p * 0.45), tur.aciklikCm);
      }

      if (p >= 1 && root.position.distanceTo(activePerchPos.current) < 0.018) {
        if (activePerch) {
          getPerchWorldPosition(activePerch, activePerchPos.current);
          getPerchWorldNormal(activePerch, activePerchNormal.current, true);
        }
        root.position.copy(activePerchPos.current);
        legSpringVelRef.current = 2.4;
        targetPerchedDuration.current =
          FLIGHT_CFG.perchedMinDuration +
          Math.random() *
            (FLIGHT_CFG.perchedMaxDuration - FLIGHT_CFG.perchedMinDuration);

        // İniş çarpma momentumunu çiçeğe/çimene aktar
        if (activePerch?.plant) {
          bm.contactPlant = activePerch.plant;
          bm.contactPoint.copy(activePerchPos.current);
          bm.contactLoad = 1.0;
          bm.landingImpulse.copy(desiredDir.current);
          bm.landingImpulse.y = Math.min(bm.landingImpulse.y - 0.35, -0.35);
          bm.landingImpulseStrength =
            activePerchKind.current === "grass" ? 1.25 : 0.88;
        }
        flightStateRef.current = "PERCHED";
        stateTimer.current = 0;
      }
    } else if (state === "PERCHED") {
      flightVelocity.current.set(0, 0, 0);
      const activePerch = activePerchRef.current;
      if (activePerch) {
        getPerchWorldPosition(activePerch, activePerchPos.current);
        getPerchWorldNormal(activePerch, activePerchNormal.current, true);
      }
      root.position.copy(activePerchPos.current);
      desiredLegTuck = 0.0;
      downwash = 0;

      if (activePerch?.plant) {
        bm.contactPlant = activePerch.plant;
        bm.contactPoint.copy(activePerchPos.current);
        bm.contactLoad = 1.0;
      } else {
        bm.contactPlant = null;
        bm.contactLoad = 0;
      }

      const kind = activePerchKind.current;
      if (kind === "flower") {
        const pulse = Math.sin(stateTimer.current * 1.4) * 0.12;
        desiredOpen = -0.26 + pulse + Math.sin(stateTimer.current * 3.1) * 0.025;
        // Çiçek tepesinde nektar beslenme (dik V -> hafif aralık)
        desiredHeadPitch =
          MathUtils.degToRad(22) + Math.sin(stateTimer.current * 2.4) * 0.08;
        desiredHeadYaw = Math.sin(stateTimer.current * 1.2) * 0.1;
        antLPitch = 0.26 + Math.sin(stateTimer.current * 5.2) * 0.14;
        antRPitch = 0.26 + Math.cos(stateTimer.current * 4.7) * 0.14;
        antLYaw = 0.12 + Math.sin(stateTimer.current * 3.4) * 0.11;
        antRYaw = -0.12 + Math.cos(stateTimer.current * 3.9) * 0.11;
        abdomenPitch = Math.sin(stateTimer.current * 2.6) * 0.06;
      } else if (kind === "flower-stem" || kind === "grass-stem") {
        const breath = Math.max(0, Math.sin(stateTimer.current * 1.1)) * 0.16;
        desiredOpen = -0.38 + breath;
        // Sapta/yaprak gövdesinde dinlenme: kanatlar çoğunlukla kapalı V, hafif nefes
        desiredHeadYaw = Math.sin(stateTimer.current * 1.05) * 0.16;
        desiredHeadPitch = Math.sin(stateTimer.current * 1.3) * 0.06;
        antLPitch = 0.16 + Math.sin(stateTimer.current * 3.0) * 0.1;
        antRPitch = 0.16 + Math.cos(stateTimer.current * 2.8) * 0.1;
        abdomenPitch = Math.sin(stateTimer.current * 2.0) * 0.05;
      } else if (kind === "tree" || kind === "treetop") {
        const bask = Math.sin(MathUtils.clamp((stateTimer.current / Math.max(targetPerchedDuration.current, 1) - 0.1) / 0.78, 0, 1) * Math.PI);
        desiredOpen = -0.36 + Math.max(0, bask) * 0.56 + Math.sin(stateTimer.current * 2.4) * 0.025;
        // Ağaç gövdesi / ağaç tepesinde güneşlenme: yavaş açılıp kapanma (~kapalı V -> doğal açık)
        desiredHeadYaw = Math.sin(stateTimer.current * 0.95) * 0.2;
        desiredHeadPitch = Math.sin(stateTimer.current * 1.1) * 0.06;
        antLPitch = 0.15 + Math.sin(stateTimer.current * 2.9) * 0.08;
        antRPitch = 0.15 + Math.cos(stateTimer.current * 2.6) * 0.08;
        abdomenPitch = Math.sin(stateTimer.current * 1.9) * 0.04;
      } else {
        const bask = Math.sin(MathUtils.clamp((stateTimer.current / Math.max(targetPerchedDuration.current, 1) - 0.12) / 0.72, 0, 1) * Math.PI);
        desiredOpen = -0.38 + Math.max(0, bask) * (kind === "grass" ? 0.44 : 0.62) + Math.sin(stateTimer.current * 2) * 0.025;
        // Kaya ve çimen üzerinde güneşlenme
        desiredHeadYaw = Math.sin(stateTimer.current * 0.9) * 0.22;
        desiredHeadPitch = Math.sin(stateTimer.current * 1.1) * 0.07;
        antLPitch = 0.12 + Math.sin(stateTimer.current * 2.8) * 0.09;
        antRPitch = 0.12 + Math.cos(stateTimer.current * 2.5) * 0.09;
        antLYaw = 0.08 + Math.sin(stateTimer.current * 1.9) * 0.07;
        antRYaw = -0.08 - Math.cos(stateTimer.current * 1.7) * 0.07;
        abdomenPitch = Math.sin(stateTimer.current * 1.8) * 0.04;
      }

      if (
        startleRef.current ||
        stateTimer.current >= targetPerchedDuration.current
      ) {
        takeoffStartPos.current.copy(root.position);
        takeoffNormal.current.copy(activePerchNormal.current);
        const pushDir = tmpA.current
          .copy(activePerchNormal.current)
          .multiplyScalar(isVerticalPerch(kind) ? 0.88 : 0.55)
          .addScaledVector(WORLD_UP, 0.72)
          .normalize();
        const escapeAng = Math.random() * Math.PI * 2;
        const escapeDist = 0.9 + Math.random() * 0.85;
        const ex = takeoffStartPos.current.x + Math.cos(escapeAng) * escapeDist + pushDir.x * 0.45;
        const ez = takeoffStartPos.current.z + Math.sin(escapeAng) * escapeDist + pushDir.z * 0.45;
        const constrained = constrainToMap(
          ex,
          ez,
          bounds,
          0.55,
          ground,
          raycaster.current,
          rayOrigin.current,
          rayDir.current,
          baseGroundRef.current,
        );
        const cg = sampleRockSurface(
          constrained.x,
          constrained.z,
          ground,
          raycaster.current,
          rayOrigin.current,
          rayDir.current,
          baseGroundRef.current,
        );
        const safeEsc = constrained;
        const clampedEsc = fenceClamp(
          safeEsc.x,
          safeEsc.z,
          bounds.fence,
          0.45,
        );
        let fx = clampedEsc.x;
        let fz = clampedEsc.z;
        const escR = Math.hypot(fx, fz);
        const escMaxR = Math.max(0.3, bounds.maxRadius - 0.45);
        if (escR > escMaxR) {
          fx *= escMaxR / escR;
          fz *= escMaxR / escR;
        }
        const eg = sampleRockSurface(
          fx,
          fz,
          ground,
          raycaster.current,
          rayOrigin.current,
          rayDir.current,
          cg.y,
        );
        takeoffEndPos.current.set(
          fx,
          Math.max(eg.y + 0.44, takeoffStartPos.current.y + 0.25),
          fz,
        );
        takeoffControl1.current
          .copy(takeoffStartPos.current)
          .addScaledVector(pushDir, 0.28);
        takeoffControl2.current
          .copy(takeoffStartPos.current)
          .lerp(takeoffEndPos.current, 0.62);
        takeoffControl2.current.y += 0.2;

        startleRef.current = false;
        takeoffPushFiredRef.current = false;
        flightStateRef.current = "GENTLE_TAKEOFF";
        stateTimer.current = 0;
      }
    } else {
      // GENTLE_TAKEOFF: ısınma kanat açışı + geri tepme (recoil) + kavisli tırmanış
      const p = MathUtils.clamp(
        stateTimer.current / FLIGHT_CFG.takeoffDuration,
        0,
        1,
      );
      const activePerch = activePerchRef.current;

      if (p < 0.22) {
        if (activePerch) {
          getPerchWorldPosition(activePerch, activePerchPos.current);
          getPerchWorldNormal(activePerch, activePerchNormal.current, true);
        }
        root.position.copy(activePerchPos.current);
      if (!isVerticalPerch(activePerchKind.current)) {
        const perchGroundY = sampleGroundHeight(
          ground,
          root.position.x,
          root.position.z,
          baseGroundRef.current,
        );
        root.position.y = Math.max(
          root.position.y,
          getMeadowCanopyY(
            terrainGridRef.current,
            root.position.x,
            root.position.z,
            perchGroundY,
          ) - 0.01,
        );
      }
        const prep = quinticEase(p / 0.22);
        desiredOpen = -0.34 + Math.sin(prep * Math.PI) * 0.68;
        desiredLegTuck = 0.0;
        desiredHeadPitch = MathUtils.lerp(0.16, -0.08, prep);
        antLPitch = MathUtils.lerp(0.24, -0.05, prep);
        antRPitch = MathUtils.lerp(0.24, -0.05, prep);
        downwash = prep * 0.6;
        if (activePerch?.plant) {
          bm.contactPlant = activePerch.plant;
          bm.contactPoint.copy(activePerchPos.current);
          bm.contactLoad = 1.0;
        }
        if (!takeoffPushFiredRef.current && p >= 0.14) {
          takeoffPushFiredRef.current = true;
          legSpringVelRef.current = 1.8;
          if (activePerch?.plant) {
            bm.landingImpulse
              .copy(takeoffControl1.current)
              .sub(takeoffStartPos.current)
              .normalize()
              .negate();
            bm.landingImpulseStrength = 0.8;
          }
        }
      } else {
        const u = MathUtils.clamp((p - 0.22) / 0.78, 0, 1);
        const ease = MathUtils.lerp(u * u, quinticEase(u), 0.55);
        const v = 1 - ease;
        targetPos.current
          .copy(takeoffStartPos.current)
          .multiplyScalar(v * v * v)
          .addScaledVector(takeoffControl1.current, 3 * v * v * ease)
          .addScaledVector(takeoffControl2.current, 3 * v * ease * ease)
          .addScaledVector(takeoffEndPos.current, ease * ease * ease);
        const toX = targetPos.current.x;
        const toZ = targetPos.current.z;
        const toGroundY = sampleGroundHeight(
          ground,
          toX,
          toZ,
          baseGroundRef.current,
        );
        const toClearance = MathUtils.lerp(0.015, 0.22, ease);
        targetPos.current.set(
          toX,
          Math.max(toGroundY + toClearance, targetPos.current.y),
          toZ,
        );
        advanceFlight(targetPos.current, cruiseSpeed, u > 0.25);

        // Bezier teğet yönü
        tmpA.current
          .copy(takeoffControl1.current)
          .sub(takeoffStartPos.current)
          .multiplyScalar(3 * v * v);
        tmpB.current
          .copy(takeoffControl2.current)
          .sub(takeoffControl1.current)
          .multiplyScalar(6 * v * ease);
        tmpC.current
          .copy(takeoffEndPos.current)
          .sub(takeoffControl2.current)
          .multiplyScalar(3 * ease * ease);
        desiredDir.current
          .copy(tmpA.current)
          .add(tmpB.current)
          .add(tmpC.current);
        if (desiredDir.current.lengthSq() > 1e-6) desiredDir.current.normalize();

        bodyPitchOffset = MathUtils.degToRad(-12) * (1 - ease * 0.3);
        const launchWave = 0.5 + 0.5 * Math.sin(flapPhase);
        desiredOpen = -0.42 + launchWave * 0.92;
        desiredLegTuck = MathUtils.smoothstep(u, 0.06, 0.55);
        downwash = 1.15 * (1 - ease * 0.35);
        antLPitch = -0.12;
        antRPitch = -0.12;
        abdomenPitch = -0.06 * (1 - ease);
        bm.contactPlant = null;
        bm.contactLoad = 0;

        if (prevFlapSin.current < 0.65 && rawSin >= 0.65) {
          triggerWingFlapSound(0.62, tur.aciklikCm);
        }
      }

      if (p >= 1 && root.position.distanceTo(takeoffEndPos.current) < 0.035) {
        tripCounter.current += 1;
        targetCruiseDuration.current =
          FLIGHT_CFG.cruiseMinDuration +
          Math.random() *
            (FLIGHT_CFG.cruiseMaxDuration - FLIGHT_CFG.cruiseMinDuration);
        curveRef.current = buildRoamingRoute(
          tur.siraNo,
          tripCounter.current,
          tur.rotaTipi,
          root.position,
          smoothedDir.current,
          bounds,
          ground,
          cylinders,
          raycaster.current,
          rayOrigin.current,
          rayDir.current,
          baseGroundRef.current,
        );
        flightProgress.current = 0;
        flightStateRef.current = "CRUISING";
        stateTimer.current = 0;
      }
    }

    // Sweep the proposed movement against the environment's actual triangles.
    {
      const floorY = sampleGroundHeight(ground, root.position.x, root.position.z, baseGroundRef.current);
      const invalidPerch = (state === "PERCHED" || flightStateRef.current === "PERCHED") &&
        activePerchPos.current.y < floorY - 0.003;
      const keepAboveCanopy =
        state !== "PERCHED" &&
        !(state === "SOFT_LANDING" && stateTimer.current / FLIGHT_CFG.landingDuration > 0.55);
      if (keepAboveCanopy) {
        const minCanopyY = getMeadowCanopyY(
          terrainGridRef.current,
          root.position.x,
          root.position.z,
          floorY,
        );
        root.position.y = Math.max(root.position.y, minCanopyY);
      } else {
        root.position.y = Math.max(root.position.y, floorY + 0.002);
      }
      collisionOffset.current.copy(WORLD_UP).applyQuaternion(root.quaternion);
      if (state === "PERCHED" || state === "SOFT_LANDING" ||
          (state === "GENTLE_TAKEOFF" && stateTimer.current < FLIGHT_CFG.takeoffDuration * 0.22)) {
        collisionOffset.current.copy(state === "GENTLE_TAKEOFF"
          ? takeoffNormal.current : activePerchNormal.current);
      }
      collisionOffset.current.multiplyScalar(0.025);
      collisionStart.current.copy(prevPos.current).add(collisionOffset.current);
      collisionGoal.current.copy(root.position).add(collisionOffset.current);
      const contactDistance = activePerchRef.current
        ? root.position.distanceTo(activePerchPos.current) : Infinity;
      const clearance = state === "CRUISING" ? flightRadius : MathUtils.lerp(
        0.01, flightRadius, MathUtils.smoothstep(contactDistance, 0.08, 0.3),
      );
      colliders.move(collisionStart.current, collisionGoal.current, clearance, collisionResult.current);
      const correction = collisionResult.current.distanceTo(collisionGoal.current);
      const blockedPerch = flightStateRef.current === "PERCHED" && (correction > 0.02 || invalidPerch);
      root.position.copy(collisionResult.current).sub(collisionOffset.current);
      const stalledRoute = state === "CRUISING" && root.position.distanceTo(pathPos.current) > 0.6;
      const missedLanding = state === "SOFT_LANDING" && stateTimer.current > FLIGHT_CFG.landingDuration + 3;
      const missedApproach = state === "APPROACH" && stateTimer.current > approachDurationRef.current + 4;
      const missedTakeoff = state === "GENTLE_TAKEOFF" && stateTimer.current > FLIGHT_CFG.takeoffDuration + 4;
      blockedTime.current = (correction > 0.002 || stalledRoute) && state !== "PERCHED"
        ? blockedTime.current + delta : 0;
      if (blockedPerch || missedLanding || missedApproach || missedTakeoff || blockedTime.current > 1.8) {
        // A moving plant or another surface blocked the chosen landing.
        // Resume flight from the resolved position instead of snapping through it.
        activePerchRef.current = null;
        bm.contactPlant = null;
        bm.contactLoad = 0;
        bm.landingImpulseStrength = 0;
        blockedTime.current = 0;
        flightVelocity.current.set(0, 0, 0);
        tripCounter.current++;
        curveRef.current = buildRoamingRoute(
          tur.siraNo, tripCounter.current, tur.rotaTipi, root.position,
          smoothedDir.current, bounds, ground, cylinders, raycaster.current,
          rayOrigin.current, rayDir.current, baseGroundRef.current,
        );
        flightProgress.current = 0;
        flightStateRef.current = "CRUISING";
        stateTimer.current = 0;
      }
    }

    // Paylaşılan kelebek fizik verilerini güncelle
    bm.position.copy(root.position);
    if (delta > 0.0001) {
      bm.velocity
        .subVectors(root.position, prevPos.current)
        .multiplyScalar(1 / delta);
    }
    bm.heading.copy(smoothedDir.current);
    bm.downwash = downwash;

    prevFlapSin.current = rawSin;
    prevOpen.current = currentOpen.current;
    const wingSharpness = state === "PERCHED" ? 4.5 : Math.max(20, flapFreq * 9.5);
    currentOpen.current = MathUtils.lerp(currentOpen.current, desiredOpen, 1 - Math.exp(-delta * wingSharpness));
    const openVel = (currentOpen.current - prevOpen.current) / Math.max(delta, 0.01);
    const wingFlex = MathUtils.clamp(-openVel * 0.022, -0.10, 0.10);
    const wingTwist = MathUtils.clamp(openVel * 0.015, -0.08, 0.08);

    headYawRef.current = MathUtils.lerp(
      headYawRef.current,
      desiredHeadYaw,
      1 - Math.exp(-delta * 8.5),
    );
    headPitchRef.current = MathUtils.lerp(
      headPitchRef.current,
      desiredHeadPitch,
      1 - Math.exp(-delta * 8.5),
    );

    const restSquash =
      state === "PERCHED" ? 0.12 + Math.sin(t * 2.0) * 0.02 : 0.0;
    const springForce =
      (restSquash - legSquashRef.current) * 48 - legSpringVelRef.current * 10.5;
    legSpringVelRef.current += springForce * delta;
    const nextSquash = legSquashRef.current + legSpringVelRef.current * delta;
    if (nextSquash <= 0) {
      legSquashRef.current = 0;
      legSpringVelRef.current = 0;
    } else if (nextSquash >= 0.65) {
      legSquashRef.current = 0.65;
      legSpringVelRef.current = 0;
    } else {
      legSquashRef.current = nextSquash;
    }
    legTuckRef.current = MathUtils.lerp(
      legTuckRef.current,
      desiredLegTuck,
      1 - Math.exp(-delta * 7.5),
    );

    // Doğal rotasyon (inişin son %35'inde ve konunca yüzeye pürüzsüz hizalanma)
    const onGroundPose =
      state === "PERCHED" ||
      (state === "SOFT_LANDING" &&
        stateTimer.current / FLIGHT_CFG.landingDuration > 0.65) ||
      (state === "GENTLE_TAKEOFF" &&
        stateTimer.current / FLIGHT_CFG.takeoffDuration < 0.22);

    if (!onGroundPose) {
      if (desiredDir.current.lengthSq() > 1e-6) {
        smoothedDir.current.lerp(
          desiredDir.current,
          1 - Math.exp(-delta * 6.0),
        );
        if (smoothedDir.current.lengthSq() > 1e-6) {
          smoothedDir.current.normalize();
        }
      }
      const crossY =
        smoothedDir.current.x * prevHeading.current.z -
        smoothedDir.current.z * prevHeading.current.x;
      const bank = MathUtils.clamp(crossY * 1.65, -0.32, 0.32);
      const horiz = Math.hypot(smoothedDir.current.x, smoothedDir.current.z);
      const pitch =
        bodyPitchOffset -
        Math.atan2(smoothedDir.current.y, Math.max(horiz, 0.001)) * 0.45;
      const yaw = Math.atan2(smoothedDir.current.x, smoothedDir.current.z);
      euler.current.set(pitch, yaw, bank, "YXZ");
      targetQuat.current.setFromEuler(euler.current);
      root.quaternion.slerp(
        targetQuat.current,
        1 - Math.exp(-delta * FLIGHT_CFG.rotationSmoothing),
      );
      prevHeading.current.lerp(smoothedDir.current, 0.08).normalize();
    } else {
      const groundNormal =
        state === "GENTLE_TAKEOFF"
          ? takeoffNormal.current
          : activePerchNormal.current;
      buildPerchQuaternion(
        groundNormal,
        prevHeading.current,
        isVerticalPerch(activePerchKind.current),
        perchRestAngle.current + Math.sin(t * 0.65) * 0.035,
        targetQuat.current,
        tmpA.current,
        tmpB.current,
        tmpMat.current,
      );
      root.quaternion.slerp(targetQuat.current, 1 - Math.exp(-delta * 7.5));
    }

    const air = wingAir.current;
    const frameTime = Math.max(delta, 0.001);
    air.measured.copy(root.position).sub(prevPos.current);
    if (air.measured.length() > 0.8) {
      air.velocity.set(0, 0, 0);
      air.worldAcceleration.set(0, 0, 0);
    } else {
      air.measured.multiplyScalar(1 / frameTime).clampLength(0, 3);
      air.previous.copy(air.velocity);
      air.velocity.lerp(air.measured, 1 - Math.exp(-delta * 10));
      air.measured.copy(air.velocity).sub(air.previous).multiplyScalar(1 / frameTime).clampLength(0, 6);
      air.worldAcceleration.lerp(air.measured, 1 - Math.exp(-delta * 7));
    }
    air.inverse.copy(root.quaternion).invert();
    air.airflow.set(
      wind * (0.20 + 0.10 * Math.sin(t * 0.73 + tur.lon) + 0.08 * Math.sin(t * 2.3 + tur.lat)),
      wind * (0.08 * Math.sin(t * 1.4 + tur.lat) + 0.05 * Math.sin(t * 3.1)),
      wind * (0.10 + 0.08 * Math.cos(t * 0.61 + tur.lon) + 0.05 * Math.cos(t * 2.1)),
    ).sub(air.velocity).clampLength(0, 2).applyQuaternion(air.inverse);
    air.acceleration.copy(air.worldAcceleration).multiplyScalar(1 / 6).applyQuaternion(air.inverse);
    air.gravity.set(0, -1, 0).applyQuaternion(air.inverse);
    air.delta = delta;
    const pose = poseScratch.current;
    pose.legPhysics = air;
    pose.wingOpen = MathUtils.clamp(currentOpen.current, -0.48, 0.52);
    pose.wingFlex = wingFlex;
    pose.wingTwist = wingTwist;
    pose.headYaw = headYawRef.current;
    pose.headPitch = headPitchRef.current;
    pose.antLPitch = antLPitch;
    pose.antLYaw = antLYaw;
    pose.antRPitch = antRPitch;
    pose.antRYaw = antRYaw;
    pose.abdomenPitch = abdomenPitch;
    pose.legTuck = legTuckRef.current;
    pose.legSquash = legSquashRef.current;
    pose.bodySink = legSquashRef.current * 0.052;
    rigRef.current.updatePose(pose);

    const light = shadowLightRef.current;
    if (light) {
      light.target.position.copy(root.position);
      light.position.set(
        root.position.x + 1.1,
        root.position.y + 1.8,
        root.position.z + 0.9,
      );
      light.target.updateMatrixWorld();
    }

    const shadowGroup = contactShadowRef.current;
    if (shadowGroup) {
      const anchoredToPerch =
        activePerchRef.current !== null &&
        (state === "PERCHED" ||
          (state === "SOFT_LANDING" &&
            stateTimer.current / FLIGHT_CFG.landingDuration > 0.5) ||
          (state === "GENTLE_TAKEOFF" &&
            stateTimer.current / FLIGHT_CFG.takeoffDuration < 0.24));
      if (anchoredToPerch) {
        const distToPerch = root.position.distanceTo(activePerchPos.current);
        const visibility = MathUtils.clamp(1 - distToPerch / 0.28, 0, 1);
        shadowGroup.visible = visibility > 0.02;
        shadowGroup.position
          .copy(activePerchPos.current)
          .addScaledVector(activePerchNormal.current, 0.004);
        slopeQuat.current.setFromUnitVectors(WORLD_UP, activePerchNormal.current);
        shadowGroup.quaternion.copy(slopeQuat.current);
        const s = MathUtils.lerp(0.11, 0.22, 1 - visibility);
        shadowGroup.scale.set(s, 1, s * 1.15);
        const disc = shadowGroup.children[0];
        if (disc instanceof Mesh && disc.material instanceof MeshBasicMaterial) {
          disc.material.opacity = 0.26 + visibility * visibility * 0.52;
        }
      } else {
        const underY = sampleTerrainGrid(
          terrainGridRef.current,
          root.position.x,
          root.position.z,
          activePerchPos.current.y,
          shadowNormalRef.current,
        );
        const heightAbove = Math.max(0, root.position.y - underY);
        const visibility = MathUtils.clamp(1 - heightAbove / 0.72, 0, 1);
        shadowGroup.visible = visibility > 0.02;
        shadowGroup.position.set(
          root.position.x,
          underY + 0.005,
          root.position.z,
        );
        slopeQuat.current.setFromUnitVectors(WORLD_UP, shadowNormalRef.current);
        shadowGroup.quaternion.copy(slopeQuat.current);
        const s = MathUtils.lerp(0.11, 0.26, 1 - visibility);
        shadowGroup.scale.set(s, 1, s * 1.18);
        const disc = shadowGroup.children[0];
        if (disc instanceof Mesh && disc.material instanceof MeshBasicMaterial) {
          disc.material.opacity = visibility * visibility * 0.72;
        }
      }
    }
  });

  return (
    <>
      <group ref={contactShadowRef}>
        <mesh rotation={[-Math.PI / 2, 0, 0]} renderOrder={2}>
          <planeGeometry args={[1, 1]} />
          <meshBasicMaterial
            map={contactShadowTex}
            transparent
            opacity={0.55}
            depthWrite={false}
            polygonOffset
            polygonOffsetFactor={-2}
            polygonOffsetUnits={-2}
          />
        </mesh>
      </group>
      <group
        ref={butterflyRootRef}
        position={[0, 0.48, 0]}
        onClick={(event) => {
          event.stopPropagation();
          if (flightStateRef.current === "PERCHED") startleRef.current = true;
        }}
      >
        <mesh position={[0, 0.025, 0]}>
          <sphereGeometry args={[0.085, 12, 10]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
        <primitive object={rig.root} dispose={null} />
      </group>
    </>
  );
}

function SceneWheelControls({
  resetRequestedRef,
  onPrevSpecies,
  onNextSpecies,
}: {
  resetRequestedRef: { current: boolean };
  onPrevSpecies?: () => void;
  onNextSpecies?: () => void;
}) {
  const { gl } = useThree();
  const prevRef = useRef(onPrevSpecies);
  const nextRef = useRef(onNextSpecies);
  useEffect(() => {
    prevRef.current = onPrevSpecies;
    nextRef.current = onNextSpecies;
  }, [onNextSpecies, onPrevSpecies]);

  useEffect(() => {
    const element = gl.domElement;
    let accum = 0;
    let cooldownUntil = 0;
    let resetTimer = 0;

    const onWheel = (event: WheelEvent) => {
      if (!prevRef.current && !nextRef.current) return;
      event.preventDefault();
      event.stopPropagation();
      const now = performance.now();
      if (now < cooldownUntil) return;
      accum += event.deltaY;
      window.clearTimeout(resetTimer);
      resetTimer = window.setTimeout(() => {
        accum = 0;
      }, 220);
      if (Math.abs(accum) >= 70) {
        if (accum > 0) nextRef.current?.();
        else prevRef.current?.();
        accum = 0;
        cooldownUntil = now + 520;
      }
    };
    const onDblClick = () => {
      resetRequestedRef.current = true;
    };
    element.addEventListener("wheel", onWheel, { passive: false });
    element.addEventListener("dblclick", onDblClick);
    return () => {
      window.clearTimeout(resetTimer);
      element.removeEventListener("wheel", onWheel);
      element.removeEventListener("dblclick", onDblClick);
    };
  }, [gl.domElement, resetRequestedRef]);

  return null;
}

/** Hedef→kamera doğrusu üzerinde O(1) zemin görüş hattı örnekleme oranları */

/**
 * Baştan yazılmış spring-arm kamera sistemi:
 * - Hız yönlü yumuşak ön-bakış (velocity look-ahead)
 * - Ağaç gövdesi ray-silindir kıskacı + hızlı çekilme / yumuşak açılma
 * - Oynanabilir açıklık (çit + yarıçap + tavan) içinde mutlak sınırlama
 * - Yüksek ağaç konaklarında ufuk dışına taşmadan yukarı/güneşli taca bakan kadraj
 * - Sıfır raycast: O(1) TerrainHeightGrid görüş hattı ve zemin temizliği
 */
// Kamera kolu aday yönleri (yan, yukarı sapma) — her karede dizi ayırmamak için sabit
const CAMERA_ARM_PROBES: ReadonlyArray<readonly [number, number]> = [
  [0, 0.4],
  [0.65, 0.25],
  [-0.65, 0.25],
  [1, 0.5],
  [-1, 0.5],
];
const cameraProbeStart = new Vector3();
const cameraProbeEnd = new Vector3();

/**
 * Bir kamera yönü için güvenli kol mesafesini hesaplar: çarpışma taraması (sıfır tahsisatlı sweep)
 * + zemin/tavan kontrolü. Önceden her karede oluşturulan closure ve geçici vektörlerin yerini alır.
 */
function evaluateCameraArm(
  direction: Vector3,
  target: Vector3,
  targetArm: number,
  ceilingY: number,
  baseY: number,
  groundMeshes: Object3D[],
  colliders: SceneColliders,
): number {
  cameraProbeStart.copy(target).addScaledVector(direction, 0.07);
  cameraProbeEnd.copy(target).addScaledVector(direction, targetArm);
  let limit = Math.min(
    targetArm,
    0.07 + colliders.clearDistance(cameraProbeStart, cameraProbeEnd, 0.035),
  );
  // Clearance grows away from the butterfly so low perches remain visible.
  for (let i = 1; i <= 5; i++) {
    const d = (limit * i) / 5;
    const px = target.x + direction.x * d;
    const pz = target.z + direction.z * d;
    const gy = sampleGroundHeight(groundMeshes, px, pz, baseY);
    const py = target.y + direction.y * d;
    if (py < gy + Math.min(0.06, d * 0.18) || py > ceilingY) {
      limit = Math.max(0.08, (limit * (i - 1)) / 5);
      break;
    }
  }
  return limit;
}

function CameraFollower({
  controlsRef,
  butterflyRootRef,
  butterflyMotionRef,
  groundMeshesRef,
  terrainGridRef,
  colliders,
  resetRequestedRef,
  envReady,
  enabled,
  speciesWingSpanCm,
}: {
  controlsRef: { current: OrbitControlsImpl | null };
  butterflyRootRef: { current: Group | null };
  butterflyMotionRef: { current: ButterflyMotionState };
  bounds: MapBounds;
  groundMeshesRef: { current: Object3D[] };
  trunkMeshesRef: { current: Object3D[] };
  occluderMeshesRef: { current: Object3D[] };
  terrainGridRef: { current: TerrainHeightGrid | null };
  colliders: SceneColliders;
  resetRequestedRef: { current: boolean };
  envReady: boolean;
  enabled: boolean;
  speciesWingSpanCm: number;
}) {
  const initialized = useRef(false);
  const introTimer = useRef(0);
  const entryProgressRef = useRef(0);
  const currentArmDistRef = useRef(CAMERA_CFG.introDistance);
  const desiredArmDistRef = useRef(CAMERA_CFG.introDistance);
  const worldPos = useRef(new Vector3());
  const focusPos = useRef(new Vector3());
  const lookAhead = useRef(new Vector3());
  const shift = useRef(new Vector3());
  const offset = useRef(new Vector3());
  const dir = useRef(new Vector3());
  const sideRef = useRef(new Vector3());
  const bestDirectionRef = useRef(new Vector3());
  const candidateRef = useRef(new Vector3());

  const speciesTargetDist = MathUtils.clamp(
    0.38 + (speciesWingSpanCm - 3.0) * 0.035,
    0.36,
    0.56,
  );

  useFrame(({ camera }, rawDelta) => {
    const controls = controlsRef.current;
    const butterfly = butterflyRootRef.current;
    if (!controls || !butterfly || !envReady) return;

    const delta = Math.min(rawDelta, FLIGHT_CFG.maxFrameDelta);
    const grid = terrainGridRef.current;
    const baseY = grid?.baseY ?? 0;
    const ceilingY = baseY + CAMERA_CFG.maxAltitudeAboveBase;

    butterfly.getWorldPosition(worldPos.current);
    focusPos.current.set(
      worldPos.current.x,
      worldPos.current.y + 0.03,
      worldPos.current.z,
    );

    if (enabled) {
      lookAhead.current
        .copy(butterflyMotionRef.current.velocity)
        .multiplyScalar(CAMERA_CFG.lookAheadScale);
      if (lookAhead.current.lengthSq() > 0.04 * 0.04) {
        lookAhead.current.setLength(0.04);
      }
      focusPos.current.add(lookAhead.current);
    }

    if (resetRequestedRef.current) {
      resetRequestedRef.current = false;
      desiredArmDistRef.current = speciesTargetDist;
      currentArmDistRef.current = speciesTargetDist + 0.62;
      entryProgressRef.current = 0;
      controls.target.copy(focusPos.current);
      camera.position.set(
        focusPos.current.x + (speciesTargetDist + 0.62) * 0.56,
        focusPos.current.y + CAMERA_CFG.initialHeight * 0.9 + 0.30,
        focusPos.current.z + (speciesTargetDist + 0.62) * 0.82,
      );
      introTimer.current = 1.45;
    }

    if (!initialized.current) {
      controls.target.copy(focusPos.current);
      camera.position.set(
        focusPos.current.x + (speciesTargetDist + 0.62) * 0.56,
        focusPos.current.y + CAMERA_CFG.initialHeight * 0.95 + 0.30,
        focusPos.current.z + (speciesTargetDist + 0.62) * 0.82,
      );
      desiredArmDistRef.current = speciesTargetDist;
      currentArmDistRef.current = speciesTargetDist + 0.62;
      entryProgressRef.current = 0;
      initialized.current = true;
      introTimer.current = 1.45;
    } else if (enabled) {
      shift.current
        .subVectors(focusPos.current, controls.target)
        .multiplyScalar(1 - Math.exp(-CAMERA_CFG.followSharpness * delta));
      controls.target.add(shift.current);
      camera.position.add(shift.current);
    }

    controls.update();

    // Takip kapalıyken serbest döndürme: mesafeyi zorlama, yalnızca zemin altına inmeyi engelle
    if (!enabled) {
      const groundUnderCam = sampleGroundHeight(
        groundMeshesRef.current,
        camera.position.x,
        camera.position.z,
        baseY,
      );
      const minY = groundUnderCam + 0.14;
      if (camera.position.y < minY) {
        camera.position.y = minY;
      }
      return;
    }

    // Search nearby orbit directions before shortening the camera arm.
    // The old final ray correction could lift the camera several metres in
    // one frame when a road edge or fence entered the line of sight.
    offset.current.subVectors(camera.position, controls.target);
    const rawLen = offset.current.length();
    if (rawLen > 1e-4) dir.current.copy(offset.current).divideScalar(rawLen);
    else dir.current.set(0.52, 0.3, 0.8).normalize();
    // Sinematik giriş süzülmesi (1.45s cubic ease-out)
    entryProgressRef.current = Math.min(1, entryProgressRef.current + delta / 1.45);
    const entryEase = 1 - Math.pow(1 - entryProgressRef.current, 3);
    const entryDistOffset = (1 - entryEase) * 0.62;
    const entryHeightOffset = (1 - entryEase) * 0.30;
    const targetArm = speciesTargetDist + entryDistOffset;
    desiredArmDistRef.current = targetArm;
    let allowed = evaluateCameraArm(
      dir.current,
      controls.target,
      targetArm,
      ceilingY,
      baseY,
      groundMeshesRef.current,
      colliders,
    );
    if (allowed < targetArm - 0.025) {
      sideRef.current.crossVectors(dir.current, WORLD_UP);
      if (sideRef.current.lengthSq() < 1e-6) sideRef.current.set(1, 0, 0);
      else sideRef.current.normalize();
      let bestScore = allowed;
      const bestDirection = bestDirectionRef.current.copy(dir.current);
      const candidate = candidateRef.current;
      for (let p = 0; p < CAMERA_ARM_PROBES.length; p++) {
        const side = CAMERA_ARM_PROBES[p][0];
        const up = CAMERA_ARM_PROBES[p][1];
        candidate
          .copy(dir.current)
          .addScaledVector(sideRef.current, side)
          .addScaledVector(WORLD_UP, up)
          .normalize();
        const room = evaluateCameraArm(
          candidate,
          controls.target,
          targetArm,
          ceilingY,
          baseY,
          groundMeshesRef.current,
          colliders,
        );
        const score = room - 0.025 * candidate.distanceTo(dir.current);
        if (score > bestScore) {
          bestScore = score;
          bestDirection.copy(candidate);
        }
      }
      dir.current.lerp(bestDirection, 1 - Math.exp(-3 * delta)).normalize();
      allowed = evaluateCameraArm(
        dir.current,
        controls.target,
        targetArm,
        ceilingY,
        baseY,
        groundMeshesRef.current,
        colliders,
      );
    }
    // Restore distance gradually after passing a fence or road edge.
    const smoothed = MathUtils.lerp(currentArmDistRef.current, targetArm,
      1 - Math.exp(-CAMERA_CFG.armReleaseSharpness * delta));
    currentArmDistRef.current = Math.min(smoothed, Math.max(0.08, allowed - 0.005));
    camera.position.copy(controls.target).addScaledVector(dir.current, currentArmDistRef.current);
    camera.position.y += entryHeightOffset;
    camera.lookAt(controls.target);
  });

  return null;
}

/** Kayalık zemine serpiştirilmiş küçük çakıl taşları (tek instanced çizim) */
function GroundDetails({
  bounds,
  seed,
  envReady,
  terrainGridRef,
  obstacleCylindersRef,
  colliders,
}: {
  bounds: MapBounds;
  seed: number;
  envReady: boolean;
  terrainGridRef: { current: TerrainHeightGrid | null };
  obstacleCylindersRef: { current: ObstacleCylinder[] };
  colliders: SceneColliders;
}) {
  const groupRef = useRef<Group>(null);

  useEffect(() => {
    const container = groupRef.current;
    const grid = terrainGridRef.current;
    if (!container || !envReady || !grid) return;

    const cylinders = obstacleCylindersRef.current;
    const COUNT = 84;
    const geo = new IcosahedronGeometry(1, 1);
    const mat = new MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.94,
      metalness: 0,
      flatShading: true,
    });
    const mesh = new InstancedMesh(geo, mat, COUNT);
    mesh.castShadow = false;
    mesh.receiveShadow = false;

    const dummy = new Object3D();
    const color = new Color();
    const rockTones = [0x8a877c, 0x746f63, 0x9a917f, 0x66685c, 0xa39c8b];
    const scatterMaxR = Math.max(0.9, bounds.maxRadius - 0.6);
    let placed = 0;
    for (let i = 0; i < COUNT; i++) {
      let x = 0;
      let z = 0;
      let ok = false;
      for (let attempt = 0; attempt < 5 && !ok; attempt++) {
        const angle =
          (i / COUNT) * Math.PI * 2 +
          seededRand(seed * 211 + i * 13 + attempt * 7.3) * 1.7;
        const dist =
          0.2 +
          Math.sqrt(seededRand(seed * 223 + i * 17 + attempt * 11.1)) *
            (scatterMaxR - 0.2);
        const c = constrainToMapGrid(
          Math.cos(angle) * dist,
          Math.sin(angle) * dist,
          bounds,
          0.45,
          grid,
        );
        if (!c.valid) continue;
        if (isInsideAnyCylinder(c.x, c.z, cylinders, 0.05)) continue;
        x = c.x;
        z = c.z;
        ok = true;
      }
      if (!ok) continue;
      const sy = sampleTerrainGrid(grid, x, z, grid.baseY);
      const r = 0.012 + seededRand(seed * 227 + i * 19) * 0.034;
      dummy.position.set(x, sy + r * 0.35, z);
      dummy.rotation.set(
        seededRand(seed * 229 + i) * 0.5,
        seededRand(seed * 233 + i) * Math.PI * 2,
        seededRand(seed * 239 + i) * 0.5,
      );
      dummy.scale.set(
        r * (0.85 + seededRand(seed * 241 + i) * 0.5),
        r * (0.5 + seededRand(seed * 251 + i) * 0.35),
        r * (0.85 + seededRand(seed * 257 + i) * 0.5),
      );
      dummy.updateMatrix();
      mesh.setMatrixAt(placed, dummy.matrix);
      color.setHex(rockTones[(i + seed) % rockTones.length]);
      color.offsetHSL(0, 0, (seededRand(seed * 263 + i) - 0.5) * 0.08);
      mesh.setColorAt(placed, color);
      placed++;
    }
    mesh.count = placed;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    enableInstancedFrustumCulling(mesh, 0.3);
    container.add(mesh);
    const removeCollider = colliders.addTree(mesh);

    return () => {
      removeCollider();
      container.remove(mesh);
      mesh.dispose();
      geo.dispose();
      mat.dispose();
    };
  }, [bounds, colliders, envReady, obstacleCylindersRef, seed, terrainGridRef]);

  return <group ref={groupRef} />;
}

/** Yakın iğne yapraklı ağaçlar için dipten üst tepeye kesintisiz incelen kabuklu gövde geometrisi. */
function createTreeRootCollarGeometry(): BufferGeometry {
  const radialSegs = 24;
  const heightSegs = 22;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let h = 0; h <= heightSegs; h++) {
    const t = h / heightSegs;
    const y = -0.22 + t * 1.22;
    const flare = Math.pow(Math.max(0, 1 - Math.max(0, y) / 0.16), 1.85);
    const taper = MathUtils.lerp(
      0.92,
      0.07,
      Math.pow(MathUtils.clamp((y + 0.05) / 1.05, 0, 1), 0.78),
    );
    const baseR = taper + flare * 0.42;
    const bendX = Math.sin(y * Math.PI) * 0.06;
    const bendZ = Math.cos(y * Math.PI * 0.8) * 0.04 - 0.04;
    for (let s = 0; s <= radialSegs; s++) {
      const frac = s / radialSegs;
      const theta = frac * Math.PI * 2;
      const lobe =
        1.0 +
        Math.cos(theta * 5 + y * 2.2) * 0.14 * flare +
        Math.sin(theta * 3 - 0.5) * 0.07 * flare +
        Math.sin(y * 9.0 + theta * 2.0) * 0.025;
      const r = baseR * lobe;
      positions.push(bendX + Math.cos(theta) * r, y, bendZ + Math.sin(theta) * r);
      uvs.push(frac * 2.0, ((y + 0.22) / 1.22) * 5.5);
    }
  }

  const stride = radialSegs + 1;
  for (let h = 0; h < heightSegs; h++) {
    for (let s = 0; s < radialSegs; s++) {
      const a = h * stride + s;
      const b = a + 1;
      const c = (h + 1) * stride + s;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new BufferGeometry();
  geo.setAttribute("position", new BufferAttribute(new Float32Array(positions), 3));
  geo.setAttribute("uv", new BufferAttribute(new Float32Array(uvs), 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** Ağaç gövdesinin alt %12'lik kısmındaki gerçek merkez ofsetini (cx/cz'ye göre) hesaplar. */
function computeBarkBaseOffset(proto: FloraPrototype): { dx: number; dz: number } {
  const yCut = proto.minY + proto.height * 0.12;
  const pt = new Vector3();
  let sx = 0;
  let sz = 0;
  let count = 0;

  for (const part of proto.meshParts) {
    if (part.material.alphaTest > 0 || part.material.transparent) continue;
    const pos = part.geometry.getAttribute("position");
    if (!pos) continue;
    for (let i = 0; i < pos.count; i++) {
      pt.fromBufferAttribute(pos, i).applyMatrix4(part.localMatrix);
      if (pt.y <= yCut) {
        sx += pt.x;
        sz += pt.z;
        count++;
      }
    }
  }
  if (count === 0) return { dx: 0, dz: 0 };
  return { dx: sx / count - proto.cx, dz: sz / count - proto.cz };
}

function WoodlandField({
  anchor,
  envReady,
  seed,
  windStrength,
  groundMeshesRef,
  woodlandPerchesRef,
  onPerchesUpdated,
}: {
  anchor: Vector3;
  envReady: boolean;
  seed: number;
  windStrength: number;
  groundMeshesRef: { current: Object3D[] };
  woodlandPerchesRef?: { current: PerchTarget[] };
  onPerchesUpdated?: () => void;
}) {
  const { gl } = useThree();
  const onPerchesUpdatedRef = useRef(onPerchesUpdated);
  useEffect(() => {
    onPerchesUpdatedRef.current = onPerchesUpdated;
  }, [onPerchesUpdated]);
  const maxAniso = useMemo(
    () => Math.min(8, gl.capabilities.getMaxAnisotropy()),
    [gl],
  );
  const barkTextures = useTexture(BARK_TEXTURE_URLS, (loaded) => {
    const textures = Array.isArray(loaded) ? loaded : [loaded];
    textures.forEach((texture, index) => {
      texture.wrapS = texture.wrapT = RepeatWrapping;
      if (index === 0) texture.colorSpace = SRGBColorSpace;
      texture.anisotropy = maxAniso;
      texture.needsUpdate = true;
    });
  });
  const groupRef = useRef<Group>(null);
  const timeRef = useRef({ value: 0 });

  useFrame((_, rawDelta) => {
    timeRef.current.value += Math.min(rawDelta, 0.06);
  });

  useEffect(() => {
    const group = groupRef.current;
    if (!group || !envReady || groundMeshesRef.current.length === 0) return;
    let cancelled = false;
    const meshes: InstancedMesh[] = [];
    const mats: MeshStandardMaterial[] = [];
    const extraGeos: BufferGeometry[] = [];

    const isRoadNear = (
      x: number,
      z: number,
      margin: number,
      ground: Object3D[],
      raycaster: Raycaster,
      origin: Vector3,
      dir: Vector3,
    ) => {
      const offsets: Array<[number, number]> = [
        [0, 0],
        [margin, 0],
        [-margin, 0],
        [0, margin],
        [0, -margin],
      ];
      for (const [ox, oz] of offsets) {
        origin.set(x + ox, 18, z + oz);
        raycaster.set(origin, dir);
        raycaster.far = 42;
        const hits = raycaster.intersectObjects(ground, false);
        const top = hits.find((h) => h.object.visible && h.face);
        if (!top) continue;
        if (
          hits.some(
            (h) =>
              h.object.visible &&
              /dirt_road|cobblestone|road_edge/.test(h.object.name.toLowerCase()) &&
              Math.abs(h.point.y - top.point.y) < 0.25,
          )
        ) {
          return true;
        }
      }
      return false;
    };

    const run = async () => {
      const [lib, coreLib, tallGrassRaw] = await Promise.all([
        loadWoodlandLibrary(),
        loadCoreFloraLibrary(),
        loadTallWildGrassPrototypes().catch(() => [] as FloraPrototype[]),
      ]);
      if (cancelled) return;
      const ground = groundMeshesRef.current;
      if (ground.length === 0) return;

      const anchorKey = `${anchor.x},${anchor.y},${anchor.z}`;
      const clusters = trunkClustersCache.get(anchorKey) ?? [];
      const raycaster = new Raycaster();
      const origin = new Vector3();
      const dir = new Vector3(0, -1, 0);

      const makeMaterial = (
        base: MeshStandardMaterial,
        isFoliage: boolean,
        opts?: {
          sat?: number;
          barkProto?: FloraPrototype;
          trunkGrow?: number;
          cacheKey?: string;
        },
      ) => {
        const mat = base.clone();
        mat.side = DoubleSide;
        mat.aoMap = null;
        mat.metalnessMap = null;
        mat.metalness = 0;
        const isHeroBark = !isFoliage && Boolean(opts?.barkProto);
        mat.roughness = isFoliage
          ? Math.max(0.7, Math.min(mat.roughness, 0.92))
          : isHeroBark
            ? 0.94
            : Math.max(0.84, Math.min(mat.roughness, 0.96));
        mat.envMapIntensity = isFoliage ? 0.22 : isHeroBark ? 0.18 : 0.2;
        if (mat.map) mat.map.anisotropy = maxAniso;
        if (isHeroBark) {
          mat.normalScale.set(2.3, 2.3);
        }
        if (isFoliage) {
          mat.alphaTest = Math.max(mat.alphaTest, 0.56);
          mat.transparent = false;
          mat.depthWrite = true;
          const foliageSat = opts?.sat ?? 0.86;
          mat.onBeforeCompile = (shader) => {
            shader.uniforms.uWoodTime = timeRef.current;
            shader.uniforms.uWoodWind = { value: windStrength };
            shader.vertexShader = shader.vertexShader
              .replace(
                "#include <common>",
                "#include <common>\nuniform float uWoodTime;\nuniform float uWoodWind;",
              )
              .replace(
                "#include <begin_vertex>",
                `#include <begin_vertex>
vec3 wOrigin = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
float wSway = sin(uWoodTime * 0.85 + wOrigin.x * 0.31 + wOrigin.z * 0.27);
float wTip = smoothstep(0.18, 1.15, position.y);
transformed.x += wSway * wTip * (0.012 + uWoodWind * 0.035);
transformed.z += cos(uWoodTime * 0.68 + wOrigin.z * 0.29) * wTip * (0.008 + uWoodWind * 0.02);`,
              );
            shader.fragmentShader = shader.fragmentShader.replace(
              "#include <color_fragment>",
              `#include <color_fragment>
float wLuma = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
diffuseColor.rgb = mix(vec3(wLuma), diffuseColor.rgb, ${foliageSat.toFixed(2)});`,
            );
          };
          mat.customProgramCacheKey = () =>
            `kanat-woodland-foliage-wind-v2-${Math.round(foliageSat * 100)}`;
        } else if (isHeroBark && opts?.barkProto) {
          const barkProto = opts.barkProto;
          const trunkGrow = opts.trunkGrow ?? 0;
          const barkDetailNormal = barkTextures[1];
          mat.onBeforeCompile = (shader) => {
            shader.uniforms.uBarkMinY = { value: barkProto.minY };
            shader.uniforms.uBarkHeight = { value: barkProto.height };
            shader.uniforms.uTrunkGrow = { value: trunkGrow };
            shader.uniforms.uBarkDetailNormal = { value: barkDetailNormal };
            shader.vertexShader = shader.vertexShader
              .replace(
                "#include <common>",
                `#include <common>
uniform float uBarkMinY;
uniform float uBarkHeight;
uniform float uTrunkGrow;
varying vec3 vBarkWorldPos;
varying float vBarkHFrac;`,
              )
              .replace(
                "#include <begin_vertex>",
                `#include <begin_vertex>
float bHFrac = clamp((position.y - uBarkMinY) / max(uBarkHeight, 0.01), 0.0, 1.0);
vec3 bHoriz = vec3(objectNormal.x, 0.0, objectNormal.z);
float bLen = length(bHoriz);
if (bLen > 0.001) {
  float bVertMask = smoothstep(0.35, 0.85, bLen);
  float bFlare = pow(1.0 - clamp(bHFrac / 0.34, 0.0, 1.0), 1.65);
  float bTrunk = 1.0 - smoothstep(0.18, 0.68, bHFrac);
  float bGrow = uTrunkGrow * (bTrunk + bFlare * 0.85) * bVertMask;
  transformed.xz += (bHoriz.xz / bLen) * bGrow;
}
vec4 bWp = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
bWp = instanceMatrix * bWp;
#endif
vBarkWorldPos = (modelMatrix * bWp).xyz;
vBarkHFrac = bHFrac;`,
              );
            shader.fragmentShader = shader.fragmentShader
              .replace(
                "#include <common>",
                `#include <common>
uniform sampler2D uBarkDetailNormal;
varying vec3 vBarkWorldPos;
varying float vBarkHFrac;`,
              )
              .replace(
                "#include <map_fragment>",
                `#include <map_fragment>
float bSoilAO = mix(0.56, 1.0, smoothstep(0.0, 0.18, vBarkHFrac));
diffuseColor.rgb *= bSoilAO;`,
              )
              .replace(
                "#include <normal_fragment_maps>",
                `#include <normal_fragment_maps>
vec2 bUv = vec2((vBarkWorldPos.x + vBarkWorldPos.z) * 1.85, vBarkWorldPos.y * 1.35);
vec3 bN = texture2D(uBarkDetailNormal, bUv).xyz * 2.0 - 1.0;
vec3 bPerturb = vec3(bN.x * 0.85, bN.y * 0.35, bN.x * 0.45);
normal = normalize(normal + mat3(viewMatrix) * bPerturb * 0.45);`,
              );
          };
          mat.customProgramCacheKey = () => opts.cacheKey ?? "kanat-hero-bark-v1";
        }
        mat.needsUpdate = true;
        mats.push(mat);
        return mat;
      };

      const mountProto = (
        proto: FloraPrototype,
        placements: Array<{ x: number; y: number; z: number; yaw: number; scale: number; tint?: Color }>,
        label: string,
        allowWindOnFoliage: boolean,
        sinkY = 0.04,
        trunkGrow = 0,
        foliageSat = 0.86,
      ) => {
        if (placements.length === 0 || proto.meshParts.length === 0) return;
        const dummy = new Object3D();
        const localShift = new Matrix4();
        const pivotMat = new Matrix4();
        const instMat = new Matrix4();
        const chunks = splitByQuadrant(placements, 24);

        for (const part of proto.meshParts) {
          const isFoliage =
            allowWindOnFoliage && (part.material.alphaTest > 0 || part.material.transparent);
          const isHeroBark =
            trunkGrow > 0 && !(part.material.alphaTest > 0 || part.material.transparent);
          const mat = makeMaterial(part.material, isFoliage, {
            sat: foliageSat,
            barkProto: isHeroBark ? proto : undefined,
            trunkGrow: isHeroBark ? trunkGrow : 0,
            cacheKey: isHeroBark ? `kanat-hero-bark-v1-${label}` : undefined,
          });
          localShift.makeTranslation(-proto.cx, -proto.minY - sinkY, -proto.cz);
          pivotMat.multiplyMatrices(localShift, part.localMatrix);

          chunks.forEach((chunk, qIdx) => {
            const im = new InstancedMesh(part.geometry, mat, chunk.length);
            im.name = chunks.length > 1 ? `${label}_Q${qIdx}` : label;
            im.castShadow = false;
            // Orman öğeleri kelebeğin dar [-1.2, 1.2] gölge kutusunun dışında; PCF gölge örneklemesini atla
            im.receiveShadow = false;

            for (let i = 0; i < chunk.length; i++) {
              const pl = chunk[i];
              dummy.position.set(pl.x, pl.y, pl.z);
              dummy.rotation.set(0, pl.yaw, 0);
              dummy.scale.setScalar(pl.scale);
              dummy.updateMatrix();
              instMat.multiplyMatrices(dummy.matrix, pivotMat);
              im.setMatrixAt(i, instMat);
              if (pl.tint) im.setColorAt(i, pl.tint);
            }
            im.instanceMatrix.needsUpdate = true;
            if (im.instanceColor) im.instanceColor.needsUpdate = true;
            enableInstancedFrustumCulling(im, 2.2);
            group.add(im);
            meshes.push(im);
          });
        }
      };

      // 1. 30–45 FPS Hero/LOD ayrımı: yakın açıklıkta Hero (r <= 13.5m), orta mesafede LOD (13.5–27m)
      type TreeSpec = {
        proto: FloraPrototype;
        minH: number;
        maxH: number;
        maxR: number;
        trunkGrowFactor: number;
        isConifer: boolean;
      };
      const heroProtos: TreeSpec[] = [];
      for (const p of lib.heroFir) heroProtos.push({ proto: p, minH: 5.4, maxH: 9.2, maxR: 4.5, trunkGrowFactor: 0.014, isConifer: true });
      for (const p of lib.heroPine) heroProtos.push({ proto: p, minH: 5.2, maxH: 8.8, maxR: 4.6, trunkGrowFactor: 0.014, isConifer: true });
      for (const p of lib.heroBroadleafA) heroProtos.push({ proto: p, minH: 3.1, maxH: 5.4, maxR: 4.2, trunkGrowFactor: 0.008, isConifer: false });
      for (const p of lib.heroBroadleafB) heroProtos.push({ proto: p, minH: 2.8, maxH: 4.8, maxR: 4.2, trunkGrowFactor: 0.004, isConifer: false });

      const midLodProtos: TreeSpec[] = [];
      for (const p of lib.lodFir) midLodProtos.push({ proto: p, minH: 6.0, maxH: 10.5, maxR: 5.0, trunkGrowFactor: 0, isConifer: true });
      for (const p of lib.lodPine) midLodProtos.push({ proto: p, minH: 5.8, maxH: 9.8, maxR: 5.0, trunkGrowFactor: 0, isConifer: true });
      for (const p of lib.lodBroadleaf) midLodProtos.push({ proto: p, minH: 3.6, maxH: 6.2, maxR: 4.8, trunkGrowFactor: 0, isConifer: false });

      const nearTreeBases: Array<{ x: number; y: number; z: number; seedKey: number }> = [];
      const collarPlacements: Array<{ x: number; y: number; z: number; yaw: number; radius: number; height: number; tint: Color }> = [];
      const woodlandPerches: PerchTarget[] = [];

      const rawSpots: Array<{ x: number; y: number; z: number; r: number; kind: "birch" | "oak" }> = [];
      for (const tc of clusters) {
        const r = Math.hypot(tc.x, tc.z);
        if (r < 4.2 || r > 27) continue;
        if (isRoadNear(tc.x, tc.z, 0.85, ground, raycaster, origin, dir)) continue;
        const gy = sampleGroundHeight(ground, tc.x, tc.z, Number.NaN);
        if (!Number.isFinite(gy)) continue;
        rawSpots.push({ x: tc.x, y: gy - 0.14, z: tc.z, r, kind: tc.kind });
      }
      for (let i = 0; i < 280 && rawSpots.length < 72; i++) {
        const ang = (i / 280) * Math.PI * 2 + seededRand(seed * 31 + i * 7.3) * 0.25;
        const rad = 6.2 + seededRand(seed * 37 + i * 11.1) * 21.5;
        const tx = Math.cos(ang) * rad;
        const tz = Math.sin(ang) * rad;
        if (rawSpots.some((s) => Math.hypot(s.x - tx, s.z - tz) < 2.1)) continue;
        if (isRoadNear(tx, tz, 0.9, ground, raycaster, origin, dir)) continue;
        const gy = sampleGroundHeight(ground, tx, tz, Number.NaN);
        if (!Number.isFinite(gy)) continue;
        rawSpots.push({ x: tx, y: gy - 0.14, z: tz, r: rad, kind: i % 3 === 0 ? "birch" : "oak" });
      }
      rawSpots.sort((a, b) => a.r - b.r);

      const heroSpots = rawSpots.filter((s) => s.r <= 13.5).slice(0, 18);
      const midSpots = rawSpots.filter((s) => s.r > 13.5).slice(0, 48);

      const placeTreeGroup = (
        spots: typeof rawSpots,
        specs: TreeSpec[],
        labelPrefix: string,
        salt: number,
      ) => {
        if (spots.length === 0 || specs.length === 0) return;
        const baseOffsets = specs.map((entry) => computeBarkBaseOffset(entry.proto));
        const buckets = specs.map(() => [] as Array<{ x: number; y: number; z: number; yaw: number; scale: number; tint: Color }>);
        for (let i = 0; i < spots.length; i++) {
          const sp = spots[i];
          const pick = sp.kind === "birch" && specs.length > 2
            ? 2 + Math.floor(seededRand(seed * (salt + 3) + i * 13.7) * (specs.length - 2))
            : Math.floor(seededRand(seed * (salt + 7) + i * 17.1) * specs.length);
          const entry = specs[pick];
          const targetH = entry.minH + seededRand(seed * (salt + 11) + i * 5.9) * (entry.maxH - entry.minH);
          const scale = Math.min(
            targetH / entry.proto.height,
            entry.maxR / Math.max(entry.proto.radius, 0.01),
          );
          const yaw = seededRand(seed * (salt + 19) + i * 19.3) * Math.PI * 2;
          const tint = new Color().setHSL(
            0.25 + seededRand(seed * (salt + 23) + i * 3.1) * 0.045,
            0.08 + seededRand(seed * (salt + 29) + i * 4.3) * 0.07,
            0.68 + seededRand(seed * (salt + 31) + i * 6.7) * 0.18,
          );
          buckets[pick].push({ x: sp.x, y: sp.y, z: sp.z, yaw, scale, tint });

          const off = baseOffsets[pick];
          const cosY = Math.cos(yaw);
          const sinY = Math.sin(yaw);
          const worldBaseX = sp.x + (off.dx * cosY + off.dz * sinY) * scale;
          const worldBaseZ = sp.z + (-off.dx * sinY + off.dz * cosY) * scale;
          const actualTreeH = entry.proto.height * scale;

          if (entry.isConifer) {
            collarPlacements.push({
              x: worldBaseX,
              y: sp.y + 0.14,
              z: worldBaseZ,
              yaw: seededRand(seed * (salt + 37) + i * 9.3) * Math.PI * 2,
              radius: MathUtils.clamp(actualTreeH * 0.021, 0.11, 0.16),
              height: actualTreeH * 0.78,
              tint: new Color().setHSL(0.08 + seededRand(seed * 61 + i * 3.7) * 0.02, 0.08, 0.88 + seededRand(seed * 67 + i * 5.1) * 0.1),
            });
          }
          if (sp.r <= 15.5) {
            nearTreeBases.push({
              x: worldBaseX,
              y: sp.y + 0.14,
              z: worldBaseZ,
              seedKey: seed * 131 + salt * 7 + i * 29.7,
            });
          }
          if (labelPrefix === "HighPoly_Tree" && sp.r <= 6.2) {
            const distToCenter = Math.max(0.001, Math.hypot(worldBaseX, worldBaseZ));
            const nx = -worldBaseX / distToCenter;
            const nz = -worldBaseZ / distToCenter;
            const trunkR = 0.14;
            for (const h of [0.75, 1.35]) {
              woodlandPerches.push({
                id: `new-tree-${i}-${h}`,
                x: worldBaseX + nx * trunkR,
                y: sp.y + 0.14 + h,
                z: worldBaseZ + nz * trunkR,
                normal: new Vector3(nx, 0, nz),
                kind: "tree",
              });
            }
          }
        }

        specs.forEach((entry, idx) => {
          mountProto(
            entry.proto,
            buckets[idx],
            `${labelPrefix}_${idx}`,
            true,
            0.06,
            entry.proto.height * entry.trunkGrowFactor,
            0.86,
          );
        });
      };

      placeTreeGroup(heroSpots, heroProtos, "HighPoly_Tree", 17);
      placeTreeGroup(midSpots, midLodProtos.length > 0 ? midLodProtos : heroProtos, "MidLOD_Tree", 47);

      // İğne yapraklı fidanların dipten üst tepeye kesintisiz incelen kabuklu gövdeleri
      if (collarPlacements.length > 0) {
        const collarGeo = createTreeRootCollarGeometry();
        extraGeos.push(collarGeo);
        const collarMat = new MeshStandardMaterial({
          map: barkTextures[0],
          normalMap: barkTextures[1],
          normalScale: new Vector2(2.2, 2.2),
          roughnessMap: barkTextures[2],
          roughness: 0.94,
          metalness: 0,
          color: "#ffffff",
          envMapIntensity: 0.24,
        });
        collarMat.onBeforeCompile = (shader) => {
          shader.vertexShader = shader.vertexShader
            .replace("#include <common>", "#include <common>\nvarying float vCollarY;")
            .replace("#include <begin_vertex>", "#include <begin_vertex>\nvCollarY = position.y;");
          shader.fragmentShader = shader.fragmentShader
            .replace("#include <common>", "#include <common>\nvarying float vCollarY;")
            .replace(
              "#include <map_fragment>",
              `#include <map_fragment>
float cSoilAO = mix(0.64, 1.0, smoothstep(-0.04, 0.14, vCollarY));
diffuseColor.rgb *= cSoilAO;`,
            );
        };
        collarMat.customProgramCacheKey = () => "kanat-tree-root-collar-v2";
        mats.push(collarMat);

        const colDummy = new Object3D();
        splitByQuadrant(collarPlacements, 24).forEach((chunk, qIdx) => {
          const collarMesh = new InstancedMesh(collarGeo, collarMat, chunk.length);
          collarMesh.name = `Near_Tree_RootCollars_Q${qIdx}`;
          collarMesh.castShadow = false;
          collarMesh.receiveShadow = false;
          for (let i = 0; i < chunk.length; i++) {
            const cp = chunk[i];
            colDummy.position.set(cp.x, cp.y, cp.z);
            colDummy.rotation.set(0, cp.yaw, 0);
            colDummy.scale.set(cp.radius, cp.height, cp.radius);
            colDummy.updateMatrix();
            collarMesh.setMatrixAt(i, colDummy.matrix);
            collarMesh.setColorAt(i, cp.tint);
          }
          collarMesh.instanceMatrix.needsUpdate = true;
          if (collarMesh.instanceColor) collarMesh.instanceColor.needsUpdate = true;
          enableInstancedFrustumCulling(collarMesh, 2.2);
          group.add(collarMesh);
          meshes.push(collarMesh);
        });
      }

      // 2. Hafif orman çalıları (<= 6000 üçgen tercih edilerek FPS korunur)
      const lightShrubs = lib.shrubs.filter((p) => estimateProtoTris(p) <= 6000);
      const shrubPool = (lightShrubs.length > 0 ? lightShrubs : lib.shrubs).map((p) => ({
        proto: p,
        minH: 0.44,
        maxH: 1.05,
        maxR: 1.15,
      }));
      const shrubBuckets = shrubPool.map(() => [] as Array<{ x: number; y: number; z: number; yaw: number; scale: number; tint: Color }>);

      if (shrubPool.length > 0) {
        let placedShrubs = 0;
        for (let i = 0; i < 160 && placedShrubs < 24; i++) {
          const ang = seededRand(seed * 61 + i * 13.1) * Math.PI * 2;
          const rad = 3.0 + Math.sqrt(seededRand(seed * 67 + i * 7.9)) * 11.0;
          const sx = Math.cos(ang) * rad;
          const sz = Math.sin(ang) * rad;
          if (isRoadNear(sx, sz, 0.5, ground, raycaster, origin, dir)) continue;
          const gy = sampleGroundHeight(ground, sx, sz, Number.NaN);
          if (!Number.isFinite(gy)) continue;
          const pIdx = Math.floor(seededRand(seed * 71 + i * 11.3) * shrubPool.length);
          const entry = shrubPool[pIdx];
          const targetH = entry.minH + seededRand(seed * 73 + i * 3.7) * (entry.maxH - entry.minH);
          const scale = Math.min(targetH / entry.proto.height, entry.maxR / Math.max(entry.proto.radius, 0.01));
          shrubBuckets[pIdx].push({
            x: sx,
            y: gy - 0.03,
            z: sz,
            yaw: seededRand(seed * 97 + i * 17.9) * Math.PI * 2,
            scale,
            tint: new Color().setHSL(0.23 + seededRand(seed * 79 + i * 5.3) * 0.06, 0.08, 0.68 + seededRand(seed * 89 + i * 4.1) * 0.18),
          });
          if (rad <= 4.2) {
            woodlandPerches.push({
              id: `new-shrub-${placedShrubs}`,
              x: sx,
              y: gy - 0.03 + (entry.proto.topY - entry.proto.minY - 0.04) * scale + 0.004,
              z: sz,
              normal: WORLD_UP,
              kind: "grass",
            });
          }
          placedShrubs++;
        }
      }

      // 2b. Yakın ağaç dipleri: hafif eğrelti otu, 2 bodur çalı ve 6–9 uzun yabani ot (8–20 tris/tutam!)
      const fernProto = coreLib.fern[Math.min(2, Math.max(0, coreLib.fern.length - 1))];
      const fernUnderstory: Array<{ x: number; y: number; z: number; yaw: number; scale: number; tint: Color }> = [];
      const tallGrassProtos = tallGrassRaw.length > 4
        ? [0, 1, 2, 3].map((idx) => tallGrassRaw[Math.floor((idx / 4) * tallGrassRaw.length)])
        : tallGrassRaw.slice(0, 4);
      const tallGrassBuckets = tallGrassProtos.map(
        () => [] as Array<{ x: number; y: number; z: number; yaw: number; scale: number; tint: Color }>,
      );

      for (const tb of nearTreeBases) {
        const k = tb.seedKey;
        if (fernProto) {
          const fernCount = 3 + Math.floor(seededRand(k + 1.7) * 2);
          for (let f = 0; f < fernCount; f++) {
            const ang = (f / fernCount) * Math.PI * 2 + seededRand(k + f * 7.1) * 0.9;
            const rad = 0.22 + seededRand(k + f * 11.3) * 0.66;
            const px = tb.x + Math.cos(ang) * rad;
            const pz = tb.z + Math.sin(ang) * rad;
            if (Math.hypot(px, pz) < 1.35) continue;
            if (isRoadNear(px, pz, 0.38, ground, raycaster, origin, dir)) continue;
            const gy = sampleGroundHeight(ground, px, pz, Number.NaN);
            if (!Number.isFinite(gy)) continue;
            const targetH = 0.36 + seededRand(k + f * 13.9) * 0.24;
            const scale = Math.min(targetH / fernProto.height, 0.62 / Math.max(fernProto.radius, 0.01));
            fernUnderstory.push({
              x: px,
              y: gy - 0.02,
              z: pz,
              yaw: seededRand(k + f * 17.3) * Math.PI * 2,
              scale,
              tint: new Color().setHSL(0.24 + seededRand(k + f * 3.1) * 0.04, 0.08, 0.78 + seededRand(k + f * 4.7) * 0.2),
            });
          }
        }
        if (shrubPool.length > 0) {
          for (let s = 0; s < 2; s++) {
            const ang = (s / 2) * Math.PI * 2 + seededRand(k + s * 19.7) * 1.3;
            const rad = 0.34 + seededRand(k + s * 29.3) * 0.72;
            const px = tb.x + Math.cos(ang) * rad;
            const pz = tb.z + Math.sin(ang) * rad;
            if (Math.hypot(px, pz) < 1.65) continue;
            if (isRoadNear(px, pz, 0.38, ground, raycaster, origin, dir)) continue;
            const gy = sampleGroundHeight(ground, px, pz, Number.NaN);
            if (!Number.isFinite(gy)) continue;
            const pIdx = Math.floor(seededRand(k + s * 31.1) * shrubPool.length);
            const entry = shrubPool[pIdx];
            const targetH = 0.45 + seededRand(k + s * 37.9) * 0.44;
            const scale = Math.min(targetH / entry.proto.height, 1.15 / Math.max(entry.proto.radius, 0.01));
            shrubBuckets[pIdx].push({
              x: px,
              y: gy - 0.05,
              z: pz,
              yaw: seededRand(k + s * 41.3) * Math.PI * 2,
              scale,
              tint: new Color().setHSL(0.24 + seededRand(k + s * 5.3) * 0.04, 0.07, 0.78 + seededRand(k + s * 6.7) * 0.2),
            });
          }
        }
        if (tallGrassProtos.length > 0) {
          const grassCount = 6 + Math.floor(seededRand(k + 53.7) * 4);
          for (let g = 0; g < grassCount; g++) {
            const ang = (g / grassCount) * Math.PI * 2 + seededRand(k + g * 8.3) * 0.8;
            const rad = 0.18 + seededRand(k + g * 15.7) * 0.94;
            const px = tb.x + Math.cos(ang) * rad;
            const pz = tb.z + Math.sin(ang) * rad;
            if (Math.hypot(px, pz) < 1.35) continue;
            if (isRoadNear(px, pz, 0.38, ground, raycaster, origin, dir)) continue;
            const gy = sampleGroundHeight(ground, px, pz, Number.NaN);
            if (!Number.isFinite(gy)) continue;
            const bIdx = Math.floor(seededRand(k + g * 43.3) * tallGrassProtos.length);
            const proto = tallGrassProtos[bIdx];
            const targetH = 0.36 + seededRand(k + g * 47.1) * 0.28;
            const scale = Math.min(targetH / Math.max(proto.height, 0.01), 0.68 / Math.max(proto.radius, 0.01));
            tallGrassBuckets[bIdx].push({
              x: px,
              y: gy - 0.03,
              z: pz,
              yaw: seededRand(k + g * 59.9) * Math.PI * 2,
              scale,
              tint: new Color().setHSL(0.24 + seededRand(k + g * 3.7) * 0.04, 0.08, 0.72 + seededRand(k + g * 7.3) * 0.22),
            });
          }
        }
      }

      shrubPool.forEach((entry, idx) => {
        mountProto(entry.proto, shrubBuckets[idx], `HighPoly_Shrub_${idx}`, true, 0.04, 0, 0.85);
      });
      if (fernProto && fernUnderstory.length > 0) {
        mountProto(fernProto, fernUnderstory, "NearTree_Ferns", true, 0.02, 0, 0.84);
      }
      tallGrassProtos.forEach((proto, idx) => {
        mountProto(proto, tallGrassBuckets[idx], `NearTree_TallGrass_${idx}`, true, 0.02, 0, 0.82);
      });

      // 3. Orman kenarında kuru dallar (14 adet)
      if (lib.branches.length > 0) {
        const branchBuckets = lib.branches.map(() => [] as Array<{ x: number; y: number; z: number; yaw: number; scale: number }>);
        let placedBranches = 0;
        for (let i = 0; i < 80 && placedBranches < 14; i++) {
          const ang = seededRand(seed * 103 + i * 9.7) * Math.PI * 2;
          const rad = 3.2 + seededRand(seed * 107 + i * 6.3) * 11.2;
          const bx = Math.cos(ang) * rad;
          const bz = Math.sin(ang) * rad;
          if (isRoadNear(bx, bz, 0.45, ground, raycaster, origin, dir)) continue;
          const gy = sampleGroundHeight(ground, bx, bz, Number.NaN);
          if (!Number.isFinite(gy)) continue;
          const pIdx = i % lib.branches.length;
          const proto = lib.branches[pIdx];
          const scale = Math.min(0.65 / Math.max(proto.radius, 0.05), 0.28 / Math.max(proto.height, 0.05));
          branchBuckets[pIdx].push({
            x: bx,
            y: gy,
            z: bz,
            yaw: seededRand(seed * 109 + i * 15.1) * Math.PI * 2,
            scale: scale * (0.75 + seededRand(seed * 113 + i * 2.3) * 0.55),
          });
          placedBranches++;
        }
        lib.branches.forEach((proto, idx) => {
          mountProto(proto, branchBuckets[idx], `HighPoly_DryBranch_${idx}`, false);
        });
      }

      if (woodlandPerchesRef) {
        woodlandPerchesRef.current = woodlandPerches;
        onPerchesUpdatedRef.current?.();
      }
    };

    void run().catch((err) => {
      if (!cancelled) console.error("Woodland models failed to load:", err);
    });

    return () => {
      cancelled = true;
      if (woodlandPerchesRef) {
        woodlandPerchesRef.current = [];
        onPerchesUpdatedRef.current?.();
      }
      meshes.forEach((m) => {
        group.remove(m);
        m.dispose();
      });
      extraGeos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
    };
  }, [anchor, barkTextures, envReady, groundMeshesRef, maxAniso, seed, windStrength, woodlandPerchesRef]);

  return <group ref={groupRef} name="HighPoly_Woodland" />;
}

/** Uzak yamaç ve dağ eteği için 3 kanatlı cross-plane ağaç kümesi geometrisi (6 üçgen, taban y=0). */
function createCrossPlaneGeometry(): BufferGeometry {
  const planes: BufferGeometry[] = [];
  for (let i = 0; i < 3; i++) {
    const p = new PlaneGeometry(1, 1);
    p.translate(0, 0.5, 0);
    p.rotateY((i * Math.PI) / 3);
    planes.push(p);
  }
  const merged = mergeGeometries(planes, false);
  planes.forEach((p) => p.dispose());
  if (!merged) {
    const fallback = new PlaneGeometry(1, 1);
    fallback.translate(0, 0.5, 0);
    return fallback;
  }
  merged.computeVertexNormals();
  return merged;
}

/** Uzak mesafe billboard ağaç kümeleri için 3 organik 512×512 alfa dokusu (göknar, çam, geniş yapraklı). */
function createDistantTreeClusterTextures(): CanvasTexture[] {
  const drawLeafDot = (
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    rx: number,
    ry: number,
    rot: number,
    fill: string,
  ) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  const makeConifer = (species: "fir" | "pine"): CanvasTexture => {
    const size = 512;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d")!;
    ctx.clearRect(0, 0, size, size);
    const sBase = species === "fir" ? 13 : 41;
    ctx.fillStyle = species === "fir" ? "#2e241b" : "#3a2a1e";
    ctx.fillRect(size * 0.478, size * (species === "fir" ? 0.58 : 0.46), size * 0.044, size * 0.42);
    const tiers = species === "fir" ? 15 : 12;
    for (let t = 0; t < tiers; t++) {
      const f = t / (tiers - 1);
      const y = size * (species === "fir" ? 0.08 + f * 0.78 : 0.12 + f * 0.68);
      const halfW = size * (species === "fir" ? 0.05 + f * 0.36 : 0.13 + Math.sin(f * Math.PI * 0.88) * 0.3);
      const count = species === "fir" ? 26 + t * 6 : 34 + t * 5;
      for (let i = 0; i < count; i++) {
        const k = sBase * 100 + t * 37 + i * 11.3;
        const u = seededRand(k) * 2 - 1;
        const x = size * 0.5 + u * halfW * (0.62 + seededRand(k + 3) * 0.44);
        const yy = y + (seededRand(k + 7) - 0.35) * (species === "fir" ? 24 : 30);
        const shade = 0.56 + (1 - f) * 0.3 + seededRand(k + 13) * 0.26 - (u > 0 ? 0.08 : -0.05);
        const r = Math.round((species === "fir" ? 38 : 48) * shade);
        const g = Math.round((species === "fir" ? 68 : 78) * shade);
        const b = Math.round((species === "fir" ? 40 : 42) * shade);
        drawLeafDot(ctx, x, yy, 9 + seededRand(k + 17) * 14, 5 + seededRand(k + 19) * 9, (seededRand(k + 23) - 0.5) * 1.4, `rgb(${r},${g},${b})`);
      }
    }
    const tex = new CanvasTexture(canvas);
    tex.colorSpace = SRGBColorSpace;
    tex.anisotropy = 4;
    tex.needsUpdate = true;
    return tex;
  };

  const makeBroadleaf = (): CanvasTexture => {
    const size = 512;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d")!;
    ctx.clearRect(0, 0, size, size);
    ctx.fillStyle = "#362b22";
    ctx.fillRect(size * 0.47, size * 0.6, size * 0.06, size * 0.4);
    const lobes = [
      { cx: 0.5, cy: 0.34, rx: 0.25, ry: 0.24 },
      { cx: 0.33, cy: 0.49, rx: 0.2, ry: 0.19 },
      { cx: 0.67, cy: 0.48, rx: 0.21, ry: 0.2 },
      { cx: 0.5, cy: 0.61, rx: 0.24, ry: 0.18 },
    ];
    for (let li = 0; li < lobes.length; li++) {
      const lobe = lobes[li];
      for (let i = 0; i < 115; i++) {
        const k = 700 + li * 131 + i * 9.7;
        const ang = seededRand(k) * Math.PI * 2;
        const rad = Math.sqrt(seededRand(k + 5));
        const x = size * (lobe.cx + Math.cos(ang) * lobe.rx * rad);
        const y = size * (lobe.cy + Math.sin(ang) * lobe.ry * rad);
        const topLight = 1 - MathUtils.clamp((y / size - 0.1) / 0.7, 0, 1);
        const shade = 0.52 + topLight * 0.38 + (seededRand(k + 11) - 0.5) * 0.24;
        const r = Math.round(56 * shade);
        const g = Math.round(90 * shade);
        const b = Math.round(44 * shade);
        drawLeafDot(ctx, x, y, 10 + seededRand(k + 17) * 15, 8 + seededRand(k + 21) * 11, seededRand(k + 29) * Math.PI, `rgb(${r},${g},${b})`);
      }
    }
    const tex = new CanvasTexture(canvas);
    tex.colorSpace = SRGBColorSpace;
    tex.anisotropy = 4;
    tex.needsUpdate = true;
    return tex;
  };

  return [makeConifer("fir"), makeConifer("pine"), makeBroadleaf()];
}

function DistantForest({ anchor, envReady, groundMeshesRef }: {
  anchor: Vector3;
  envReady: boolean;
  groundMeshesRef: { current: Object3D[] };
}) {
  const groupRef = useRef<Group>(null);
  const grassTextures = useTexture(GRASS_SURFACE_URLS, (loaded) => {
    const textures = Array.isArray(loaded) ? loaded : [loaded];
    textures.forEach((texture, index) => {
      if (index === 0) texture.colorSpace = SRGBColorSpace;
      texture.wrapS = texture.wrapT = RepeatWrapping;
      texture.needsUpdate = true;
    });
  });

  useEffect(() => {
    const group = groupRef.current;
    const forest = forestCache.get(`${anchor.x},${anchor.y},${anchor.z}`)?.scene;
    if (!envReady || !group || !forest) return;
    let cancelled = false;
    const nearHeights = Array.from({ length: 96 }, (_, i) => {
      const angle = (i / 96) * Math.PI * 2;
      return sampleGroundHeight(groundMeshesRef.current, Math.cos(angle) * 44, Math.sin(angle) * 44, -10);
    });
    const hillHeight = (x: number, z: number) => {
      const radius = Math.hypot(x, z);
      const angle = (Math.atan2(z, x) + Math.PI * 2) % (Math.PI * 2);
      const index = (angle / (Math.PI * 2)) * nearHeights.length;
      const i = Math.floor(index);
      const edge = MathUtils.lerp(nearHeights[i], nearHeights[(i + 1) % nearHeights.length], index - i);
      const blend = MathUtils.smoothstep(radius, 44, 95);
      const hills = -4 + Math.sin(x * 0.037) * 5 + Math.cos(z * 0.045) * 3 + Math.sin((x + z) * 0.055) * 2;
      return MathUtils.lerp(edge, hills, blend);
    };

    const positions: number[] = [];
    const uvs: number[] = [];
    const colors: number[] = [];
    const indices: number[] = [];
    const cNear = new Color("#84a35a");
    const cMid = new Color("#4a5e39");
    const cFar = new Color("#253820");
    const cTmp = new Color();
    for (let ring = 0; ring <= 24; ring++) {
      const radius = 44 + (ring / 24) * 88;
      if (radius <= 68) {
        cTmp.copy(cNear).lerp(cMid, MathUtils.clamp((radius - 44) / 24, 0, 1));
      } else {
        cTmp.copy(cMid).lerp(cFar, MathUtils.clamp((radius - 68) / 36, 0, 1));
      }
      for (let sector = 0; sector <= 96; sector++) {
        const angle = (sector / 96) * Math.PI * 2;
        const x = Math.cos(angle) * radius;
        const z = Math.sin(angle) * radius;
        positions.push(x, hillHeight(x, z) - 0.04, z);
        uvs.push(x * 0.14, z * 0.14);
        colors.push(cTmp.r, cTmp.g, cTmp.b);
        if (ring < 24 && sector < 96) {
          const a = ring * 97 + sector;
          indices.push(a, a + 1, a + 97, a + 1, a + 98, a + 97);
        }
      }
    }
    const terrain = new BufferGeometry();
    terrain.setAttribute("position", new BufferAttribute(new Float32Array(positions), 3));
    terrain.setAttribute("uv", new BufferAttribute(new Float32Array(uvs), 2));
    terrain.setAttribute("color", new BufferAttribute(new Float32Array(colors), 3));
    terrain.setIndex(indices);
    terrain.computeVertexNormals();
    const [grassDiff, grassNormal, grassRough] = grassTextures;
    const terrainMaterial = new MeshStandardMaterial({
      map: grassDiff,
      normalMap: grassNormal,
      normalScale: new Vector2(0.85, 0.85),
      roughnessMap: grassRough,
      roughness: 0.96,
      metalness: 0,
      vertexColors: true,
      color: "#ffffff",
      envMapIntensity: 0.16,
    });
    const foothills = new Mesh(terrain, terrainMaterial);
    foothills.name = "Forest_Foothills";
    group.add(foothills);

    const meshes: InstancedMesh[] = [];
    const mats: MeshStandardMaterial[] = [];

    // 3 kanatlı cross-plane billboard ağaç kümeleri (6 üçgen/küme — süper hızlı!)
    const crossGeo = createCrossPlaneGeometry();
    const clusterTextures = createDistantTreeClusterTextures();
    const clusterDummy = new Object3D();
    const clusterColor = new Color();
    const beltRay = new Raycaster();
    const beltOrigin = new Vector3();
    const beltDown = new Vector3(0, -1, 0);
    const buildClusterBelt = (
      beltName: string,
      perType: number,
      rMin: number,
      rMax: number,
      hMin: number,
      hMax: number,
      seedBase: number,
      darkColorHex: string,
      lightColorHex: string,
    ) => {
      const darkCol = new Color(darkColorHex);
      const lightCol = new Color(lightColorHex);
      clusterTextures.forEach((tex, tIdx) => {
        const mat = new MeshStandardMaterial({
          map: tex,
          alphaTest: 0.54,
          transparent: false,
          depthWrite: true,
          side: DoubleSide,
          roughness: 0.95,
          metalness: 0,
          envMapIntensity: 0.14,
        });
        mats.push(mat);
        const clusterItems: Array<{ x: number; y: number; z: number; yaw: number; w: number; h: number; color: Color }> = [];
        for (let i = 0; i < perType; i++) {
          const s = seedBase + tIdx * 1009 + i * 7.3;
          const angle = seededRand(s * 17) * Math.PI * 2;
          const radius = rMin + Math.sqrt(seededRand(s * 23)) * (rMax - rMin);
          const x = Math.cos(angle) * radius;
          const z = Math.sin(angle) * radius;
          let groundY: number;
          if (radius >= 44) {
            groundY = hillHeight(x, z);
          } else {
            beltOrigin.set(x, 24, z);
            beltRay.set(beltOrigin, beltDown);
            beltRay.far = 55;
            const hits = beltRay.intersectObjects(groundMeshesRef.current, false);
            const top = hits.find((h) => h.object.visible && h.face);
            if (!top) continue;
            if (hits.some((h) => h.object.visible && /dirt_road|cobblestone|road_edge/.test(h.object.name.toLowerCase()) && Math.abs(h.point.y - top.point.y) < 0.25)) continue;
            groundY = top.point.y;
          }
          const y = groundY - 0.35;
          const h = hMin + seededRand(s * 29) * (hMax - hMin);
          const w = h * (0.7 + seededRand(s * 31) * 0.36);
          clusterItems.push({
            x,
            y,
            z,
            yaw: seededRand(s * 37) * Math.PI * 2,
            w,
            h,
            color: darkCol.clone().lerp(lightCol, seededRand(s * 41)),
          });
        }
        splitByQuadrant(clusterItems, 24).forEach((chunk, qIdx) => {
          const im = new InstancedMesh(crossGeo, mat, chunk.length);
          im.name = `${beltName}_${tIdx}_Q${qIdx}`;
          im.castShadow = false;
          im.receiveShadow = false;
          for (let i = 0; i < chunk.length; i++) {
            const it = chunk[i];
            clusterDummy.position.set(it.x, it.y, it.z);
            clusterDummy.rotation.set(0, it.yaw, 0);
            clusterDummy.scale.set(it.w, it.h, it.w);
            clusterDummy.updateMatrix();
            im.setMatrixAt(i, clusterDummy.matrix);
            clusterColor.copy(it.color);
            im.setColorAt(i, clusterColor);
          }
          im.instanceMatrix.needsUpdate = true;
          if (im.instanceColor) im.instanceColor.needsUpdate = true;
          enableInstancedFrustumCulling(im, 6.0);
          meshes.push(im);
          group.add(im);
        });
      });
    };
    buildClusterBelt("Mid_Hill_Trees", 65, 28, 58, 8.5, 14.5, 3100, "#314b26", "#4b6938");
    buildClusterBelt("Far_Slope_Trees", 160, 52, 100, 11, 18, 1100, "#415d32", "#5c7a44");
    buildClusterBelt("Foothill_Treeline", 190, 92, 134, 13, 22, 5100, "#263b21", "#3e5631");

    // Uzak orta kuşak 3B LOD ağaçlar (24–56m, 36/tür = 108 ağaç)
    void loadWoodlandLibrary().then((lib) => {
      if (cancelled) return;
      const lodProtos = [...lib.lodFir, ...lib.lodPine, ...lib.lodBroadleaf];
      if (lodProtos.length === 0) return;

      const dummy = new Object3D();
      const color = new Color();
      const localShift = new Matrix4();
      const pivotMat = new Matrix4();
      const instMat = new Matrix4();
      const raycaster = new Raycaster();
      const origin = new Vector3();
      const down = new Vector3(0, -1, 0);
      const PER_TYPE = 36;

      lodProtos.forEach((proto, pIdx) => {
        const placements: Array<{ x: number; y: number; z: number; yaw: number; scale: number; color: Color }> = [];
        for (let i = 0; i < PER_TYPE; i++) {
          const s = i * lodProtos.length + pIdx + 1;
          const angle = seededRand(s * 29) * Math.PI * 2;
          const radius = 24 + Math.sqrt(seededRand(s * 31)) * 32;
          const x = Math.cos(angle) * radius;
          const z = Math.sin(angle) * radius;
          let y: number;
          if (radius >= 44) {
            y = hillHeight(x, z);
          } else {
            origin.set(x, 22, z);
            raycaster.set(origin, down);
            raycaster.far = 50;
            const hits = raycaster.intersectObjects(groundMeshesRef.current, false);
            const top = hits.find((h) => h.object.visible && h.face);
            if (!top) continue;
            if (hits.some((h) => h.object.visible && /dirt_road|cobblestone|road_edge/.test(h.object.name.toLowerCase()) && Math.abs(h.point.y - top.point.y) < 0.25)) continue;
            y = top.point.y;
          }
          const height = MathUtils.lerp(14.5, 10.0, MathUtils.smoothstep(radius, 25, 62)) * (0.76 + seededRand(s * 37) * 0.48);
          const scale = height / Math.max(proto.height, 0.05);
          color.setHSL(0.25 + seededRand(s * 43) * 0.04, 0.14, 0.66 + seededRand(s * 47) * 0.24);
          placements.push({ x, y: y - 0.12, z, yaw: angle + seededRand(s * 41) * Math.PI, scale, color: color.clone() });
        }
        if (placements.length === 0) return;

        const lodChunks = splitByQuadrant(placements, 16);
        for (const part of proto.meshParts) {
          const isFoliage = part.material.alphaTest > 0 || part.material.transparent;
          const material = part.material.clone();
          material.aoMap = null;
          material.metalnessMap = null;
          material.metalness = 0;
          material.side = DoubleSide;
          material.envMapIntensity = 0.16;
          material.roughness = isFoliage ? 0.92 : 0.96;
          if (isFoliage) {
            material.transparent = false;
            material.alphaTest = Math.max(material.alphaTest, 0.54);
            material.depthWrite = true;
          }
          mats.push(material);
          localShift.makeTranslation(-proto.cx, -proto.minY - 0.04, -proto.cz);
          pivotMat.multiplyMatrices(localShift, part.localMatrix);

          lodChunks.forEach((chunk, qIdx) => {
            const mesh = new InstancedMesh(part.geometry, material, chunk.length);
            mesh.name = `Distant_Forest_3D_LOD_${pIdx}_Q${qIdx}`;
            mesh.castShadow = false;
            mesh.receiveShadow = false;
            for (let i = 0; i < chunk.length; i++) {
              const pl = chunk[i];
              dummy.position.set(pl.x, pl.y, pl.z);
              dummy.rotation.set(0, pl.yaw, 0);
              dummy.scale.setScalar(pl.scale);
              dummy.updateMatrix();
              instMat.multiplyMatrices(dummy.matrix, pivotMat);
              mesh.setMatrixAt(i, instMat);
              mesh.setColorAt(i, pl.color);
            }
            mesh.instanceMatrix.needsUpdate = true;
            if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
            enableInstancedFrustumCulling(mesh, 6.0);
            meshes.push(mesh);
            group.add(mesh);
          });
        }
      });
      group.userData = { trees: lodProtos.length * PER_TYPE, billboards: 945, nearRadius: 25, farRadius: 134, mode: "3D-LOD+CrossPlane" };
    }).catch((err) => {
      if (!cancelled) console.error("Distant 3D LOD forest failed to load:", err);
    });

    return () => {
      cancelled = true;
      group.remove(foothills);
      terrain.dispose();
      terrainMaterial.dispose();
      crossGeo.dispose();
      clusterTextures.forEach((tex) => tex.dispose());
      meshes.forEach((mesh) => {
        group.remove(mesh);
        mesh.dispose();
      });
      mats.forEach((mat) => mat.dispose());
    };
  }, [anchor, envReady, groundMeshesRef, grassTextures]);

  return <group ref={groupRef} name="Forest_Depth_Extension" />;
}

function SceneContents({
  tur,
  anchor,
  bounds,
  butterflyRootRef,
  groundMeshesRef,
  trunkMeshesRef,
  occluderMeshesRef,
  terrainGridRef,
  perchTargetsRef,
  obstacleCylindersRef,
  butterflyMotionRef,
  envReady,
  onButterflyError,
  onButterflyReady,
  onEnvLoaded,
  colliders,
}: {
  tur: Tur;
  anchor: Vector3;
  bounds: MapBounds;
  butterflyRootRef: { current: Group | null };
  groundMeshesRef: { current: Object3D[] };
  trunkMeshesRef: { current: Object3D[] };
  occluderMeshesRef: { current: Object3D[] };
  terrainGridRef: { current: TerrainHeightGrid | null };
  perchTargetsRef: { current: PerchTarget[] };
  obstacleCylindersRef: { current: ObstacleCylinder[] };
  butterflyMotionRef: { current: ButterflyMotionState };
  envReady: boolean;
  onButterflyError: () => void;
  onButterflyReady: () => void;
  onEnvLoaded: () => void;
  colliders: SceneColliders;
}) {
  const flightStateRef = useRef<FlightState>("CRUISING");
  const activePerchRef = useRef<PerchTarget | null>(null);
  const treePerchesRef = useRef<PerchTarget[]>([]);
  const woodlandPerchesRef = useRef<PerchTarget[]>([]);
  const rockPerchesRef = useRef<PerchTarget[]>([]);
  const floraPerchesRef = useRef<PerchTarget[]>([]);
  const shadowLightRef = useRef<DirectionalLight>(null);

  const syncPerches = useCallback(() => {
    perchTargetsRef.current = [
      ...floraPerchesRef.current,
      ...woodlandPerchesRef.current,
      ...treePerchesRef.current,
      ...rockPerchesRef.current,
    ];
  }, [perchTargetsRef]);

  const settings = HABITAT_ORTAMI[tur.habitat];
  const location = getKonumAyar(tur);

  return (
    <>
      <color attach="background" args={[location.gokyuzu]} />
      <fogExp2
        attach="fog"
        args={[settings.sisRengi, 0.0085 / location.sisUzakCarpani]}
      />
      <Suspense fallback={null}>
        <MountainSkyDome fogColor={settings.sisRengi} />
      </Suspense>
      <hemisphereLight
        args={[settings.gokyuzuIsigi, "#3f542a", 0.52]}
      />
      <directionalLight
        position={[0, -2.6, 0.5]}
        intensity={0.16}
        color="#a4c966"
      />
      <directionalLight
        ref={shadowLightRef}
        position={[1.1, 1.8, 0.9]}
        intensity={1.55}
        color={settings.isikRengi}
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-radius={3.5}
        shadow-camera-left={-1.2}
        shadow-camera-right={1.2}
        shadow-camera-top={1.2}
        shadow-camera-bottom={-1.2}
        shadow-camera-near={0.2}
        shadow-camera-far={7}
        shadow-bias={-0.0002}
        shadow-normalBias={0.018}
      />
      <directionalLight
        position={[-1.4, 0.8, 2.2]}
        intensity={0.14}
        color={settings.yansimaRengi}
      />
      <directionalLight
        position={[-5, 5, -6]}
        intensity={0.24}
        color={settings.kenarIsigi}
      />
      <Suspense fallback={null}>
        <ForestEnvironment
          colliders={colliders}
          anchor={anchor}
          bounds={bounds}
          seed={1}
          groundMeshesRef={groundMeshesRef}
          trunkMeshesRef={trunkMeshesRef}
          occluderMeshesRef={occluderMeshesRef}
          terrainGridRef={terrainGridRef}
          obstacleCylindersRef={obstacleCylindersRef}
          treePerchesRef={treePerchesRef}
          rockPerchesRef={rockPerchesRef}
          onPerchesUpdated={syncPerches}
          onLoaded={onEnvLoaded}
        />
      </Suspense>
      <SceneErrorBoundary fallback={null}>
        <WoodlandField
          anchor={anchor}
          envReady={envReady}
          seed={1}
          windStrength={settings.ruzgar}
          groundMeshesRef={groundMeshesRef}
          woodlandPerchesRef={woodlandPerchesRef}
          onPerchesUpdated={syncPerches}
        />
      </SceneErrorBoundary>
      <Suspense fallback={null}>
        <DistantForest anchor={anchor} envReady={envReady} groundMeshesRef={groundMeshesRef} />
      </Suspense>
      <SceneErrorBoundary fallback={null}>
        <FloraField
          colliders={colliders}
          bounds={bounds}
          habitat={tur.habitat}
          seed={1}
          windStrength={settings.ruzgar}
          envReady={envReady}
          groundMeshesRef={groundMeshesRef}
          terrainGridRef={terrainGridRef}
          obstacleCylindersRef={obstacleCylindersRef}
          floraPerchesRef={floraPerchesRef}
          butterflyMotionRef={butterflyMotionRef}
          onPerchesUpdated={syncPerches}
        />
      </SceneErrorBoundary>
      <SceneErrorBoundary fallback={null}>
        <GroundDetails
          colliders={colliders}
          bounds={bounds}
          seed={1}
          envReady={envReady}
          terrainGridRef={terrainGridRef}
          obstacleCylindersRef={obstacleCylindersRef}
        />
      </SceneErrorBoundary>
      <SunShafts sunColor={settings.isikRengi} />
      <SunlitMotes seed={1} />
      <SceneErrorBoundary
        key={tur.id}
        fallback={null}
        onError={onButterflyError}
      >
        <Suspense fallback={null}>
          <Butterfly
            colliders={colliders}
            key={tur.id}
            tur={tur}
            bounds={bounds}
            envReady={envReady}
            butterflyRootRef={butterflyRootRef}
            groundMeshesRef={groundMeshesRef}
            terrainGridRef={terrainGridRef}
            obstacleCylindersRef={obstacleCylindersRef}
            perchTargetsRef={perchTargetsRef}
            activePerchRef={activePerchRef}
            flightStateRef={flightStateRef}
            butterflyMotionRef={butterflyMotionRef}
            shadowLightRef={shadowLightRef}
            onButterflyReady={onButterflyReady}
          />
        </Suspense>
      </SceneErrorBoundary>
    </>
  );
}

export function HabitatScene({
  tur,
  onClose,
  onFullscreen,
  embedded = false,
  onPrevSpecies,
  onNextSpecies,
  prevLabel = "Önceki tür",
  nextLabel = "Sonraki tür",
  isFullscreen = false,
  audioActive = true,
}: HabitatSceneProps) {
  const [cameraFollowEnabled, setCameraFollowEnabled] = useState(true);
  const [audioMuted, setAudioMuted] = useState(() => isSceneAudioMuted());
  const [butterflyErrorTurId, setButterflyErrorTurId] = useState<string | null>(
    null,
  );
  const [ready, setReady] = useState(false);
  const [envLoaded, setEnvLoaded] = useState(false);
  const [readyTurId, setReadyTurId] = useState<string | null>(null);
  const orbitControls = useRef<OrbitControlsImpl>(null);
  const butterflyRootRef = useRef<Group>(null);
  const groundMeshesRef = useRef<Object3D[]>([]);
  const trunkMeshesRef = useRef<Object3D[]>([]);
  const occluderMeshesRef = useRef<Object3D[]>([]);
  const terrainGridRef = useRef<TerrainHeightGrid | null>(null);
  const perchTargetsRef = useRef<PerchTarget[]>([]);
  const obstacleCylindersRef = useRef<ObstacleCylinder[]>([]);
  const colliders = useMemo(() => new SceneColliders(), []);
  const resetRequestedRef = useRef(false);
  const butterflyMotionRef = useRef<ButterflyMotionState>({
    position: new Vector3(0, 0.48, 0),
    velocity: new Vector3(),
    heading: new Vector3(0, 0, 1),
    downwash: 0,
    contactPlant: null,
    contactPoint: new Vector3(),
    contactLoad: 0,
    landingImpulse: new Vector3(),
    landingImpulseStrength: 0,
  });
  // Kalıcı tek kayalık plato ortamı: tür geçişleri anında ve WebGL shader yeniden derlemesiz olur
  const anchor = ROCKY_ANCHORS[0];
  const bounds = MAP_BOUNDS[0];
  const butterflyError = butterflyErrorTurId === tur.id;
  const handleEnvLoaded = useCallback(() => setEnvLoaded(true), []);
  const handleButterflyReady = useCallback(() => {
    setReadyTurId(tur.id);
    resetRequestedRef.current = true;
  }, [tur.id]);
  const handleButterflyError = useCallback(
    () => setButterflyErrorTurId(tur.id),
    [tur.id],
  );
  const butterflyLoading = envLoaded && readyTurId !== tur.id && !butterflyError;
  useLayoutEffect(() => {
    // Tür değiştiğinde yalnızca kamera odağını ve geçici hareket/temas durumunu sıfırla
    resetRequestedRef.current = true;
    const bm = butterflyMotionRef.current;
    bm.velocity.set(0, 0, 0);
    bm.heading.set(0, 0, 1);
    bm.downwash = 0;
    bm.contactPlant = null;
    bm.contactPoint.set(0, 0, 0);
    bm.contactLoad = 0;
    bm.landingImpulse.set(0, 0, 0);
    bm.landingImpulseStrength = 0;
  }, [tur.id]);
  const location = getKonumAyar(tur);

  useEffect(() => {
    if (!audioActive) {
      stopSceneAudio();
      return;
    }
    startSceneAudio(tur.habitat);
    return () => {
      stopSceneAudio();
    };
  }, [audioActive, tur.habitat]);

  const fallback = (
    <div className="scene-error" role="alert">
      3B sahne yüklenemedi. İnternet bağlantısını kontrol edip tekrar deneyin.
    </div>
  );

  return (
    <div
      className={`habitat-scene${ready ? " is-ready" : ""}`}
      role="region"
      aria-label={`${tur.ad} 3B kayalık yaşam alanı`}
    >
      <SceneErrorBoundary fallback={fallback}>
        <Canvas
          shadows="soft"
          dpr={[1, 2]}
          scene={{ environmentIntensity: 0.46 }}
          camera={{
            position: [0.45, 0.72, CAMERA_CFG.introDistance],
            fov: 42,
            near: CAMERA_CFG.near,
            far: CAMERA_CFG.far,
          }}
          gl={{
            antialias: false,
            alpha: false,
            powerPreference: "high-performance",
            toneMapping: ACESFilmicToneMapping,
            toneMappingExposure: 1.0,
          }}
          onCreated={({ gl }) => {
            gl.setClearColor(location.gokyuzu);
            requestAnimationFrame(() => setReady(true));
          }}
        >
          <OrbitControls
            ref={orbitControls}
            makeDefault
            target={[0, 0.45, 0]}
            enableDamping
            dampingFactor={0.09}
            enablePan={false}
            enableZoom={!cameraFollowEnabled}
            rotateSpeed={0.44}
            zoomSpeed={0.65}
            minDistance={CAMERA_CFG.minDistance}
            maxDistance={CAMERA_CFG.maxDistance}
            minPolarAngle={CAMERA_CFG.minPolarAngle}
            maxPolarAngle={CAMERA_CFG.maxPolarAngle}
          />
          <SceneWheelControls
            resetRequestedRef={resetRequestedRef}
            onPrevSpecies={onPrevSpecies}
            onNextSpecies={onNextSpecies}
          />
          <SceneContents
            colliders={colliders}
            tur={tur}
            anchor={anchor}
            bounds={bounds}
            butterflyRootRef={butterflyRootRef}
            groundMeshesRef={groundMeshesRef}
            trunkMeshesRef={trunkMeshesRef}
            occluderMeshesRef={occluderMeshesRef}
            terrainGridRef={terrainGridRef}
            perchTargetsRef={perchTargetsRef}
            obstacleCylindersRef={obstacleCylindersRef}
            butterflyMotionRef={butterflyMotionRef}
            envReady={envLoaded}
            onButterflyError={handleButterflyError}
            onButterflyReady={handleButterflyReady}
            onEnvLoaded={handleEnvLoaded}
          />
          <CameraFollower
            colliders={colliders}
            controlsRef={orbitControls}
            butterflyRootRef={butterflyRootRef}
            butterflyMotionRef={butterflyMotionRef}
            bounds={bounds}
            groundMeshesRef={groundMeshesRef}
            trunkMeshesRef={trunkMeshesRef}
            occluderMeshesRef={occluderMeshesRef}
            terrainGridRef={terrainGridRef}
            resetRequestedRef={resetRequestedRef}
            envReady={envLoaded}
            enabled={cameraFollowEnabled}
            speciesWingSpanCm={tur.aciklikCm}
          />
          <PostGrade butterflyRootRef={butterflyRootRef} />
        </Canvas>
      </SceneErrorBoundary>
      {!envLoaded && (
        <div className="scene-loading-overlay" role="status" aria-live="polite">
          <span className="scene-loading-spinner" aria-hidden="true" />
          <span>3B yaşam alanı yükleniyor…</span>
        </div>
      )}
      {butterflyLoading && (
        <div className="scene-loading-pill" role="status" aria-live="polite">
          <span className="scene-loading-spinner is-small" aria-hidden="true" />
          <span>Kelebek modeli yükleniyor…</span>
        </div>
      )}
      {butterflyError && (
        <div className="scene-error" role="alert">
          Kelebek modeli yüklenemedi.
        </div>
      )}
      {onPrevSpecies && (
        <button
          type="button"
          className="scene-nav-arrow is-prev"
          aria-label={prevLabel}
          title={prevLabel}
          onClick={onPrevSpecies}
        >
          <svg
            width="18"
            height="18"
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M10 3.5 5.5 8l4.5 4.5" />
          </svg>
        </button>
      )}
      {onNextSpecies && (
        <button
          type="button"
          className="scene-nav-arrow is-next"
          aria-label={nextLabel}
          title={nextLabel}
          onClick={onNextSpecies}
        >
          <svg
            width="18"
            height="18"
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="m6 3.5 4.5 4.5L6 12.5" />
          </svg>
        </button>
      )}
      <div className="scene-topline">
        <div className="scene-control-group" role="group" aria-label="3B sahne kontrolleri">
          <button
            type="button"
            className={`scene-seg-btn${cameraFollowEnabled ? " is-active" : ""}`}
            aria-pressed={cameraFollowEnabled}
            onClick={() => setCameraFollowEnabled((value) => !value)}
            title={cameraFollowEnabled ? "Kamerayı sabitle" : "Kelebeği takip et"}
          >
            <svg
              width="14"
              height="14"
              viewBox="0 0 16 16"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <circle cx="8" cy="8" r="4.5" />
              <path d="M8 1.5v2M8 12.5v2M1.5 8h2M12.5 8h2" />
              <circle cx="8" cy="8" r="1" fill="currentColor" />
            </svg>
            <span>Takip</span>
          </button>
          <span className="scene-seg-divider" aria-hidden="true" />
          <button
            type="button"
            className={`scene-seg-btn${!audioMuted ? " is-active" : ""}`}
            aria-pressed={!audioMuted}
            onClick={() => {
              const next = !audioMuted;
              setAudioMuted(next);
              setSceneAudioMuted(next);
            }}
            title={audioMuted ? "Sesi aç" : "Sesi kapat"}
          >
            <svg
              width="14"
              height="14"
              viewBox="0 0 16 16"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M2.5 6.2H5l3.3-2.8v9.2L5 9.8H2.5z" />
              {audioMuted ? (
                <path d="M11 6l3 4m0-4-3 4" />
              ) : (
                <path d="M11 5.5a3.5 3.5 0 0 1 0 5M12.8 3.8a6 6 0 0 1 0 8.4" />
              )}
            </svg>
            <span>Ses</span>
          </button>
          <span className="scene-seg-divider" aria-hidden="true" />
          <button
            type="button"
            className={`scene-seg-btn${isFullscreen ? " is-active" : ""}`}
            aria-pressed={isFullscreen}
            onClick={onFullscreen}
            title={isFullscreen ? "Tam ekrandan çık" : "Tam ekran"}
          >
            <svg
              width="14"
              height="14"
              viewBox="0 0 16 16"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              {isFullscreen ? (
                <path d="M6 2.5V6H2.5M10 6V2.5M10 6h3.5M13.5 10H10v3.5M6 13.5V10H2.5" />
              ) : (
                <path d="M2.5 6V2.5H6M10 2.5h3.5V6M13.5 10v3.5H10M6 13.5H2.5V10" />
              )}
            </svg>
            <span>{isFullscreen ? "Çıkış" : "Tam ekran"}</span>
          </button>
          {!embedded && onClose && (
            <>
              <span className="scene-seg-divider" aria-hidden="true" />
              <button
                type="button"
                className="scene-seg-btn scene-seg-primary"
                onClick={onClose}
              >
                Haritaya dön
              </button>
            </>
          )}
        </div>
      </div>
      <noscript>3B sahne için JavaScript etkin olmalıdır.</noscript>
    </div>
  );
}
