import {
  Bone,
  BufferAttribute,
  BufferGeometry,
  Box3,
  Color,
  DataTexture,
  DoubleSide,
  FloatType,
  Group,
  Material,
  Matrix4,
  Mesh,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  Object3D,
  RGBAFormat,
  Vector3,
  type Texture,
  type WebGLProgramParametersWithUniforms,
} from "three";

export const BONE_COUNT = 11;
const LEG_JOINTS = 8;

// The models have a single fused mesh. Measure distances along its surface so
// nearby legs and antennae do not inherit the motion of an adjacent wing.
// Geometry is shared across instances; calculate the mask only once per facing.
interface ButterflyGeometryParts { body: BufferGeometry; wings: BufferGeometry; legs: BufferGeometry; legPivots: Vector3[][] }
const wingGeometryCache = new WeakMap<BufferGeometry, Map<number, ButterflyGeometryParts>>();

function geometryWithWingMask(
  source: BufferGeometry,
  toCanonical: Matrix4,
  bounds: Box3,
  yawOffset: number,
): ButterflyGeometryParts {
  let variants = wingGeometryCache.get(source);
  if (!variants) {
    variants = new Map();
    wingGeometryCache.set(source, variants);
  }
  const cached = variants.get(yawOffset);
  if (cached) return cached;

  const position = source.getAttribute("position");
  const size = bounds.getSize(new Vector3());
  const unit = Math.max(size.x, size.y, size.z, 0.000001);
  const point = new Vector3();
  const vertexNodes = new Uint32Array(position.count);
  const nodes: { p: Vector3; body: boolean; wing: boolean; edges: number[] }[] = [];
  const welded = new Map<string, number>();

  for (let i = 0; i < position.count; i++) {
    point.fromBufferAttribute(position, i).applyMatrix4(toCanonical);
    const key = [point.x - bounds.min.x, point.y - bounds.min.y, point.z - bounds.min.z]
      .map((v) => Math.round((v / unit) * 100000)).join(",");
    let node = welded.get(key);
    if (node === undefined) {
      node = nodes.length;
      welded.set(key, node);
      const x = Math.abs((point.x - bounds.min.x) / Math.max(size.x, 1e-8) - 0.5);
      const y = (point.y - bounds.min.y) / Math.max(size.y, 1e-8);
      const z = (point.z - bounds.min.z) / Math.max(size.z, 1e-8);
      const antenna = z > 0.94 && x < 0.35;
      const body = x < 0.014 || (y < 0.045 && x < 0.17 && z > 0.38 && z < 0.82) || antenna;
      const wing = !body && ! (z > 0.82 && x < 0.35) &&
        ((x > 0.18 && y > 0.16) || (x > 0.27 && y > 0.08) || (x > 0.075 && y > 0.16 && z < 0.76));
      nodes.push({ p: point.clone(), body, wing, edges: [] });
    }
    vertexNodes[i] = node;
  }

  const index = source.getIndex();
  const count = index ? index.count : position.count;
  const vertex = (i: number) => vertexNodes[index ? index.getX(i) : i];
  const connect = (a: number, b: number) => {
    if (a === b) return;
    const distance = nodes[a].p.distanceTo(nodes[b].p) / unit;
    nodes[a].edges.push(b, distance);
    nodes[b].edges.push(a, distance);
  };
  for (let i = 0; i + 2 < count; i += 3) {
    const a = vertex(i), b = vertex(i + 1), c = vertex(i + 2);
    connect(a, b); connect(b, c); connect(c, a);
  }

  // Multi-source Dijkstra on welded vertices. Distances are in model spans.
  const distances = (seed: (node: typeof nodes[number], index: number) => boolean) => {
    const result = new Float64Array(nodes.length).fill(Infinity);
    const heap: [number, number][] = [];
    const push = (id: number, d: number) => {
      let i = heap.length;
      heap.push([id, d]);
      while (i > 0) {
        const parent = (i - 1) >> 1;
        if (heap[parent][1] <= d) break;
        heap[i] = heap[parent]; i = parent;
      }
      heap[i] = [id, d];
    };
    for (let i = 0; i < nodes.length; i++) {
      if (seed(nodes[i], i)) { result[i] = 0; push(i, 0); }
    }
    while (heap.length) {
      const [id, d] = heap[0];
      const last = heap.pop()!;
      if (heap.length) {
        let i = 0;
        while (i * 2 + 1 < heap.length) {
          let child = i * 2 + 1;
          if (child + 1 < heap.length && heap[child + 1][1] < heap[child][1]) child++;
          if (heap[child][1] >= last[1]) break;
          heap[i] = heap[child]; i = child;
        }
        heap[i] = last;
      }
      if (d !== result[id]) continue;
      const edges = nodes[id].edges;
      for (let j = 0; j < edges.length; j += 2) {
        const next = edges[j], candidate = d + edges[j + 1];
        if (candidate < result[next]) { result[next] = candidate; push(next, candidate); }
      }
    }
    return result;
  };
  const bodyDistance = distances((n) => n.body), wingDistance = distances((n) => n.wing);
  const smooth = (d: number, band: number) => {
    const t = Math.max(0, Math.min(1, (d + band) / (2 * band)));
    return t * t * (3 - 2 * t);
  };
  const wingAt = nodes.map((_, i) => {
    const db = bodyDistance[i], dw = wingDistance[i];
    const diff = Number.isFinite(db) ? (Number.isFinite(dw) ? db - dw : -1) : (Number.isFinite(dw) ? 1 : -1);
    return smooth(diff, 0.025);
  });
  // Find the thin, low leg branches before assigning any wing influence.
  // A spatial mask alone can mistake a leg beside a wing for part of that wing.
  const coords = nodes.map(({ p }) => ({
    x: Math.abs((p.x - bounds.min.x) / Math.max(size.x, 1e-8) - 0.5),
    y: (p.y - bounds.min.y) / Math.max(size.y, 1e-8),
    z: (p.z - bounds.min.z) / Math.max(size.z, 1e-8),
  }));
  const low = coords.map((p) => p.y < 0.12 && p.x > 0.045 && p.z > 0.18 && p.z < 0.90);
  const parent = Int32Array.from(nodes, (_, i) => i);
  const find = (i: number): number => {
    while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i]; }
    return i;
  };
  for (let i = 0; i < nodes.length; i++) {
    if (!low[i]) continue;
    const edges = nodes[i].edges;
    for (let j = 0; j < edges.length; j += 2) {
      const next = edges[j];
      if (low[next]) parent[find(next)] = find(i);
    }
  }
  const components = new Map<number, { count: number; minY: number; maxY: number; minX: number; maxX: number; minZ: number; maxZ: number }>();
  for (let i = 0; i < nodes.length; i++) {
    if (!low[i]) continue;
    const id = find(i), p = coords[i];
    const c = components.get(id) ?? { count: 0, minY: Infinity, maxY: -Infinity, minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity };
    c.count++; c.minY = Math.min(c.minY, p.y); c.maxY = Math.max(c.maxY, p.y);
    c.minX = Math.min(c.minX, p.x); c.maxX = Math.max(c.maxX, p.x);
    c.minZ = Math.min(c.minZ, p.z); c.maxZ = Math.max(c.maxZ, p.z);
    components.set(id, c);
  }
  const legCore = new Uint8Array(nodes.length);
  for (let i = 0; i < nodes.length; i++) {
    if (!low[i]) continue;
    const c = components.get(find(i))!;
    const branch = c.count >= 15 && c.minY < 0.065 && !(c.minY > 0.045 && c.minZ < 0.20) && c.maxY - c.minY > 0.025 &&
      c.maxX < 0.40 && c.minX < 0.32 && c.maxZ - c.minZ < 0.20;
    // Include isolated foot tips even when a thin branch has a mesh seam.
    const tip = coords[i].y < 0.035 && coords[i].x > 0.09 && coords[i].x < 0.32;
    if (branch || tip) legCore[i] = 1;
  }
  const centerX = (bounds.min.x + bounds.max.x) * 0.5;
  const coreChain = new Int8Array(nodes.length).fill(-1);
  for (let i = 0; i < nodes.length; i++) {
    if (!legCore[i]) continue;
    const component = components.get(find(i))!;
    const z = (component.minZ + component.maxZ) * 0.5;
    const pair = z > 0.68 ? 0 : z < 0.48 ? 2 : 1;
    coreChain[i] = pair * 2 + (nodes[i].p.x >= centerX ? 0 : 1);
  }
  const legDistance = new Float64Array(nodes.length).fill(Infinity);
  const legOwner = new Uint8Array(nodes.length);
  for (let chain = 0; chain < 6; chain++) {
    const d = distances((_, i) => coreChain[i] === chain);
    for (let i = 0; i < nodes.length; i++) {
      if (d[i] < legDistance[i]) { legDistance[i] = d[i]; legOwner[i] = chain; }
    }
  }
  const mask = new Float32Array(position.count);
  for (let i = 0; i < position.count; i++) {
    const id = vertexNodes[i];
    mask[i] = wingAt[id];
  }
  // The fused meshes sometimes put the upper leg at the same height as the
  // wing hinge. Keep the ventral attachment fixed even if a triangle there
  // looks like a wing in the surface-distance mask.
  const smoothRange = (a: number, b: number, x: number) => {
    const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };
  const legGuard = coords.map((p, i) => {
    const ventral = (1 - smoothRange(0.13, 0.25, p.y))
      * (1 - smoothRange(0.30, 0.38, p.x))
      * smoothRange(0.16, 0.22, p.z) * (1 - smoothRange(0.88, 0.94, p.z));
    const nearLeg = 1 - smoothRange(0.075, 0.15, legDistance[i]);
    return Math.max(ventral, nearLeg);
  });
  // Find reliable membrane faces away from the hinge. The broad wing sheets
  // provide a normal and a surface-distance anchor for their lower edges.
  const sheetSeeds = new Uint8Array(nodes.length);
  const sheetNormals = Array.from({ length: 4 }, () => new Vector3());
  const edgeA = new Vector3(), edgeB = new Vector3(), faceNormal = new Vector3();
  const normalFor = (a: number, b: number, c: number) => {
    edgeA.subVectors(nodes[b].p, nodes[a].p);
    edgeB.subVectors(nodes[c].p, nodes[a].p);
    return faceNormal.crossVectors(edgeA, edgeB);
  };
  for (let i = 0; i + 2 < count; i += 3) {
    const a = vertex(i), b = vertex(i + 1), c = vertex(i + 2);
    const x = (coords[a].x + coords[b].x + coords[c].x) / 3;
    const y = (coords[a].y + coords[b].y + coords[c].y) / 3;
    if (x < 0.24 || y < 0.25 || (wingAt[a] + wingAt[b] + wingAt[c]) / 3 < 0.9 ||
        Math.min(legDistance[a], legDistance[b], legDistance[c]) < 0.08) continue;
    const side = (nodes[a].p.x >= centerX ? 0 : 2) + ((coords[a].z + coords[b].z + coords[c].z) / 3 > 0.56 ? 0 : 1);
    const n = normalFor(a, b, c);
    if (n.x < 0) n.negate();
    sheetNormals[side].add(n);
    sheetSeeds[a] = sheetSeeds[b] = sheetSeeds[c] = 1;
  }
  for (const n of sheetNormals) n.normalize();
  const sheetDistance = distances((_, i) => !!sheetSeeds[i]);
  const sheetUsed = new Uint8Array(nodes.length);
  // Only wing faces may use the wing skeleton. Keep the body and legs rigid.
  const wingUsed = new Uint8Array(nodes.length), fixedUsed = new Uint8Array(nodes.length);
  const legUsed = new Uint8Array(nodes.length), bodyUsed = new Uint8Array(nodes.length);
  const bodyIndices: number[] = [], wingIndices: number[] = [], legIndices: number[] = [];
  const bodyGroups: { start: number; count: number; materialIndex: number }[] = [];
  const wingGroups: typeof bodyGroups = [];
  const legGroups: typeof bodyGroups = [];
  const ranges = source.groups.length ? source.groups : [{ start: 0, count, materialIndex: 0 }];
  for (const range of ranges) {
    const bodyStart = bodyIndices.length, wingStart = wingIndices.length, legStart = legIndices.length;
    const end = Math.min(count, range.start + range.count);
    for (let i = range.start; i + 2 < end; i += 3) {
      const a = index ? index.getX(i) : i;
      const b = index ? index.getX(i + 1) : i + 1;
      const c = index ? index.getX(i + 2) : i + 2;
      const wingScore = (mask[a] + mask[b] + mask[c]) / 3;
      const nearLeg = Math.min(legDistance[vertexNodes[a]], legDistance[vertexNodes[b]], legDistance[vertexNodes[c]]);
      const p = [coords[vertexNodes[a]], coords[vertexNodes[b]], coords[vertexNodes[c]]];
      const cx = (p[0].x + p[1].x + p[2].x) / 3;
      const cy = (p[0].y + p[1].y + p[2].y) / 3;
      const cz = (p[0].z + p[1].z + p[2].z) / 3;
      const nearSheet = Math.min(sheetDistance[vertexNodes[a]], sheetDistance[vertexNodes[b]], sheetDistance[vertexNodes[c]]);
      const side = (nodes[vertexNodes[a]].p.x >= centerX ? 0 : 2) + (cz > 0.56 ? 0 : 1);
      const alignment = Math.abs(normalFor(vertexNodes[a], vertexNodes[b], vertexNodes[c]).normalize().dot(sheetNormals[side]));
      // Recover membrane at the trailing and leading edges where a low
      // spatial height alone would incorrectly classify it as a leg or body.
      const membrane = nearSheet < 0.35 && alignment > 0.65 && cx > 0.045 &&
        cy > 0.055 && cz < 0.95 &&
        !(nearLeg < 0.035 && cy < 0.22 && cx < 0.33) &&
        (nearSheet + 0.003 < nearLeg * 1.15 || cy > 0.14 || cx > 0.30);
      const isLeg = nearLeg < 0.035 && !membrane;
      const highOrOuter = p.reduce((s, v) => s + v.y, 0) / 3 > 0.14 || p.reduce((s, v) => s + v.x, 0) / 3 > 0.36;
      const guard = (legGuard[vertexNodes[a]] + legGuard[vertexNodes[b]] + legGuard[vertexNodes[c]]) / 3;
      const isWing = membrane || (!isLeg && guard < 0.5 && nearLeg > 0.065 && highOrOuter && wingScore > 0.5);
      (isLeg ? legIndices : isWing ? wingIndices : bodyIndices).push(a, b, c);
      const seam = isWing ? wingUsed : fixedUsed;
      seam[vertexNodes[a]] = seam[vertexNodes[b]] = seam[vertexNodes[c]] = 1;
      if (membrane) sheetUsed[vertexNodes[a]] = sheetUsed[vertexNodes[b]] = sheetUsed[vertexNodes[c]] = 1;
      const surface = isLeg ? legUsed : bodyUsed;
      surface[vertexNodes[a]] = surface[vertexNodes[b]] = surface[vertexNodes[c]] = 1;
    }
    if (bodyIndices.length > bodyStart) bodyGroups.push({ start: bodyStart, count: bodyIndices.length - bodyStart, materialIndex: range.materialIndex ?? 0 });
    if (wingIndices.length > wingStart) wingGroups.push({ start: wingStart, count: wingIndices.length - wingStart, materialIndex: range.materialIndex ?? 0 });
    if (legIndices.length > legStart) legGroups.push({ start: legStart, count: legIndices.length - legStart, materialIndex: range.materialIndex ?? 0 });
  }
  const wingEdgeDistance = distances((_, i) => !!wingUsed[i] && !!fixedUsed[i]);
  const hipDistance = distances((_, i) => !!legUsed[i] && !!bodyUsed[i]);
  const maxReach = new Float64Array(6);
  for (let i = 0; i < nodes.length; i++) {
    if (legUsed[i] && Number.isFinite(hipDistance[i])) {
      maxReach[legOwner[i]] = Math.max(maxReach[legOwner[i]], hipDistance[i]);
    }
  }
  const progress = new Float32Array(nodes.length), skin = new Float32Array(nodes.length);
  for (let i = 0; i < nodes.length; i++) {
    if (!legUsed[i]) continue;
    const p = coords[i], d = hipDistance[i], reach = maxReach[legOwner[i]];
    const t = Number.isFinite(d) && reach > 0 ? d / reach : Math.max((p.x - 0.045) / 0.28, (0.15 - p.y) / 0.15);
    progress[i] = Math.max(0, Math.min(1, t));
    const blend = Number.isFinite(d) ? Math.max(0, Math.min(1, d / 0.025)) : 1;
    skin[i] = blend * blend * (3 - 2 * blend);
  }
  const pivots = Array.from({ length: 6 }, () => Array.from({ length: LEG_JOINTS }, () => new Vector3()));
  const weights = Array.from({ length: 6 }, () => new Float64Array(LEG_JOINTS));
  for (let i = 0; i < nodes.length; i++) {
    if (!legUsed[i]) continue;
    const chain = legOwner[i], t = progress[i] * LEG_JOINTS;
    for (let j = 0; j < LEG_JOINTS; j++) {
      const w = Math.max(0, 1 - Math.abs(t - j));
      pivots[chain][j].addScaledVector(nodes[i].p, w);
      weights[chain][j] += w;
    }
  }
  for (let chain = 0; chain < 6; chain++) {
    const side = chain % 2 === 0 ? 1 : -1, z = [0.68, 0.56, 0.44][Math.floor(chain / 2)];
    for (let j = 0; j < LEG_JOINTS; j++) {
      if (weights[chain][j] > 0) pivots[chain][j].multiplyScalar(1 / weights[chain][j]);
      else pivots[chain][j].set(centerX + side * size.x * (0.045 + j * 0.025),
        bounds.min.y + size.y * (0.15 - j * 0.018), bounds.min.z + size.z * z);
    }
  }
  const rigidLeg = new Float32Array(position.count), wingMotion = new Float32Array(position.count);
  const bodyWingMotion = new Float32Array(position.count);
  for (let i = 0; i < position.count; i++) {
    const id = vertexNodes[i];
    // Exclude head and abdomen rotations from the legs.
    const hip = Math.max(0, Math.min(1, (legDistance[id] - 0.045) / 0.020));
    rigidLeg[i] = 1 - hip * hip * (3 - 2 * hip);
    const wingBlend = Math.max(0, Math.min(1, wingEdgeDistance[id] / 0.025));
    // Both the face split and the vertex weight protect the leg attachment.
    // In particular, a shared hinge vertex must never follow a wing bone.
    const influence = Math.max(mask[i] * (1 - legGuard[id]), sheetUsed[id] ? 1 : 0);
    const seamBlend = wingBlend * wingBlend * (3 - 2 * wingBlend);
    // The free membrane moves as a sheet even where its edge touches the
    // body mesh. Only the actual central hinge and leg attachments stay fixed.
    const freeSheet = sheetUsed[id] && !legUsed[id]
      ? smoothRange(0.045, 0.11, coords[id].x) * smoothRange(0.04, 0.12, coords[id].y)
      : 0;
    wingMotion[i] = influence * Math.max(seamBlend, freeSheet);
    if (wingUsed[id] && fixedUsed[id] && !legUsed[id]) bodyWingMotion[i] = wingMotion[i];
  }
  const bodyGeometry = source.clone();
  bodyGeometry.setIndex(bodyIndices);
  bodyGeometry.clearGroups();
  for (const g of bodyGroups) bodyGeometry.addGroup(g.start, g.count, g.materialIndex);
  bodyGeometry.setAttribute("aWingInfluence", new BufferAttribute(bodyWingMotion, 1));
  bodyGeometry.setAttribute("aLegInfluence", new BufferAttribute(rigidLeg, 1));
  bodyGeometry.setAttribute("aLegSkinWeight", new BufferAttribute(new Float32Array(position.count), 1));
  bodyGeometry.setAttribute("aLegChain", new BufferAttribute(Float32Array.from(vertexNodes, (id) => legOwner[id]), 1));
  bodyGeometry.setAttribute("aLegJoint", new BufferAttribute(Float32Array.from(vertexNodes, (id) => Math.min(7, progress[id] * LEG_JOINTS)), 1));
  // Wing motion is confined to the wing mesh and fades at the fixed seam.
  const wingGeometry = new BufferGeometry();
  for (const [name, attr] of Object.entries(bodyGeometry.attributes)) wingGeometry.setAttribute(name, attr);
  wingGeometry.setAttribute("aWingInfluence", new BufferAttribute(wingMotion, 1));
  wingGeometry.setIndex(wingIndices);
  for (const g of wingGroups) wingGeometry.addGroup(g.start, g.count, g.materialIndex);
  const legGeometry = new BufferGeometry();
  for (const [name, attr] of Object.entries(bodyGeometry.attributes)) legGeometry.setAttribute(name, attr);
  legGeometry.setAttribute("aWingInfluence", new BufferAttribute(new Float32Array(position.count), 1));
  legGeometry.setAttribute("aLegSkinWeight", new BufferAttribute(Float32Array.from(vertexNodes, (id) => skin[id]), 1));
  legGeometry.setIndex(legIndices);
  for (const g of legGroups) legGeometry.addGroup(g.start, g.count, g.materialIndex);
  const result = { body: bodyGeometry, wings: wingGeometry, legs: legGeometry, legPivots: pivots };
  variants.set(yawOffset, result);
  return result;
}

export interface ButterflyPose {
  headYaw: number; // rad
  headPitch: number; // rad (+ aşağı eğilme, - yukarı bakma)
  antLPitch: number; // rad
  antLYaw: number; // rad
  antRPitch: number; // rad
  antRYaw: number; // rad
  abdomenPitch: number; // rad
  legTuck: number; // 0 = konma pozu, 1 = uçuşta serbest bacaklar
  legSquash: number; // 0..0.85 yaylı iniş esnemesi
  bodySink: number; // gövde çökme oranı
  wingOpen: number;
  wingFlex: number;
  wingTwist: number;
  legPhysics?: {
    delta: number;
    airflow: Vector3;      // body-local relative air velocity, normalized to scene scale
    acceleration: Vector3; // body-local acceleration, normalized to scene scale
    gravity: Vector3;      // body-local unit gravity direction
  };
}

export interface ButterflyRigInstance {
  root: Group;
  updatePose: (pose: ButterflyPose) => void;
  dispose: () => void;
}

/**
 * Single-mesh butterfly rig with separate wing and leg surface weights.
 *   0: Thorax (kök)
 *   1: Head (Thorax -> Head, rijit kafa, kanat etkisinden %100 izole)
 *   2: AntennaL (Head -> AntennaL)
 *   3: AntennaR (Head -> AntennaR)
 *   4: Abdomen (Thorax -> Abdomen)
 *   5: WingL (Thorax -> WingL)
 *   6: WingR (Thorax -> WingR)
 *   7: WingMidL (WingL -> WingMidL)
 *   8: WingMidR (WingR -> WingMidR)
 *   9: WingTipL (WingMidL -> WingTipL)
 *  10: WingTipR (WingMidR -> WingTipR)
 *  Legs use a separate eight-joint chain for each of the six legs.
 */
export function createButterflyRig(
  gltfScene: Object3D,
  yawOffset: number,
  targetSpan: number,
  maxAnisotropy = 4,
): ButterflyRigInstance {
  // Doku netliği: kelebek kanat/gövde dokularında min(gl max, 4) anizotropi
  const applyAniso = (...maps: Array<Texture | null | undefined>) => {
    for (const tex of maps) {
      if (tex && tex.anisotropy !== maxAnisotropy) {
        tex.anisotropy = maxAnisotropy;
        tex.needsUpdate = true;
      }
    }
  };
  const root = new Group();
  const orient = new Group();
  orient.rotation.y = yawOffset;
  const clone = gltfScene.clone(true);
  orient.add(clone);
  root.add(orient);
  root.updateMatrixWorld(true);

  const rawBox = new Box3().setFromObject(root);
  const rawSize = rawBox.getSize(new Vector3());
  const rawCenter = rawBox.getCenter(new Vector3());
  const maxDim = Math.max(rawSize.x, rawSize.y, rawSize.z, 0.001);
  const scale = targetSpan / maxDim;

  orient.scale.setScalar(scale);
  orient.position.set(
    -rawCenter.x * scale,
    -rawBox.min.y * scale,
    -rawCenter.z * scale,
  );
  root.updateMatrixWorld(true);

  const box = new Box3().setFromObject(root);
  const size = box.getSize(new Vector3());
  const W = Math.max(size.x, 0.0001);
  const H = Math.max(size.y, 0.0001);
  const D = Math.max(size.z, 0.0001);
  const midX = (box.min.x + box.max.x) * 0.5;
  const minY = box.min.y;
  const minZ = box.min.z;

  // Hiyerarşik 12 kemik ağacı (dinlenme pozu)
  const thorax = new Bone();
  thorax.name = "Thorax";
  thorax.position.set(midX, minY + H * 0.3, minZ + D * 0.52);
  // Independent roots share a rest-space origin. Neither wing nor leg joint
  // transforms are inherited by the body skeleton.
  const wingRoot = new Group(), legRoot = new Group();
  wingRoot.name = "WingRig"; legRoot.name = "LegRig";
  wingRoot.position.copy(thorax.position);

  const head = new Bone();
  head.name = "Head";
  head.position.set(0, H * 0.04, D * 0.14);
  thorax.add(head);

  const antL = new Bone();
  antL.name = "AntennaL";
  antL.position.set(W * 0.032, H * 0.08, D * 0.1);
  head.add(antL);

  const antR = new Bone();
  antR.name = "AntennaR";
  antR.position.set(-W * 0.032, H * 0.08, D * 0.1);
  head.add(antR);

  const abdomen = new Bone();
  abdomen.name = "Abdomen";
  abdomen.position.set(0, -H * 0.04, -D * 0.08);
  thorax.add(abdomen);

  const wingL = new Bone();
  wingL.name = "WingL";
  wingL.position.set(W * 0.04, minY + H * 0.2 - thorax.position.y, minZ + D * 0.5 - thorax.position.z);
  wingRoot.add(wingL);

  const wingR = new Bone();
  wingR.name = "WingR";
  wingR.position.set(-W * 0.04, minY + H * 0.2 - thorax.position.y, minZ + D * 0.5 - thorax.position.z);
  wingRoot.add(wingR);

  const wingMidL = new Bone();
  wingMidL.name = "WingMidL";
  wingMidL.position.set(W * 0.14, H * 0.18, -D * 0.05);
  wingL.add(wingMidL);

  const wingMidR = new Bone();
  wingMidR.name = "WingMidR";
  wingMidR.position.set(-W * 0.14, H * 0.18, -D * 0.05);
  wingR.add(wingMidR);

  const wingTipL = new Bone();
  wingTipL.name = "WingTipL";
  wingTipL.position.set(W * 0.12, H * 0.16, -D * 0.04);
  wingMidL.add(wingTipL);

  const wingTipR = new Bone();
  wingTipR.name = "WingTipR";
  wingTipR.position.set(-W * 0.12, H * 0.16, -D * 0.04);
  wingMidR.add(wingTipR);

  const bones: Bone[] = [
    thorax,
    head,
    antL,
    antR,
    abdomen,
    wingL,
    wingR,
    wingMidL,
    wingMidR,
    wingTipL,
    wingTipR,
  ];

  // İskelet uzayını kanonik kutuyla hizalı tutmak için ayrı bir rigGroup içinde güncelle
  const rigGroup = new Group();
  rigGroup.add(thorax, wingRoot, legRoot);
  rigGroup.updateMatrixWorld(true);

  const inverseBindMatrices = bones.map((b) =>
    new Matrix4().copy(b.matrixWorld).invert(),
  );
  const boneMatrices = bones.map(() => new Matrix4());

  const restThoraxPos = thorax.position.clone();
  const clonedMaterialsToDispose: Material[] = [];

  const sourceMeshes: Mesh[] = [];
  clone.traverse((child) => { if (child instanceof Mesh) sourceMeshes.push(child); });
  const first = sourceMeshes[0];
  const pivots = first ? geometryWithWingMask(first.geometry, first.matrixWorld, box, yawOffset).legPivots : [];
  const legs = pivots.map((points, chain) => {
    let parent: Group | Bone = legRoot;
    return points.map((point, joint) => {
      const bone = new Bone();
      bone.name = `Leg${chain}Joint${joint}`;
      bone.position.copy(point);
      if (joint > 0) bone.position.sub(points[joint - 1]);
      parent.add(bone); parent = bone;
      return { bone, angle: new Vector3(), velocity: new Vector3(), pivot: point };
    });
  });
  rigGroup.updateMatrixWorld(true);
  const legJoints = legs.flat();
  const legInverse = legJoints.map(({ bone }) => bone.matrixWorld.clone().invert());
  const legPixels = new Float32Array(Math.max(1, legJoints.length) * 16);
  const legTexture = new DataTexture(legPixels, 4, Math.max(1, legJoints.length), RGBAFormat, FloatType);
  const legMatrix = new Matrix4();
  const force = new Vector3(), lever = new Vector3(), torque = new Vector3(), target = new Vector3();
  let legsInitialized = false;
  for (const child of sourceMeshes) {
    child.castShadow = true;
    child.receiveShadow = false;
    child.frustumCulled = false;

    const toCanonical = new Matrix4().copy(child.matrixWorld);
    const fromCanonical = toCanonical.clone().invert();
    const geometryParts = geometryWithWingMask(child.geometry, toCanonical, box, yawOffset);
    child.geometry = geometryParts.body;

    const srcMaterials = Array.isArray(child.material)
      ? child.material
      : [child.material];

    const buildButterflyMaterial = (mat: Material, isWing: boolean) => {
      let copy: Material;
      if (mat instanceof MeshStandardMaterial) {
        const std = mat;
        const phys = new MeshPhysicalMaterial({
          name: std.name,
          color: std.color.clone(),
          map: std.map,
          normalMap: std.normalMap,
          normalScale: std.normalScale.clone(),
          roughnessMap: std.roughnessMap,
          metalnessMap: std.metalnessMap,
          emissive: std.emissive.clone(),
          emissiveMap: std.emissiveMap,
          emissiveIntensity: std.emissiveIntensity,
          alphaMap: std.alphaMap,
          alphaTest: std.alphaTest,
          transparent: std.transparent,
          opacity: std.opacity,
          side: DoubleSide,
          roughness: isWing
            ? Math.max(0.48, Math.min(std.roughness, 0.72))
            : Math.max(0.66, Math.min(std.roughness, 0.86)),
          metalness: isWing ? 0.04 : 0.02,
          envMapIntensity: isWing ? 0.85 : 0.55,
          sheen: isWing ? 0.45 : 0.55,
          sheenRoughness: isWing ? 0.55 : 0.75,
          sheenColor: new Color(isWing ? "#dce9ff" : "#e8e2d4"),
          iridescence: isWing ? 0.56 : 0,
          iridescenceIOR: 1.38,
          iridescenceThicknessRange: [180, 440],
        });
        copy = phys;
      } else {
        copy = mat.clone();
      }
      if (copy instanceof MeshStandardMaterial) {
        applyAniso(
          copy.map,
          copy.normalMap,
          copy.roughnessMap,
          copy.metalnessMap,
          copy.emissiveMap,
          copy.alphaMap,
        );
      } else {
        applyAniso((copy as { map?: Texture | null }).map);
      }
      clonedMaterialsToDispose.push(copy);

      const sunDir = new Vector3(1.1, 1.8, 0.9).normalize();
      const sunColor = new Color("#ffe6b8");
      const bounceColor = new Color("#8db854");

      copy.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms) => {
        shader.uniforms.uBoneMatrices = { value: boneMatrices };
        shader.uniforms.uLegMatrices = { value: legTexture };
        shader.uniforms.uToCanonical = { value: toCanonical };
        shader.uniforms.uFromCanonical = { value: fromCanonical };
        shader.uniforms.uMidX = { value: midX };
        shader.uniforms.uMinY = { value: minY };
        shader.uniforms.uMinZ = { value: minZ };
        shader.uniforms.uSizeW = { value: W };
        shader.uniforms.uSizeH = { value: H };
        shader.uniforms.uSizeD = { value: D };
        shader.uniforms.uSunDir = { value: sunDir };
        shader.uniforms.uSunColor = { value: sunColor };
        shader.uniforms.uBounceColor = { value: bounceColor };
        shader.uniforms.uIsWing = { value: isWing ? 1.0 : 0.0 };

        shader.vertexShader = shader.vertexShader.replace(
          "#include <common>",
          `#include <common>
uniform mat4 uBoneMatrices[${BONE_COUNT}];
uniform highp sampler2D uLegMatrices;
uniform mat4 uToCanonical;
uniform mat4 uFromCanonical;
uniform float uMidX;
uniform float uMinY;
uniform float uMinZ;
uniform float uSizeW;
uniform float uSizeH;
uniform float uSizeD;
attribute float aWingInfluence;
attribute float aLegInfluence;
attribute float aLegSkinWeight;
attribute float aLegChain;
attribute float aLegJoint;
varying float vWingHinge;
varying vec3 vWorldPos;
varying vec3 vWorldNormal;
varying vec2 vScaleUv;

mat4 legMatrix(int row) {
  return mat4(texelFetch(uLegMatrices, ivec2(0, row), 0),
              texelFetch(uLegMatrices, ivec2(1, row), 0),
              texelFetch(uLegMatrices, ivec2(2, row), 0),
              texelFetch(uLegMatrices, ivec2(3, row), 0));
}
mat4 legSkin() {
  float j = clamp(aLegJoint, 0.0, 7.0);
  int lo = int(floor(j));
  int hi = min(lo + 1, 7);
  int base = int(aLegChain + 0.5) * 8;
  return legMatrix(base + lo) * (1.0 - fract(j)) + legMatrix(base + hi) * fract(j);
}

struct ButterflyWeights {
  float thorax;
  float head;
  float antL;
  float antR;
  float abdomen;
  float wingL;
  float wingR;
  float midL;
  float midR;
  float tipL;
  float tipR;
};

ButterflyWeights calcButterflyWeights(vec3 cPos) {
  float side = cPos.x >= uMidX ? 1.0 : -1.0;
  float isL = side > 0.0 ? 1.0 : 0.0;
  float isR = side < 0.0 ? 1.0 : 0.0;
  // xNorm: 0.0 = gövde ekseni, 0.5 = dış kanat ucu
  float xNorm = abs(cPos.x - uMidX) / uSizeW;
  float yNorm = clamp((cPos.y - uMinY) / uSizeH, 0.0, 1.0);
  float zNorm = clamp((cPos.z - uMinZ) / uSizeD, 0.0, 1.0);

  // Dar ventral bacak maskesi: yalnızca gövde altındaki bacakları yakalar,
  // arka kanatların alt kenarını (zNorm < 0.44 veya xNorm > 0.20) asla çekip uzatmaz.
  float wLegs = clamp(aLegInfluence, 0.0, 1.0);

  // Bacakların kanat kemiklerinden %100 yalıtılması
  float noLeg = 1.0 - wLegs;

  // Antenlere xNorm sınırı: öne uzanan ön kanat uçları antenle birlikte oynamaz
  float antZone = smoothstep(0.74, 0.82, zNorm)
    * smoothstep(0.30, 0.40, yNorm)
    * (1.0 - smoothstep(0.085, 0.145, xNorm))
    * noLeg;
  float wAntL = antZone * isL;
  float wAntR = antZone * isR;

  // Kafa ve gözler: dar orta eksen ve üst yNorm sınırı (ön kanat kökünü serbest bırakır)
  float wHead = smoothstep(0.63, 0.72, zNorm)
    * (1.0 - smoothstep(0.045, 0.082, xNorm))
    * smoothstep(0.18, 0.25, yNorm)
    * (1.0 - smoothstep(0.42, 0.56, yNorm))
    * (1.0 - antZone)
    * noLeg;

  // İnce abdomen (arka kanat iç kenarlarını kilitlemez)
  float wAbdomen = (1.0 - smoothstep(0.36, 0.48, zNorm))
    * (1.0 - smoothstep(0.032, 0.058, xNorm))
    * (1.0 - smoothstep(0.28, 0.38, yNorm))
    * noLeg;

  // Surface-based mask keeps the wing motion off the body and legs.
  float wingMask = clamp(aWingInfluence, 0.0, 1.0);

  float radial = max(smoothstep(0.10, 0.45, xNorm), smoothstep(0.36, 0.88, yNorm));
  float tipFrac = smoothstep(0.76, 0.98, radial);
  float midFrac = smoothstep(0.34, 0.78, radial) * (1.0 - tipFrac);
  float rootFrac = max(0.0, 1.0 - midFrac - tipFrac);

  float wWingL = wingMask * isL * rootFrac;
  float wMidL  = wingMask * isL * midFrac;
  float wTipL  = wingMask * isL * tipFrac;
  float wWingR = wingMask * isR * rootFrac;
  float wMidR  = wingMask * isR * midFrac;
  float wTipR  = wingMask * isR * tipFrac;

  float usedW = wHead + wAntL + wAntR + wAbdomen + wLegs;
  float wThorax = max(0.0, 1.0 - usedW);
  float invSum = (1.0 - wingMask) / max(wThorax + usedW, 0.0001);

  ButterflyWeights bw;
  bw.thorax     = (wThorax + wLegs) * invSum;
  bw.head       = wHead * invSum;
  bw.antL       = wAntL * invSum;
  bw.antR       = wAntR * invSum;
  bw.abdomen    = wAbdomen * invSum;
  bw.wingL      = wWingL;
  bw.wingR      = wWingR;
  bw.midL       = wMidL;
  bw.midR       = wMidR;
  bw.tipL       = wTipL;
  bw.tipR       = wTipR;
  return bw;
}`,
        );

        shader.vertexShader = shader.vertexShader.replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>
vec3 bcPos = (uToCanonical * vec4(position, 1.0)).xyz;
ButterflyWeights bwP = calcButterflyWeights(bcPos);
vec4 p4 = vec4(bcPos, 1.0);
if (aLegSkinWeight > 0.0) p4 = mix(p4, legSkin() * p4, aLegSkinWeight);
vec3 skinned = (
  (uBoneMatrices[0] * p4) * bwP.thorax +
  (uBoneMatrices[1] * p4) * bwP.head +
  (uBoneMatrices[2] * p4) * bwP.antL +
  (uBoneMatrices[3] * p4) * bwP.antR +
  (uBoneMatrices[4] * p4) * bwP.abdomen +
  (uBoneMatrices[5] * p4) * bwP.wingL +
  (uBoneMatrices[6] * p4) * bwP.wingR +
  (uBoneMatrices[7] * p4) * bwP.midL +
  (uBoneMatrices[8] * p4) * bwP.midR +
  (uBoneMatrices[9] * p4) * bwP.tipL +
  (uBoneMatrices[10] * p4) * bwP.tipR
).xyz;
transformed = (uFromCanonical * vec4(skinned, 1.0)).xyz;
vWingHinge = clamp(aWingInfluence, 0.0, 1.0);
vWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
vWorldNormal = normalize(mat3(modelMatrix) * objectNormal);
vScaleUv = vec2((bcPos.x - uMidX) / max(uSizeW, 0.0001), (bcPos.z - uMinZ) / max(uSizeD, 0.0001));`,
        );

        // Pozisyon ve normaller aynı calcButterflyWeights fonksiyonuyla skin edilir
        shader.vertexShader = shader.vertexShader.replace(
          "#include <beginnormal_vertex>",
          `#include <beginnormal_vertex>
vec3 cNormal = normalize(mat3(uToCanonical) * objectNormal);
if (aLegSkinWeight > 0.0) cNormal = normalize(mix(cNormal, mat3(legSkin()) * cNormal, aLegSkinWeight));
vec3 bnPos = (uToCanonical * vec4(position, 1.0)).xyz;
ButterflyWeights bwN = calcButterflyWeights(bnPos);
vec3 skinnedNormal = (
  mat3(uBoneMatrices[0]) * cNormal * bwN.thorax +
  mat3(uBoneMatrices[1]) * cNormal * bwN.head +
  mat3(uBoneMatrices[2]) * cNormal * bwN.antL +
  mat3(uBoneMatrices[3]) * cNormal * bwN.antR +
  mat3(uBoneMatrices[4]) * cNormal * bwN.abdomen +
  mat3(uBoneMatrices[5]) * cNormal * bwN.wingL +
  mat3(uBoneMatrices[6]) * cNormal * bwN.wingR +
  mat3(uBoneMatrices[7]) * cNormal * bwN.midL +
  mat3(uBoneMatrices[8]) * cNormal * bwN.midR +
  mat3(uBoneMatrices[9]) * cNormal * bwN.tipL +
  mat3(uBoneMatrices[10]) * cNormal * bwN.tipR
);
objectNormal = normalize(mat3(uFromCanonical) * skinnedNormal);`,
        );

        shader.fragmentShader = shader.fragmentShader.replace(
          "#include <common>",
          `#include <common>
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uBounceColor;
uniform float uIsWing;
varying float vWingHinge;
varying vec3 vWorldPos;
varying vec3 vWorldNormal;
varying vec2 vScaleUv;`,
        );

        shader.fragmentShader = shader.fragmentShader.replace(
          "#include <roughnessmap_fragment>",
          `#include <roughnessmap_fragment>
float scaleMicro = sin(vScaleUv.x * 180.0) * cos(vScaleUv.y * 180.0) * 0.09;
roughnessFactor = clamp(roughnessFactor + scaleMicro * uIsWing, 0.28, 0.92);`,
        );

        shader.fragmentShader = shader.fragmentShader.replace(
          "#include <lights_fragment_end>",
          `#include <lights_fragment_end>
vec3 bWn = normalize(vWorldNormal);
if (!gl_FrontFacing) bWn = -bWn;

// Gövde-kanat birleşim yerinde yumuşak temas gölgesi (Joint Contact AO)
float wingJointAo = mix(1.0, mix(0.76, 1.0, smoothstep(0.0, 0.24, vWingHinge)), uIsWing);
float bodyJointAo = mix(mix(0.84, 1.0, smoothstep(0.0, 0.18, abs(vScaleUv.x))), 1.0, uIsWing);
float jointAo = wingJointAo * bodyJointAo;
reflectedLight.directDiffuse *= jointAo;
reflectedLight.indirectDiffuse *= jointAo;

// Çimen ve çiçeklerden yansıyan sıcak dolaylı aydınlatma (GI Meadow Bounce)
float downBounce = clamp(-bWn.y * 0.55 + 0.45, 0.0, 1.0);
reflectedLight.indirectDiffuse += diffuseColor.rgb * uBounceColor * (0.12 + 0.34 * downBounce);

// İnce kanat zarı için arkadan gelen ışık geçirgenliği (Subsurface Scattering / Translucency)
if (uIsWing > 0.5) {
  vec3 vDir = normalize(cameraPosition - vWorldPos);
  vec3 lDir = normalize(uSunDir);
  float backScatter = pow(clamp(dot(vDir, -lDir + bWn * 0.32), 0.0, 1.0), 2.5);
  float wrapSss = clamp(dot(-bWn, lDir) * 0.5 + 0.5, 0.0, 1.0);
  float thinMembrane = smoothstep(0.06, 0.44, vWingHinge);
  reflectedLight.directDiffuse += diffuseColor.rgb * uSunColor * (backScatter * 0.78 + wrapSss * 0.22) * thinMembrane;
}`,
        );
      };

      copy.customProgramCacheKey = () =>
        isWing ? "kanat-rig-wings-v16" : "kanat-rig-body-v16";
      copy.needsUpdate = true;
      return copy;
    };

    const bodyMaterials = srcMaterials.map((mat) => buildButterflyMaterial(mat, false));
    const wingMaterials = srcMaterials.map((mat) => buildButterflyMaterial(mat, true));

    child.material = Array.isArray(child.material)
      ? bodyMaterials
      : bodyMaterials[0];
    for (const [name, geometry] of [["Wings", geometryParts.wings], ["Legs", geometryParts.legs]] as const) {
      if (!geometry.getIndex()?.count) continue;
      const matsForPart = name === "Wings" ? wingMaterials : bodyMaterials;
      const part = new Mesh(geometry, Array.isArray(child.material) ? matsForPart : matsForPart[0]);
      part.name = `${child.name || "Butterfly"}_${name}`;
      part.position.copy(child.position);
      part.quaternion.copy(child.quaternion);
      part.scale.copy(child.scale);
      part.matrix.copy(child.matrix);
      part.matrixAutoUpdate = child.matrixAutoUpdate;
      part.castShadow = child.castShadow;
      part.receiveShadow = false;
      part.frustumCulled = false;
      child.parent?.add(part);
    }
  }

  const updatePose = (pose: ButterflyPose) => {
    const legHeight = H * 0.21;
    const sinkY = Math.min(Math.max(0, pose.bodySink) * H, legHeight * 0.35);

    // 0: Thorax (yumuşak gövde nefes/çökme hareketi)
    thorax.position.set(
      restThoraxPos.x,
      restThoraxPos.y - sinkY,
      restThoraxPos.z,
    );
    // Wing root follows the thorax; the leg rig is skinned in canonical space.
    wingRoot.position.copy(thorax.position);

    // 1: Head (rijit kafa dönüşü & eğilmesi)
    head.rotation.set(pose.headPitch, pose.headYaw, 0, "YXZ");

    // 2 & 3: Bağımsız sol/sağ anten hareketleri
    antL.rotation.set(pose.antLPitch, pose.antLYaw, 0, "YXZ");
    antR.rotation.set(pose.antRPitch, pose.antRYaw, 0, "YXZ");

    // 4: Abdomen (denge & nefes alma)
    abdomen.rotation.set(pose.abdomenPitch, 0, 0);

    // Restore the original driven wing flap and its spanwise flex.
    wingL.rotation.set(0, 0, -pose.wingOpen);
    wingR.rotation.set(0, 0, pose.wingOpen);
    const flex = Math.max(-0.10, Math.min(0.10, pose.wingFlex));
    const twist = Math.max(-0.08, Math.min(0.08, pose.wingTwist));
    wingMidL.rotation.set(twist * 0.35, 0, -flex * 0.4);
    wingMidR.rotation.set(twist * 0.35, 0, flex * 0.4);
    wingTipL.rotation.set(twist, 0, -flex);
    wingTipR.rotation.set(twist, 0, flex);

    // Each leg has its own eight-joint chain. Air, gravity and body acceleration
    // drive damped joints independently of all wing rotations.
    const tuck = Math.max(0, Math.min(1, pose.legTuck));
    const compression = Math.max(0, Math.min(0.65, pose.legSquash)) * (1 - tuck);
    const physics = pose.legPhysics;
    const dt = Math.max(0, Math.min(0.06, physics?.delta ?? 0));
    const steps = Math.max(1, Math.ceil(dt * 120)), h = dt / steps;
    const flight = tuck * tuck * (3 - 2 * tuck);
    if (physics) {
      // Airflow is wind minus body velocity in body space. Drag therefore
      // trails forward flight and pushes the legs forward in backward flight.
      force.copy(physics.airflow).multiplyScalar(0.8 + physics.airflow.length() * 2.2)
        .addScaledVector(physics.gravity, 0.10)
        .addScaledVector(physics.acceleration, -0.65);
    } else force.set(0, 0, 0);
    for (let chain = 0; chain < legs.length; chain++) {
      const side = chain % 2 === 0 ? 1 : -1, pair = Math.floor(chain / 2);
      const joints = legs[chain], tip = joints[LEG_JOINTS - 1].pivot;
      for (let j = 0; j < joints.length; j++) {
        const { bone, angle, velocity, pivot } = joints[j];
        // The bind pose is the resting perch pose. During flight the joints
        // hang loosely around it rather than actively folding toward the body.
        target.set((j === 0 ? 0.12 : j === 2 ? -0.20 : j === 7 ? 0.08 : 0) * compression,
          0, side * (j === 0 ? 0.06 * compression : 0));
        lever.copy(tip).sub(pivot).normalize();
        if (lever.lengthSq() < 0.001) lever.set(side * 0.35, -0.9, (1 - pair) * 0.15).normalize();
        // The root takes most of the swing; distal joints follow with less bend.
        torque.crossVectors(lever, force).multiplyScalar(flight);
        if (!legsInitialized) angle.copy(target);
        const stiffness = (4.5 + j * 2.0) * flight + (42 + j * 2) * (1 - flight);
        const damping = (1.8 + j * 0.3) * flight + 11 * (1 - flight);
        const response = 5.5 / (1 + j * 0.8);
        for (let k = 0; k < steps; k++) {
          velocity.addScaledVector(torque, response * h)
            .addScaledVector(target, stiffness * h)
            .addScaledVector(angle, -stiffness * h)
            .multiplyScalar(Math.exp(-damping * h))
            .clampLength(0, 3.5);
          angle.addScaledVector(velocity, h);
        }
        // Limit passive deflection while retaining the landing pose.
        const limit = (0.65 - j * 0.075) * flight + 0.65 * (1 - flight);
        lever.copy(angle).sub(target);
        if (lever.length() > limit) {
          lever.setLength(limit);
          angle.copy(target).add(lever);
          const outward = velocity.dot(lever);
          if (outward > 0) velocity.addScaledVector(lever, -outward / (limit * limit));
        }
        bone.rotation.set(angle.x, angle.y, angle.z);
      }
    }
    legsInitialized = true;

    rigGroup.updateMatrixWorld(true);
    for (let i = 0; i < BONE_COUNT; i++) {
      boneMatrices[i].multiplyMatrices(
        bones[i].matrixWorld,
        inverseBindMatrices[i],
      );
    }
    for (let i = 0; i < legJoints.length; i++) {
      legMatrix.multiplyMatrices(legJoints[i].bone.matrixWorld, legInverse[i]).toArray(legPixels, i * 16);
    }
    legTexture.needsUpdate = true;
  };

  // İlk dinlenme pozunu uygula (0.0 = doğal ~38° açık V bind pozu)
  updatePose({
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
    wingOpen: 0,
    wingFlex: 0,
    wingTwist: 0,
  });

  const dispose = () => {
    legTexture.dispose();
    for (const mat of clonedMaterialsToDispose) mat.dispose();
  };

  return { root, updatePose, dispose };
}
