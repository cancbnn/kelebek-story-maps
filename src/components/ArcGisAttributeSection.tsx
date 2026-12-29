import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { TURLER } from "@/data";
import { KAT_AD, RENK } from "@/theme";

type MapTheme = "dark" | "light";
type BaseLayerMode = "arcgis" | "atlas" | "topo";
type LayerTab = "yya" | "ysa" | "nokta";

interface ArcGisAttributeSectionProps {
  selectedIndex: number;
  theme: MapTheme;
  initialPanelOpen?: boolean;
  onSelectSpecies: (index: number) => void;
  onOpenIn3D: (index: number) => void;
}

interface RawProperties {
  Sira_No?: number;
  Turkce_Adi?: string;
  Bilimsel_Adi?: string;
  IUCN_Kodu?: string;
  Tehdit_Durumu?: string;
  Yasadigi_Bolge?: string;
  Rakim_m?: string;
  Ucus_donemi?: string;
  Baslica_Tehditler?: string;
  Decimal_latitude?: number;
  Decimal_longitude?: number;
  YSA_KM2?: number;
  Yaricap_km?: number;
  YYA_etiket?: string;
  YYA_KM2?: number;
  YYA_buffer?: number;
  [key: string]: unknown;
}

interface GeoJsonFeature {
  type: "Feature";
  properties: RawProperties | null;
  geometry: {
    type: string;
    coordinates: unknown;
  } | null;
}

interface GeoJsonCollection {
  type: "FeatureCollection";
  features: GeoJsonFeature[];
}

interface LoadedArcGisData {
  provinces: GeoJsonCollection;
  yya: GeoJsonCollection;
  ysa: GeoJsonCollection;
  points: GeoJsonCollection;
}

const DATA_BASE = `${import.meta.env.BASE_URL}data/`;

const TURKEY_BOUNDS: L.LatLngBoundsExpression = [
  [35.6, 25.6],
  [42.3, 45.0],
];

const ARCGIS_PROVINCE_COLOR = "#613382";
// kelebek_turleri_buffer2.lyrx: CIMSolidStroke rgba(110,110,110,1.0), width 0.7, fill opacity 0.25
const BUFFER2_STROKE = "#6e6e6e";

// kelebek_turleri_nokta2.lyrx: CR=11, EN=10, VU=9; white stroke, IUCN fill
const POINT2_SIZE: Record<string, number> = {
  CR: 11,
  EN: 10,
  VU: 9,
};

const ESRI_LIGHT_GRAY_BASE =
  "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}";
const ESRI_LIGHT_GRAY_REF =
  "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Reference/MapServer/tile/{z}/{y}/{x}";
const ESRI_ATTR =
  '&copy; <a href="https://www.esri.com/" target="_blank" rel="noreferrer">Esri</a>, HERE, Garmin, NOAA, USGS, OSM';

let cachedDataPromise: Promise<LoadedArcGisData> | null = null;

function loadArcGisData(): Promise<LoadedArcGisData> {
  if (!cachedDataPromise) {
    cachedDataPromise = Promise.all([
      fetch(`${DATA_BASE}il-sinirlari.geojson`).then((r) => {
        if (!r.ok) throw new Error(`il-sinirlari HTTP ${r.status}`);
        return r.json() as Promise<GeoJsonCollection>;
      }),
      fetch(`${DATA_BASE}kelebek-yya.geojson`).then((r) => {
        if (!r.ok) throw new Error(`yya HTTP ${r.status}`);
        return r.json() as Promise<GeoJsonCollection>;
      }),
      fetch(`${DATA_BASE}kelebek-ysa.geojson`).then((r) => {
        if (!r.ok) throw new Error(`ysa HTTP ${r.status}`);
        return r.json() as Promise<GeoJsonCollection>;
      }),
      fetch(`${DATA_BASE}kelebek-noktalar.geojson`).then((r) => {
        if (!r.ok) throw new Error(`noktalar HTTP ${r.status}`);
        return r.json() as Promise<GeoJsonCollection>;
      }),
    ]).then(([provinces, yya, ysa, points]) => ({
      provinces,
      yya,
      ysa,
      points,
    }));
  }
  return cachedDataPromise;
}

function normalizeSpacing(text: string): string {
  return text
    .replace(/\s*,\s*/g, ", ")
    .replace(/\s*-\s*/g, " – ")
    .replace(/\s+/g, " ")
    .trim();
}

function cleanThreatStatus(raw: unknown): string {
  const s = String(raw ?? "").trim().toLocaleLowerCase("tr-TR");
  if (!s) return "—";
  if (s.includes("kritik")) return "Kritik tehlikede";
  if (s.includes("tehlike")) return "Tehlikede";
  if (s.includes("duyar")) return "Duyarlı";
  return s.charAt(0).toLocaleUpperCase("tr-TR") + s.slice(1);
}

function formatNumberTr(value: unknown, digits = 2): string | null {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return null;
  return n.toLocaleString("tr-TR", {
    minimumFractionDigits: 0,
    maximumFractionDigits: digits,
  });
}

interface AttributeRow {
  label: string;
  value: string;
}

function buildAttributeRows(
  props: RawProperties,
  layerTab: LayerTab,
): AttributeRow[] {
  const rows: AttributeRow[] = [
    {
      label: "Tehdit durumu",
      value: cleanThreatStatus(props.Tehdit_Durumu),
    },
    {
      label: "IUCN kodu",
      value: String(props.IUCN_Kodu ?? "—"),
    },
    {
      label: "Yaşadığı bölge",
      value: props.Yasadigi_Bolge
        ? normalizeSpacing(String(props.Yasadigi_Bolge))
        : "—",
    },
    {
      label: "Bulunduğu rakım",
      value: props.Rakim_m ? `${normalizeSpacing(String(props.Rakim_m))} m` : "—",
    },
    {
      label: "Uçuş dönemi",
      value: props.Ucus_donemi
        ? normalizeSpacing(String(props.Ucus_donemi))
        : "—",
    },
    {
      label: "Başlıca tehditler",
      value: props.Baslica_Tehditler
        ? normalizeSpacing(String(props.Baslica_Tehditler))
        : "—",
    },
  ];

  const ysaVal = formatNumberTr(props.YSA_KM2, 0);
  const ysaRad = formatNumberTr(props.Yaricap_km, 2);
  const yyaKm2Num = Number(props.YYA_KM2);
  const yyaText =
    String(props.YYA_etiket ?? "").trim().startsWith("<")
      ? `${String(props.YYA_etiket).trim()} km²`
      : Number.isFinite(yyaKm2Num)
        ? `${yyaKm2Num.toLocaleString("tr-TR", { maximumFractionDigits: 0 })} km²`
        : null;
  const yyaRad = formatNumberTr(props.YYA_buffer, 2);

  if (layerTab === "yya") {
    if (yyaText) rows.push({ label: "Yayılım alanı", value: yyaText });
    if (yyaRad) rows.push({ label: "Yayılım yarıçapı", value: `${yyaRad} km` });
    if (ysaVal) rows.push({ label: "Yaşam alanı", value: `${ysaVal} km²` });
  } else if (layerTab === "ysa") {
    if (ysaVal) rows.push({ label: "Yaşam alanı", value: `${ysaVal} km²` });
    if (ysaRad) rows.push({ label: "Yaşam alanı yarıçapı", value: `${ysaRad} km` });
    if (yyaText) rows.push({ label: "Yayılım alanı", value: yyaText });
  } else {
    if (ysaVal) rows.push({ label: "Yaşam alanı", value: `${ysaVal} km²` });
    if (yyaText) rows.push({ label: "Yayılım alanı", value: yyaText });
  }

  const lat = Number(props.Decimal_latitude);
  const lon = Number(props.Decimal_longitude);
  if (Number.isFinite(lat)) {
    rows.push({
      label: "Enlem",
      value: `${lat.toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 4 })}° K`,
    });
  }
  if (Number.isFinite(lon)) {
    rows.push({
      label: "Boylam",
      value: `${lon.toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 4 })}° D`,
    });
  }

  return rows;
}

function buildCoordinateGraticule(): L.LayerGroup {
  const group = L.layerGroup();
  const lineStyle: L.PolylineOptions = {
    color: "rgba(97, 51, 130, 0.22)",
    weight: 0.75,
    dashArray: "3 4",
    interactive: false,
  };
  for (let lon = 26; lon <= 45; lon += 2) {
    L.polyline(
      [
        [35.5, lon],
        [42.5, lon],
      ],
      lineStyle,
    ).addTo(group);
  }
  for (let lat = 36; lat <= 42; lat += 1) {
    L.polyline(
      [
        [lat, 25.5],
        [lat, 45.2],
      ],
      lineStyle,
    ).addTo(group);
  }
  return group;
}

function createPointSymbologyIcon(
  code: string,
  color: string,
  isActive: boolean,
) {
  const baseSize = POINT2_SIZE[code] ?? 10;
  const size = isActive ? baseSize + 5 : baseSize;
  const stroke = isActive ? 2.2 : 1.5;
  return L.divIcon({
    className: `leaflet-lyrx-point${isActive ? " is-active" : ""}`,
    html: `<span style="width:${size}px;height:${size}px;background:${color};border:${stroke}px solid #ffffff;"></span>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  });
}

export function ArcGisAttributeSection({
  selectedIndex,
  theme,
  initialPanelOpen = false,
  onSelectSpecies,
  onOpenIn3D,
}: ArcGisAttributeSectionProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const tileGroupRef = useRef<L.LayerGroup | null>(null);
  const graticuleRef = useRef<L.LayerGroup | null>(null);
  const provinceLayerRef = useRef<L.GeoJSON | null>(null);
  const yyaLayerRef = useRef<L.LayerGroup | null>(null);
  const ysaLayerRef = useRef<L.LayerGroup | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const onSelectRef = useRef(onSelectSpecies);
  const hasFittedRef = useRef(false);

  const [geoData, setGeoData] = useState<LoadedArcGisData | null>(null);
  const [loadError, setLoadError] = useState("");
  const [baseLayer, setBaseLayer] = useState<BaseLayerMode>("arcgis");
  const [panelOpen, setPanelOpen] = useState(initialPanelOpen);
  const [layerTab, setLayerTab] = useState<LayerTab>("yya");
  const [showYya, setShowYya] = useState(true);
  const [showYsa, setShowYsa] = useState(true);
  const [showPoints, setShowPoints] = useState(true);
  const [showGrid, setShowGrid] = useState(true);
  const [focusedView, setFocusedView] = useState(false);

  const activeTur = TURLER[selectedIndex] ?? TURLER[0];
  const activeThumb = activeTur.galeri[0]?.src ?? null;

  useEffect(() => {
    onSelectRef.current = onSelectSpecies;
  }, [onSelectSpecies]);

  // Haritayı kur ve gerçek yeni GDB GeoJSON katmanlarını yükle
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const map = L.map(el, {
      zoomControl: false,
      scrollWheelZoom: false,
      attributionControl: true,
      center: [39.0, 35.2],
      zoom: 6,
      minZoom: 5,
      maxZoom: 16,
    });
    map.attributionControl.setPrefix(false);
    mapRef.current = map;

    const tiles = L.layerGroup().addTo(map);
    tileGroupRef.current = tiles;
    const graticule = buildCoordinateGraticule();
    graticuleRef.current = graticule;
    const markers = L.layerGroup().addTo(map);
    markersLayerRef.current = markers;

    let cancelled = false;
    loadArcGisData()
      .then((data) => {
        if (cancelled || !mapRef.current) return;
        setLoadError("");
        setGeoData(data);
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        console.error("ArcGIS GDB verileri yüklenemedi.", error);
        cachedDataPromise = null;
        setLoadError("ArcGIS katman verileri yüklenemedi.");
      });

    const onContainerPointerDown = () => {
      map.scrollWheelZoom.enable();
    };
    const onContainerMouseLeave = () => {
      map.scrollWheelZoom.disable();
    };
    const onDocumentPointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (target && !frameRef.current?.contains(target)) {
        map.scrollWheelZoom.disable();
      }
    };
    el.addEventListener("pointerdown", onContainerPointerDown);
    el.addEventListener("mouseleave", onContainerMouseLeave);
    document.addEventListener("pointerdown", onDocumentPointerDown);

    // Haritanın boş alanına tıklayınca Türkiye geneline geri küçül ve tekerlek zoom'u etkinleştir
    map.on("click", () => {
      map.scrollWheelZoom.enable();
      setFocusedView(false);
      setPanelOpen(false);
      map.flyToBounds(TURKEY_BOUNDS, {
        padding: [20, 20],
        animate: true,
        duration: 0.7,
      });
    });

    const resizeObserver =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(() => {
            map.invalidateSize({ animate: false });
          })
        : null;
    resizeObserver?.observe(el);

    return () => {
      cancelled = true;
      el.removeEventListener("pointerdown", onContainerPointerDown);
      el.removeEventListener("mouseleave", onContainerMouseLeave);
      document.removeEventListener("pointerdown", onDocumentPointerDown);
      resizeObserver?.disconnect();
      tileGroupRef.current = null;
      graticuleRef.current = null;
      provinceLayerRef.current = null;
      yyaLayerRef.current = null;
      ysaLayerRef.current = null;
      markersLayerRef.current = null;
      hasFittedRef.current = false;
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Altlık haritayı güncelle
  useEffect(() => {
    const map = mapRef.current;
    const tileGroup = tileGroupRef.current;
    if (!map || !tileGroup) return;

    tileGroup.clearLayers();
    if (baseLayer === "arcgis") {
      L.tileLayer(ESRI_LIGHT_GRAY_BASE, {
        attribution: ESRI_ATTR,
        maxZoom: 16,
      }).addTo(tileGroup);
      L.tileLayer(ESRI_LIGHT_GRAY_REF, {
        maxZoom: 16,
      }).addTo(tileGroup);
    } else if (baseLayer === "atlas") {
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution:
          '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a>',
        maxZoom: 19,
      }).addTo(tileGroup);
    } else {
      L.tileLayer("https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png", {
        attribution:
          '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OSM</a> &copy; <a href="https://opentopomap.org" target="_blank" rel="noreferrer">OpenTopoMap</a>',
        maxZoom: 17,
        subdomains: "abc",
      }).addTo(tileGroup);
    }
  }, [baseLayer]);

  // Koordinat referans ızgarasını aç/kapat
  useEffect(() => {
    const map = mapRef.current;
    const graticule = graticuleRef.current;
    if (!map || !graticule) return;
    if (showGrid) {
      if (!map.hasLayer(graticule)) graticule.addTo(map);
    } else if (map.hasLayer(graticule)) {
      map.removeLayer(graticule);
    }
  }, [showGrid]);

  // İl sınırları katmanı
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !geoData) return;
    if (provinceLayerRef.current) {
      map.removeLayer(provinceLayerRef.current);
      provinceLayerRef.current = null;
    }
    provinceLayerRef.current = L.geoJSON(
      geoData.provinces as unknown as GeoJSON.GeoJsonObject,
      {
        style: () => ({
          color: ARCGIS_PROVINCE_COLOR,
          weight: 0.7,
          opacity: theme === "dark" ? 0.55 : 0.62,
        }),
        interactive: false,
      },
    ).addTo(map);
    if (!hasFittedRef.current) {
      hasFittedRef.current = true;
      map.fitBounds(TURKEY_BOUNDS, { padding: [20, 20], animate: false });
    }
  }, [geoData, theme]);

  // YYA (kelebek_turleri_yya1) — tam yuvarlak daireler, kelebek_turleri_buffer2.lyrx sembolojisi
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !geoData) return;
    if (yyaLayerRef.current) {
      map.removeLayer(yyaLayerRef.current);
      yyaLayerRef.current = null;
    }
    if (!showYya) return;
    const group = L.layerGroup();
    for (const feature of geoData.points.features) {
      const props = (feature.properties ?? {}) as RawProperties;
      const geom = feature.geometry;
      if (!geom || geom.type !== "Point" || !Array.isArray(geom.coordinates)) {
        continue;
      }
      const [lon, lat] = geom.coordinates as [number, number];
      const yyaKm = Number(props.YYA_buffer ?? 0);
      if (!Number.isFinite(lat) || !Number.isFinite(lon) || yyaKm <= 0) {
        continue;
      }
      const sira = Number(props.Sira_No ?? 0);
      const code = String(props.IUCN_Kodu ?? "VU") as "CR" | "EN" | "VU";
      const isActive = sira === activeTur.siraNo;
      const circle = L.circle([lat, lon], {
        radius: yyaKm * 1000,
        color: isActive ? RENK[code] ?? BUFFER2_STROKE : BUFFER2_STROKE,
        weight: isActive ? 1.6 : 0.7,
        opacity: isActive ? 0.95 : 0.85,
        fillColor: RENK[code] ?? "#fbc02d",
        fillOpacity: isActive ? 0.36 : 0.25,
      });
      const tur = TURLER.find((t) => t.siraNo === sira);
      if (tur) {
        circle.bindTooltip(`${tur.ad} · Yayılım alanı`, {
          className: "leaflet-species-tooltip",
          sticky: true,
        });
      }
      circle.on("click", (e) => {
        L.DomEvent.stopPropagation(e);
        map.scrollWheelZoom.enable();
        if (sira >= 1 && sira <= TURLER.length) {
          onSelectRef.current(sira - 1);
          setLayerTab("yya");
          setPanelOpen(true);
          setFocusedView(true);
          const dLat = yyaKm / 111.32;
          const dLon =
            yyaKm / (111.32 * Math.max(0.2, Math.cos((lat * Math.PI) / 180)));
          const bounds = L.latLngBounds(
            [lat - dLat, lon - dLon],
            [lat + dLat, lon + dLon],
          );
          if (bounds.isValid()) {
            map.flyToBounds(bounds.pad(0.65), {
              maxZoom: 11,
              animate: true,
              duration: 0.7,
            });
          }
        }
      });
      circle.addTo(group);
    }
    group.addTo(map);
    group.eachLayer((layer) => {
      (layer as L.Path).bringToBack();
    });
    provinceLayerRef.current?.bringToBack();
    yyaLayerRef.current = group;
  }, [activeTur.siraNo, geoData, showYya]);

  // YSA (kelebek_turleri_ysa1) — tam yuvarlak çekirdek yaşam alanı daireleri
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !geoData) return;
    if (ysaLayerRef.current) {
      map.removeLayer(ysaLayerRef.current);
      ysaLayerRef.current = null;
    }
    if (!showYsa) return;
    const group = L.layerGroup();
    for (const feature of geoData.points.features) {
      const props = (feature.properties ?? {}) as RawProperties;
      const geom = feature.geometry;
      if (!geom || geom.type !== "Point" || !Array.isArray(geom.coordinates)) {
        continue;
      }
      const [lon, lat] = geom.coordinates as [number, number];
      const ysaKm = Number(props.Yaricap_km ?? 0);
      if (!Number.isFinite(lat) || !Number.isFinite(lon) || ysaKm <= 0) {
        continue;
      }
      const sira = Number(props.Sira_No ?? 0);
      const code = String(props.IUCN_Kodu ?? "VU") as "CR" | "EN" | "VU";
      const isActive = sira === activeTur.siraNo;
      const color = RENK[code] ?? "#fbc02d";
      const circle = L.circle([lat, lon], {
        radius: ysaKm * 1000,
        color,
        weight: isActive ? 2.1 : 1.25,
        opacity: isActive ? 1 : 0.85,
        fillColor: color,
        fillOpacity: isActive ? 0.62 : 0.45,
      });
      const tur = TURLER.find((t) => t.siraNo === sira);
      if (tur) {
        circle.bindTooltip(`${tur.ad} · Yaşam alanı`, {
          className: "leaflet-species-tooltip",
          sticky: true,
        });
      }
      circle.on("click", (e) => {
        L.DomEvent.stopPropagation(e);
        map.scrollWheelZoom.enable();
        if (sira >= 1 && sira <= TURLER.length) {
          onSelectRef.current(sira - 1);
          setLayerTab("ysa");
          setPanelOpen(true);
          setFocusedView(true);
          const dLat = ysaKm / 111.32;
          const dLon =
            ysaKm / (111.32 * Math.max(0.2, Math.cos((lat * Math.PI) / 180)));
          const bounds = L.latLngBounds(
            [lat - dLat, lon - dLon],
            [lat + dLat, lon + dLon],
          );
          if (bounds.isValid()) {
            map.flyToBounds(bounds.pad(0.65), {
              maxZoom: 12,
              animate: true,
              duration: 0.7,
            });
          }
        }
      });
      circle.addTo(group);
    }
    group.addTo(map);
    group.eachLayer((layer) => {
      (layer as L.Path).bringToFront();
    });
    ysaLayerRef.current = group;
  }, [activeTur.siraNo, geoData, showYsa]);

  // Nokta (kelebek_turleri_nokta2) — kelebek_turleri_nokta2.lyrx sembolojisi
  useEffect(() => {
    const markers = markersLayerRef.current;
    if (!markers || !geoData) return;
    markers.clearLayers();
    if (!showPoints) return;

    for (const feature of geoData.points.features) {
      const props = (feature.properties ?? {}) as RawProperties;
      const geom = feature.geometry;
      if (!geom || geom.type !== "Point" || !Array.isArray(geom.coordinates)) {
        continue;
      }
      const [lon, lat] = geom.coordinates as [number, number];
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
      const sira = Number(props.Sira_No ?? 0);
      const code = String(props.IUCN_Kodu ?? "VU") as "CR" | "EN" | "VU";
      const isActive = sira === activeTur.siraNo;
      const color = RENK[code] ?? "#fbc02d";
      const tur = TURLER.find((t) => t.siraNo === sira);
      const label = tur?.ad ?? String(props.Turkce_Adi ?? "");

      const marker = L.marker([lat, lon], {
        icon: createPointSymbologyIcon(code, color, isActive),
        zIndexOffset: isActive ? 500 : 100,
      }).addTo(markers);

      if (label) {
        marker.bindTooltip(label, {
          className: "leaflet-species-tooltip",
          direction: "top",
          offset: [0, -8],
        });
      }
      marker.on("click", (e) => {
        L.DomEvent.stopPropagation(e);
        const map = mapRef.current;
        map?.scrollWheelZoom.enable();
        if (sira >= 1 && sira <= TURLER.length) {
          onSelectRef.current(sira - 1);
          setLayerTab("nokta");
          setPanelOpen(true);
          setFocusedView(true);
          const radiusKm = Number(props.Yaricap_km ?? props.YYA_buffer ?? 3);
          if (map && radiusKm > 0) {
            const dLat = radiusKm / 111.32;
            const dLon =
              radiusKm / (111.32 * Math.max(0.2, Math.cos((lat * Math.PI) / 180)));
            const bounds = L.latLngBounds(
              [lat - dLat, lon - dLon],
              [lat + dLat, lon + dLon],
            );
            if (bounds.isValid()) {
              map.flyToBounds(bounds.pad(0.65), {
                maxZoom: 12,
                animate: true,
                duration: 0.7,
              });
            }
          }
        }
      });
    }
  }, [activeTur.siraNo, geoData, showPoints]);

  // Seçili türe odaklanıldığında YYA daire sınırlarına yumuşakça uç
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !geoData || !focusedView) return;
    const match = geoData.points.features.find(
      (f) => Number(f.properties?.Sira_No ?? 0) === activeTur.siraNo,
    );
    const geom = match?.geometry;
    if (match && geom && geom.type === "Point" && Array.isArray(geom.coordinates)) {
      const [lon, lat] = geom.coordinates as [number, number];
      const props = (match.properties ?? {}) as RawProperties;
      const radiusKm = Number(props.YYA_buffer ?? props.Yaricap_km ?? 5);
      if (Number.isFinite(lat) && Number.isFinite(lon) && radiusKm > 0) {
        const dLat = radiusKm / 111.32;
        const dLon =
          radiusKm / (111.32 * Math.max(0.2, Math.cos((lat * Math.PI) / 180)));
        const bounds = L.latLngBounds(
          [lat - dLat, lon - dLon],
          [lat + dLat, lon + dLon],
        );
        if (bounds.isValid()) {
          map.flyToBounds(bounds.pad(0.65), {
            maxZoom: 11,
            animate: true,
            duration: 0.75,
          });
        }
      }
    }
  }, [activeTur.siraNo, focusedView, geoData]);

  const activeRows = useMemo(() => {
    if (!geoData) return [];
    const list =
      layerTab === "yya"
        ? geoData.yya.features
        : layerTab === "ysa"
          ? geoData.ysa.features
          : geoData.points.features;
    return [...list].sort(
      (a, b) =>
        Number(a.properties?.Sira_No ?? 0) - Number(b.properties?.Sira_No ?? 0),
    );
  }, [geoData, layerTab]);

  const selectedProps = useMemo<RawProperties | null>(() => {
    const found = activeRows.find(
      (f) => Number(f.properties?.Sira_No ?? 0) === activeTur.siraNo,
    );
    return found?.properties ?? null;
  }, [activeRows, activeTur.siraNo]);

  const tableRows = useMemo(
    () => (selectedProps ? buildAttributeRows(selectedProps, layerTab) : []),
    [layerTab, selectedProps],
  );

  const handleResetTurkey = () => {
    setFocusedView(false);
    mapRef.current?.flyToBounds(TURKEY_BOUNDS, {
      padding: [20, 20],
      animate: true,
      duration: 0.7,
    });
  };

  return (
    <section
      id="harita-ozniteli"
      className="arcgis-section"
      aria-labelledby="arcgis-heading"
      style={{ "--wing-primary": activeTur.kanatRenk.birincil } as CSSProperties}
    >
      <div className="arcgis-header">
        <h2 id="arcgis-heading">Yayılım Haritası</h2>
      </div>

      <div className="arcgis-frame" ref={frameRef}>
        <div
          className={`arcgis-map-pane${baseLayer === "arcgis" && theme === "dark" ? " is-arcgis-dark" : ""}${baseLayer === "atlas" && theme === "dark" ? " is-atlas-dark" : ""}${theme === "light" ? " is-light" : ""}`}
        >
          <div
            ref={containerRef}
            className="arcgis-map-host"
            aria-label="ArcGIS Pro kelebek yayılım haritası"
          />

          {loadError && (
            <div className="scene-error" role="alert">
              {loadError}
            </div>
          )}

          <div className="explorer-map-controls">
            <div
              className="map-glass-segment"
              role="group"
              aria-label="Altlık ve katman kontrolleri"
            >
              <button
                type="button"
                className={`map-segment-btn${baseLayer === "arcgis" ? " is-active" : ""}`}
                aria-pressed={baseLayer === "arcgis"}
                onClick={() => setBaseLayer("arcgis")}
              >
                ArcGIS
              </button>
              <button
                type="button"
                className={`map-segment-btn${baseLayer === "atlas" ? " is-active" : ""}`}
                aria-pressed={baseLayer === "atlas"}
                onClick={() => setBaseLayer("atlas")}
              >
                Atlas
              </button>
              <button
                type="button"
                className={`map-segment-btn${baseLayer === "topo" ? " is-active" : ""}`}
                aria-pressed={baseLayer === "topo"}
                onClick={() => setBaseLayer("topo")}
              >
                Topo
              </button>
              <span className="map-segment-divider" aria-hidden="true" />
              <button
                type="button"
                className={`map-segment-btn${showYya ? " is-active" : ""}`}
                aria-pressed={showYya}
                onClick={() => setShowYya((v) => !v)}
                title="Yayılım alanı katmanını aç/kapat"
              >
                YYA
              </button>
              <button
                type="button"
                className={`map-segment-btn${showYsa ? " is-active" : ""}`}
                aria-pressed={showYsa}
                onClick={() => setShowYsa((v) => !v)}
                title="Yaşam alanı katmanını aç/kapat"
              >
                YSA
              </button>
              <button
                type="button"
                className={`map-segment-btn${showPoints ? " is-active" : ""}`}
                aria-pressed={showPoints}
                onClick={() => setShowPoints((v) => !v)}
                title="Nokta katmanını aç/kapat"
              >
                Nokta
              </button>
              <button
                type="button"
                className={`map-segment-btn${showGrid ? " is-active" : ""}`}
                aria-pressed={showGrid}
                onClick={() => setShowGrid((v) => !v)}
                title="Enlem/boylam referans ızgarasını aç/kapat"
              >
                Izgara
              </button>
              <span className="map-segment-divider" aria-hidden="true" />
              <button
                type="button"
                className={`map-segment-btn${focusedView ? " is-active" : ""}`}
                aria-pressed={focusedView}
                onClick={() =>
                  focusedView ? handleResetTurkey() : setFocusedView(true)
                }
              >
                {focusedView ? "Türkiye geneli" : "Seçili tür"}
              </button>
            </div>
          </div>

          <div
            className="explorer-map-zoom"
            role="group"
            aria-label="Harita yakınlaştırma"
          >
            <button
              type="button"
              className="map-zoom-btn"
              aria-label="Yakınlaştır"
              onClick={() => mapRef.current?.zoomIn()}
            >
              +
            </button>
            <span className="map-zoom-divider" aria-hidden="true" />
            <button
              type="button"
              className="map-zoom-btn"
              aria-label="Uzaklaştır"
              onClick={() => mapRef.current?.zoomOut()}
            >
              −
            </button>
          </div>

          <div className="arcgis-map-legend" aria-label="IUCN gösterimi">
            {(["CR", "EN", "VU"] as const).map((cat) => (
              <span key={cat}>
                <i style={{ backgroundColor: RENK[cat] }} />
                <strong>{cat}</strong> {KAT_AD[cat]}
              </span>
            ))}
            <small>
              Açık dış halka: Yayılım alanı (YYA) · Koyu iç halka: Yaşam alanı
              (YSA) · Merkez nokta: Tür kaydı
            </small>
          </div>
        </div>

        {panelOpen && (
          <aside
            className="arcgis-table-pane"
            aria-label="Seçilen kayıt öznitelik tablosu"
          >
            <div className="arcgis-table-toolbar">
              <div
                className="arcgis-layer-tabs"
                role="tablist"
                aria-label="Katman seçimi"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={layerTab === "yya"}
                  className={`arcgis-layer-tab${layerTab === "yya" ? " is-active" : ""}`}
                  onClick={() => setLayerTab("yya")}
                >
                  Yayılım Alanı
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={layerTab === "ysa"}
                  className={`arcgis-layer-tab${layerTab === "ysa" ? " is-active" : ""}`}
                  onClick={() => setLayerTab("ysa")}
                >
                  Yaşam Alanı
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={layerTab === "nokta"}
                  className={`arcgis-layer-tab${layerTab === "nokta" ? " is-active" : ""}`}
                  onClick={() => setLayerTab("nokta")}
                >
                  Nokta
                </button>
              </div>
              <button
                type="button"
                className="attribute-close"
                aria-label="Tabloyu kapat"
                onClick={() => setPanelOpen(false)}
              >
                ×
              </button>
            </div>

            <div className="arcgis-selected-banner">
              <div className="arcgis-selected-text">
                <h3>{activeTur.ad}</h3>
                <p>{activeTur.latin}</p>
              </div>
              {activeThumb && (
                <img
                  src={activeThumb}
                  alt={activeTur.ad}
                  className="arcgis-species-thumb"
                />
              )}
            </div>

            <div className="arcgis-kv-scroll">
              <table className="arcgis-kv-table">
                <thead>
                  <tr>
                    <th>Bilgi</th>
                    <th>Değer</th>
                  </tr>
                </thead>
                <tbody>
                  {tableRows.length > 0 ? (
                    tableRows.map((row) => (
                      <tr key={row.label}>
                        <td>{row.label}</td>
                        <td>{row.value}</td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={2}>Tür bilgileri yükleniyor…</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <button
              type="button"
              className="arcgis-open-3d-btn"
              onClick={() => onOpenIn3D(activeTur.siraNo - 1)}
            >
              3B sahnede incele
            </button>
          </aside>
        )}
      </div>
    </section>
  );
}
