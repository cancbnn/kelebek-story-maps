import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { TURLER, type Tur } from "@/data";
import { KAT_AD, RENK } from "@/theme";

type MapTheme = "dark" | "light";
type BaseLayerMode = "arcgis" | "atlas" | "topo";

interface ExplorerBufferMapProps {
  activeTur: Tur;
  overview: boolean;
  theme: MapTheme;
  onToggleOverview: () => void;
  onSelectSpecies: (index: number) => void;
}

interface GeoJsonProperties {
  Sira_No?: number;
  Turkce_Adi?: string;
  IUCN_Kodu?: string;
  YSA_KM2?: number;
  Yaricap_km?: number;
  [key: string]: unknown;
}

interface GeoJsonFeature {
  type: "Feature";
  properties: GeoJsonProperties | null;
  geometry: {
    type: string;
    coordinates: unknown;
  } | null;
}

interface GeoJsonCollection {
  type: "FeatureCollection";
  features: GeoJsonFeature[];
}

interface LoadedGeoData {
  provinces: GeoJsonCollection;
  ranges: GeoJsonCollection;
  points: GeoJsonCollection;
}

const DATA_BASE = `${import.meta.env.BASE_URL}data/`;

const TURKEY_BOUNDS: L.LatLngBoundsExpression = [
  [35.6, 25.6],
  [42.3, 45.0],
];

// Yalnızca Türkiye geneli uzak görünümde (zoom <= 6) üst üste binen pinleri görsel olarak ayırır.
// Gerçek GeoJSON poligonları ve yakın görünümdeki pinler her zaman gerçek koordinattadır.
const OVERVIEW_PIN_OFFSETS: Record<number, [number, number]> = {
  1: [0.0, -0.42],   // Hatay — güneye kaydır
  4: [0.42, 0.42],   // Adana/Toros — kuzeydoğuya kaydır
  5: [0.18, -0.58],  // Tanker — güneybatıya kaydır
  6: [-0.28, 0.62],  // Merhaba — doğu-güneydoğuya kaydır
  7: [0.68, 0.16],   // Artvin — kuzeye kaydır
  8: [0.35, -0.48],  // Carbonell — batı-kuzeybatıya kaydır
  9: [-0.36, 0.35],  // İfikarmon — güneydoğuya kaydır
  10: [-0.24, -0.55], // Wiskott — batıya kaydır
};

const ESRI_LIGHT_GRAY_BASE =
  "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}";
const ESRI_LIGHT_GRAY_REF =
  "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Reference/MapServer/tile/{z}/{y}/{x}";

const ARCGIS_PROVINCE_COLOR = "#613382";
const ARCGIS_BUFFER_STROKE = "#6e6e6e";

const TILE_CONFIGS: Record<
  Exclude<BaseLayerMode, "arcgis">,
  { url: string; attribution: string; maxZoom: number; subdomains?: string }
> = {
  atlas: {
    url: "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
    attribution:
      '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a>',
    maxZoom: 19,
  },
  topo: {
    url: "https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png",
    attribution:
      '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OSM</a> &copy; <a href="https://opentopomap.org" target="_blank" rel="noreferrer">OpenTopoMap</a>',
    maxZoom: 17,
    subdomains: "abc",
  },
};

let cachedDataPromise: Promise<LoadedGeoData> | null = null;

function loadGeoData(): Promise<LoadedGeoData> {
  if (!cachedDataPromise) {
    cachedDataPromise = Promise.all([
      fetch(`${DATA_BASE}il-sinirlari.geojson`).then((r) => {
        if (!r.ok) throw new Error(`il-sinirlari HTTP ${r.status}`);
        return r.json() as Promise<GeoJsonCollection>;
      }),
      fetch(`${DATA_BASE}kelebek-yayilim-alanlari.geojson`).then((r) => {
        if (!r.ok) throw new Error(`yayilim HTTP ${r.status}`);
        return r.json() as Promise<GeoJsonCollection>;
      }),
      fetch(`${DATA_BASE}kelebek-noktalar.geojson`).then((r) => {
        if (!r.ok) throw new Error(`noktalar HTTP ${r.status}`);
        return r.json() as Promise<GeoJsonCollection>;
      }),
    ]).then(([provinces, ranges, points]) => ({ provinces, ranges, points }));
  }
  return cachedDataPromise;
}

function createNumberedMarkerIcon(color: string, num: number, isActive: boolean) {
  const size = isActive ? 22 : 18;
  const stroke = isActive ? 2 : 1.5;
  const fontSize = isActive ? 10.5 : 9;
  return L.divIcon({
    className: `leaflet-species-pin${isActive ? " is-active" : ""}`,
    html: `<span style="width:${size}px;height:${size}px;background:${color};border-width:${stroke}px;font-size:${fontSize}px;">${num}</span>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  });
}

function createFocusDotIcon(color: string) {
  return L.divIcon({
    className: "leaflet-focus-dot",
    html: `<span style="--dot-color:${color};"><i></i></span>`,
    iconSize: [28, 28],
    iconAnchor: [14, 14],
  });
}

function getTurByOrder(order: unknown): Tur | undefined {
  if (typeof order !== "number") return undefined;
  return TURLER.find((t) => t.siraNo === order);
}

export function ExplorerBufferMap({
  activeTur,
  overview,
  theme,
  onToggleOverview,
  onSelectSpecies,
}: ExplorerBufferMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.LayerGroup | null>(null);
  const provinceLayerRef = useRef<L.GeoJSON | null>(null);
  const rangesLayerRef = useRef<L.GeoJSON | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const geoDataRef = useRef<LoadedGeoData | null>(null);
  const rangeBoundsMapRef = useRef<Map<number, L.LatLngBounds>>(new Map());
  const onSelectSpeciesRef = useRef(onSelectSpecies);
  const hasFittedRef = useRef(false);
  const prevOverviewRef = useRef(overview);
  const prevTurIdRef = useRef(activeTur.id);

  const [baseLayer, setBaseLayer] = useState<BaseLayerMode>("arcgis");
  const [dataReady, setDataReady] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [zoomLevel, setZoomLevel] = useState(6);

  useEffect(() => {
    onSelectSpeciesRef.current = onSelectSpecies;
  }, [onSelectSpecies]);

  // Harita örneğini oluştur ve konteyner boyut değişimlerini izle
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const map = L.map(el, {
      zoomControl: false,
      scrollWheelZoom: false,
      attributionControl: true,
      center: [39.0, 35.2],
      zoom: 6,
      minZoom: 4,
      maxZoom: 17,
    });
    map.attributionControl.setPrefix(false);
    map.on("zoomend", () => {
      setZoomLevel(map.getZoom());
    });
    mapRef.current = map;

    const markersGroup = L.layerGroup().addTo(map);
    markersLayerRef.current = markersGroup;
    const rangeBoundsMap = rangeBoundsMapRef.current;

    let cancelled = false;
    loadGeoData()
      .then((data) => {
        if (cancelled || !mapRef.current) return;
        geoDataRef.current = data;
        setLoadError("");
        setDataReady(true);
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        console.error("Harita GeoJSON verileri yüklenemedi.", error);
        cachedDataPromise = null;
        setLoadError("Harita verileri yüklenemedi.");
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
      resizeObserver?.disconnect();
      tileLayerRef.current = null;
      provinceLayerRef.current = null;
      rangesLayerRef.current = null;
      markersLayerRef.current = null;
      hasFittedRef.current = false;
      rangeBoundsMap.clear();
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Altlık harita katmanını tema ve ArcGIS/Atlas/Topo seçimine göre güncelle
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current);
    }

    const group = L.layerGroup();
    if (baseLayer === "arcgis") {
      L.tileLayer(ESRI_LIGHT_GRAY_BASE, {
        attribution:
          '&copy; <a href="https://www.esri.com/" target="_blank" rel="noreferrer">Esri</a>, HERE, Garmin, NOAA, USGS, OSM',
        maxZoom: 16,
      }).addTo(group);
      L.tileLayer(ESRI_LIGHT_GRAY_REF, {
        maxZoom: 16,
      }).addTo(group);
    } else {
      const cfg = TILE_CONFIGS[baseLayer];
      L.tileLayer(cfg.url, {
        attribution: cfg.attribution,
        maxZoom: cfg.maxZoom,
        ...(cfg.subdomains ? { subdomains: cfg.subdomains } : {}),
      }).addTo(group);
    }

    group.addTo(map);
    group.eachLayer((layer) => {
      if ("bringToBack" in layer && typeof layer.bringToBack === "function") {
        layer.bringToBack();
      }
    });
    tileLayerRef.current = group;
  }, [baseLayer]);

  // İl sınırları katmanını tema / altlık moduna göre güncelle
  useEffect(() => {
    const map = mapRef.current;
    const data = geoDataRef.current;
    if (!map || !data || !dataReady) return;

    if (provinceLayerRef.current) {
      map.removeLayer(provinceLayerRef.current);
    }

    const strokeColor =
      baseLayer === "arcgis"
        ? theme === "dark"
          ? "rgba(182, 134, 214, 0.58)"
          : ARCGIS_PROVINCE_COLOR
        : baseLayer === "topo"
          ? "rgba(28, 38, 32, 0.34)"
          : theme === "light"
            ? "rgba(38, 52, 42, 0.30)"
            : "rgba(228, 236, 232, 0.24)";

    provinceLayerRef.current = L.geoJSON(
      data.provinces as unknown as GeoJSON.GeoJsonObject,
      {
        interactive: false,
        style: () => ({
          color: strokeColor,
          weight: baseLayer === "arcgis" ? 0.95 : 0.9,
          opacity: baseLayer === "arcgis" ? 0.78 : 1,
        }),
      },
    ).addTo(map);
  }, [baseLayer, dataReady, theme]);

  // Yayılım (buffer) poligonlarını, işaretçileri ve kamera odağını güncelle
  useEffect(() => {
    const map = mapRef.current;
    const data = geoDataRef.current;
    const markersGroup = markersLayerRef.current;
    if (!map || !data || !markersGroup || !dataReady) return;

    if (rangesLayerRef.current) {
      map.removeLayer(rangesLayerRef.current);
    }
    markersGroup.clearLayers();
    rangeBoundsMapRef.current.clear();

    const rangesLayer = L.geoJSON(
      data.ranges as unknown as GeoJSON.GeoJsonObject,
      {
        style: (feature) => {
          const order = (feature?.properties as GeoJsonProperties | null)
            ?.Sira_No;
          const tur = getTurByOrder(order);
          const isCurrent = tur?.siraNo === activeTur.siraNo;
          const color = tur ? RENK[tur.kat] : "#fbc02d";

          if (overview) {
            return {
              color: baseLayer === "arcgis" && !isCurrent ? ARCGIS_BUFFER_STROKE : color,
              weight: isCurrent ? 2.4 : 1.2,
              dashArray: baseLayer === "arcgis" && !isCurrent ? "5 3" : undefined,
              opacity: isCurrent ? 1 : 0.78,
              fillColor: color,
              fillOpacity: isCurrent ? 0.34 : 0.22,
            };
          }

          return {
            color: baseLayer === "arcgis" && !isCurrent ? ARCGIS_BUFFER_STROKE : color,
            weight: isCurrent ? 2.5 : 1.1,
            dashArray: baseLayer === "arcgis" && !isCurrent ? "5 3" : undefined,
            opacity: isCurrent ? 1 : 0.45,
            fillColor: color,
            fillOpacity: isCurrent ? 0.34 : 0.14,
          };
        },
        onEachFeature: (feature, layer) => {
          const props = feature.properties as GeoJsonProperties | null;
          const order = props?.Sira_No;
          const tur = getTurByOrder(order);
          if (!tur) return;

          if ("getBounds" in layer && typeof layer.getBounds === "function") {
            const b = layer.getBounds();
            if (b.isValid()) {
              rangeBoundsMapRef.current.set(tur.siraNo, b);
            }
          }

          layer.on("click", () => {
            onSelectSpeciesRef.current(tur.siraNo - 1);
          });

          layer.bindTooltip(
            `${String(tur.siraNo).padStart(2, "0")} ${tur.ad} · ${tur.ysaKm2} km² (r = ${tur.yaricapKm} km tampon)`,
            {
              direction: "top",
              sticky: true,
              className: "leaflet-species-tooltip",
            },
          );
        },
      },
    ).addTo(map);
    rangesLayerRef.current = rangesLayer;

    // Tür merkez noktaları (uzak Türkiye görünümünde yoğun kümeleri görsel olarak ayır)
    const useOverviewOffsets = overview && zoomLevel <= 6;
    for (const feat of data.points.features) {
      const order = feat.properties?.Sira_No;
      const tur = getTurByOrder(order);
      if (!tur || !feat.geometry || feat.geometry.type !== "Point") continue;
      const coords = feat.geometry.coordinates as number[];
      const lon = coords[0];
      const lat = coords[1];
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;

      const offset = useOverviewOffsets ? OVERVIEW_PIN_OFFSETS[tur.siraNo] : undefined;
      const displayLat = offset ? lat + offset[0] : lat;
      const displayLon = offset ? lon + offset[1] : lon;

      const color = RENK[tur.kat];
      const isCurrent = tur.siraNo === activeTur.siraNo;

      const icon = overview
        ? createNumberedMarkerIcon(color, tur.siraNo, isCurrent)
        : isCurrent
          ? createFocusDotIcon(color)
          : createNumberedMarkerIcon(color, tur.siraNo, false);

      const marker = L.marker([displayLat, displayLon], {
        icon,
        zIndexOffset: isCurrent ? 500 : 100,
      }).addTo(markersGroup);

      marker.on("click", () => {
        onSelectSpeciesRef.current(tur.siraNo - 1);
      });
      marker.bindTooltip(
        `${String(tur.siraNo).padStart(2, "0")} ${tur.ad}`,
        {
          direction: "top",
          offset: [0, -12],
          className: "leaflet-species-tooltip",
        },
      );
    }

    const prevOverview = prevOverviewRef.current;
    const prevTurId = prevTurIdRef.current;
    const viewTargetChanged =
      !hasFittedRef.current ||
      prevOverview !== overview ||
      prevTurId !== activeTur.id;

    if (viewTargetChanged) {
      const reducedMotion = window.matchMedia(
        "(prefers-reduced-motion: reduce)",
      ).matches;
      const animate = hasFittedRef.current && !reducedMotion;

      if (overview) {
        map.flyToBounds(TURKEY_BOUNDS, {
          padding: [18, 18],
          animate,
          duration: animate ? 0.85 : 0,
        });
      } else {
        const targetBounds = rangeBoundsMapRef.current.get(activeTur.siraNo);
        if (targetBounds && targetBounds.isValid()) {
          map.flyToBounds(targetBounds, {
            padding: [42, 42],
            maxZoom: 12,
            animate,
            duration: animate ? 0.85 : 0,
          });
        } else {
          map.flyTo([activeTur.lat, activeTur.lon], 11, {
            animate,
            duration: animate ? 0.85 : 0,
          });
        }
      }
      prevOverviewRef.current = overview;
      prevTurIdRef.current = activeTur.id;
      hasFittedRef.current = true;
    }
  }, [activeTur, baseLayer, dataReady, overview, zoomLevel]);

  return (
    <div
      className={`explorer-map-pane${theme === "light" ? " is-light" : ""}${baseLayer === "topo" ? " is-topo" : ""}${baseLayer === "arcgis" && theme === "dark" ? " is-arcgis-dark" : ""}${baseLayer === "atlas" && theme === "dark" ? " is-atlas-dark" : ""}`}
    >
      <div
        className="explorer-map-host"
        ref={containerRef}
        aria-label={`${activeTur.ad} yayılım alanı haritası`}
      />

      {loadError && (
        <div className="scene-error" role="alert">
          {loadError}
        </div>
      )}

      <div className="explorer-map-controls">
        <div className="map-glass-segment" role="group" aria-label="Harita görünümü">
          <button
            type="button"
            className="map-segment-btn"
            aria-pressed={overview}
            onClick={onToggleOverview}
          >
            {overview ? "Türe odaklan" : "Türkiye geneli"}
          </button>
          <span className="map-segment-divider" aria-hidden="true" />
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
        </div>
      </div>

      <div className="explorer-map-zoom" role="group" aria-label="Harita yakınlaştırma">
        <button
          type="button"
          className="map-zoom-btn"
          aria-label="Yakınlaştır"
          onClick={() => mapRef.current?.zoomIn()}
        >
          <svg
            width="14"
            height="14"
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            aria-hidden="true"
          >
            <path d="M8 3.5v9M3.5 8h9" />
          </svg>
        </button>
        <span className="map-zoom-divider" aria-hidden="true" />
        <button
          type="button"
          className="map-zoom-btn"
          aria-label="Uzaklaştır"
          onClick={() => mapRef.current?.zoomOut()}
        >
          <svg
            width="14"
            height="14"
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            aria-hidden="true"
          >
            <path d="M3.5 8h9" />
          </svg>
        </button>
      </div>

      <div className="explorer-map-info">
        <span className="risk-pill map-risk-pill">
          <i style={{ backgroundColor: RENK[activeTur.kat] }} />
          <strong>{activeTur.kat}</strong>
          <span>{KAT_AD[activeTur.kat]}</span>
        </span>
        <strong>{activeTur.ad}</strong>
        <small>
          {activeTur.bolge.split(",")[0].trim()} · {activeTur.rakim} m ·{" "}
          {activeTur.ysaKm2} km² · r = {activeTur.yaricapKm} km
        </small>
        <small className="map-buffer-note">
          Daire: tahmini yayılım alanı (YSA, r yarıçaplı tampon)
        </small>
      </div>
    </div>
  );
}
