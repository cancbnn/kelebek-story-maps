import { Suspense, useEffect, useMemo, useRef } from "react";
import { Canvas, useFrame, useLoader, useThree } from "@react-three/fiber";
import { BufferAttribute, OrthographicCamera, RingGeometry, SRGBColorSpace, TextureLoader, type Group } from "three";
import mercury from "../../assets/planets/mercury.jpg";
import venus from "../../assets/planets/venus_atmosphere.jpg";
import moon from "../../assets/planets/moon.jpg";
import mars from "../../assets/planets/mars.jpg";
import jupiter from "../../assets/planets/jupiter.jpg";
import saturn from "../../assets/planets/saturn.jpg";
import rings from "../../assets/planets/saturn_ring_alpha.png";
import uranus from "../../assets/planets/uranus.jpg";
import neptune from "../../assets/planets/neptune.jpg";

// Schematic sky composition. Sizes and positions are chosen for legibility.
const planets = [
  { name: "Merkür", map: mercury, x: 45, y: 8, size: 25 },
  { name: "Venüs", map: venus, x: 7, y: 14, size: 37 },
  { name: "Ay", map: moon, x: 93, y: 21, size: 57 },
  { name: "Mars", map: mars, x: 97, y: 59, size: 34 },
  { name: "Jüpiter", map: jupiter, x: 76, y: 92, size: 90 },
  { name: "Satürn", map: saturn, x: 64, y: 10, size: 72 },
  { name: "Uranüs", map: uranus, x: 49, y: 91, size: 42 },
  { name: "Neptün", map: neptune, x: 5, y: 88, size: 40 },
];

function PlanetScene({ rotations }: { rotations: { current: Array<[number, number]> } }) {
  const { camera, size } = useThree();
  const groups = useRef<Array<Group | null>>([]);
  const maps = useLoader(TextureLoader, [...planets.map(p => p.map), rings]);
  const scale = Math.min(1, size.width / 1100, size.height / 580);
  useMemo(() => {
    maps.forEach(map => { map.colorSpace = SRGBColorSpace; });
    return maps;
  }, [maps]);
  const ringGeo = useMemo(() => {
    const geometry = new RingGeometry(0.62, 0.92, 96);
    const uv = geometry.attributes.uv;
    const pos = geometry.attributes.position;
    const coords = new Float32Array(uv.count * 2);
    for (let i=0;i<uv.count;i++) {
      coords[i*2] = (Math.hypot(pos.getX(i),pos.getY(i)) - .62) / .30;
      coords[i*2+1] = .5;
    }
    geometry.setAttribute("uv", new BufferAttribute(coords,2));
    return geometry;
  }, []);
  useEffect(() => () => ringGeo.dispose(), [ringGeo]);
  useEffect(() => {
    const cam = camera as OrthographicCamera;
    cam.zoom = 1;
    cam.updateProjectionMatrix();
  }, [camera,size]);
  useFrame(() => groups.current.forEach((group,i) => {
    if (group) {
      group.rotation.y = rotations.current[i][0];
      group.rotation.x = rotations.current[i][1];
    }
  }));
  return <>
    <ambientLight intensity={0.65} />
    <directionalLight position={[-400,300,500]} intensity={2.8} />
    {planets.map((p,i) => <group key={p.name}
      position={[(p.x/100-.5)*size.width, (.5-p.y/100)*size.height, 0]}>
      <group ref={el => { groups.current[i] = el; }}>
        <mesh><sphereGeometry args={[p.size*scale/2,48,32]} />
          <meshStandardMaterial map={maps[i]} roughness={.95} /></mesh>
        {p.name === "Satürn" && <mesh rotation={[Math.PI*.38,0,0]} geometry={ringGeo}
          scale={p.size*scale/2}>
          <meshBasicMaterial map={maps[planets.length]} transparent alphaTest={.02} side={2} depthWrite={false} />
        </mesh>}
      </group>
    </group>)}
  </>;
}

export function SolarSystemSky({ visible }: { visible: boolean }) {
  const rotations = useRef<Array<[number, number]>>(planets.map(() => [0,0]));
  const drag = useRef<{ index: number; x: number; y: number } | null>(null);
  return <div className="solar-sky" aria-hidden={!visible}>
    <div className="solar-sky-canvas">
      <Canvas orthographic frameloop={visible ? "always" : "never"}
        camera={{ position: [0,0,100], zoom: 1, near: .1, far: 2000 }} dpr={[1,1.5]}>
        <Suspense fallback={null}><PlanetScene rotations={rotations} /></Suspense>
      </Canvas>
    </div>
    {planets.map((p,i) => <button key={p.name} type="button" className="sky-planet-hit"
      style={{ left: `${p.x}%`, top: `${p.y}%`, "--planet-size": p.size } as React.CSSProperties}
      aria-label={`${p.name} gezegenini ok tuşlarıyla döndürün`} tabIndex={visible ? 0 : -1}
      onPointerDown={e => {
        e.stopPropagation();
        drag.current = { index: i, x: e.clientX, y: e.clientY };
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={e => {
        e.stopPropagation();
        const d=drag.current;
        if (!d || d.index !== i) return;
        rotations.current[i][0] += (e.clientX-d.x)*.025;
        rotations.current[i][1] += (e.clientY-d.y)*.025;
        d.x=e.clientX; d.y=e.clientY;
      }}
      onPointerUp={e => { e.stopPropagation(); drag.current=null; }}
      onPointerCancel={e => { e.stopPropagation(); drag.current=null; }}
      onKeyDown={e => {
        if (!e.key.startsWith("Arrow")) return;
        e.preventDefault();
        rotations.current[i][0] += e.key === "ArrowLeft" ? -.15 : e.key === "ArrowRight" ? .15 : 0;
        rotations.current[i][1] += e.key === "ArrowUp" ? -.15 : e.key === "ArrowDown" ? .15 : 0;
      }} />)}
  </div>;
}
