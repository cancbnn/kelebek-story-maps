import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { CanvasTexture, Sprite, SpriteMaterial, SRGBColorSpace, Vector3, type Group } from "three";
import { celestialDirections } from "./celestialPositions";

function bodyTexture(hex: string, banded: boolean) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = hex;
  ctx.beginPath(); ctx.arc(64,64,60,0,Math.PI*2); ctx.fill();
  ctx.save(); ctx.clip();
  let seed = 811;
  const rand = () => { seed = (seed * 16807) % 2147483647; return (seed-1)/2147483646; };
  for (let i=0;i<240;i++) {
    ctx.fillStyle = rand() > .5 ? "rgba(255,255,255,.10)" : "rgba(20,15,10,.12)";
    if (banded) ctx.fillRect(0,rand()*128,128,1+rand()*3);
    else {
      ctx.beginPath(); ctx.ellipse(rand()*128,rand()*128,1+rand()*6,1+rand()*4,0,0,Math.PI*2); ctx.fill();
    }
  }
  const shade = ctx.createRadialGradient(38,34,4,53,51,78);
  shade.addColorStop(0,"rgba(255,255,255,.25)");
  shade.addColorStop(.45,"rgba(0,0,0,.02)");
  shade.addColorStop(.8,"rgba(0,0,0,.55)");
  shade.addColorStop(1,"rgba(0,0,0,.96)");
  ctx.fillStyle = shade; ctx.fillRect(0,0,128,128); ctx.restore();
  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  return tex;
}

export function CelestialBodies({ earthRef, progressRef }: {
  earthRef: { current: Group | null }; progressRef: { current: number };
}) {
  const sprites = useRef<Array<Sprite | null>>([]);
  const bodies = useMemo(() => celestialDirections(new Date()).map(body => ({
    ...body, material: new SpriteMaterial({
      map: bodyTexture(body.color, ["Jupiter","Saturn","Uranus","Neptune"].includes(body.name)),
      transparent: true, depthWrite: false,
    }),
  })), []);
  const direction = useRef(new Vector3());
  useEffect(() => () => bodies.forEach(b => { b.material.map?.dispose(); b.material.dispose(); }), [bodies]);
  useFrame(({ camera }) => {
    const earth = earthRef.current;
    if (!earth) return;
    const opacity = Math.max(0, 1 - progressRef.current / .32);
    bodies.forEach((body,i) => {
      const sprite = sprites.current[i];
      if (!sprite) return;
      sprite.visible = opacity > .01;
      direction.current.copy(body.direction).applyQuaternion(earth.quaternion);
      sprite.position.copy(camera.position).addScaledVector(direction.current,55);
      sprite.scale.setScalar(body.radius * 2);
      body.material.opacity = opacity;
    });
  });
  return <group renderOrder={2}>
    {bodies.map((body,i) => <sprite key={body.name} material={body.material}
      ref={el => { sprites.current[i] = el; }} />)}
  </group>;
}
