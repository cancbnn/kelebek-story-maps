import { Vector3 } from "three";

// JPL SSD, Approximate Positions of the Planets, table 1 (1800–2050).
// https://ssd.jpl.nasa.gov/planets/approx_pos.html
// a, e, inclination, mean longitude, perihelion longitude, node, and rates.
const elements = [
  ["Mercury", [0.38709927,0.20563593,7.00497902,252.25032350,77.45779628,48.33076593], [0.00000037,0.00001906,-0.00594749,149472.67411175,0.16047689,-0.12534081], "#a59c90", 0.15],
  ["Venus", [0.72333566,0.00677672,3.39467605,181.97909950,131.60246718,76.67984255], [0.00000390,-0.00004107,-0.00078890,58517.81538729,0.00268329,-0.27769418], "#e8d4a3", 0.19],
  ["Earth", [1.00000261,0.01671123,-0.00001531,100.46457166,102.93768193,0], [0.00000562,-0.00004392,-0.01294668,35999.37244981,0.32327364,0], "", 0],
  ["Mars", [1.52371034,0.09339410,1.84969142,-4.55343205,-23.94362959,49.55953891], [0.00001847,0.00007882,-0.00813131,19140.30268499,0.44441088,-0.29257343], "#c38261", 0.14],
  ["Jupiter", [5.20288700,0.04838624,1.30439695,34.39644051,14.72847983,100.47390909], [-0.00011607,-0.00013253,-0.00183714,3034.74612775,0.21252668,0.20469106], "#d0b79a", 0.22],
  ["Saturn", [9.53667594,0.05386179,2.48599187,49.95424423,92.59887831,113.66242448], [-0.00125060,-0.00050991,0.00193609,1222.49362201,-0.41897216,-0.28867794], "#d7c49a", 0.21],
  ["Uranus", [19.18916464,0.04725744,0.77263783,313.23810451,170.95427630,74.01692503], [-0.00196176,-0.00004397,-0.00242939,428.48202785,0.40805281,0.04240589], "#8ecbd2", 0.13],
  ["Neptune", [30.06992276,0.00859048,1.77004347,-55.12002969,44.96476227,131.78422574], [0.00026291,0.00005105,0.00035372,218.45945325,-0.32241464,-0.00508664], "#7296dc", 0.13],
] as const;
const rad = Math.PI / 180;

function heliocentric(row: typeof elements[number], t: number) {
  const [a,e,inc,L,peri,node] = row[1].map((v,i) => v + row[2][i] * t);
  const m = ((L - peri + 180) % 360 + 360) % 360 * rad - Math.PI;
  let E = m;
  for (let i=0;i<8;i++) E -= (E-e*Math.sin(E)-m)/(1-e*Math.cos(E));
  const x = a*(Math.cos(E)-e), y = a*Math.sqrt(1-e*e)*Math.sin(E);
  const w = (peri-node)*rad, n = node*rad, I = inc*rad;
  const u = x*Math.cos(w)-y*Math.sin(w), v = x*Math.sin(w)+y*Math.cos(w);
  return new Vector3(u*Math.cos(n)-v*Math.cos(I)*Math.sin(n),
    u*Math.sin(n)+v*Math.cos(I)*Math.cos(n), v*Math.sin(I));
}

export function celestialDirections(date: Date) {
  const jd = date.getTime()/86400000 + 2440587.5;
  const t = (jd-2451545)/36525;
  if (t < -2 || t > 0.5) return [];
  const earth = heliocentric(elements[2],t);
  const gmst = (280.46061837 + 360.98564736629*(jd-2451545))*rad;
  const toEarthFixed = (v: Vector3) => {
    const ob = 23.43928*rad;
    const eq = new Vector3(v.x, v.y*Math.cos(ob)-v.z*Math.sin(ob), v.y*Math.sin(ob)+v.z*Math.cos(ob));
    const ra = Math.atan2(eq.y,eq.x), dec = Math.atan2(eq.z,Math.hypot(eq.x,eq.y));
    const lon = ra-gmst;
    return new Vector3(Math.cos(dec)*Math.cos(lon), Math.sin(dec), -Math.cos(dec)*Math.sin(lon));
  };
  const planets = elements.filter(row => row[0] !== "Earth").map(row => ({
    name: row[0], color: row[3], radius: row[4],
    direction: toEarthFixed(heliocentric(row,t).sub(earth)),
  }));
  // Approximate lunar orbit, Schlyter's unperturbed elements.
  // https://www.stjarnhimlen.se/comp/ppcomp.html
  const d = jd-2451543.5, n=(125.1228-0.0529538083*d)*rad;
  const w=(318.0634+0.1643573223*d)*rad, I=5.1454*rad;
  const m=(115.3654+13.0649929509*d)*rad, e=0.0549;
  let E=m;
  for(let i=0;i<8;i++) E -= (E-e*Math.sin(E)-m)/(1-e*Math.cos(E));
  const v=Math.atan2(Math.sqrt(1-e*e)*Math.sin(E),Math.cos(E)-e)+w;
  const moon = new Vector3(Math.cos(n)*Math.cos(v)-Math.sin(n)*Math.sin(v)*Math.cos(I),
    Math.sin(n)*Math.cos(v)+Math.cos(n)*Math.sin(v)*Math.cos(I), Math.sin(v)*Math.sin(I));
  return [...planets, { name: "Moon", color: "#bcbab2", radius: 0.52, direction: toEarthFixed(moon) }];
}
