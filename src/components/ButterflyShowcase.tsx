import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { OrbitControls, useGLTF } from "@react-three/drei";
import { Box3, Group, OrthographicCamera, Vector3 } from "three";
import { clone } from "three/addons/utils/SkeletonUtils.js";
import { TURLER, type Tur } from "@/data";
import { extendMeshoptLoader } from "@/components/scene/habitatAssets";

type ShowcaseTheme = "dark" | "light";

function ButterflyModel({ tur }: { tur: Tur }) {
  const { scene } = useGLTF(tur.model, false, false, extendMeshoptLoader);
  const model = useMemo(() => {
    const oriented = new Group();
    oriented.rotation.y = tur.yawOffset;
    oriented.add(clone(scene));
    oriented.updateMatrixWorld(true);
    const box = new Box3().setFromObject(oriented);
    const size = box.getSize(new Vector3());
    const center = box.getCenter(new Vector3());
    const scale = 1.8 / Math.max(size.x, size.y, size.z, 0.001);
    const normalized = new Group();
    normalized.add(oriented);
    normalized.scale.setScalar(scale);
    normalized.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);
    return normalized;
  }, [scene, tur.yawOffset]);
  return <primitive object={model} />;
}

function Stand({ theme }: { theme: ShowcaseTheme }) {
  const isDark = theme === "dark";
  const baseColor = isDark ? "#2a3139" : "#a8bccf";
  const topColor = isDark ? "#38414b" : "#d6e2ea";
  const rimColor = isDark ? "#76abae" : "#4688bd";
  return <group>
    <mesh position={[0, 0.08, 0]} receiveShadow>
      <cylinderGeometry args={[1.03, 1.12, 0.16, 48]} />
      <meshStandardMaterial color={baseColor} roughness={isDark ? 0.52 : 0.6} />
    </mesh>
    <mesh position={[0, 0.25, 0]}>
      <cylinderGeometry args={[0.96, 1.01, 0.2, 48]} />
      <meshStandardMaterial color={topColor} roughness={isDark ? 0.48 : 0.6} />
    </mesh>
    <mesh position={[0, 0.36, 0]} rotation={[Math.PI / 2, 0, 0]}>
      <torusGeometry args={[0.91, 0.018, 8, 64]} />
      <meshStandardMaterial color={rimColor} roughness={0.45} metalness={isDark ? 0.25 : 0.05} />
    </mesh>
  </group>;
}

function Exhibit({
  tur,
  index,
  theme,
  onSelect,
}: {
  tur: Tur;
  index: number;
  theme: ShowcaseTheme;
  onSelect: (i: number) => void;
}) {
  const group = useRef<Group>(null);
  useFrame(({ clock }) => {
    if (group.current) group.current.rotation.y = -(clock.elapsedTime * 0.65 + index * 0.45);
  });
  return <group position={[(index - 5) * 2.8, 0, 0]}>
    <group ref={group}
      onClick={(e) => { e.stopPropagation(); onSelect(index); }}
      onPointerOver={(e) => { e.stopPropagation(); document.body.style.cursor = "pointer"; }}
      onPointerOut={() => { document.body.style.cursor = ""; }}>
      <Stand theme={theme} />
      <group position={[0, 0.35, 0]}><Suspense fallback={null}><ButterflyModel tur={tur} /></Suspense></group>
    </group>
  </group>;
}

function GalleryCamera() {
  const { camera, size } = useThree();
  useEffect(() => {
    const ortho = camera as OrthographicCamera;
    ortho.zoom = Math.min(size.width / 32, size.height / 4.8);
    ortho.updateProjectionMatrix();
  }, [camera, size]);
  return null;
}

function Lights({ theme }: { theme: ShowcaseTheme }) {
  const isDark = theme === "dark";
  return <>
    <ambientLight intensity={isDark ? 1.15 : 1.7} />
    <directionalLight position={[2, 8, 5]} intensity={isDark ? 2.6 : 3} color="#fff2d9" />
    <directionalLight position={[-4, 4, -3]} intensity={isDark ? 1.8 : 2} color={isDark ? "#b9dcff" : "#d4eaff"} />
  </>;
}

export function ButterflyShowcase({
  theme = "dark",
  initialSelected = null,
}: {
  theme?: ShowcaseTheme;
  initialSelected?: number | null;
}) {
  const [selected, setSelected] = useState<number | null>(initialSelected);
  const tur = selected === null ? null : TURLER[selected];
  return <section className="butterfly-showcase" id="kelebek-sergisi" aria-labelledby="showcase-title">
    <header><p>3B koleksiyon</p><h2 id="showcase-title">Kelebek sergisi</h2>
      <span>Bir kelebeğe dokunarak yakından inceleyin.</span></header>
    {tur ? (
      <div className="showcase-gallery showcase-focus">
        <button className="showcase-back" type="button" onClick={() => setSelected(null)}>← Geri</button>
        <div className="showcase-focus-title"><h3>{tur.ad}</h3><p>{tur.latin}</p></div>
        <div className="showcase-focus-canvas">
          <Canvas camera={{ position: [3, 2.5, 4], fov: 40 }}>
            <Lights theme={theme} />
            <Suspense fallback={null}>
              <group position={[0, -1.0, 0]}><Stand theme={theme} /><group position={[0, 0.35, 0]}><ButterflyModel tur={tur} /></group></group>
            </Suspense>
            <OrbitControls makeDefault enablePan={false} minDistance={2.3} maxDistance={8} target={[0, 0, 0]} />
          </Canvas>
        </div>
        <p className="showcase-focus-hint">Sürükleyerek döndürün · Kaydırarak yakınlaştırın</p>
      </div>
    ) : <div className="showcase-scroll">
      <div className="showcase-gallery">
        <div className="showcase-canvas">
          <Canvas orthographic camera={{ position: [0, 8, 20], zoom: 30, near: 0.1, far: 100 }}>
            <GalleryCamera /><Lights theme={theme} />
            <group position={[0, -1.15, 0]}>
              {TURLER.map((item, i) => <Exhibit key={item.id} tur={item} index={i} theme={theme} onSelect={setSelected} />)}
            </group>
          </Canvas>
        </div>
        <div className="showcase-name-row">
          {TURLER.map((item, i) => <button key={item.id} type="button" className="showcase-stand-label"
            onClick={() => setSelected(i)}>{item.ad}</button>)}
        </div>
      </div>
    </div>}
  </section>;
}
