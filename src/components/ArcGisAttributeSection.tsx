import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { TURLER } from "@/data";
import { KAT_AD, RENK } from "@/theme";

type MapTheme = "dark" | "light";
type BaseLayerMode = "arcgis" | "atlas" | "topo";
type LayerTab = "buffer" | "nokta";

interface ArcGisAttributeSectionProps {
  selectedIndex: number;
  theme: MapTheme;
  initialPanelOpen?: boolean;
  onSelectSpecies: (index: number) => void;
  onOpenIn3D: (index: number) => void;
}

interface RawProperties {
  OBJECTID?: number;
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
  Buffer_dist?: string;
  Shape_Length?: number;
  Shape_Area?: number;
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
  ranges: GeoJsonCollection;
  points: GeoJsonCollection;
}

const DATA_BASE = `${import.meta.env.BASE_URL}data/`;

const TURKEY_BOUNDS: L.LatLngBoundsExpression = [
  [35.6, 25.6],
  [42.3, 45.0],
];

const ARCGIS_PROVINCE_COLOR = "#613382";
const ARCGIS_BUFFER_STROKE = "#6e6e6e";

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

const BUFFER_FIELDS: ReadonlyArray<{ key: keyof RawProperties; label: string }> = [
  { key: "OBJECTID", label: "OBJECTID" },
  { key: "Sira_No", label: "Sira_No" },
  { key: "Turkce_Adi", label: "Turkce_Adi" },
  { key: "Bilimsel_Adi", label: "Bilimsel_Adi" },
  { key: "IUCN_Kodu", label: "IUCN_Kodu" },
  { key: "Tehdit_Durumu", label: "Tehdit_Durumu" },
  { key: "Yasadigi_Bolge", label: "Yasadigi_Bolge" },
  { key: "Rakim_m", label: "Rakim_m" },
  { key: "Ucus_donemi", label: "Ucus_donemi" },
  { key: "Baslica_Tehditler", label: "Baslica_Tehditler" },
  { key: "Decimal_latitude", label: "Decimal_latitude" },
  { key: "Decimal_longitude", label: "Decimal_longitude" },
  { key: "YSA_KM2", label: "YSA_KM2" },
  { key: "Yaricap_km", label: "Yaricap_km" },
  { key: "Buffer_dist", label: "Buffer_dist" },
  { key: "Shape_Length", label: "Shape_Length (m)" },
  { key: "Shape_Area", label: "Shape_Area (m²)" },
];

const POINT_FIELDS = BUFFER_FIELDS.slice(0, 14);

function formatValue(key: keyof RawProperties, value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "number") {
    if (key === "Shape_Length" || key === "Shape_Area") {
      return value.toLocaleString("tr-TR", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      });
    }
    if (key === "Decimal_latitude" || key === "Decimal_longitude") {
      return value.toFixed(4);
    }
    return String(value);
  }
  return String(value);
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

export function ArcGisAttributeSection({
  selectedIndex,
  theme,
  initialPanelOpen = false,
  onSelectSpecies,
  onOpenIn3D,
}: ArcGisAttributeSectionProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileGroupRef = useRef<L.LayerGroup | null>(null);
  const graticuleRef = useRef<L.LayerGroup | null>(null);
  const provinceLayerRef = useRef<L.GeoJSON | null>(null);
  const rangesLayerRef = useRef<L.GeoJSON | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const onSelectRef = useRef(onSelectSpecies);
  const hasFittedRef = useRef(false);

  const [geoData, setGeoData] = useState<LoadedArcGisData | null>(null);
  const [loadError, setLoadError] = useState("");
  const [baseLayer, setBaseLayer] = useState<BaseLayerMode>("arcgis");
  const [panelOpen, setPanelOpen] = useState(initialPanelOpen);
  const [layerTab, setLayerTab] = useState<LayerTab>("buffer");
  const [showGrid, setShowGrid] = useState(true);
  const [focusedView, setFocusedView] = useState(false);

  const activeTur = TURLER[selectedIndex] ?? TURLER[0];

  useEffect(() => {
    onSelectRef.current = onSelectSpecies;
  }, [onSelectSpecies]);

  // Haritayı kur ve gerçek GDB GeoJSON verilerini yükle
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
      tileGroupRef.current = null;
      graticuleRef.current = null;
      provinceLayerRef.current = null;
      rangesLayerRef.current = null;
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

  // İl sınırları katmanı (ArcGIS Pro'daki #613382 mor çizgi sembolojisi)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !geoData) return;

    if (provinceLayerRef.current) {
      map.removeLayer(provinceLayerRef.current);
    }

    const strokeColor =
      baseLayer === "arcgis"
        ? theme === "dark"
          ? "rgba(182, 134, 214, 0.58)"
          : ARCGIS_PROVINCE_COLOR
        : baseLayer === "topo"
          ? "rgba(28, 38, 32, 0.36)"
          : theme === "light"
            ? "rgba(38, 52, 42, 0.34)"
            : "rgba(228, 236, 232, 0.28)";

    provinceLayerRef.current = L.geoJSON(
      geoData.provinces as unknown as GeoJSON.GeoJsonObject,
      {
        interactive: false,
        style: () => ({
          color: strokeColor,
          weight: baseLayer === "arcgis" ? 0.9 : 0.85,
          opacity: baseLayer === "arcgis" ? 0.72 : 1,
        }),
      },
    ).addTo(map);
  }, [baseLayer, geoData, theme]);

  // Buffer poligonları ve nokta katmanı (tıklanınca sağda attribute table açılır)
  useEffect(() => {
    const map = mapRef.current;
    const markers = markersLayerRef.current;
    if (!map || !markers || !geoData) return;

    if (rangesLayerRef.current) {
      map.removeLayer(rangesLayerRef.current);
    }
    markers.clearLayers();

    const boundsMap = new Map<number, L.LatLngBounds>();

    const rangesLayer = L.geoJSON(
      geoData.ranges as unknown as GeoJSON.GeoJsonObject,
      {
        style: (feature) => {
          const order = Number(feature?.properties?.Sira_No ?? 0);
          const tur = TURLER.find((t) => t.siraNo === order);
          const isCurrent = order === activeTur.siraNo;
          const fillColor = tur ? RENK[tur.kat] : "#fbc02d";
          return {
            color: isCurrent ? fillColor : ARCGIS_BUFFER_STROKE,
            weight: isCurrent ? 2.4 : 1.0,
            dashArray: isCurrent ? undefined : "5 3",
            opacity: isCurrent ? 1 : 0.85,
            fillColor,
            fillOpacity: isCurrent ? 0.36 : 0.25,
          };
        },
        onEachFeature: (feature, layer) => {
          const order = Number(feature.properties?.Sira_No ?? 0);
          const tur = TURLER.find((t) => t.siraNo === order);
          if (!tur) return;

          if ("getBounds" in layer && typeof layer.getBounds === "function") {
            const b = layer.getBounds();
            if (b.isValid()) boundsMap.set(order, b);
          }

          layer.on("click", () => {
            setLayerTab("buffer");
            setPanelOpen(true);
            onSelectRef.current(tur.siraNo - 1);
          });

          layer.bindTooltip(
            `${String(tur.siraNo).padStart(2, "0")} ${tur.ad} (${tur.kat}) · ${tur.ysaKm2} km²`,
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

    for (const feat of geoData.points.features) {
      const order = Number(feat.properties?.Sira_No ?? 0);
      const tur = TURLER.find((t) => t.siraNo === order);
      if (!tur || !feat.geometry || feat.geometry.type !== "Point") continue;
      const [lon, lat] = feat.geometry.coordinates as number[];
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
      const isCurrent = order === activeTur.siraNo;
      const color = RENK[tur.kat];

      const size = isCurrent ? 24 : 18;
      const marker = L.marker([lat, lon], {
        zIndexOffset: isCurrent ? 500 : 120,
        icon: L.divIcon({
          className: `leaflet-species-pin arcgis-pin${isCurrent ? " is-active" : ""}`,
          html: `<span style="width:${size}px;height:${size}px;background:${color};border-width:${isCurrent ? 2.5 : 1.5}px;font-size:${isCurrent ? 11 : 9}px;">${order}</span>`,
          iconSize: [size, size],
          iconAnchor: [size / 2, size / 2],
        }),
      }).addTo(markers);

      marker.on("click", () => {
        setLayerTab("nokta");
        setPanelOpen(true);
        onSelectRef.current(tur.siraNo - 1);
      });
      marker.bindTooltip(
        `${String(order).padStart(2, "0")} ${tur.ad} — öznitelikleri görüntüle`,
        {
          direction: "top",
          offset: [0, -10],
          className: "leaflet-species-tooltip",
        },
      );
    }

    if (!hasFittedRef.current) {
      map.fitBounds(TURKEY_BOUNDS, { padding: [20, 20], animate: false });
      hasFittedRef.current = true;
    } else if (focusedView) {
      const targetBounds = boundsMap.get(activeTur.siraNo);
      if (targetBounds && targetBounds.isValid()) {
        map.flyToBounds(targetBounds, {
          padding: [48, 48],
          maxZoom: 11,
          animate: true,
          duration: 0.75,
        });
      }
    }
  }, [activeTur.siraNo, focusedView, geoData]);

  const activeRows = useMemo(() => {
    if (!geoData) return [];
    const list =
      layerTab === "buffer"
        ? geoData.ranges.features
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

  const fields = layerTab === "buffer" ? BUFFER_FIELDS : POINT_FIELDS;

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

      <div className="arcgis-frame">
        {/* SOL: ArcGIS Pro Harita + Referans Izgarası */}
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
            <div className="map-glass-segment" role="group" aria-label="Altlık ve ızgara kontrolleri">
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
                className={`map-segment-btn${showGrid ? " is-active" : ""}`}
                aria-pressed={showGrid}
                onClick={() => setShowGrid((v) => !v)}
                title="Enlem/boylam referans ızgarasını aç/kapat"
              >
                Izgara
              </button>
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

          <div className="explorer-map-zoom" role="group" aria-label="Harita yakınlaştırma">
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
              Not: Paket içinde ayrı bir fishnet/grid katmanı bulunmuyor; kesikli
              ızgara WGS84 referans koordinat çizgileridir.
            </small>
          </div>
        </div>

        {panelOpen && (
          <aside className="arcgis-table-pane" aria-label="Seçilen kayıt öznitelik tablosu">
            <div className="arcgis-table-toolbar">
              <div className="arcgis-layer-tabs" role="tablist" aria-label="Katman">
                <button type="button" role="tab" aria-selected={layerTab === "buffer"}
                  className={`arcgis-layer-tab${layerTab === "buffer" ? " is-active" : ""}`}
                  onClick={() => setLayerTab("buffer")}>Yayılım</button>
                <button type="button" role="tab" aria-selected={layerTab === "nokta"}
                  className={`arcgis-layer-tab${layerTab === "nokta" ? " is-active" : ""}`}
                  onClick={() => setLayerTab("nokta")}>Nokta</button>
              </div>
              <button type="button" className="attribute-close" aria-label="Tabloyu kapat"
                onClick={() => setPanelOpen(false)}>×</button>
            </div>
            <div className="arcgis-selected-banner">
              <div><h3>{activeTur.ad}</h3><p>{activeTur.latin}</p></div>
            </div>
            <div className="arcgis-kv-scroll">
              <table className="arcgis-kv-table">
                <thead><tr><th>Alan</th><th>Değer</th></tr></thead>
                <tbody>
                  {selectedProps ? fields.map((field) => (
                    <tr key={field.key}><td><code>{field.label}</code></td>
                      <td>{formatValue(field.key, selectedProps[field.key])}</td></tr>
                  )) : <tr><td colSpan={2}>Öznitelik verisi yükleniyor…</td></tr>}
                </tbody>
              </table>
            </div>
            <button type="button" className="arcgis-open-3d-btn"
              onClick={() => onOpenIn3D(activeTur.siraNo - 1)}>3B sahnede incele</button>
          </aside>
        )}
      </div>
    </section>
  );
}
