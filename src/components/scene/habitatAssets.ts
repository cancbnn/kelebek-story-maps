import { useGLTF, useTexture } from "@react-three/drei";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import type { Habitat } from "@/data";
import {
  type BufferGeometry,
  DoubleSide,
  LoadingManager,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  TextureLoader,
  Vector3,
} from "three";

const BASE = import.meta.env.BASE_URL;
export const FOREST_ENVIRONMENT_URL = `${BASE}models/environments/update_dirt_road_through_forest.glb`;
export const MOUNTAIN_PANORAMA_URL = `${BASE}textures/mountain-panorama.jpg`;
export const ENVIRONMENT_HDRI_URL = `${BASE}textures/forest_slope_1k.hdr`;
export const SOIL_TEXTURE_URLS = [
  `${BASE}models/nature/surfaces/brown_mud_02_diff_4k.jpg`,
  `${BASE}models/nature/surfaces/brown_mud_02_nor_gl_2k.jpg`,
  `${BASE}models/nature/surfaces/brown_mud_02_rough_2k.jpg`,
  `${BASE}models/nature/surfaces/brown_mud_02_disp_2k.png`,
];

export const GRASS_SURFACE_URLS = [
  `${BASE}models/nature/surfaces/grass_ground_diff_1k.jpg`,
  `${BASE}models/nature/surfaces/grass_ground_nor_gl_1k.jpg`,
  `${BASE}models/nature/surfaces/grass_ground_rough_1k.jpg`,
];

export const FOREST_FLOOR_URLS = [
  `${BASE}models/nature/surfaces/forest_ground_04_diff_1k.jpg`,
  `${BASE}models/nature/surfaces/forest_ground_04_nor_gl_1k.jpg`,
  `${BASE}models/nature/surfaces/forest_ground_04_rough_1k.jpg`,
];

export const BARK_TEXTURE_URLS = [
  `${BASE}models/nature/fir_sapling/textures/fir_sapling_branches_diff_1k.jpg`,
  `${BASE}models/nature/fir_sapling/textures/fir_sapling_branches_nor_gl_1k.jpg`,
  `${BASE}models/nature/fir_sapling/textures/fir_sapling_branches_arm_1k.jpg`,
];

export const GRASS_URLS = {
  carpet: `${BASE}models/flora-50/realistic_grass_carpet.glb`,
  bermuda: `${BASE}models/flora-50/grass_bermuda_01.glb`,
  medium: `${BASE}models/flora-50/grass_medium_01.glb`,
} as const;

export const FERN_URL = `${BASE}models/flora-50/fern_02.glb`;

export const WOODLAND_URLS = {
  heroTrees: [
    `${BASE}models/woodland-hp/fir_tree_hp.glb`,
    `${BASE}models/woodland-hp/pine_tree_hp.glb`,
    `${BASE}models/woodland-hp/broadleaf_tree_a_hp.glb`,
    `${BASE}models/woodland-hp/broadleaf_tree_b_hp.glb`,
  ],
  lodTrees: [
    `${BASE}models/woodland-hp/fir_tree_lod.glb`,
    `${BASE}models/woodland-hp/pine_tree_lod.glb`,
    `${BASE}models/woodland-hp/broadleaf_tree_lod.glb`,
  ],
  shrubs: [
    `${BASE}models/woodland-hp/shrub_02_hp.glb`,
    `${BASE}models/woodland-hp/shrub_03_hp.glb`,
    `${BASE}models/woodland-hp/shrub_04_hp.glb`,
  ],
  branches: `${BASE}models/woodland-hp/dry_branches_hp.glb`,
} as const;

export interface FlowerSpeciesSpec {
  id: string;
  name: string;
  url: string;
  minHeight: number;
  maxHeight: number;
  maxFootprint: number;
  source: "polyhaven" | "mintgg";
}

export const FLOWER_SPECIES_50: readonly FlowerSpeciesSpec[] = [
  // 9 Poly Haven CC0 photorealistic wildflowers with official Alpha/opacity PNG cutouts (core batch)
  { id: "flower_gazania", name: "Gazanya", url: `${BASE}models/flora-50/flowers/flower_gazania.glb`, minHeight: 0.14, maxHeight: 0.25, maxFootprint: 0.18, source: "polyhaven" },
  { id: "flower_ursinia", name: "Ursinya", url: `${BASE}models/flora-50/flowers/flower_ursinia.glb`, minHeight: 0.14, maxHeight: 0.24, maxFootprint: 0.18, source: "polyhaven" },
  { id: "periwinkle_plant", name: "Cezayir Menekşesi", url: `${BASE}models/flora-50/flowers/periwinkle_plant.glb`, minHeight: 0.14, maxHeight: 0.23, maxFootprint: 0.18, source: "polyhaven" },
  { id: "flower_empodium", name: "Empodyum", url: `${BASE}models/flora-50/flowers/flower_empodium.glb`, minHeight: 0.1, maxHeight: 0.18, maxFootprint: 0.16, source: "polyhaven" },
  { id: "celandine_01", name: "Kırlangıçotu", url: `${BASE}models/flora-50/flowers/celandine_01.glb`, minHeight: 0.13, maxHeight: 0.23, maxFootprint: 0.18, source: "polyhaven" },
  { id: "dandelion_01", name: "Karahindiba", url: `${BASE}models/flora-50/flowers/dandelion_01.glb`, minHeight: 0.13, maxHeight: 0.24, maxFootprint: 0.19, source: "polyhaven" },
  { id: "flower_heliophila", name: "Heliofila", url: `${BASE}models/flora-50/flowers/flower_heliophila.glb`, minHeight: 0.16, maxHeight: 0.28, maxFootprint: 0.18, source: "polyhaven" },
  { id: "flower_stinkkruid", name: "Sarı Kır Papatyası", url: `${BASE}models/flora-50/flowers/flower_stinkkruid.glb`, minHeight: 0.16, maxHeight: 0.28, maxFootprint: 0.19, source: "polyhaven" },
  { id: "shrub_sorrel_01", name: "Ekşiyonca", url: `${BASE}models/flora-50/flowers/shrub_sorrel_01.glb`, minHeight: 0.14, maxHeight: 0.24, maxFootprint: 0.19, source: "polyhaven" },
  // 41 Curated Realistic Stem-Grounded CC0 Wildflowers (mintdotgg/free-3d-models)
  { id: "blue-cornflower", name: "Mavi Peygamber Çiçeği", url: `${BASE}models/flora-50/flowers/blue-cornflower.glb`, minHeight: 0.18, maxHeight: 0.29, maxFootprint: 0.15, source: "mintgg" },
  { id: "red-poppy-flower", name: "Gelincik", url: `${BASE}models/flora-50/flowers/red-poppy-flower.glb`, minHeight: 0.19, maxHeight: 0.3, maxFootprint: 0.16, source: "mintgg" },
  { id: "black-eyed-susan-flowers", name: "Kara Gözlü Suzan", url: `${BASE}models/flora-50/flowers/black-eyed-susan-flowers.glb`, minHeight: 0.18, maxHeight: 0.29, maxFootprint: 0.17, source: "mintgg" },
  { id: "babys-breath-flowers", name: "Cipso Çiçeği", url: `${BASE}models/flora-50/flowers/babys-breath-flowers.glb`, minHeight: 0.17, maxHeight: 0.28, maxFootprint: 0.18, source: "mintgg" },
  { id: "blue-delphinium-flowers", name: "Hezaren Çiçeği", url: `${BASE}models/flora-50/flowers/blue-delphinium-flowers.glb`, minHeight: 0.22, maxHeight: 0.35, maxFootprint: 0.15, source: "mintgg" },
  { id: "bluebell-flowers", name: "Çan Çiçeği", url: `${BASE}models/flora-50/flowers/bluebell-flowers.glb`, minHeight: 0.16, maxHeight: 0.26, maxFootprint: 0.15, source: "mintgg" },
  { id: "coneflower-echinacea", name: "Ekinezya", url: `${BASE}models/flora-50/flowers/coneflower-echinacea.glb`, minHeight: 0.19, maxHeight: 0.3, maxFootprint: 0.16, source: "mintgg" },
  { id: "dahlia-flower", name: "Yıldız Çiçeği (Dalya)", url: `${BASE}models/flora-50/flowers/dahlia-flower.glb`, minHeight: 0.18, maxHeight: 0.29, maxFootprint: 0.16, source: "mintgg" },
  { id: "forget-me-not-flowers", name: "Unutma Beni", url: `${BASE}models/flora-50/flowers/forget-me-not-flowers.glb`, minHeight: 0.14, maxHeight: 0.24, maxFootprint: 0.16, source: "mintgg" },
  { id: "german-chamomile-flowers", name: "Mayıs Papatyası", url: `${BASE}models/flora-50/flowers/german-chamomile-flowers.glb`, minHeight: 0.16, maxHeight: 0.26, maxFootprint: 0.15, source: "mintgg" },
  { id: "orange-marigold-flower", name: "Kadife Çiçeği", url: `${BASE}models/flora-50/flowers/orange-marigold-flower.glb`, minHeight: 0.16, maxHeight: 0.27, maxFootprint: 0.16, source: "mintgg" },
  { id: "orange-ranunculus-flower", name: "Turuncu Düğün Çiçeği", url: `${BASE}models/flora-50/flowers/orange-ranunculus-flower.glb`, minHeight: 0.16, maxHeight: 0.26, maxFootprint: 0.15, source: "mintgg" },
  { id: "orange-tiger-lily", name: "Kaplan Zambağı", url: `${BASE}models/flora-50/flowers/orange-tiger-lily.glb`, minHeight: 0.22, maxHeight: 0.34, maxFootprint: 0.15, source: "mintgg" },
  { id: "pink-carnation-flower", name: "Pembe Karanfil", url: `${BASE}models/flora-50/flowers/pink-carnation-flower.glb`, minHeight: 0.17, maxHeight: 0.27, maxFootprint: 0.14, source: "mintgg" },
  { id: "pink-gladiolus-flowers", name: "Glayöl", url: `${BASE}models/flora-50/flowers/pink-gladiolus-flowers.glb`, minHeight: 0.22, maxHeight: 0.35, maxFootprint: 0.13, source: "mintgg" },
  { id: "pink-hollyhock-flowers", name: "Hatmi Çiçeği", url: `${BASE}models/flora-50/flowers/pink-hollyhock-flowers.glb`, minHeight: 0.22, maxHeight: 0.35, maxFootprint: 0.16, source: "mintgg" },
  { id: "pink-hyacinth-flower", name: "Pembe Sümbül", url: `${BASE}models/flora-50/flowers/pink-hyacinth-flower.glb`, minHeight: 0.15, maxHeight: 0.25, maxFootprint: 0.15, source: "mintgg" },
  { id: "pink-lily-flower", name: "Pembe Zambak", url: `${BASE}models/flora-50/flowers/pink-lily-flower.glb`, minHeight: 0.2, maxHeight: 0.31, maxFootprint: 0.17, source: "mintgg" },
  { id: "pink-peony-flower", name: "Şakayık", url: `${BASE}models/flora-50/flowers/pink-peony-flower.glb`, minHeight: 0.18, maxHeight: 0.29, maxFootprint: 0.17, source: "mintgg" },
  { id: "pink-tulip-flower", name: "Pembe Lale", url: `${BASE}models/flora-50/flowers/pink-tulip-flower.glb`, minHeight: 0.17, maxHeight: 0.27, maxFootprint: 0.14, source: "mintgg" },
  { id: "purple-cosmos-flowers", name: "Mor Kozmos", url: `${BASE}models/flora-50/flowers/purple-cosmos-flowers.glb`, minHeight: 0.19, maxHeight: 0.31, maxFootprint: 0.16, source: "mintgg" },
  { id: "purple-iris-flower", name: "Mor Süsen (İris)", url: `${BASE}models/flora-50/flowers/purple-iris-flower.glb`, minHeight: 0.2, maxHeight: 0.32, maxFootprint: 0.14, source: "mintgg" },
  { id: "purple-lupine-flowers", name: "Acıbakla (Lupin)", url: `${BASE}models/flora-50/flowers/purple-lupine-flowers.glb`, minHeight: 0.21, maxHeight: 0.33, maxFootprint: 0.17, source: "mintgg" },
  { id: "purple-morning-glory-flower", name: "Gündüzsefası", url: `${BASE}models/flora-50/flowers/purple-morning-glory-flower.glb`, minHeight: 0.18, maxHeight: 0.29, maxFootprint: 0.16, source: "mintgg" },
  { id: "red-amaryllis-flower", name: "Kırmızı Nergis (Amarilis)", url: `${BASE}models/flora-50/flowers/red-amaryllis-flower.glb`, minHeight: 0.2, maxHeight: 0.32, maxFootprint: 0.17, source: "mintgg" },
  { id: "red-tulip-flower", name: "Kırmızı Lale", url: `${BASE}models/flora-50/flowers/red-tulip-flower.glb`, minHeight: 0.17, maxHeight: 0.27, maxFootprint: 0.14, source: "mintgg" },
  { id: "red-zinnia-flower", name: "Zinya (Kırmızı)", url: `${BASE}models/flora-50/flowers/red-zinnia-flower.glb`, minHeight: 0.17, maxHeight: 0.28, maxFootprint: 0.17, source: "mintgg" },
  { id: "snapdragon-flowers", name: "Aslanağzı", url: `${BASE}models/flora-50/flowers/snapdragon-flowers.glb`, minHeight: 0.19, maxHeight: 0.31, maxFootprint: 0.15, source: "mintgg" },
  { id: "sweet-pea-flowers", name: "Itırşahi", url: `${BASE}models/flora-50/flowers/sweet-pea-flowers.glb`, minHeight: 0.17, maxHeight: 0.27, maxFootprint: 0.15, source: "mintgg" },
  { id: "white-calla-lily", name: "Gelin Çiçeği (Kala)", url: `${BASE}models/flora-50/flowers/white-calla-lily.glb`, minHeight: 0.19, maxHeight: 0.3, maxFootprint: 0.14, source: "mintgg" },
  { id: "white-easter-lily", name: "Ak Zambak", url: `${BASE}models/flora-50/flowers/white-easter-lily.glb`, minHeight: 0.2, maxHeight: 0.32, maxFootprint: 0.17, source: "mintgg" },
  { id: "white-hyacinth-flower", name: "Beyaz Sümbül", url: `${BASE}models/flora-50/flowers/white-hyacinth-flower.glb`, minHeight: 0.15, maxHeight: 0.25, maxFootprint: 0.15, source: "mintgg" },
  { id: "white-snowdrop-flowers", name: "Kardelen", url: `${BASE}models/flora-50/flowers/white-snowdrop-flowers.glb`, minHeight: 0.14, maxHeight: 0.23, maxFootprint: 0.15, source: "mintgg" },
  { id: "white-tulip-flower", name: "Beyaz Lale", url: `${BASE}models/flora-50/flowers/white-tulip-flower.glb`, minHeight: 0.17, maxHeight: 0.27, maxFootprint: 0.14, source: "mintgg" },
  { id: "yellow-daffodil-flower", name: "Sarı Nergis", url: `${BASE}models/flora-50/flowers/yellow-daffodil-flower.glb`, minHeight: 0.17, maxHeight: 0.27, maxFootprint: 0.14, source: "mintgg" },
  { id: "yellow-freesia-flowers", name: "Frezya", url: `${BASE}models/flora-50/flowers/yellow-freesia-flowers.glb`, minHeight: 0.17, maxHeight: 0.28, maxFootprint: 0.15, source: "mintgg" },
  { id: "yellow-sunflower", name: "Ayçiçeği", url: `${BASE}models/flora-50/flowers/yellow-sunflower.glb`, minHeight: 0.24, maxHeight: 0.36, maxFootprint: 0.18, source: "mintgg" },
  { id: "yellow-tulip-flower", name: "Sarı Lale", url: `${BASE}models/flora-50/flowers/yellow-tulip-flower.glb`, minHeight: 0.17, maxHeight: 0.27, maxFootprint: 0.14, source: "mintgg" },
  { id: "hibiscus-flower", name: "Ebegümeci (Hibiskus)", url: `${BASE}models/flora-50/flowers/hibiscus-flower.glb`, minHeight: 0.18, maxHeight: 0.28, maxFootprint: 0.17, source: "mintgg" },
  { id: "lily-of-the-valley-sprig", name: "İnci Çiçeği", url: `${BASE}models/flora-50/flowers/lily-of-the-valley-sprig.glb`, minHeight: 0.14, maxHeight: 0.24, maxFootprint: 0.15, source: "mintgg" },
  { id: "pink-camellia-flower", name: "Kamelya", url: `${BASE}models/flora-50/flowers/pink-camellia-flower.glb`, minHeight: 0.17, maxHeight: 0.26, maxFootprint: 0.17, source: "mintgg" },
];

/** Her kelebek habitatına ekolojik olarak uygun Anadolu kır çiçeği türleri (egzotik/saksı/kar tümseği modeller hariç) */
export const HABITAT_FLOWER_IDS: Record<Habitat, readonly string[]> = {
  kayalik: [
    "german-chamomile-flowers",
    "red-poppy-flower",
    "blue-cornflower",
    "babys-breath-flowers",
    "flower_gazania",
    "flower_ursinia",
    "flower_stinkkruid",
    "coneflower-echinacea",
    "purple-iris-flower",
    "dandelion_01",
    "flower_empodium",
    "black-eyed-susan-flowers",
  ],
  alpin: [
    "forget-me-not-flowers",
    "bluebell-flowers",
    "blue-delphinium-flowers",
    "purple-lupine-flowers",
    "babys-breath-flowers",
    "blue-cornflower",
    "flower_heliophila",
    "german-chamomile-flowers",
    "dandelion_01",
    "purple-cosmos-flowers",
    "flower_ursinia",
    "orange-ranunculus-flower",
  ],
  kiyi: [
    "periwinkle_plant",
    "lily-of-the-valley-sprig",
    "forget-me-not-flowers",
    "bluebell-flowers",
    "celandine_01",
    "shrub_sorrel_01",
    "purple-iris-flower",
    "german-chamomile-flowers",
    "blue-cornflower",
    "dandelion_01",
    "flower_stinkkruid",
    "coneflower-echinacea",
  ],
  orman: [
    "periwinkle_plant",
    "lily-of-the-valley-sprig",
    "forget-me-not-flowers",
    "bluebell-flowers",
    "celandine_01",
    "shrub_sorrel_01",
    "purple-iris-flower",
    "german-chamomile-flowers",
    "blue-cornflower",
    "dandelion_01",
    "flower_stinkkruid",
    "coneflower-echinacea",
  ],
  sulak: [
    "periwinkle_plant",
    "lily-of-the-valley-sprig",
    "forget-me-not-flowers",
    "bluebell-flowers",
    "celandine_01",
    "shrub_sorrel_01",
    "purple-iris-flower",
    "german-chamomile-flowers",
    "blue-cornflower",
    "dandelion_01",
    "flower_stinkkruid",
    "coneflower-echinacea",
  ],
  bozkir: [
    "german-chamomile-flowers",
    "red-poppy-flower",
    "blue-cornflower",
    "babys-breath-flowers",
    "flower_ursinia",
    "flower_stinkkruid",
    "coneflower-echinacea",
    "dandelion_01",
    "black-eyed-susan-flowers",
    "purple-cosmos-flowers",
    "orange-ranunculus-flower",
    "flower_empodium",
  ],
  makilik: [
    "german-chamomile-flowers",
    "red-poppy-flower",
    "blue-cornflower",
    "babys-breath-flowers",
    "flower_gazania",
    "flower_ursinia",
    "flower_stinkkruid",
    "coneflower-echinacea",
    "purple-iris-flower",
    "dandelion_01",
    "flower_empodium",
    "black-eyed-susan-flowers",
  ],
};

const flowerById = new Map<string, FlowerSpeciesSpec>(
  FLOWER_SPECIES_50.map((spec) => [spec.id, spec]),
);

export function getHabitatFlowerSpecs(habitat: Habitat): FlowerSpeciesSpec[] {
  const ids = HABITAT_FLOWER_IDS[habitat] ?? HABITAT_FLOWER_IDS.kayalik;
  return ids
    .map((id) => flowerById.get(id))
    .filter((spec): spec is FlowerSpeciesSpec => Boolean(spec));
}

export const extendMeshoptLoader = (loader: {
  setMeshoptDecoder: (decoder: typeof MeshoptDecoder) => unknown;
}) => {
  loader.setMeshoptDecoder(MeshoptDecoder);
};

export interface FloraMeshPart {
  geometry: BufferGeometry;
  material: MeshStandardMaterial;
  localMatrix: Matrix4;
}

export interface FloraPrototype {
  scene: Object3D;
  minY: number;
  height: number;
  radius: number;
  cx: number;
  cz: number;
  topX: number;
  topY: number;
  topZ: number;
  stemX: number;
  stemY: number;
  stemZ: number;
  stemRadius: number;
  /** Prototip uzayında (cx, minY, cz) orijinine göre xyz üçlüleri */
  probes: Float32Array;
  /** InstancedMesh çizimi için normalize edilmiş alt mesh parçaları */
  meshParts: FloraMeshPart[];
}

export interface LoadedFlowerSpecies {
  spec: FlowerSpeciesSpec;
  prototypes: FloraPrototype[];
}

export interface CoreFloraLibrary {
  grassCarpet: FloraPrototype[];
  fern: FloraPrototype[];
}

export interface WoodlandLibrary {
  heroFir: FloraPrototype[];
  heroPine: FloraPrototype[];
  heroBroadleafA: FloraPrototype[];
  heroBroadleafB: FloraPrototype[];
  lodFir: FloraPrototype[];
  lodPine: FloraPrototype[];
  lodBroadleaf: FloraPrototype[];
  shrubs: FloraPrototype[];
  branches: FloraPrototype[];
}

function sanitizeFloraMaterial(mat: MeshStandardMaterial) {
  // Gereksiz ekstra PBR haritalarını kaldır (WebGL MAX_TEXTURE_IMAGE_UNITS=16 sınırı için)
  mat.aoMap = null;
  mat.metalnessMap = null;
  mat.side = DoubleSide;
  mat.roughness = Math.max(0.62, Math.min(mat.roughness, 0.92));
  mat.metalness = 0;
  mat.envMapIntensity = 0.32;
  if (mat.transparent || mat.alphaTest > 0) {
    mat.alphaTest = Math.max(mat.alphaTest, 0.42);
    mat.transparent = false;
    mat.depthWrite = true;
  }
  mat.needsUpdate = true;
}

function extractPrototypes(root: Object3D): FloraPrototype[] {
  root.updateMatrixWorld(true);
  root.traverse((node) => {
    if (!(node instanceof Mesh)) return;
    const mats = Array.isArray(node.material) ? node.material : [node.material];
    for (const mat of mats) {
      if (mat instanceof MeshStandardMaterial) {
        sanitizeFloraMaterial(mat);
      }
    }
  });
  const sources = root.children.length > 0 ? root.children : [root];
  const protos: FloraPrototype[] = [];
  const point = new Vector3();

  for (const src of sources) {
    src.updateMatrixWorld(true);
    const pts: number[] = [];
    const meshParts: FloraMeshPart[] = [];
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;

    src.traverse((node) => {
      if (!(node instanceof Mesh)) return;
      const position = node.geometry.getAttribute("position");
      if (!position) return;
      const mat = Array.isArray(node.material) ? node.material[0] : node.material;
      if (mat instanceof MeshStandardMaterial) {
        meshParts.push({
          geometry: node.geometry,
          material: mat,
          localMatrix: node.matrixWorld.clone(),
        });
      }
      const stride = Math.max(1, Math.floor(position.count / 24000));
      for (let i = 0; i < position.count; i += stride) {
        point.fromBufferAttribute(position, i).applyMatrix4(node.matrixWorld);
        pts.push(point.x, point.y, point.z);
        if (point.x < minX) minX = point.x;
        if (point.x > maxX) maxX = point.x;
        if (point.y < minY) minY = point.y;
        if (point.y > maxY) maxY = point.y;
        if (point.z < minZ) minZ = point.z;
        if (point.z > maxZ) maxZ = point.z;
      }
    });

    const count = pts.length / 3;
    if (count === 0) continue;

    const cx = (minX + maxX) * 0.5;
    const cz = (minZ + maxZ) * 0.5;
    const height = Math.max(maxY - minY, 0.005);
    const stemBandMin = minY + height * 0.36;
    const stemBandMax = minY + height * 0.66;

    let radius = 0;
    let stemXSum = 0;
    let stemYSum = 0;
    let stemZSum = 0;
    let stemRTotal = 0;
    let stemSamples = 0;

    const SECTORS = 12;
    const sectorMaxR = new Float64Array(SECTORS).fill(-1);
    const sectorMaxIdx = new Int32Array(SECTORS).fill(-1);
    const sectorDip = new Float64Array(SECTORS).fill(-Infinity);
    const sectorDipIdx = new Int32Array(SECTORS).fill(-1);
    let topIdx = 0;
    let bottomIdx = 0;

    for (let i = 0; i < count; i++) {
      const x = pts[i * 3];
      const y = pts[i * 3 + 1];
      const z = pts[i * 3 + 2];
      const dx = x - cx;
      const dz = z - cz;
      const r = Math.hypot(dx, dz);
      if (r > radius) radius = r;

      if (y >= stemBandMin && y <= stemBandMax) {
        stemXSum += x;
        stemYSum += y;
        stemZSum += z;
        stemRTotal += r;
        stemSamples++;
      }

      const angle = Math.atan2(dz, dx);
      const sec = Math.min(
        SECTORS - 1,
        Math.max(0, Math.floor(((angle + Math.PI) / (Math.PI * 2)) * SECTORS)),
      );
      if (r > sectorMaxR[sec]) {
        sectorMaxR[sec] = r;
        sectorMaxIdx[sec] = i;
      }
      const dip = 0.75 * r - 0.66 * (y - minY);
      if (dip > sectorDip[sec]) {
        sectorDip[sec] = dip;
        sectorDipIdx[sec] = i;
      }
      if (y > pts[topIdx * 3 + 1]) topIdx = i;
      if (y < pts[bottomIdx * 3 + 1]) bottomIdx = i;
    }

    const topX = pts[topIdx * 3];
    const topZ = pts[topIdx * 3 + 2];
    const stemX = stemSamples > 0 ? stemXSum / stemSamples : cx;
    const stemY = stemSamples > 0 ? stemYSum / stemSamples : minY + height * 0.5;
    const stemZ = stemSamples > 0 ? stemZSum / stemSamples : cz;
    const sizeX = maxX - minX;
    const sizeZ = maxZ - minZ;
    const meanStemR =
      stemSamples > 0
        ? Math.min(stemRTotal / stemSamples, Math.min(sizeX, sizeZ) * 0.24)
        : Math.min(sizeX, sizeZ) * 0.14;

    const probeList: number[] = [];
    const used = new Set<number>();
    const addProbe = (idx: number) => {
      if (idx < 0 || idx >= count || used.has(idx)) return;
      used.add(idx);
      probeList.push(
        pts[idx * 3] - cx,
        pts[idx * 3 + 1] - minY,
        pts[idx * 3 + 2] - cz,
      );
    };
    addProbe(topIdx);
    addProbe(bottomIdx);
    for (let s = 0; s < SECTORS; s++) {
      addProbe(sectorMaxIdx[s]);
      addProbe(sectorDipIdx[s]);
    }
    const PROBE_TARGET = 24;
    const probeStride = Math.max(
      1,
      Math.floor(count / Math.max(1, PROBE_TARGET - used.size)),
    );
    for (let i = 0; i < count && used.size < PROBE_TARGET; i += probeStride) {
      addProbe(i);
    }

    protos.push({
      scene: src,
      minY,
      height,
      radius: Math.max(radius, 0.005),
      cx,
      cz,
      topX,
      topY: maxY,
      topZ,
      stemX,
      stemY,
      stemZ,
      stemRadius: Math.max(meanStemR, 0.012),
      probes: new Float32Array(probeList),
      meshParts,
    });
  }
  return protos;
}

async function loadGlbPrototypes(url: string): Promise<FloraPrototype[]> {
  await MeshoptDecoder.ready;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  const ab = await res.arrayBuffer();
  const manager = new LoadingManager();
  const loader = new GLTFLoader(manager);
  loader.register((parser) => {
    (parser as unknown as { textureLoader: TextureLoader }).textureLoader =
      new TextureLoader(manager);
    return { name: "force-texture-loader" };
  });
  loader.setMeshoptDecoder(MeshoptDecoder);
  const gltf = await loader.parseAsync(ab, "");
  return extractPrototypes(gltf.scene);
}

const flowerCache = new Map<string, Promise<LoadedFlowerSpecies | null>>();

export function loadFlowerSpecies(
  spec: FlowerSpeciesSpec,
): Promise<LoadedFlowerSpecies | null> {
  let cached = flowerCache.get(spec.id);
  if (!cached) {
    cached = loadGlbPrototypes(spec.url)
      .then((prototypes) => (prototypes.length > 0 ? { spec, prototypes } : null))
      .catch((err) => {
        console.warn(`Çiçek modeli yüklenemedi (${spec.id}):`, err);
        flowerCache.delete(spec.id);
        return null;
      });
    flowerCache.set(spec.id, cached);
  }
  return cached;
}

export async function loadFlowerBatch(
  specs: readonly FlowerSpeciesSpec[],
): Promise<LoadedFlowerSpecies[]> {
  const results = await Promise.all(specs.map((spec) => loadFlowerSpecies(spec)));
  return results.filter((item): item is LoadedFlowerSpecies => item !== null);
}

let coreFloraPromise: Promise<CoreFloraLibrary> | null = null;

export function loadCoreFloraLibrary(): Promise<CoreFloraLibrary> {
  if (coreFloraPromise) return coreFloraPromise;
  coreFloraPromise = Promise.all([
    loadGlbPrototypes(GRASS_URLS.carpet),
    loadGlbPrototypes(FERN_URL).catch(() => []),
  ])
    .then(([grassCarpet, fern]) => ({
      grassCarpet,
      fern,
    }))
    .catch((err) => {
      coreFloraPromise = null;
      throw err;
    });
  return coreFloraPromise;
}

let tallWildGrassPromise: Promise<FloraPrototype[]> | null = null;

export function loadTallWildGrassPrototypes(): Promise<FloraPrototype[]> {
  if (tallWildGrassPromise) return tallWildGrassPromise;
  tallWildGrassPromise = loadGlbPrototypes(GRASS_URLS.bermuda).catch((err) => {
    tallWildGrassPromise = null;
    throw err;
  });
  return tallWildGrassPromise;
}

let woodlandPromise: Promise<WoodlandLibrary> | null = null;

export function loadWoodlandLibrary(): Promise<WoodlandLibrary> {
  if (woodlandPromise) return woodlandPromise;
  woodlandPromise = Promise.all([
    loadGlbPrototypes(WOODLAND_URLS.heroTrees[0]).catch(() => []),
    loadGlbPrototypes(WOODLAND_URLS.heroTrees[1]).catch(() => []),
    loadGlbPrototypes(WOODLAND_URLS.heroTrees[2]).catch(() => []),
    loadGlbPrototypes(WOODLAND_URLS.heroTrees[3]).catch(() => []),
    loadGlbPrototypes(WOODLAND_URLS.lodTrees[0]).catch(() => []),
    loadGlbPrototypes(WOODLAND_URLS.lodTrees[1]).catch(() => []),
    loadGlbPrototypes(WOODLAND_URLS.lodTrees[2]).catch(() => []),
    Promise.all(WOODLAND_URLS.shrubs.map((url) => loadGlbPrototypes(url).catch(() => []))),
    loadGlbPrototypes(WOODLAND_URLS.branches).catch(() => []),
  ])
    .then(([heroFir, heroPine, heroBroadleafA, heroBroadleafB, lodFir, lodPine, lodBroadleaf, shrubGroups, branches]) => ({
      heroFir,
      heroPine,
      heroBroadleafA,
      heroBroadleafB,
      lodFir,
      lodPine,
      lodBroadleaf,
      shrubs: shrubGroups.flat(),
      branches,
    }))
    .catch((err) => {
      woodlandPromise = null;
      throw err;
    });
  return woodlandPromise;
}

let preloadedHabitat = false;

export function preloadButterflyModel(url: string) {
  useGLTF.preload(url, false, false, extendMeshoptLoader);
}

export function preloadHabitatAssets(initialButterflyUrl?: string) {
  if (!preloadedHabitat) {
    preloadedHabitat = true;
    useGLTF.preload(FOREST_ENVIRONMENT_URL, false, false, extendMeshoptLoader);
    useTexture.preload(MOUNTAIN_PANORAMA_URL);
  }
  if (initialButterflyUrl) {
    preloadButterflyModel(initialButterflyUrl);
  }
}
