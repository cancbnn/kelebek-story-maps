import {
  Component,
  Suspense,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { ErrorInfo, ReactNode } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useTexture } from "@react-three/drei";
import {
  ACESFilmicToneMapping,
  AdditiveBlending,
  BackSide,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  CatmullRomCurve3,
  Color,
  DoubleSide,
  FrontSide,
  Group,
  LineBasicMaterial,
  LineSegments,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  MeshPhongMaterial,
  Quaternion,
  SphereGeometry,
  SRGBColorSpace,
  TextureLoader,
  Vector2,
  Vector3,
} from "three";
import type { Texture } from "three";
import { TURLER } from "@/data";
import { RENK } from "@/theme";

const BASE = import.meta.env.BASE_URL;
const EARTH_URLS = [
  `${BASE}textures/earth/earth_atmos_2048.jpg`,
  `${BASE}textures/earth/earth_normal_2048.jpg`,
  `${BASE}textures/earth/earth_specular_2048.jpg`,
  `${BASE}textures/earth/earth_clouds_1024.png`,
] as const;

const EARTH_RADIUS_KM = 6371;
const SURFACE_R = 1.00085;
const PEAK_PULLBACK_H = 0.33; // ~2.100 km irtifa (yumuşak, net Anadolu geçişi)

const X_AXIS = new Vector3(1, 0, 0);
const Y_AXIS = new Vector3(0, 1, 0);
const Z_AXIS = new Vector3(0, 0, 1);

interface PatchBounds {
  id?: string;
  src: string;
  lonMin: number;
  lonMax: number;
  latMin: number;
  latMax: number;
}

interface PatchManifest {
  turkey: PatchBounds;
  sites: PatchBounds[];
}

/**
 * Three.js SphereGeometry equirectangular UV haritasıyla birebir eşleşen
 * enlem/boylam -> 3B birim küre dönüşümü.
 */
function latLonToVec3(lat: number, lon: number, radius = 1): Vector3 {
  const phi = MathUtils.degToRad(lon + 180);
  const theta = MathUtils.degToRad(90 - lat);
  return new Vector3(
    -radius * Math.cos(phi) * Math.sin(theta),
    radius * Math.cos(theta),
    radius * Math.sin(phi) * Math.sin(theta),
  );
}

/** Verilen (lat, lon) noktasını +Z kamerasına kuzeyi yukarıda tutarak döndüren kuaterniyon. */
function targetEarthQuaternion(
  lat: number,
  lon: number,
  tiltFactor = 1.0,
): Quaternion {
  const p = latLonToVec3(lat, lon, 1);
  const ry = -Math.atan2(p.x, p.z);
  const rx = MathUtils.degToRad(lat) * tiltFactor;
  const qY = new Quaternion().setFromAxisAngle(Y_AXIS, ry);
  const qX = new Quaternion().setFromAxisAngle(X_AXIS, rx);
  return qX.multiply(qY);
}

interface EarthKeyframe {
  quat: Quaternion;
  h: number; // küre yüzeyinden kamera yüksekliği (birim yarıçap oranında)
  camX: number;
  camY: number;
}

const STOP_KEYFRAMES: EarthKeyframe[] = [
  // Stop 0: Uzaydan tüm Dünya (zoom-out ile tam küre ve atmosfer halosu net görünür)
  {
    quat: targetEarthQuaternion(29, 24, 0.72),
    h: 3.65,
    camX: 0,
    camY: 0.03,
  },
  // Stop 1..11: Her kelebek noktasına 50 bin km bandı değil 50 km irtifa bandında (50–82 km) dik yakınlaşma
  ...TURLER.map((tur) => {
    const altKm = MathUtils.clamp(48 + tur.yaricapKm * 2.4, 50, 82);
    return {
      quat: targetEarthQuaternion(tur.lat, tur.lon, 1.0),
      h: altKm / EARTH_RADIUS_KM,
      camX: 0,
      camY: 0,
    };
  }),
];

const MARKER_POSITIONS = TURLER.map((tur) =>
  latLonToVec3(tur.lat, tur.lon, 1.0013),
);

const MARKER_ORIENTATIONS = MARKER_POSITIONS.map((pos) =>
  new Quaternion().setFromUnitVectors(Z_AXIS, pos.clone().normalize()),
);

// Gerçek coğrafi yayılım yarıçapları (birim küre üzerinde radyan)
const GEO_RING_RADII = TURLER.map((tur) =>
  Math.max(0.00028, tur.yaricapKm / EARTH_RADIUS_KM),
);

function createFeatherAlphaTexture(): CanvasTexture {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, size, size);
    const pad = Math.floor(size * 0.16);
    const drawEdge = (
      x0: number,
      y0: number,
      x1: number,
      y1: number,
      rx: number,
      ry: number,
      rw: number,
      rh: number,
    ) => {
      const grad = ctx.createLinearGradient(x0, y0, x1, y1);
      grad.addColorStop(0, "rgba(0,0,0,1)");
      grad.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = grad;
      ctx.fillRect(rx, ry, rw, rh);
    };
    drawEdge(0, 0, pad, 0, 0, 0, pad, size);
    drawEdge(size, 0, size - pad, 0, size - pad, 0, pad, size);
    drawEdge(0, 0, 0, pad, 0, 0, size, pad);
    drawEdge(0, size, 0, size - pad, 0, size - pad, size, pad);
  }
  const tex = new CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

interface EarthErrorBoundaryProps {
  children: ReactNode;
  fallback: ReactNode;
}

interface EarthErrorBoundaryState {
  failed: boolean;
}

class EarthErrorBoundary extends Component<
  EarthErrorBoundaryProps,
  EarthErrorBoundaryState
> {
  state: EarthErrorBoundaryState = { failed: false };

  static getDerivedStateFromError(): EarthErrorBoundaryState {
    return { failed: true };
  }

  componentDidCatch(error: Error, _info: ErrorInfo) {
    console.error("3B uzay Dünya sahnesi oluşturulamadı.", error);
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

/** Derin uzay yıldız alanı (2.800 yıldız, 1 draw call) */
function StarField() {
  const spriteTex = useMemo(() => {
    const size = 32;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      const grad = ctx.createRadialGradient(16, 16, 1, 16, 16, 15);
      grad.addColorStop(0, "rgba(255, 255, 255, 1)");
      grad.addColorStop(0.35, "rgba(224, 238, 255, 0.5)");
      grad.addColorStop(1, "rgba(200, 220, 255, 0)");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, size, size);
    }
    const tex = new CanvasTexture(canvas);
    tex.needsUpdate = true;
    return tex;
  }, []);

  const geometry = useMemo(() => {
    const count = 2800;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const rng = (i: number) => {
      const v = Math.sin(i * 127.1 + 71.7) * 43758.5453;
      return v - Math.floor(v);
    };
    const c = new Color();
    for (let i = 0; i < count; i++) {
      const r = 14 + rng(i * 4 + 1) * 24;
      const u = rng(i * 4 + 2) * 2 - 1;
      const theta = rng(i * 4 + 3) * Math.PI * 2;
      const sqrtOneMinus = Math.sqrt(Math.max(0, 1 - u * u));
      positions[i * 3] = r * sqrtOneMinus * Math.cos(theta);
      positions[i * 3 + 1] = r * u;
      positions[i * 3 + 2] = r * sqrtOneMinus * Math.sin(theta);

      const tint = rng(i * 4 + 4);
      if (tint < 0.25) c.setHex(0xb8d8ff);
      else if (tint > 0.84) c.setHex(0xffe9bf);
      else c.setHex(0xf8fbff);
      const brightness = 0.72 + rng(i * 5 + 2) * 0.28;
      colors[i * 3] = c.r * brightness;
      colors[i * 3 + 1] = c.g * brightness;
      colors[i * 3 + 2] = c.b * brightness;
    }
    const geo = new BufferGeometry();
    geo.setAttribute("position", new BufferAttribute(positions, 3));
    geo.setAttribute("color", new BufferAttribute(colors, 3));
    return geo;
  }, []);

  useEffect(
    () => () => {
      spriteTex.dispose();
      geometry.dispose();
    },
    [geometry, spriteTex],
  );

  return (
    <points geometry={geometry}>
      <pointsMaterial
        map={spriteTex}
        size={0.28}
        vertexColors
        transparent
        opacity={0.96}
        blending={AdditiveBlending}
        depthWrite={false}
        sizeAttenuation
      />
    </points>
  );
}

const INNER_ATMOS_VERT = /* glsl */ `
varying vec3 vNormal;
varying vec3 vViewDir;
void main() {
  vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
  vNormal = normalize(normalMatrix * normal);
  vViewDir = normalize(-mvPos.xyz);
  gl_Position = projectionMatrix * mvPos;
}`;

const INNER_ATMOS_FRAG = /* glsl */ `
varying vec3 vNormal;
varying vec3 vViewDir;
void main() {
  float rim = pow(clamp(1.0 - dot(vNormal, vViewDir), 0.0, 1.0), 3.1);
  vec3 col = mix(vec3(0.22, 0.58, 1.0), vec3(0.68, 0.90, 1.0), rim);
  gl_FragColor = vec4(col, rim * 0.72);
}`;

const OUTER_ATMOS_VERT = /* glsl */ `
varying vec3 vNormal;
varying vec3 vViewDir;
void main() {
  vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
  vNormal = normalize(normalMatrix * normal);
  vViewDir = normalize(-mvPos.xyz);
  gl_Position = projectionMatrix * mvPos;
}`;

const OUTER_ATMOS_FRAG = /* glsl */ `
varying vec3 vNormal;
varying vec3 vViewDir;
void main() {
  float intensity = pow(clamp(0.70 - dot(vNormal, -vViewDir), 0.0, 1.0), 3.3);
  gl_FragColor = vec4(vec3(0.30, 0.66, 1.0), intensity * 0.56);
}`;

function AtmosphereGlow() {
  return (
    <group>
      <mesh>
        <sphereGeometry args={[1.022, 64, 48]} />
        <shaderMaterial
          vertexShader={INNER_ATMOS_VERT}
          fragmentShader={INNER_ATMOS_FRAG}
          side={FrontSide}
          blending={AdditiveBlending}
          transparent
          depthWrite={false}
        />
      </mesh>
      <mesh>
        <sphereGeometry args={[1.135, 48, 36]} />
        <shaderMaterial
          vertexShader={OUTER_ATMOS_VERT}
          fragmentShader={OUTER_ATMOS_FRAG}
          side={BackSide}
          blending={AdditiveBlending}
          transparent
          depthWrite={false}
        />
      </mesh>
    </group>
  );
}

/** Kenarları yumuşatılmış, küreye birebir oturan yüksek çözünürlüklü uydu yaması */
function SatPatchMesh({
  bounds,
  radius,
  segments,
  alphaMap,
  renderOrder,
  materialRef,
  defaultOpacity = 0.0,
}: {
  bounds: PatchBounds;
  radius: number;
  segments: number;
  alphaMap: CanvasTexture;
  renderOrder: number;
  materialRef?: { current: MeshBasicMaterial | null };
  defaultOpacity?: number;
}) {
  const localMatRef = useRef<MeshBasicMaterial>(null);
  const url = `${BASE}${bounds.src}`;
  const texture = useTexture(url, (tex) => {
    const img = Array.isArray(tex) ? tex[0] : tex;
    img.colorSpace = SRGBColorSpace;
    img.anisotropy = 4;
    img.needsUpdate = true;
  });

  const phiStart = MathUtils.degToRad(bounds.lonMin + 180);
  const phiLength = MathUtils.degToRad(bounds.lonMax - bounds.lonMin);
  const thetaStart = MathUtils.degToRad(90 - bounds.latMax);
  const thetaLength = MathUtils.degToRad(bounds.latMax - bounds.latMin);

  useEffect(() => {
    if (materialRef) materialRef.current = localMatRef.current;
    return () => {
      if (materialRef) materialRef.current = null;
    };
  }, [materialRef]);

  return (
    <mesh renderOrder={renderOrder}>
      <sphereGeometry
        args={[
          radius,
          segments,
          segments,
          phiStart,
          phiLength,
          thetaStart,
          thetaLength,
        ]}
      />
      <meshBasicMaterial
        ref={localMatRef}
        map={texture}
        alphaMap={alphaMap}
        transparent
        opacity={defaultOpacity}
        depthWrite={false}
        polygonOffset
        polygonOffsetFactor={-renderOrder * 2}
        polygonOffsetUnits={-renderOrder * 2}
      />
    </mesh>
  );
}

/** GeoJSON il sınırlarını tek draw-call çizgi ağı olarak 3B küreye yansıtır. */
function TurkeyBorders({
  materialRef,
}: {
  materialRef: { current: LineBasicMaterial | null };
}) {
  const [borderObj, setBorderObj] = useState<LineSegments | null>(null);

  useEffect(() => {
    let cancelled = false;
    let builtGeo: BufferGeometry | null = null;
    let builtMat: LineBasicMaterial | null = null;

    const pushRing = (coords: number[][], out: number[]) => {
      for (let i = 0; i < coords.length - 1; i++) {
        const [lon1, lat1] = coords[i];
        const [lon2, lat2] = coords[i + 1];
        if (
          !Number.isFinite(lon1) ||
          !Number.isFinite(lat1) ||
          !Number.isFinite(lon2) ||
          !Number.isFinite(lat2)
        ) {
          continue;
        }
        const a = latLonToVec3(lat1, lon1, 1.0011);
        const b = latLonToVec3(lat2, lon2, 1.0011);
        out.push(a.x, a.y, a.z, b.x, b.y, b.z);
      }
    };

    void fetch(`${BASE}data/il-sinirlari.geojson`)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then(
        (geo: {
          features?: Array<{
            geometry?: {
              type?: string;
              coordinates?: number[][] | number[][][];
            };
          }>;
        }) => {
          if (cancelled || !geo.features) return;
          const verts: number[] = [];
          for (const feat of geo.features) {
            const g = feat.geometry;
            if (!g?.coordinates) continue;
            if (g.type === "LineString") {
              pushRing(g.coordinates as number[][], verts);
            } else if (g.type === "MultiLineString") {
              for (const line of g.coordinates as number[][][]) {
                pushRing(line, verts);
              }
            }
          }
          if (verts.length === 0) return;
          builtGeo = new BufferGeometry();
          builtGeo.setAttribute(
            "position",
            new BufferAttribute(new Float32Array(verts), 3),
          );
          builtMat = new LineBasicMaterial({
            color: 0xefe6cb,
            transparent: true,
            opacity: 0.36,
            depthWrite: false,
          });
          materialRef.current = builtMat;
          const lines = new LineSegments(builtGeo, builtMat);
          lines.renderOrder = 10;
          setBorderObj(lines);
        },
      )
      .catch(() => {});

    return () => {
      cancelled = true;
      materialRef.current = null;
      builtGeo?.dispose();
      builtMat?.dispose();
    };
  }, [materialRef]);

  if (!borderObj) return null;
  return <primitive object={borderObj} />;
}

/** 11 kelebek noktası + gerçek coğrafi yayılım halkaları + irtifaya göre ölçeklenen merkez pin */
function SpeciesMarkers({
  activeStop,
  pinScaleRefs,
  pulseRingRef,
}: {
  activeStop: number;
  pinScaleRefs: { current: Array<Group | null> };
  pulseRingRef: { current: Mesh | null };
}) {
  const flightArcObj = useMemo(() => {
    const curvePts: Vector3[] = [];
    for (let i = 0; i < TURLER.length - 1; i++) {
      const a = MARKER_POSITIONS[i];
      const b = MARKER_POSITIONS[i + 1];
      const mid = a
        .clone()
        .add(b)
        .multiplyScalar(0.5)
        .normalize()
        .multiplyScalar(1.015);
      const seg = new CatmullRomCurve3([a, mid, b]).getPoints(10);
      for (let j = 0; j < seg.length - 1; j++) {
        curvePts.push(seg[j], seg[j + 1]);
      }
    }
    const geo = new BufferGeometry().setFromPoints(curvePts);
    const mat = new LineBasicMaterial({
      color: 0xcfb063,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    const flightLines = new LineSegments(geo, mat);
    flightLines.renderOrder = 11;
    return flightLines;
  }, []);

  useEffect(
    () => () => {
      flightArcObj.geometry.dispose();
      (flightArcObj.material as LineBasicMaterial).dispose();
    },
    [flightArcObj],
  );

  const activeSpeciesIdx = activeStop >= 1 ? activeStop - 1 : -1;

  return (
    <group>
      <primitive object={flightArcObj} />
      {TURLER.map((tur, idx) => {
        const isCurrent = idx === activeSpeciesIdx;
        const pos = MARKER_POSITIONS[idx];
        const color = RENK[tur.kat];
        const geoR = GEO_RING_RADII[idx];

        return (
          <group
            key={tur.id}
            position={pos}
            quaternion={MARKER_ORIENTATIONS[idx]}
          >
            {/* Gerçek coğrafi buffer yayılım alanı (50 km bandında tam ölçeğinde görünür) */}
            <mesh position={[0, 0, 0.00005]} renderOrder={12}>
              <circleGeometry args={[geoR, 48]} />
              <meshBasicMaterial
                color={color}
                transparent
                opacity={isCurrent ? 0.24 : 0.14}
                side={DoubleSide}
                depthWrite={false}
              />
            </mesh>
            <mesh position={[0, 0, 0.00008]} renderOrder={13}>
              <ringGeometry args={[geoR * 0.91, geoR * 1.0, 48]} />
              <meshBasicMaterial
                color={color}
                transparent
                opacity={isCurrent ? 0.95 : 0.65}
                side={DoubleSide}
                depthWrite={false}
              />
            </mesh>

            {/* İrtifaya göre otomatik küçülüp büyüyen keskin merkez pini */}
            <group
              ref={(el) => {
                pinScaleRefs.current[idx] = el;
              }}
            >
              <mesh renderOrder={14}>
                <sphereGeometry args={[isCurrent ? 0.55 : 0.42, 12, 12]} />
                <meshBasicMaterial color={isCurrent ? "#ffffff" : color} />
              </mesh>
              <mesh position={[0, 0, 0.02]} renderOrder={14}>
                <ringGeometry
                  args={[isCurrent ? 0.68 : 0.5, isCurrent ? 0.98 : 0.72, 24]}
                />
                <meshBasicMaterial
                  color={color}
                  transparent
                  opacity={isCurrent ? 0.95 : 0.72}
                  side={DoubleSide}
                  depthWrite={false}
                />
              </mesh>
              {isCurrent && (
                <mesh ref={pulseRingRef} position={[0, 0, 0.04]} renderOrder={14}>
                  <ringGeometry args={[1.05, 1.32, 32]} />
                  <meshBasicMaterial
                    color={color}
                    transparent
                    opacity={0.78}
                    side={DoubleSide}
                    depthWrite={false}
                  />
                </mesh>
              )}
            </group>
          </group>
        );
      })}
    </group>
  );
}

/* =========================================================
   Dinamik uydu karoları (Esri World Imagery)
   Yakınlaştırıldığında ekranda görünen her yer, kameranın
   irtifasına uygun çözünürlükte karolarla doldurulur. Böylece
   sabit yerel yamaların dışında kalan alanlar da net görünür.
   ========================================================= */
const IMAGERY_TILE_URL =
  "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile";
const TILE_RADIUS = 1.00095;
const TILE_CACHE_MAX = 320;
const TILE_MAX_PARALLEL = 24;
const TILE_MIN_Z = 3;
const TILE_MAX_Z = 16;

function tileLonDeg(x: number, z: number): number {
  return (x / 2 ** z) * 360 - 180;
}

function tileLatDeg(y: number, z: number): number {
  const n = Math.PI * (1 - (2 * y) / 2 ** z);
  return MathUtils.radToDeg(Math.atan(Math.sinh(n)));
}

function mercatorY(latDeg: number): number {
  const r = MathUtils.degToRad(latDeg);
  return Math.log(Math.tan(Math.PI / 4 + r / 2));
}

/** Web Mercator karosunu küreye birebir oturtan, UV'si Mercator'a göre düzeltilmiş geometri. */
function buildTileGeometry(z: number, x: number, y: number): SphereGeometry {
  const lonW = tileLonDeg(x, z);
  const lonE = tileLonDeg(x + 1, z);
  const latN = tileLatDeg(y, z);
  const latS = tileLatDeg(y + 1, z);
  const seg = z <= 6 ? 16 : z <= 9 ? 10 : 6;
  const geo = new SphereGeometry(
    TILE_RADIUS,
    seg,
    seg,
    MathUtils.degToRad(lonW + 180),
    MathUtils.degToRad(lonE - lonW),
    MathUtils.degToRad(90 - latN),
    MathUtils.degToRad(latN - latS),
  );
  const uv = geo.attributes.uv;
  const yN = mercatorY(latN);
  const yS = mercatorY(latS);
  for (let iy = 0; iy <= seg; iy++) {
    const lat = latN - (iy / seg) * (latN - latS);
    const v = (mercatorY(lat) - yS) / (yN - yS);
    for (let ix = 0; ix <= seg; ix++) {
      uv.setY(iy * (seg + 1) + ix, v);
    }
  }
  uv.needsUpdate = true;
  return geo;
}

interface ImageryTile {
  key: string;
  z: number;
  mesh: Mesh;
  material: MeshBasicMaterial;
  texture: Texture | null;
  lastUsed: number;
  failed: boolean;
}

function DynamicImageryTiles({
  earthGroupRef,
  effectiveHRef,
}: {
  earthGroupRef: { current: Group | null };
  effectiveHRef: { current: number };
}) {
  const groupRef = useRef<Group>(null);
  const cacheRef = useRef(new Map<string, ImageryTile>());
  const loaderRef = useRef<TextureLoader | null>(null);
  const loadingRef = useRef(0);
  const lastUpdateRef = useRef(-1);
  const invQuatRef = useRef(new Quaternion());
  const dirRef = useRef(new Vector3());
  const { size } = useThree();

  useEffect(() => {
    const cache = cacheRef.current;
    return () => {
      cache.forEach((tile) => {
        tile.mesh.geometry.dispose();
        tile.material.dispose();
        tile.texture?.dispose();
      });
      cache.clear();
    };
  }, []);

  useFrame((state) => {
    const group = groupRef.current;
    const earth = earthGroupRef.current;
    if (!group || !earth) return;

    const h = effectiveHRef.current;
    const fade = 1 - MathUtils.smoothstep(h, 0.45, 0.85);
    group.visible = fade > 0.001;
    const cache = cacheRef.current;
    cache.forEach((tile) => {
      tile.material.opacity = tile.texture ? fade : 0;
    });
    if (!group.visible) return;

    const now = state.clock.elapsedTime;
    if (now - lastUpdateRef.current < 0.12) return;
    lastUpdateRef.current = now;

    // Ekran merkezine düşen yüzey noktasının enlem/boylamı
    invQuatRef.current.copy(earth.quaternion).invert();
    const d = dirRef.current.set(0, 0, 1).applyQuaternion(invQuatRef.current).normalize();
    const lat = 90 - MathUtils.radToDeg(Math.acos(MathUtils.clamp(d.y, -1, 1)));
    let lon = MathUtils.radToDeg(Math.atan2(d.z, -d.x)) - 180;
    lon = ((((lon + 180) % 360) + 360) % 360) - 180;
    if (Math.abs(lat) > 84) return;

    // İrtifaya göre karo yakınlaştırma seviyesi
    const hKm = h * EARTH_RADIUS_KM;
    const aspect = size.width / Math.max(1, size.height);
    const halfH = hKm * Math.tan(MathUtils.degToRad(18));
    const halfW = halfH * Math.max(1, aspect);
    const tilesAcross = Math.max(3, (size.width * 1.25) / 256);
    const latR = MathUtils.degToRad(lat);
    const cosLat = MathUtils.clamp(Math.cos(latR), 0.18, 1);
    const groundW = 40075 * cosLat;
    const z = MathUtils.clamp(
      Math.round(Math.log2((groundW * tilesAcross) / Math.max(0.05, 2 * halfW))),
      TILE_MIN_Z,
      TILE_MAX_Z,
    );
    const n = 2 ** z;
    const tileKm = groundW / n;
    const cx = Math.floor(((lon + 180) / 360) * n);
    const cy = Math.floor(
      ((1 - Math.log(Math.tan(latR) + 1 / Math.cos(latR)) / Math.PI) / 2) * n,
    );
    const rx = Math.min(7, Math.ceil((halfW * 1.45) / tileKm) + 1);
    const ry = Math.min(6, Math.ceil((halfH * 1.45) / tileKm) + 1);

    if (!loaderRef.current) {
      loaderRef.current = new TextureLoader();
      loaderRef.current.setCrossOrigin("anonymous");
    }
    const loader = loaderRef.current;

    const wanted = new Set<string>();
    // Merkezden dışa doğru sırala: önce ekran ortası yüklensin
    const order: Array<[number, number]> = [];
    for (let dy = -ry; dy <= ry; dy++) {
      for (let dx = -rx; dx <= rx; dx++) order.push([dx, dy]);
    }
    order.sort((a, b) => a[0] * a[0] + a[1] * a[1] - (b[0] * b[0] + b[1] * b[1]));

    for (const [dx, dy] of order) {
      const ty = cy + dy;
      if (ty < 0 || ty >= n) continue;
      const tx = (((cx + dx) % n) + n) % n;
      const key = `${z}/${tx}/${ty}`;
      wanted.add(key);
      const existing = cache.get(key);
      if (existing) {
        existing.lastUsed = now;
        continue;
      }
      if (loadingRef.current >= TILE_MAX_PARALLEL) continue;

      const material = new MeshBasicMaterial({
        transparent: true,
        opacity: 0,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -z,
        polygonOffsetUnits: -z,
      });
      const mesh = new Mesh(buildTileGeometry(z, tx, ty), material);
      mesh.renderOrder = 3 + z * 0.05;
      mesh.frustumCulled = false;
      mesh.visible = false;
      group.add(mesh);
      const tile: ImageryTile = {
        key,
        z,
        mesh,
        material,
        texture: null,
        lastUsed: now,
        failed: false,
      };
      cache.set(key, tile);
      loadingRef.current += 1;
      loader.load(
        `${IMAGERY_TILE_URL}/${z}/${ty}/${tx}`,
        (tex) => {
          loadingRef.current = Math.max(0, loadingRef.current - 1);
          if (!cache.has(key)) {
            tex.dispose();
            return;
          }
          tex.colorSpace = SRGBColorSpace;
          tex.anisotropy = 4;
          tile.texture = tex;
          material.map = tex;
          material.needsUpdate = true;
        },
        undefined,
        () => {
          loadingRef.current = Math.max(0, loadingRef.current - 1);
          tile.failed = true;
        },
      );
    }

    // Görünürlük: güncel seviye + herhangi bir karo yüklenirken alt seviyeler yedek olarak kalır
    let anyWantedLoading = false;
    wanted.forEach((k) => {
      const t = cache.get(k);
      if (!t || (!t.texture && !t.failed)) anyWantedLoading = true;
    });
    cache.forEach((tile) => {
      const isWanted = wanted.has(tile.key);
      const keepParent =
        anyWantedLoading && tile.z < z && tile.z >= z - 4 && Boolean(tile.texture);
      if (keepParent) tile.lastUsed = now;
      tile.mesh.visible = Boolean(tile.texture) && (isWanted || keepParent);
    });

    // Önbellek sınırı: en eski ve görünmeyen karoları bırak
    if (cache.size > TILE_CACHE_MAX) {
      const removable = [...cache.values()]
        .filter((tile) => !wanted.has(tile.key) && !tile.mesh.visible)
        .sort((a, b) => a.lastUsed - b.lastUsed);
      for (const tile of removable) {
        if (cache.size <= TILE_CACHE_MAX) break;
        group.remove(tile.mesh);
        tile.mesh.geometry.dispose();
        tile.material.dispose();
        tile.texture?.dispose();
        cache.delete(tile.key);
      }
    }
  });

  return <group ref={groupRef} />;
}

function EarthSceneContent({
  scrollProgressRef,
  userZoomTargetRef,
  directTargetRef,
  dragRotationRef,
  dragTargetQuatRef,
  effectiveHRef,
  markerButtonsRef,
  activeStop,
  manifest,
  calloutRef,
}: {
  scrollProgressRef: { current: number };
  userZoomTargetRef: { current: number };
  directTargetRef: { current: number | null };
  dragRotationRef: { current: Quaternion };
  dragTargetQuatRef: { current: Quaternion };
  effectiveHRef: { current: number };
  markerButtonsRef: { current: Array<HTMLButtonElement | null> };
  activeStop: number;
  manifest: PatchManifest | null;
  calloutRef: { current: HTMLDivElement | null };
}) {
  const { camera } = useThree();
  const earthGroupRef = useRef<Group>(null);
  const cloudsRef = useRef<Mesh>(null);
  const cloudMatRef = useRef<MeshPhongMaterial>(null);
  const turkeyMatRef = useRef<MeshBasicMaterial>(null);
  const siteMatRef = useRef<MeshBasicMaterial>(null);
  const borderMatRef = useRef<LineBasicMaterial>(null);
  const pulseRingRef = useRef<Mesh>(null);
  const pinScaleRefs = useRef<Array<Group | null>>([]);
  const initializedProgressRef = useRef(false);
  const smoothedProgressRef = useRef(0);
  const userZoomSmoothedRef = useRef(1.0);
  const desiredQuatRef = useRef(new Quaternion());
  const directPoseRef = useRef(STOP_KEYFRAMES[0].quat.clone());
  const worldVecRef = useRef(new Vector3());
  const lastHeightRef = useRef(3.65);
  const markerWorldRef = useRef(new Vector3());

  const normalScale = useMemo(() => new Vector2(0.85, 0.85), []);
  const featherAlpha = useMemo(() => createFeatherAlphaTexture(), []);
  useEffect(() => () => featherAlpha.dispose(), [featherAlpha]);

  const [dayTex, normalTex, specTex, cloudsTex] = useTexture(
    [...EARTH_URLS],
    (loaded) => {
      const list = Array.isArray(loaded) ? loaded : [loaded];
      if (list[0]) list[0].colorSpace = SRGBColorSpace;
      for (const tex of list) {
        tex.anisotropy = 4;
        tex.needsUpdate = true;
      }
    },
  );

  const activeSiteBounds = useMemo(() => {
    if (!manifest || activeStop < 1) return null;
    const id = TURLER[activeStop - 1]?.id;
    return manifest.sites.find((s) => s.id === id) ?? null;
  }, [activeStop, manifest]);

  useFrame((_, rawDelta) => {
    const delta = Math.min(rawDelta, 0.06);

    const targetProgress = MathUtils.clamp(
      scrollProgressRef.current,
      0,
      STOP_KEYFRAMES.length - 1,
    );
    if (!initializedProgressRef.current) {
      smoothedProgressRef.current = targetProgress;
      initializedProgressRef.current = true;
    } else {
      // Akıcı ve tepkisel kaydırma ataleti
      smoothedProgressRef.current = MathUtils.lerp(
        smoothedProgressRef.current,
        targetProgress,
        1 - Math.exp(-delta * 3.8),
      );
    }
    userZoomSmoothedRef.current = MathUtils.lerp(
      userZoomSmoothedRef.current,
      userZoomTargetRef.current,
      1 - Math.exp(-delta * 5.2),
    );
    const p = smoothedProgressRef.current;

    const idx = Math.floor(p);
    const nextIdx = Math.min(idx + 1, STOP_KEYFRAMES.length - 1);
    const frac = p - idx;

    const k0 = STOP_KEYFRAMES[idx];
    const k1 = STOP_KEYFRAMES[nextIdx];

    let h = k0.h;
    let rotEase = 0;

    if (idx === nextIdx) {
      h = k0.h;
      rotEase = 0;
    } else if (idx === 0) {
      // Uzaydan 1. noktaya (50 km bandına) logaritmik yumuşak dalış
      rotEase = MathUtils.smoothstep(frac, 0.0, 0.72);
      const zoomEase = MathUtils.smoothstep(frac, 0.08, 0.96);
      h = Math.exp(MathUtils.lerp(Math.log(k0.h), Math.log(k1.h), zoomEase));
    } else {
      // Noktalar arası: 50 km bandında bekle -> ~2.600 km'ye uzaklaş -> diğerine dön -> 50 km bandına dal
      if (frac <= 0.14) {
        h = k0.h;
        rotEase = 0;
      } else if (frac >= 0.86) {
        h = k1.h;
        rotEase = 1;
      } else {
        const u = (frac - 0.14) / 0.72;
        const bell = Math.pow(Math.sin(u * Math.PI), 1.25);
        const baseLogH = MathUtils.lerp(
          Math.log(k0.h),
          Math.log(k1.h),
          MathUtils.smoothstep(u, 0, 1),
        );
        h = Math.exp(
          MathUtils.lerp(baseLogH, Math.log(PEAK_PULLBACK_H), bell),
        );
        rotEase = MathUtils.smoothstep(u, 0.16, 0.84);
      }
    }

    desiredQuatRef.current.copy(k0.quat).slerp(k1.quat, rotEase);
    const direct = directTargetRef.current;
    if (direct !== null) {
      const goal = direct === -1
        ? { quat: targetEarthQuaternion(39, 35), h: 0.22 }
        : STOP_KEYFRAMES[direct];
      if (goal) {
      const blend = 1 - Math.exp(-delta * 5.2);
      directPoseRef.current.slerp(goal.quat, blend);
      desiredQuatRef.current.copy(directPoseRef.current);
      h = Math.exp(MathUtils.lerp(Math.log(lastHeightRef.current), Math.log(goal.h), blend));
      }
    } else {
      directPoseRef.current.copy(desiredQuatRef.current);
    }
    lastHeightRef.current = h;

    dragRotationRef.current.slerp(
      dragTargetQuatRef.current,
      1 - Math.exp(-delta * 14),
    );
    const earthGroup = earthGroupRef.current;
    if (earthGroup) {
      earthGroup.quaternion.copy(desiredQuatRef.current).premultiply(dragRotationRef.current);
    }

    const effectiveH = MathUtils.clamp(
      h * userZoomSmoothedRef.current,
      0.00008,
      5.5,
    );
    effectiveHRef.current = effectiveH;
    const camZ = SURFACE_R + effectiveH;
    // Çok yakında (50 km bandı) hedef tam merkezde kalsın
    const offsetFade = MathUtils.smoothstep(effectiveH, 0.04, 0.6);
    camera.position.set(
      MathUtils.lerp(k0.camX, k1.camX, rotEase) * offsetFade,
      MathUtils.lerp(k0.camY, k1.camY, rotEase) * offsetFade,
      camZ,
    );
    camera.lookAt(0, 0, 0);
    camera.near = Math.max(0.000005, effectiveH * 0.01);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();

    // Ekrandaki numaraları ön yüzde tut ve birbirlerini örtmelerini önle.
    if (earthGroup) {
      const width = markerButtonsRef.current[0]?.parentElement?.clientWidth ?? 0;
      const height = markerButtonsRef.current[0]?.parentElement?.clientHeight ?? 0;
      const placed: Array<[number, number]> = [];
      markerButtonsRef.current.forEach((button, i) => {
        if (!button || !width || !height) return;
        const v = markerWorldRef.current.copy(MARKER_POSITIONS[i]).applyQuaternion(earthGroup.quaternion);
        const facing = v.dot(camera.position) > v.lengthSq();
        v.project(camera);
        if (effectiveH > 0.9 || !facing || v.z > 1 || Math.abs(v.x) > 1 || Math.abs(v.y) > 1) {
          button.style.visibility = "hidden";
          button.tabIndex = -1;
          return;
        }
        let x = (v.x * 0.5 + 0.5) * width;
        let y = (-v.y * 0.5 + 0.5) * height;
        const ox = x, oy = y;
        for (let j=0; j<32 && placed.some(([px,py]) => Math.hypot(px-x,py-y)<25); j++) {
          const angle = j*2.39996, radius = 13 + 5*Math.sqrt(j);
          x = ox + Math.cos(angle)*radius;
          y = oy + Math.sin(angle)*radius;
        }
        placed.push([x,y]);
        button.style.left = `${x}px`;
        button.style.top = `${y}px`;
        button.style.visibility = "visible";
        button.tabIndex = 0;
      });
    }

    // Bulutlar uzayda belirgin, 50 km bandına dalarken yumuşakça aralanır
    if (cloudsRef.current) {
      cloudsRef.current.rotation.y += delta * 0.008;
    }
    if (cloudMatRef.current) {
      cloudMatRef.current.opacity =
        MathUtils.smoothstep(effectiveH, 0.08, 0.42) * 0.3;
    }

    // Türkiye genel uydu yaması geçişler boyunca da net kalsın (piksellenmeyi önler)
    if (turkeyMatRef.current) {
      turkeyMatRef.current.opacity =
        (1 - MathUtils.smoothstep(effectiveH, 0.36, 0.9)) * 0.98;
    }

    // Yüksek çözünürlüklü 50 km yerel uydu yaması daha erken netleşir
    if (siteMatRef.current) {
      siteMatRef.current.opacity =
        1 - MathUtils.smoothstep(effectiveH, 0.06, 0.28);
    }

    // İl sınırları yaklaşınca hafif incelir ki dağ dokusu öne çıksın
    if (borderMatRef.current) {
      borderMatRef.current.opacity = MathUtils.lerp(
        0.16,
        0.38,
        MathUtils.smoothstep(effectiveH, 0.02, 0.25),
      );
    }

    // Pin boyutu kamera irtifasıyla orantılı ölçeklenir (50 km'de zarif merkez noktası)
    const pinScale = MathUtils.clamp(effectiveH * 0.0065, 0.0000005, 0.012);
    for (let i = 0; i < pinScaleRefs.current.length; i++) {
      const grp = pinScaleRefs.current[i];
      if (grp) grp.scale.setScalar(pinScale);
    }

    if (pulseRingRef.current) {
      pulseRingRef.current.scale.setScalar(1.0);
    }

    // Aktif noktanın ekran koordinatını React re-render olmadan doğrudan güncelle
    const callout = calloutRef.current;
    if (callout && earthGroup) {
      if (p < 0.65 || callout.childElementCount === 0) {
        callout.style.opacity = "0";
      } else {
        const nearestIdx = MathUtils.clamp(
          Math.round(p) - 1,
          0,
          TURLER.length - 1,
        );
        const distFromStop = Math.abs(p - (nearestIdx + 1));
        const pinOpacity = MathUtils.clamp(
          1 - Math.max(0, (distFromStop - 0.14) / 0.22),
          0,
          1,
        );

        worldVecRef.current
          .copy(MARKER_POSITIONS[nearestIdx])
          .applyQuaternion(earthGroup.quaternion);
        worldVecRef.current.project(camera);

        if (worldVecRef.current.z > 1) {
          callout.style.opacity = "0";
        } else {
          const xPct = (worldVecRef.current.x * 0.5 + 0.5) * 100;
          const yPct = (-worldVecRef.current.y * 0.5 + 0.5) * 100;
          callout.style.left = `${xPct.toFixed(2)}%`;
          callout.style.top = `${yPct.toFixed(2)}%`;
          callout.style.opacity = pinOpacity.toFixed(3);
        }
      }
    }
  });

  return (
    <>
      <ambientLight intensity={0.34} color="#9bc0ed" />
      <directionalLight
        position={[4.5, 2.2, 5.2]}
        intensity={2.6}
        color="#fff7e8"
      />
      <directionalLight
        position={[-4.5, -1.5, -3.5]}
        intensity={0.55}
        color="#4e8bd4"
      />

      <StarField />

      <group ref={earthGroupRef}>
        <mesh>
          <sphereGeometry args={[1, 128, 96]} />
          <meshPhongMaterial
            map={dayTex}
            normalMap={normalTex}
            normalScale={normalScale}
            specularMap={specTex}
            specular="#2b4560"
            shininess={18}
          />
        </mesh>

        {manifest?.turkey && (
          <Suspense fallback={null}>
            <SatPatchMesh
              bounds={manifest.turkey}
              radius={1.00045}
              segments={32}
              alphaMap={featherAlpha}
              renderOrder={1}
              materialRef={turkeyMatRef}
              defaultOpacity={0.0}
            />
          </Suspense>
        )}

        {activeSiteBounds && (
          <Suspense fallback={null}>
            <SatPatchMesh
              key={activeSiteBounds.id}
              bounds={activeSiteBounds}
              radius={1.00085}
              segments={32}
              alphaMap={featherAlpha}
              renderOrder={2}
              materialRef={siteMatRef}
              defaultOpacity={0.0}
            />
          </Suspense>
        )}

        <mesh ref={cloudsRef}>
          <sphereGeometry args={[1.014, 48, 36]} />
          <meshPhongMaterial
            ref={cloudMatRef}
            map={cloudsTex}
            transparent
            opacity={0.3}
            depthWrite={false}
          />
        </mesh>

        <DynamicImageryTiles
          earthGroupRef={earthGroupRef}
          effectiveHRef={effectiveHRef}
        />

        <TurkeyBorders materialRef={borderMatRef} />
        <SpeciesMarkers
          activeStop={activeStop}
          pinScaleRefs={pinScaleRefs}
          pulseRingRef={pulseRingRef}
        />
      </group>

      <AtmosphereGlow />
    </>
  );
}

export function SpaceEarthCanvas({
  scrollProgressRef,
  directTargetRef,
  activeStop,
  active,
}: {
  scrollProgressRef: { current: number };
  directTargetRef: { current: number | null };
  activeStop: number;
  active: boolean;
}) {
  const calloutRef = useRef<HTMLDivElement>(null);
  const userZoomTargetRef = useRef(1.0);
  const dragRotationRef = useRef(new Quaternion());
  const dragTargetQuatRef = useRef(new Quaternion());
  const effectiveHRef = useRef(3.65);
  const dragRef = useRef<{ x: number; y: number; id: number } | null>(null);
  const markerButtonsRef = useRef<Array<HTMLButtonElement | null>>([]);
  const [manifest, setManifest] = useState<PatchManifest | null>(null);
  const activeTur = activeStop >= 1 ? TURLER[activeStop - 1] : null;
  useEffect(() => {
    dragRotationRef.current.identity();
    dragTargetQuatRef.current.identity();
    directTargetRef.current = null;
    userZoomTargetRef.current = 1;
  }, [activeStop, directTargetRef]);

  useEffect(() => {
    const cancelDirect = () => { directTargetRef.current = null; };
    window.addEventListener("scroll", cancelDirect, { passive: true });
    return () => {
      window.removeEventListener("scroll", cancelDirect);
    };
  }, [directTargetRef]);

  const adjustZoom = (factor: number) => {
    if (factor < 1 && activeStop === 0 && (directTargetRef.current === null || directTargetRef.current === 0)) {
      directTargetRef.current = -1;
      dragRotationRef.current.identity();
      dragTargetQuatRef.current.identity();
      userZoomTargetRef.current = 1;
      return;
    }
    const next = MathUtils.clamp(userZoomTargetRef.current * factor, 0.00002, 2.2);
    if (factor > 1 && directTargetRef.current !== null && next >= 2.19) {
      const current = directTargetRef.current;
      directTargetRef.current = current > 0 ? -1 : 0;
      dragRotationRef.current.identity();
      dragTargetQuatRef.current.identity();
      userZoomTargetRef.current = 1;
      return;
    }
    userZoomTargetRef.current = next;
  };

  useEffect(() => {
    let cancelled = false;
    void fetch(`${BASE}textures/earth/sites/manifest.json`)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((data: PatchManifest) => {
        if (cancelled) return;
        setManifest(data);
        // Geçiş sırasında bulanıklık olmaması için Türkiye ve yerel uydu yamalarını önceden yükle
        if (data.turkey?.src) {
          useTexture.preload(`${BASE}${data.turkey.src}`);
        }
        for (const site of data.sites ?? []) {
          if (site.src) useTexture.preload(`${BASE}${site.src}`);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="space-earth-viewport" aria-label="3B uzay Dünya görünümü"
      onPointerDown={(e) => {
        if (!(e.target instanceof HTMLCanvasElement) || e.button !== 0) return;
        dragRef.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        const drag = dragRef.current;
        if (!drag || drag.id !== e.pointerId) return;
        const rawDx = e.clientX - drag.x;
        const rawDy = e.clientY - drag.y;
        drag.x = e.clientX;
        drag.y = e.clientY;
        const dx = MathUtils.clamp(rawDx, -80, 80);
        const dy = MathUtils.clamp(rawDy, -80, 80);
        const viewportH = Math.max(240, e.currentTarget.clientHeight || 500);
        const radPerPx = MathUtils.clamp(
          (0.66 * effectiveHRef.current) / viewportH,
          0.000006,
          0.0046,
        );
        const yaw = new Quaternion().setFromAxisAngle(Y_AXIS, dx * radPerPx);
        const pitch = new Quaternion().setFromAxisAngle(X_AXIS, dy * radPerPx);
        dragTargetQuatRef.current.premultiply(yaw).premultiply(pitch).normalize();
      }}
      onPointerUp={() => { dragRef.current = null; }}
      onPointerCancel={() => { dragRef.current = null; }}
      onLostPointerCapture={() => { dragRef.current = null; }}
    >
      <EarthErrorBoundary
        fallback={
          <div className="earth-fallback">3B Dünya görüntüsü yüklenemedi.</div>
        }
      >
        <Canvas
          frameloop={active ? "always" : "never"}
          dpr={[1, 1.5]}
          camera={{ position: [0, 0.03, 4.65], fov: 36, near: 0.001, far: 100 }}
          gl={{
            antialias: true,
            alpha: true,
            preserveDrawingBuffer: true,
            powerPreference: "high-performance",
            toneMapping: ACESFilmicToneMapping,
            toneMappingExposure: 1.06,
          }}
        >
          <Suspense fallback={null}>
            <EarthSceneContent
              scrollProgressRef={scrollProgressRef}
              userZoomTargetRef={userZoomTargetRef}
              directTargetRef={directTargetRef}
              dragRotationRef={dragRotationRef}
              dragTargetQuatRef={dragTargetQuatRef}
              effectiveHRef={effectiveHRef}
              markerButtonsRef={markerButtonsRef}
              activeStop={activeStop}
              manifest={manifest}
              calloutRef={calloutRef}
            />
          </Suspense>
        </Canvas>
      </EarthErrorBoundary>


      {TURLER.map((tur, i) => <button key={tur.id} type="button"
        ref={(el) => { markerButtonsRef.current[i] = el; }}
        className="earth-number-marker" style={{ visibility: "hidden", backgroundColor: RENK[tur.kat] }}
        aria-label={`${i + 1}. ${tur.ad} türüne yaklaş`}
        onClick={() => {
          dragRotationRef.current.identity();
          dragTargetQuatRef.current.identity();
          userZoomTargetRef.current = 1;
          directTargetRef.current = i + 1;
        }}>{i + 1}</button>)}

      <div className="space-earth-zoom-hud" aria-label="Dünya yakınlaştırma kontrolleri">
        <button
          type="button"
          className="earth-zoom-btn"
          aria-label="Dünya görünümünü yakınlaştır"
          onClick={() => adjustZoom(0.68)}
        >
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
            <path d="M8 3.5v9M3.5 8h9" />
          </svg>
        </button>
        <button
          type="button"
          className="earth-zoom-btn"
          aria-label="Dünya görünümünü uzaklaştır"
          onClick={() => adjustZoom(1.48)}
        >
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
            <path d="M3.5 8h9" />
          </svg>
        </button>
      </div>

      <div
        ref={calloutRef}
        className="earth-beacon-callout"
        style={{ opacity: 0 }}
        aria-hidden="true"
      >
        {activeTur && (
          <>
            <i style={{ backgroundColor: RENK[activeTur.kat] }} />
            <span>
              <strong>{activeTur.ad}</strong>
              <small>
                {activeTur.bolge.split(",")[0].trim()} · {activeTur.ysaKm2} km²
              </small>
            </span>
          </>
        )}
      </div>
    </div>
  );
}
