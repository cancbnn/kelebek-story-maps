import {
  Box3, BufferGeometry, InstancedMesh, Line3, Material, Matrix4, Mesh, Object3D, Ray,
  Texture, Vector2, Vector3,
} from "three";
import { ExtendedTriangle, MeshBVH } from "three-mesh-bvh";

// Bounds only select candidates. Every contact is tested against the transformed
// triangles of the rendered geometry, including non-uniform scale.
interface Entry {
  mesh: Mesh;
  bounds: Box3;
  matrix: Matrix4;
  dynamicRoot?: Object3D;
}
// Sayısal hücre anahtarı: kare başına string şablonu ayırmadan O(1) hücre araması
const cellKey = (ix: number, iz: number) => (ix + 65536) * 131072 + (iz + 65536);
const SCENE_UP = new Vector3(0, 1, 0);
const trees = new WeakMap<BufferGeometry, MeshBVH>();
const groundTransforms = new WeakMap<Mesh, { world: Matrix4; inverse: Matrix4; bounds: Box3 }>();
const groundIndex = new WeakMap<Object3D[], { cells: Map<number, Mesh[]>; large: Mesh[] }>();
const alphaImages = new WeakMap<Texture, { data: Uint8ClampedArray; width: number; height: number } | null>();
function texturePixel(texture: Texture, uv: Vector2, channel: number): number {
  let image = alphaImages.get(texture);
  if (image === undefined) {
    image = null;
    try {
      const source = texture.image as CanvasImageSource & { width: number; height: number };
      if (source?.width && source?.height && typeof document !== "undefined") {
        const canvas = document.createElement("canvas");
        canvas.width = source.width; canvas.height = source.height;
        const context = canvas.getContext("2d", { willReadFrequently: true });
        if (context) {
          context.drawImage(source, 0, 0);
          image = { data: context.getImageData(0, 0, canvas.width, canvas.height).data,
            width: canvas.width, height: canvas.height };
        }
      }
    } catch { /* Unreadable textures retain their geometric collision surface. */ }
    alphaImages.set(texture, image);
  }
  if (!image) return 1;
  if (texture.matrixAutoUpdate) texture.updateMatrix();
  texture.transformUv(uv);
  const x = Math.max(0, Math.min(image.width - 1, Math.floor(uv.x * image.width)));
  const y = Math.max(0, Math.min(image.height - 1, Math.floor(uv.y * image.height)));
  return image.data[(y * image.width + x) * 4 + channel] / 255;
}
function treeFor(geometry: BufferGeometry) {
  let tree = trees.get(geometry);
  if (!tree) {
    // Keep the render index and material groups unchanged.
    const options = { indirect: true, maxLeafTris: 12 };
    tree = new MeshBVH(geometry, options);
    trees.set(geometry, tree);
  }
  return tree;
}

// Ground meshes are static after the forest is placed. Query the rendered
// triangles instead of relying on the coarser navigation height grid.
const groundRay = new Ray();
const groundHit = new Vector3();
const groundNodeBounds = new Box3();
// shapecast geri çağrıları modül düzeyinde tutulur; böylece her sorguda closure/nesne ayırılmez
let groundHeightAcc = -Infinity;
let groundWorldScratch: Matrix4 = new Matrix4();
const groundShapeCallbacks = {
  intersectsBounds: (box: Box3) =>
    groundRay.intersectsBox(groundNodeBounds.copy(box).expandByScalar(1e-5)),
  intersectsTriangle: (tri: ExtendedTriangle) => {
    if (groundRay.intersectTriangle(tri.a, tri.b, tri.c, false, groundHit)) {
      groundHeightAcc = Math.max(groundHeightAcc, groundHit.applyMatrix4(groundWorldScratch).y);
    }
    return false;
  },
};
export function sampleGroundHeight(meshes: Object3D[], x: number, z: number, fallback: number) {
  let index = groundIndex.get(meshes);
  if (!index) {
    index = { cells: new Map(), large: [] };
    for (const object of meshes) {
      if (!(object instanceof Mesh) || !object.visible) continue;
      const geometry = object.geometry;
      if (!geometry.boundingBox) geometry.computeBoundingBox();
      if (!geometry.boundingBox) continue;
      const world = object.matrixWorld.clone();
      const bounds = geometry.boundingBox.clone().applyMatrix4(world);
      groundTransforms.set(object, { world, inverse: world.clone().invert(), bounds });
      const x0 = Math.floor(bounds.min.x / 4), x1 = Math.floor(bounds.max.x / 4);
      const z0 = Math.floor(bounds.min.z / 4), z1 = Math.floor(bounds.max.z / 4);
      if ((x1 - x0 + 1) * (z1 - z0 + 1) > 256) { index.large.push(object); continue; }
      for (let ix = x0; ix <= x1; ix++) for (let iz = z0; iz <= z1; iz++) {
        const key = cellKey(ix, iz);
        const cell = index.cells.get(key);
        if (cell) cell.push(object);
        else index.cells.set(key, [object]);
      }
    }
    groundIndex.set(meshes, index);
  }
  // Sıcak yol: spread (...) veya boş dizi ayırmadan büyük + hücre listelerini tek döngüde gez
  groundHeightAcc = -Infinity;
  const large = index.large;
  const largeCount = large.length;
  const cell = index.cells.get(cellKey(Math.floor(x / 4), Math.floor(z / 4)));
  const cellCount = cell ? cell.length : 0;
  for (let i = 0; i < largeCount + cellCount; i++) {
    const object = i < largeCount ? large[i] : cell![i - largeCount];
    const transform = groundTransforms.get(object)!;
    const { bounds, world, inverse } = transform;
    if (x < bounds.min.x || x > bounds.max.x || z < bounds.min.z || z > bounds.max.z) continue;
    groundRay.origin.set(x, bounds.max.y + 1, z);
    groundRay.direction.set(0, -1, 0);
    groundRay.applyMatrix4(inverse);
    // Flat terrain nodes can have zero thickness. Expand their local bounds
    // slightly to avoid missing a rotated surface through floating-point error.
    groundWorldScratch = world;
    treeFor(object.geometry).shapecast(groundShapeCallbacks);
  }
  return Number.isFinite(groundHeightAcc) ? groundHeightAcc : fallback;
}

export class SceneColliders {
  private cells = new Map<number, Set<Entry>>();
  private large = new Set<Entry>();
  private readonly cellSize = 2;
  private readonly queryBox = new Box3();
  private readonly worldBox = new Box3();
  private readonly triangle = new ExtendedTriangle();
  private readonly ray = new Ray();
  private readonly segment = new Line3();
  private readonly direction = new Vector3();
  private readonly rayDirection = new Vector3();
  private readonly rayPoint = new Vector3();
  private readonly triPoint = new Vector3();
  private readonly segPoint = new Vector3();
  private readonly sample = new Vector3();
  private readonly nearest = new Vector3();
  private readonly normal = new Vector3();
  private readonly bestNormal = new Vector3();
  private readonly bary = new Vector3();
  private readonly uv = new Vector2();
  private readonly candidates = new Set<Entry>();
  private readonly updatedRoots = new Set<Object3D>();

  // sweep() sonucu: her çağrıda { fraction, normal, depth } nesnesi ayırmamak için alanlarda tutulur
  private hitFraction = 1;
  private hitDepth = 0;
  private sweepEntry: Entry | null = null;
  private sweepStart = new Vector3();
  private sweepRadius = 0;
  private sweepLength = 0;
  private sweepBest = 1;
  private sweepDepth = 0;

  // move() / steer() / clearDistance() için yeniden kullanılan geçici vektörler
  private readonly moveCurrent = new Vector3();
  private readonly moveGoal = new Vector3();
  private readonly moveRemaining = new Vector3();
  private readonly steerEnd = new Vector3();
  private readonly steerTangent = new Vector3();

  private sampleTriangleUv(
    geometry: BufferGeometry,
    texture: Texture,
    channel: number,
    triangleIndex: number,
    index: ReturnType<BufferGeometry["getIndex"]>,
  ): number {
    const attr = geometry.getAttribute(texture.channel === 0 ? "uv" : `uv${texture.channel}`);
    if (!attr) return 1;
    this.uv.set(0, 0);
    for (let i = 0; i < 3; i++) {
      const v = index ? index.getX(triangleIndex * 3 + i) : triangleIndex * 3 + i;
      const weight = this.bary.getComponent(i);
      this.uv.x += attr.getX(v) * weight;
      this.uv.y += attr.getY(v) * weight;
    }
    return texturePixel(texture, this.uv, channel);
  }

  private opaqueAt(mesh: Mesh, triangleIndex: number, point: Vector3): boolean {
    const geometry = mesh.geometry;
    let material: Material | undefined;
    if (Array.isArray(mesh.material)) {
      const groups = geometry.groups;
      let materialIndex = 0;
      const triStart = triangleIndex * 3;
      for (let g = 0; g < groups.length; g++) {
        const group = groups[g];
        if (triStart >= group.start && triStart < group.start + group.count) {
          materialIndex = group.materialIndex ?? 0;
          break;
        }
      }
      material = mesh.material[materialIndex];
    } else material = mesh.material;
    if (!material || !material.visible || material.opacity <= 0) return false;
    const surface = material as Material & { map?: Texture | null; alphaMap?: Texture | null };
    const threshold = material.alphaTest || (material.transparent ? 0.15 : 0);
    if (!threshold || (!surface.map && !surface.alphaMap)) return true;
    const index = geometry.getIndex();
    this.triangle.getBarycoord(point, this.bary);
    let alpha = material.opacity;
    if (surface.map) alpha *= this.sampleTriangleUv(geometry, surface.map, 3, triangleIndex, index);
    if (surface.alphaMap) alpha *= this.sampleTriangleUv(geometry, surface.alphaMap, 1, triangleIndex, index);
    return alpha >= threshold;
  }

  private keys(box: Box3): number[] | null {
    const s = this.cellSize;
    const x0 = Math.floor(box.min.x / s), x1 = Math.floor(box.max.x / s);
    const z0 = Math.floor(box.min.z / s), z1 = Math.floor(box.max.z / s);
    if ((x1 - x0 + 1) * (z1 - z0 + 1) > 256) return null;
    const keys: number[] = [];
    for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) keys.push(cellKey(x, z));
    return keys;
  }

  // Register only environment roots. The butterfly, lights and screen effects
  // are never registered. Moving plant roots retain a conservative broad phase.
  addTree(root: Object3D, dynamic = false): () => void {
    root.updateWorldMatrix(true, true);
    const entries: { entry: Entry; keys: number[] | null }[] = [];
    const instance = new Matrix4();
    const origin = new Vector3().setFromMatrixPosition(root.matrixWorld);
    root.traverseVisible((object) => {
      if (!(object instanceof Mesh) || !object.geometry.getAttribute("position")) return;
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      if (!materials.some((material) => material.visible && material.opacity > 0)) return;
      const geometry = object.geometry;
      if (!geometry.boundingBox) geometry.computeBoundingBox();
      if (!geometry.boundingBox || geometry.boundingBox.isEmpty()) return;
      const count = object instanceof InstancedMesh ? object.count : 1;
      for (let i = 0; i < count; i++) {
        const matrix = object.matrixWorld.clone();
        if (object instanceof InstancedMesh) {
          object.getMatrixAt(i, instance);
          matrix.multiply(instance);
        }
        const bounds = geometry.boundingBox.clone().applyMatrix4(matrix);
        if (dynamic) {
          // Plants rotate, compress and shift slightly around their base.
          const center = bounds.getCenter(new Vector3());
          const radius = (bounds.getSize(new Vector3()).length() * 0.5 + center.distanceTo(origin)) * 1.6 + 0.06;
          bounds.set(origin.clone().addScalar(-radius), origin.clone().addScalar(radius));
        }
        const entry: Entry = { mesh: object, bounds, matrix, dynamicRoot: dynamic ? root : undefined };
        const keys = this.keys(bounds);
        entries.push({ entry, keys });
        if (!keys) this.large.add(entry);
        else for (const key of keys) {
          let cell = this.cells.get(key);
          if (!cell) { cell = new Set(); this.cells.set(key, cell); }
          cell.add(entry);
        }
      }
    });
    return () => {
      for (const { entry, keys } of entries) {
        if (!keys) this.large.delete(entry);
        else for (const key of keys) {
          const cell = this.cells.get(key);
          cell?.delete(entry);
          if (cell?.size === 0) this.cells.delete(key);
        }
      }
    };
  }

  // shapecast geri çağrıları örnek başına closure ayırmamak için sınıf alanında tutulur.
  // Aktif aday `sweepEntry`, sınırlar ise `sweep*` alanlarından okunur.
  private readonly sweepCallbacks = {
    intersectsBounds: (box: Box3) => {
      const entry = this.sweepEntry;
      if (!entry) return false;
      this.worldBox.copy(box).applyMatrix4(entry.matrix);
      return this.worldBox.intersectsBox(this.queryBox);
    },
    intersectsTriangle: (local: ExtendedTriangle, triangleIndex: number) => {
      const entry = this.sweepEntry;
      if (!entry) return false;
      const start = this.sweepStart;
      const radius = this.sweepRadius;
      const length = this.sweepLength;
      const tri = this.triangle;
      tri.a.copy(local.a).applyMatrix4(entry.matrix);
      tri.b.copy(local.b).applyMatrix4(entry.matrix);
      tri.c.copy(local.c).applyMatrix4(entry.matrix);
      const crossing = this.ray.intersectTriangle(tri.a, tri.b, tri.c, false, this.rayPoint);
      let closest: number;
      if (crossing && crossing.distanceToSquared(start) <= length * length) {
        this.segPoint.copy(crossing);
        closest = 0;
      } else {
        closest = tri.closestPointToSegment(this.segment, this.triPoint, this.segPoint);
      }
      if (closest > radius) return false;
      const closestT = Math.max(0, Math.min(1, this.sample.subVectors(this.segPoint, start).dot(this.direction) / (length * length)));
      tri.closestPointToPoint(start, this.nearest);
      const initialDistance = this.nearest.distanceTo(start);
      let t = 0;
      if (initialDistance > radius) {
        // Distance to a triangle is convex along a segment. Find first
        // contact before the closest point, including thin surfaces.
        let lo = 0, hi = closestT;
        for (let k = 0; k < 16; k++) {
          const mid = (lo + hi) * 0.5;
          this.sample.copy(start).addScaledVector(this.direction, mid);
          tri.closestPointToPoint(this.sample, this.nearest);
          if (this.nearest.distanceToSquared(this.sample) <= radius * radius) hi = mid;
          else lo = mid;
        }
        t = hi;
      }
      if (t >= this.sweepBest) return false;
      this.sample.copy(start).addScaledVector(this.direction, t);
      tri.closestPointToPoint(this.sample, this.nearest);
      if (!this.opaqueAt(entry.mesh, triangleIndex, this.nearest)) return false;
      this.normal.subVectors(this.sample, this.nearest);
      const distance = this.normal.length();
      if (distance > 1e-8) this.normal.divideScalar(distance);
      else {
        tri.getNormal(this.normal);
        if (this.normal.dot(this.direction) > 0) this.normal.negate();
      }
      if (t === 0 && this.normal.dot(this.direction) >= -1e-7) return false;
      this.sweepBest = t;
      this.sweepDepth = t === 0 ? Math.max(0, radius - distance) : 0;
      this.bestNormal.copy(this.normal);
      return false;
    },
  };

  // Sonuç alanlara yazılır (hitFraction / hitDepth / bestNormal); başarıda true döner.
  private sweep(start: Vector3, end: Vector3, radius: number): boolean {
    this.queryBox.makeEmpty().expandByPoint(start).expandByPoint(end).expandByScalar(radius + 0.0002);
    this.candidates.clear();
    this.updatedRoots.clear();
    for (const entry of this.large) if (entry.bounds.intersectsBox(this.queryBox)) this.candidates.add(entry);
    const keys = this.keys(this.queryBox);
    if (keys) for (const key of keys) {
      const cell = this.cells.get(key);
      if (cell) for (const entry of cell) if (entry.bounds.intersectsBox(this.queryBox)) this.candidates.add(entry);
    }
    else for (const cell of this.cells.values()) for (const entry of cell) {
      if (entry.bounds.intersectsBox(this.queryBox)) this.candidates.add(entry);
    }
    this.direction.subVectors(end, start);
    const length = this.direction.length();
    if (length < 1e-8) return false;
    this.rayDirection.copy(this.direction).divideScalar(length);
    this.ray.set(start, this.rayDirection);
    this.segment.set(start, end);
    this.sweepStart.copy(start);
    this.sweepRadius = radius;
    this.sweepLength = length;
    this.sweepBest = 1 + 1e-6;
    this.sweepDepth = 0;
    for (const entry of this.candidates) {
      if (entry.dynamicRoot) {
        if (!this.updatedRoots.has(entry.dynamicRoot)) {
          entry.dynamicRoot.updateWorldMatrix(true, true);
          this.updatedRoots.add(entry.dynamicRoot);
        }
        entry.matrix.copy(entry.mesh.matrixWorld);
      }
      const tree = treeFor(entry.mesh.geometry);
      this.sweepEntry = entry;
      tree.shapecast(this.sweepCallbacks);
    }
    this.sweepEntry = null;
    if (this.sweepBest <= 1) {
      this.hitFraction = this.sweepBest;
      this.hitDepth = this.sweepDepth;
      return true;
    }
    return false;
  }

  // Sweep a point with a small clearance and slide along actual surfaces.
  // The clearance is a movement tolerance, not a butterfly collider.
  move(start: Vector3, desired: Vector3, radius: number, out: Vector3) {
    const current = this.moveCurrent.copy(start);
    const goal = this.moveGoal.copy(desired);
    const remaining = this.moveRemaining;
    for (let i = 0; i < 4; i++) {
      remaining.subVectors(goal, current);
      const length = remaining.length();
      if (length < 1e-7) break;
      if (!this.sweep(current, goal, radius)) { current.copy(goal); break; }
      const hit = this.bestNormal;
      const t = Math.max(0, this.hitFraction - 0.0001 / length);
      current.addScaledVector(remaining, t).addScaledVector(hit, this.hitDepth + 0.0001);
      remaining.subVectors(goal, current);
      const inward = remaining.dot(hit);
      if (inward < 0) remaining.addScaledVector(hit, -inward);
      goal.copy(current).add(remaining);
    }
    return out.copy(current);
  }

  steer(position: Vector3, direction: Vector3, side = 1, radius = 0.035) {
    if (direction.lengthSq() < 1e-8) return;
    const end = this.steerEnd.copy(position).addScaledVector(direction, 0.32);
    if (!this.sweep(position, end, radius)) return;
    const hit = this.bestNormal;
    const inward = direction.dot(hit);
    if (inward < 0) direction.addScaledVector(hit, -inward);
    // Follow the surface to one side even on a head-on approach. Merely
    // projecting onto the normal leaves the flight stuck in front of walls.
    const tangent = this.steerTangent.crossVectors(hit, SCENE_UP);
    if (tangent.lengthSq() < 0.01) tangent.set(side, 0, 0);
    else tangent.normalize().multiplyScalar(side);
    direction.addScaledVector(tangent, 0.75 * (1 - this.hitFraction) + 0.2)
      .addScaledVector(hit, 0.35 * (1 - this.hitFraction) + 0.08).normalize();
  }

  clearDistance(start: Vector3, end: Vector3, radius: number) {
    const distance = start.distanceTo(end);
    return this.sweep(start, end, radius) ? distance * this.hitFraction : distance;
  }
}
