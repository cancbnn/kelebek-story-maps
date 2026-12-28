import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { TURLER, type Tur } from "@/data";
import { KAT_AD, RENK } from "@/theme";
import { stopSceneAudio, unlockSceneAudio } from "@/audio";
import { ExplorerBufferMap } from "@/components/ExplorerBufferMap";
import { ButterflyShowcase } from "@/components/ButterflyShowcase";
import { PresentationBgVideo } from "@/components/PresentationBgVideo";
import { RightFrameAmbientGlow } from "@/components/RightFrameAmbientGlow";
import "./space-cover.css";

const SolarSystemSky = lazy(() =>
  import("@/components/scene/SolarSystemDock").then(module => ({ default: module.SolarSystemSky })),
);
import { ArcGisAttributeSection } from "@/components/ArcGisAttributeSection";

function PresentationFade({ step, children }: { step: number; children: ReactNode }) {
  const previous = useRef({ step, children });
  const timer = useRef<number | null>(null);
  const [leaving, setLeaving] = useState<{ step: number; children: ReactNode } | null>(null);
  useLayoutEffect(() => {
    if (previous.current.step !== step) {
      setLeaving(previous.current);
      if (timer.current !== null) window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => {
        setLeaving(null);
        timer.current = null;
      }, 1700);
    }
    previous.current = { step, children };
  }, [step, children]);
  useEffect(() => () => {
    if (timer.current !== null) window.clearTimeout(timer.current);
  }, []);
  return <div className="presentation-fade">
    {leaving && <div key={`out-${leaving.step}`} className="presentation-fade-out" inert aria-hidden="true">
      {leaving.children}
    </div>}
    <div key={`in-${step}`} className={leaving ? "presentation-fade-in" : undefined}>{children}</div>
  </div>;
}

const SpaceEarthCanvas = lazy(() =>
  import("@/components/scene/SpaceEarthCanvas").then((module) => ({
    default: module.SpaceEarthCanvas,
  })),
);

const HabitatScene = lazy(() =>
  import("@/components/scene/HabitatScene").then((module) => ({
    default: module.HabitatScene,
  })),
);

let habitatAssetsPromise: Promise<
  typeof import("@/components/scene/habitatAssets")
> | null = null;
let habitatPreloadStarted = false;

function loadHabitatAssets() {
  if (!habitatAssetsPromise) {
    habitatAssetsPromise = import("@/components/scene/habitatAssets");
  }
  return habitatAssetsPromise;
}

function preloadHabitat() {
  if (habitatPreloadStarted) return;
  habitatPreloadStarted = true;
  void import("@/components/scene/HabitatScene").catch(() => {});
  void loadHabitatAssets()
    .then((mod) => mod.preloadHabitatAssets(TURLER[0]?.model))
    .catch(() => {});
}

function preloadSpeciesModel(modelUrl: string) {
  void loadHabitatAssets()
    .then((mod) => mod.preloadButterflyModel(modelUrl))
    .catch(() => {});
}

async function toggleFullscreen(element: HTMLElement) {
  if (document.fullscreenElement) {
    await document.exitFullscreen();
  } else {
    await element.requestFullscreen();
  }
}

type Theme = "dark" | "light";
type AutoStage = "idle" | "earth" | "gallery" | "map" | "explorer";

// Parçalı kaydırma zaman çizelgesi sabitleri (ekran yüksekliği birimi cinsinden)
const HERO_UNITS = 1.0;
const SPECIES_SPAN = 1.4;
const LAST_SPECIES_SPAN = 1.0;
const TOTAL_UNITS =
  HERO_UNITS + (TURLER.length - 1) * SPECIES_SPAN + LAST_SPECIES_SPAN; // 16.0
const SENTINEL_VH = 88; // 1 birim ≈ 88svh -> rahat, net duraklı ve ortalanan geçişler

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

interface TimelineState {
  earthP: number;
  stopIdx: number;
  galleryVisible: boolean;
  photoIdx: number;
  textOpacity: number;
  shiftY: number;
}

function evaluateTimeline(rawU: number): TimelineState {
  const u = Math.max(0, Math.min(TOTAL_UNITS, rawU));

  if (u <= HERO_UNITS) {
    const earthP = u <= 0.2 ? 0 : smoothstep(0.2, HERO_UNITS, u);
    if (u < 0.56) {
      const tOut = smoothstep(0.2, 0.54, u);
      return {
        earthP,
        stopIdx: 0,
        galleryVisible: false,
        photoIdx: 0,
        textOpacity: 1 - tOut,
        shiftY: tOut * 20,
      };
    }
    const tIn = smoothstep(0.56, 0.9, u);
    return {
      earthP,
      stopIdx: 1,
      galleryVisible: false,
      photoIdx: 0,
      textOpacity: tIn,
      shiftY: (1 - tIn) * -20,
    };
  }

  const k = Math.min(
    TURLER.length,
    1 + Math.floor((u - HERO_UNITS) / SPECIES_SPAN),
  );
  const base = HERO_UNITS + (k - 1) * SPECIES_SPAN;
  const local = u - base;
  const tur = TURLER[k - 1] ?? TURLER[0];
  const count = Math.max(1, tur.galeri.length);

  // Son tür: sabit ortalanmış görünüm
  if (k === TURLER.length) {
    const hasGallery = tur.galeri.length > 0;
    const galleryVisible = hasGallery && local >= 0.5;
    const photoIdx = galleryVisible
      ? Math.min(
          count - 1,
          Math.max(0, Math.floor(((local - 0.5) / 0.5) * count)),
        )
      : 0;
    return {
      earthP: k,
      stopIdx: k,
      galleryVisible,
      photoIdx,
      textOpacity: 1,
      shiftY: 0,
    };
  }

  // Sabit ortalanmış tür görünümü
  if (local < 0.9) {
    const photoIdx = Math.min(
      count - 1,
      Math.max(0, Math.floor((local / 0.9) * count)),
    );
    return {
      earthP: k,
      stopIdx: k,
      galleryVisible: false,
      photoIdx,
      textOpacity: 1,
      shiftY: 0,
    };
  }

  // Dünya bir sonraki türe süzülür, sol metin yumuşakça değişir
  const earthP = k + smoothstep(0.9, SPECIES_SPAN, local);
  if (local < 1.14) {
    const tOut = smoothstep(0.9, 1.14, local);
    return {
      earthP,
      stopIdx: k,
      galleryVisible: false,
      photoIdx: count - 1,
      textOpacity: 1 - tOut,
      shiftY: tOut * 20,
    };
  }
  const tIn = smoothstep(1.14, 1.38, local);
  return {
    earthP,
    stopIdx: k + 1,
    galleryVisible: false,
    photoIdx: 0,
    textOpacity: tIn,
    shiftY: (1 - tIn) * -20,
  };
}

function stopToTimelineUnit(stopIdx: number): number {
  const safe = Math.max(0, Math.min(TURLER.length, stopIdx));
  if (safe === 0) return 0;
  if (safe === TURLER.length) {
    return HERO_UNITS + (safe - 1) * SPECIES_SPAN + 0.35;
  }
  return HERO_UNITS + (safe - 1) * SPECIES_SPAN + 0.42;
}

function isKaynakcaLocation(): boolean {
  return (
    window.location.pathname.replace(/\/+$/, "").endsWith("/kaynakca") ||
    window.location.hash === "#kaynakca"
  );
}

function getHeaderHeight(): number {
  return (
    document.querySelector(".site-header")?.getBoundingClientRect().height || 64
  );
}

const STAGE_LABEL: Record<AutoStage, string> = {
  idle: "",
  earth: "3B Dünya",
  gallery: "Galeri",
  map: "ArcGIS Harita ve Tablo",
  explorer: "3B inceleme",
};

function AtlasMark() {
  return (
    <svg className="atlas-mark" viewBox="0 0 40 40" fill="none" aria-hidden="true">
      <path d="M19.9 19.5C15.3 11.6 9.3 7.2 4 6.5c.4 7.2 3.6 12 11.4 15.1C9.8 21.1 7.1 24 7.8 29c4.8.8 9.2-2.5 12.1-8.1M20.1 19.5C24.7 11.6 30.7 7.2 36 6.5c-.4 7.2-3.6 12-11.4 15.1 5.6-.5 8.3 2.4 7.6 7.4-4.8.8-9.2-2.5-12.1-8.1" />
      <path d="M20 15.5v12M20 16l-3.2-4M20 16l3.2-4M8.6 11.1l8.2 8.4M31.4 11.1l-8.2 8.4" />
    </svg>
  );
}

type IconName =
  | "chevron-left"
  | "chevron-right"
  | "close"
  | "arrow-down"
  | "sun"
  | "moon"
  | "photo"
  | "globe"
  | "expand";

function Icon({ name, size = 16 }: { name: IconName; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {name === "chevron-left" && <path d="M10 3.5 5.5 8l4.5 4.5" />}
      {name === "chevron-right" && <path d="m6 3.5 4.5 4.5L6 12.5" />}
      {name === "close" && <path d="m4.5 4.5 7 7m0-7-7 7" />}
      {name === "arrow-down" && <path d="M8 3v10m0 0-4-4m4 4 4-4" />}
      {name === "sun" && (
        <>
          <circle cx="8" cy="8" r="2.75" />
          <path d="M8 1.5v1.5M8 13v1.5M1.5 8H3M13 8h1.5M3.4 3.4l1.1 1.1M11.5 11.5l1.1 1.1M12.6 3.4l-1.1 1.1M4.5 11.5l-1.1 1.1" />
        </>
      )}
      {name === "moon" && (
        <path d="M13.2 9.9A5.4 5.4 0 0 1 6.1 2.8a5.5 5.5 0 1 0 7.1 7.1Z" />
      )}
      {name === "photo" && (
        <>
          <rect x="2" y="3" width="12" height="10" rx="2" />
          <circle cx="5.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
          <path d="m2.5 11 3.2-3 2.6 2.3 2.2-1.8 3 2.5" />
        </>
      )}
      {name === "globe" && (
        <>
          <circle cx="8" cy="8" r="6" />
          <path d="M2 8h12M8 2a9.2 9.2 0 0 1 0 12M8 2a9.2 9.2 0 0 0 0 12" />
        </>
      )}
      {name === "expand" && (
        <path d="M2.5 6V2.5H6M10 2.5h3.5V6M13.5 10v3.5H10M6 13.5H2.5V10" />
      )}
    </svg>
  );
}

function ThemeButton({
  theme,
  onToggle,
}: {
  theme: Theme;
  onToggle: () => void;
}) {
  const isLight = theme === "light";
  return (
    <button
      className="header-button theme-toggle-btn"
      type="button"
      onClick={onToggle}
      aria-pressed={isLight}
      aria-label={isLight ? "Koyu temaya geç" : "Açık temaya geç"}
      title={isLight ? "Koyu temaya geç" : "Açık temaya geç"}
    >
      <Icon name={isLight ? "moon" : "sun"} size={15} />
      <span>{isLight ? "Koyu tema" : "Açık tema"}</span>
    </button>
  );
}

function ReferencePage({
  theme,
  onThemeToggle,
  onBack,
}: {
  theme: Theme;
  onThemeToggle: () => void;
  onBack: () => void;
}) {
  useEffect(() => {
    stopSceneAudio();
  }, []);

  return (
    <>
      <header className="site-header reference-header">
        <a
          className="wordmark"
          href="#baslangic"
          aria-label="Hikâyeye dön"
          onClick={(event) => {
            event.preventDefault();
            onBack();
          }}
        >
          <AtlasMark />
          <span>Kanat İzleri</span>
        </a>
        <span className="reference-header-title">Kaynakça</span>
        <div className="header-actions">
          <ThemeButton theme={theme} onToggle={onThemeToggle} />
        </div>
      </header>
      <main className="references-page">
        <h1>Kaynakça</h1>
        <p className="references-lead">
          3B uzay Dünya dokuları, etkileşimli harita altlıkları, yüksek detaylı
          3B habitat sahnesi, tür fotoğrafları ve açık kaynak yazılımlar.
        </p>

        <section className="reference-section">
          <h2>3B Yerküre ve konum verisi</h2>
          <ul>
            <li>
              <a href="https://threejs.org/" target="_blank" rel="noreferrer">
                Three.js
              </a>{" "}
              — uzaydan 3B Dünya küresi, yıldız alanı, bulut ve Fresnel atmosfer
              efekti. Dünya dokuları:{" "}
              <code>earth_atmos_2048.jpg</code>,{" "}
              <code>earth_normal_2048.jpg</code>,{" "}
              <code>earth_specular_2048.jpg</code>,{" "}
              <code>earth_clouds_1024.png</code> (Three.js planet textures, MIT).
            </li>
            <li>
              <a href="https://leafletjs.com/" target="_blank" rel="noreferrer">
                Leaflet
              </a>{" "}
              ile{" "}
              <a
                href="https://www.openstreetmap.org/copyright"
                target="_blank"
                rel="noreferrer"
              >
                OpenStreetMap
              </a>{" "}
              ve{" "}
              <a href="https://opentopomap.org" target="_blank" rel="noreferrer">
                OpenTopoMap
              </a>{" "}
              ve{" "}
              <a
                href="https://www.esri.com/en-us/arcgis/products/arcgis-online/overview"
                target="_blank"
                rel="noreferrer"
              >
                Esri World Light Gray Canvas
              </a>{" "}
              — ArcGIS Pro paketindeki harita sembolojisi, yayılım (buffer)
              poligonları ve il sınırları görünümü.
            </li>
            <li>
              Tür kayıtları <code>kelebek_türleri_endemik.xlsx</code> tablosundan;
              nokta, yayılım alanı (<code>Buffer_dist</code>,{" "}
              <code>Shape_Length</code>, <code>Shape_Area</code>) ve il sınırları{" "}
              <code>kelebek_turleri_stroymaps.ppkx</code> /{" "}
              <code>kelebek_analiz.gdb</code> katmanlarından WGS84 GeoJSON
              biçimine aktarılmıştır.
            </li>
          </ul>
        </section>

        <section className="reference-section">
          <h2>Gezegen yüzey haritaları</h2>
          <p>
            Gezegen ve Ay dokuları{" "}
            <a href="https://www.solarsystemscope.com/textures/" target="_blank" rel="noreferrer">
              Solar System Scope
            </a>{" "}
            tarafından sağlanır. Lisans{" "}
            <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">
              CC BY 4.0
            </a>
            . Yüzey haritaları kürelere ve Satürn’ün halkasına uygulanmıştır.
          </p>
        </section>

        <section className="reference-section">
          <h2>3B habitat sahnesi ve modeller</h2>
          <ul>
            <li>
              <a href="https://threejs.org/" target="_blank" rel="noreferrer">
                Three.js
              </a>
              ,{" "}
              <a
                href="https://r3f.docs.pmnd.rs/"
                target="_blank"
                rel="noreferrer"
              >
                React Three Fiber
              </a>{" "}
              ve{" "}
              <a href="https://drei.docs.pmnd.rs/" target="_blank" rel="noreferrer">
                Drei
              </a>{" "}
              — kayalık habitat sahnesi. Ortam modeli{" "}
              <a
                href="https://gltf-transform.dev/"
                target="_blank"
                rel="noreferrer"
              >
                glTF Transform
              </a>{" "}
              ile yüksek poligon sayısı korunarak 2K WebP dokular ve Meshopt ile
              sıkıştırılmıştır.
            </li>
            <li>
              3B sahne ortamı <code>update_dirt_road_through_forest.glb</code>{" "}
              modelinin kayalık dağlık bölgesine yerleştirilmiş; yoğun çimen örtüsü{" "}
              <a
                href="https://sketchfab.com/3d-models/realistic-grass-ba0971efc9ac4176b8f7d2379cd7250b"
                target="_blank"
                rel="noreferrer"
              >
                &ldquo;Realistic grass&rdquo; (Pasha, Sketchfab Standard)
              </a>{" "}
              modelinden, habitatlara göre seçilmiş Anadolu kır çiçekleri ise{" "}
              <a
                href="https://polyhaven.com/models/nature"
                target="_blank"
                rel="noreferrer"
              >
                Poly Haven CC0
              </a>{" "}
              (9 tür + <code>fern_02</code> + yüksek poligonlu optimize ağaç/çalılar:{" "}
              <code>fir_sapling</code>, <code>pine_sapling_small</code>,{" "}
              <code>searsia_lucida</code>, <code>searsia_burchellii</code>,{" "}
              <code>shrub_02–04</code>, <code>dry_branches_medium_01</code> +{" "}
              <code>brown_mud_02</code>) ile{" "}
              <a
                href="https://github.com/mintdotgg/free-3d-models"
                target="_blank"
                rel="noreferrer"
              >
                mintdotgg/free-3d-models (CC0)
              </a>{" "}
              (41 tür) arşivlerinden derlenmiş; uzak ufuk{" "}
              <a
                href="https://polyhaven.com/a/alps_field"
                target="_blank"
                rel="noreferrer"
              >
                Poly Haven CC0 — Alps Field
              </a>{" "}
              360° dağ panoramasıyla tamamlanmıştır.
            </li>
          </ul>
        </section>

        <section className="reference-section">
          <h2>Tür galeri fotoğrafları ve sesler</h2>
          <ul>
            <li>
              Saha fotoğrafları (01–09. türler){" "}
              <a
                href="https://www.inaturalist.org/"
                target="_blank"
                rel="noreferrer"
              >
                iNaturalist
              </a>{" "}
              CC-BY-NC gözlemlerinden; 10. tür (<em>Melanargia wiskotti</em>){" "}
              saha fotoğrafları{" "}
              <a
                href="https://commons.wikimedia.org/"
                target="_blank"
                rel="noreferrer"
              >
                Wikimedia Commons
              </a>{" "}
              üzerinden Zeynel Cebeci (CC BY-SA 3.0 / 4.0, Adana) arşivinden
              alınmıştır. Fotoğrafçı atıfları her galeri önizlemesinde
              gösterilir. 11. tür (<em>Hyponephele urartua</em>) için açık
              lisanslı ve doğrulanmış bir saha fotoğrafı kaydı bulunamadığından
              galeri boş bırakılmıştır.
            </li>
            <li>
              Ortam sesleri: Gravity Sound (CC BY 4.0, Wikimedia Commons),
              jackthemurray (CC0, Wikimedia Commons), LanDub (CC0, Freesound).
            </li>
            <li>
              Sunum arka plan videoları (tür 01–11):{" "}
              <a
                href="https://mixkit.co/free-stock-video/butterfly/"
                target="_blank"
                rel="noreferrer"
              >
                Mixkit
              </a>{" "}
              ücretsiz stok video arşivi (Mixkit Free Stock Video License — uçuş
              ve doğal ortam kelebek klipleri).
            </li>
          </ul>
        </section>

        <a
          className="reference-back"
          href="#baslangic"
          onClick={(event) => {
            event.preventDefault();
            onBack();
          }}
        >
          Hikâyeye dön
        </a>
      </main>
    </>
  );
}

function Story({
  theme,
  onThemeToggle,
  initialTurIndex = null,
}: {
  theme: Theme;
  onThemeToggle: () => void;
  initialTurIndex?: number | null;
}) {
  // 0 = Uzay/Hero giriş, 1..11 = TURLER[0..10]
  const [activeStop, setActiveStop] = useState(0);
  const [scrollGalleryPhotoIdx, setScrollGalleryPhotoIdx] = useState(0);
  const [manualRightView, setManualRightView] = useState<{
    mode: "earth" | "gallery";
    photoIdx?: number;
  } | null>(null);

  const [explorerActive, setExplorerActive] = useState(false);
  const [explorerAudioActive, setExplorerAudioActive] = useState(false);
  const [explorerIndex, setExplorerIndex] = useState(initialTurIndex ?? 0);
  const [explorerMapOverview, setExplorerMapOverview] = useState(false);
  const [explorerRevealed, setExplorerRevealed] = useState(false);
  const [arcgisSelectedIndex, setArcgisSelectedIndex] = useState(
    initialTurIndex ?? 0,
  );
  const [isExplorerFullscreen, setIsExplorerFullscreen] = useState(false);
  const [pseudoFullscreen, setPseudoFullscreen] = useState(false);
  const [footerVisible, setFooterVisible] = useState(false);
  const [lightbox, setLightbox] = useState<{ tur: Tur; index: number } | null>(
    null,
  );

  const [isPlaying, setIsPlaying] = useState(false);
  const [autoStage, setAutoStage] = useState<AutoStage>("idle");
  const [autoIndex, setAutoIndex] = useState(0);
  const [autoGalleryIndex, setAutoGalleryIndex] = useState(0);

  const trackRef = useRef<HTMLElement>(null);
  const textCardRef = useRef<HTMLDivElement>(null);
  const earthFadeRef = useRef<HTMLDivElement>(null);
  const rightPaneRef = useRef<HTMLDivElement>(null);
  const previousEarthStep = useRef(activeStop);
  const scrollProgressRef = useRef(0);
  const directEarthTargetRef = useRef<number | null>(null);
  const scrollTweenRef = useRef<number | null>(null);
  const isPlayingRef = useRef(isPlaying);
  const explorerSectionRef = useRef<HTMLElement>(null);
  const explorerFrameRef = useRef<HTMLDivElement>(null);
  const lastManualScrollYRef = useRef(0);
  const prevStopRef = useRef(0);

  useEffect(() => {
    isPlayingRef.current = isPlaying;
  }, [isPlaying]);

  // Tür değişince manuel sağ-çerçeve geçersiz kılmasını sıfırla
  useEffect(() => {
    if (prevStopRef.current !== activeStop) {
      prevStopRef.current = activeStop;
      if (!isPlayingRef.current) {
        setManualRightView(null);
      }
    }
  }, [activeStop]);

  // Tarayıcı boştayken 3B habitat sahnesi, orman, panorama, flora ve ilk kelebek GLB'sini ön yükle
  useEffect(() => {
    const win = window as Window & {
      requestIdleCallback?: (
        cb: () => void,
        opts?: { timeout: number },
      ) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (typeof win.requestIdleCallback === "function") {
      const id = win.requestIdleCallback(() => preloadHabitat(), {
        timeout: 2500,
      });
      return () => win.cancelIdleCallback?.(id);
    }
    const timer = window.setTimeout(() => preloadHabitat(), 700);
    return () => window.clearTimeout(timer);
  }, []);

  // 3B inceleme aktifken bir sonraki ve önceki türün modelini arka planda hazırla
  useEffect(() => {
    if (!explorerActive) return;
    const nextTur = TURLER[(explorerIndex + 1) % TURLER.length];
    const prevTur = TURLER[(explorerIndex - 1 + TURLER.length) % TURLER.length];
    if (nextTur) preloadSpeciesModel(nextTur.model);
    if (prevTur) preloadSpeciesModel(prevTur.model);
  }, [explorerActive, explorerIndex]);

  // Tam ekran durumunu dinle (native Fullscreen API + ESC ile pseudo-fullscreen çıkışı)
  useEffect(() => {
    const onFsChange = () => {
      const nativeActive =
        document.fullscreenElement === explorerFrameRef.current;
      if (nativeActive) setPseudoFullscreen(false);
      setIsExplorerFullscreen(nativeActive);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && pseudoFullscreen) {
        setPseudoFullscreen(false);
      }
    };
    document.addEventListener("fullscreenchange", onFsChange);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("fullscreenchange", onFsChange);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [pseudoFullscreen]);

  useEffect(() => {
    if (!explorerActive || !explorerAudioActive) {
      stopSceneAudio();
    }
  }, [explorerActive, explorerAudioActive]);

  // 3B sahne sesi yalnızca #sahne-3b görünüm alanına girince (veya tam ekranda) açılır
  useEffect(() => {
    const el = explorerSectionRef.current;
    if (!el) return;
    let inView = false;

    const updateAudioState = () => {
      const fsActive = isExplorerFullscreen || pseudoFullscreen;
      setExplorerAudioActive((inView || fsActive) && !document.hidden);
    };

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        inView = entry.isIntersecting && entry.intersectionRatio >= 0.25;
        updateAudioState();
      },
      { threshold: [0, 0.25, 0.45] },
    );

    observer.observe(el);
    document.addEventListener("visibilitychange", updateAudioState);
    updateAudioState();

    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", updateAudioState);
    };
  }, [isExplorerFullscreen, pseudoFullscreen]);

  const activeTur = activeStop >= 1 ? TURLER[activeStop - 1] : null;
  useLayoutEffect(() => {
    if (previousEarthStep.current === activeStop) return;
    previousEarthStep.current = activeStop;
    const animation = earthFadeRef.current?.animate(
      [{ opacity: 1 }, { opacity: 0.12, offset: 0.38 }, { opacity: 1 }],
      { duration: 1600, easing: "ease-in-out" },
    );
    return () => animation?.cancel();
  }, [activeStop]);
  const explorerTur = TURLER[explorerIndex] ?? TURLER[0];

  const rightGalleryVisible =
    activeTur !== null &&
    activeTur.galeri.length > 0 &&
    manualRightView?.mode === "gallery";
  const rightPhotoCount = Math.max(1, activeTur?.galeri.length ?? 1);
  const rightPhotoIdx = activeTur
    ? ((manualRightView?.photoIdx ?? scrollGalleryPhotoIdx) % rightPhotoCount +
        rightPhotoCount) %
      rightPhotoCount
    : 0;

  const stopAutoPlay = useCallback(() => {
    setIsPlaying(false);
    setAutoStage("idle");
    setAutoGalleryIndex(0);
    setManualRightView(null);
  }, []);

  const cancelScrollTween = useCallback(() => {
    if (scrollTweenRef.current !== null) {
      window.cancelAnimationFrame(scrollTweenRef.current);
      scrollTweenRef.current = null;
    }
  }, []);

  const scrollToStop = useCallback(
    (stopIdx: number, durationMs = 2600) => {
      cancelScrollTween();
      const track = trackRef.current;
      if (!track) return;
      const headerH = getHeaderHeight();
      const stageH = window.innerHeight - headerH;
      const scrollable = Math.max(1, track.offsetHeight - stageH);
      const trackTop =
        track.getBoundingClientRect().top + window.scrollY - headerH;
      const unit = stopToTimelineUnit(stopIdx);
      const targetY = Math.max(0, trackTop + (unit / TOTAL_UNITS) * scrollable);
      const reduced = window.matchMedia(
        "(prefers-reduced-motion: reduce)",
      ).matches;
      if (reduced || durationMs <= 0) {
        window.scrollTo({ top: targetY, behavior: "instant" });
        return;
      }

      const startY = window.scrollY;
      const diff = targetY - startY;
      if (Math.abs(diff) < 2) return;
      const startTime = performance.now();

      const step = (now: number) => {
        const t = Math.min(1, (now - startTime) / durationMs);
        const eased = 0.5 - 0.5 * Math.cos(t * Math.PI);
        window.scrollTo({ top: startY + diff * eased, behavior: "instant" });
        if (t < 1) {
          scrollTweenRef.current = window.requestAnimationFrame(step);
        } else {
          scrollTweenRef.current = null;
        }
      };
      scrollTweenRef.current = window.requestAnimationFrame(step);
    },
    [cancelScrollTween],
  );

  const selectExplorerIndex = useCallback((idx: number) => {
    const safeIdx = Math.max(0, Math.min(TURLER.length - 1, idx));
    unlockSceneAudio(TURLER[safeIdx].habitat);
    setExplorerRevealed(true);
    setExplorerActive(true);
    setExplorerIndex(safeIdx);
    setArcgisSelectedIndex(safeIdx);
    setExplorerMapOverview(false);
  }, []);


  const openSpeciesIn3D = useCallback(
    (idx: number) => {
      if (isPlayingRef.current) stopAutoPlay();
      selectExplorerIndex(idx);
      document
        .getElementById("sahne-3b")
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
    },
    [selectExplorerIndex, stopAutoPlay],
  );

  const stepExplorerSpecies = useCallback((delta: number) => {
    setExplorerRevealed(true);
    setExplorerActive(true);
    setExplorerMapOverview(false);
    setExplorerIndex((prev) => {
      const next = (prev + delta + TURLER.length) % TURLER.length;
      unlockSceneAudio(TURLER[next].habitat);
      return next;
    });
  }, []);

  // Parçalı, yavaş ve yumuşak ataletli scroll zaman çizelgesi + durak ortalama (snap)
  useEffect(() => {
    let rafId = 0;
    let snapTimer: number | null = null;
    let targetU = 0;
    let displayU = 0;
    let initialized = false;
    let lastTime = performance.now();

    const clearSnapTimer = () => {
      if (snapTimer !== null) {
        window.clearTimeout(snapTimer);
        snapTimer = null;
      }
    };

    const runGentleSnap = () => {
      if (isPlayingRef.current || scrollTweenRef.current !== null) return;
      const track = trackRef.current;
      if (!track) return;
      const vh = window.innerHeight;
      const headerH = getHeaderHeight();
      const stageH = vh - headerH;
      const rect = track.getBoundingClientRect();
      // Yalnızca sunum bölümü ekranı kaplıyorken ve en üst/çıkış sınırları dışındayken ortala
      if (rect.top > headerH + 6 || rect.bottom < vh - 6) return;
      const scrollable = Math.max(1, track.offsetHeight - stageH);
      const raw = (-rect.top + headerH) / scrollable;
      if (raw <= 0.002 || raw >= 0.965) return;

      const u = raw * TOTAL_UNITS;
      let nearestStop = 0;
      let bestDist = Infinity;
      for (let s = 0; s <= TURLER.length; s++) {
        const dist = Math.abs(u - stopToTimelineUnit(s));
        if (dist < bestDist) {
          bestDist = dist;
          nearestStop = s;
        }
      }

      const trackTop = rect.top + window.scrollY - headerH;
      const snapUnit = stopToTimelineUnit(nearestStop);
      const snapY = Math.max(0, trackTop + (snapUnit / TOTAL_UNITS) * scrollable);
      const diff = snapY - window.scrollY;
      if (Math.abs(diff) <= 6 || Math.abs(diff) >= stageH * 1.4) return;

      const reduced = window.matchMedia(
        "(prefers-reduced-motion: reduce)",
      ).matches;
      if (reduced) {
        window.scrollTo({ top: snapY, behavior: "instant" });
        return;
      }

      const startY = window.scrollY;
      const startTime = performance.now();
      const durationMs = 420;
      const step = (now: number) => {
        const t = Math.min(1, (now - startTime) / durationMs);
        const eased = 0.5 - 0.5 * Math.cos(t * Math.PI);
        window.scrollTo({ top: startY + diff * eased, behavior: "instant" });
        if (t < 1) {
          scrollTweenRef.current = window.requestAnimationFrame(step);
        } else {
          scrollTweenRef.current = null;
        }
      };
      scrollTweenRef.current = window.requestAnimationFrame(step);
    };

    const tick = (now: number) => {
      const dt = Math.min(0.06, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      const vh = window.innerHeight;
      const headerH = getHeaderHeight();
      const stageH = vh - headerH;
      const track = trackRef.current;

      if (track) {
        const rect = track.getBoundingClientRect();
        const scrollable = Math.max(1, track.offsetHeight - stageH);
        const raw = (-rect.top + headerH) / scrollable;
        targetU = Math.max(0, Math.min(1, raw)) * TOTAL_UNITS;
      }

      const reduced = window.matchMedia(
        "(prefers-reduced-motion: reduce)",
      ).matches;
      if (!initialized) {
        displayU = targetU;
        initialized = true;
      } else {
        displayU = reduced
          ? targetU
          : displayU + (targetU - displayU) * (1 - Math.exp(-dt * 1.9));
      }

      const state = evaluateTimeline(displayU);
      scrollProgressRef.current = state.earthP;

      setActiveStop((prev) => (prev === state.stopIdx ? prev : state.stopIdx));
      setScrollGalleryPhotoIdx((prev) =>
        prev === state.photoIdx ? prev : state.photoIdx,
      );

      const expEl = explorerSectionRef.current;
      if (expEl) {
        const expRect = expEl.getBoundingClientRect();
        setExplorerActive((prev) => {
          if (expRect.top <= vh * 0.68) return true;
          if (expRect.top > vh * 0.98) return false;
          return prev;
        });
        if (expRect.top <= vh * 0.88) setExplorerRevealed(true);
      }

      const footerEl = document.getElementById("bitis");
      if (footerEl && footerEl.getBoundingClientRect().top <= vh * 0.96) {
        setFooterVisible(true);
      }

      if (Math.abs(targetU - displayU) > 0.001) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        rafId = 0;
      }
    };

    const scheduleTick = () => {
      if (!isPlayingRef.current) {
        if (Math.abs(window.scrollY - lastManualScrollYRef.current) > 40) {
          lastManualScrollYRef.current = window.scrollY;
          setManualRightView((prev) => (prev === null ? prev : null));
        }
        clearSnapTimer();
        if (scrollTweenRef.current === null) {
          snapTimer = window.setTimeout(() => {
            snapTimer = null;
            runGentleSnap();
          }, 260);
        }
      }
      if (!rafId) {
        lastTime = performance.now();
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const onManualInput = () => {
      clearSnapTimer();
      cancelScrollTween();
      if (isPlayingRef.current) stopAutoPlay();
    };

    const onKeyInput = (event: KeyboardEvent) => {
      if (
        event.key === "ArrowUp" ||
        event.key === "ArrowDown" ||
        event.key === "PageUp" ||
        event.key === "PageDown" ||
        event.key === " "
      ) {
        clearSnapTimer();
        cancelScrollTween();
      }
    };

    lastManualScrollYRef.current = window.scrollY;
    scheduleTick();
    window.addEventListener("scroll", scheduleTick, { passive: true });
    window.addEventListener("resize", scheduleTick);
    window.addEventListener("wheel", onManualInput, { passive: true });
    window.addEventListener("touchstart", onManualInput, { passive: true });
    window.addEventListener("pointerdown", onManualInput, { passive: true });
    window.addEventListener("keydown", onKeyInput);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      clearSnapTimer();
      cancelScrollTween();
      window.removeEventListener("scroll", scheduleTick);
      window.removeEventListener("resize", scheduleTick);
      window.removeEventListener("wheel", onManualInput);
      window.removeEventListener("touchstart", onManualInput);
      window.removeEventListener("pointerdown", onManualInput);
      window.removeEventListener("keydown", onKeyInput);
    };
  }, [cancelScrollTween, stopAutoPlay]);

  // Otomatik sunum: 3B Dünya -> Sağ galeri -> sonraki tür -> ArcGIS Harita/Tablo -> #sahne-3b (son tür eşleşmiş)
  useEffect(() => {
    if (!isPlaying) return;
    const currentTur = TURLER[autoIndex];
    if (!currentTur) {
      const t = window.setTimeout(() => stopAutoPlay(), 0);
      return () => window.clearTimeout(t);
    }

    if (autoStage === "earth") {
      const targetStop = autoIndex + 1;
      scrollToStop(targetStop, 4200);
      // Yalnızca aktif durak gerçekten hedef türe ulaşınca bekleme/galeri zamanlayıcısını başlat
      if (activeStop !== targetStop) return;
      const t = window.setTimeout(() => {
        if (currentTur.galeri.length > 0) {
          setAutoGalleryIndex(0);
          setManualRightView({ mode: "gallery", photoIdx: 0 });
          setAutoStage("gallery");
        } else if (autoIndex + 1 < TURLER.length) {
          setManualRightView(null);
          setAutoIndex((i) => i + 1);
          setAutoGalleryIndex(0);
          setAutoStage("earth");
        } else {
          setManualRightView(null);
          setArcgisSelectedIndex(autoIndex);
          setAutoStage("map");
          document
            .getElementById("harita-ozniteli")
            ?.scrollIntoView({ behavior: "smooth", block: "start" });
        }
      }, currentTur.galeri.length > 0 ? 2200 : 3400);
      return () => window.clearTimeout(t);
    }

    if (autoStage === "gallery") {
      const count = currentTur.galeri.length;
      const t = window.setTimeout(() => {
        if (autoGalleryIndex + 1 < count) {
          const nextIdx = autoGalleryIndex + 1;
          setAutoGalleryIndex(nextIdx);
          setManualRightView({ mode: "gallery", photoIdx: nextIdx });
        } else if (autoIndex + 1 < TURLER.length) {
          setManualRightView(null);
          setAutoIndex((i) => i + 1);
          setAutoGalleryIndex(0);
          setAutoStage("earth");
        } else {
          setManualRightView(null);
          setArcgisSelectedIndex(autoIndex);
          setAutoStage("map");
          document
            .getElementById("harita-ozniteli")
            ?.scrollIntoView({ behavior: "smooth", block: "start" });
        }
      }, 2800);
      return () => window.clearTimeout(t);
    }

    if (autoStage === "map") {
      const t = window.setTimeout(() => {
        const finalIdx = autoIndex;
        setExplorerIndex(finalIdx);
        setExplorerRevealed(true);
        setExplorerActive(true);
        setExplorerMapOverview(false);
        setAutoStage("explorer");
        document
          .getElementById("sahne-3b")
          ?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 4200);
      return () => window.clearTimeout(t);
    }

    if (autoStage === "explorer") {
      const t = window.setTimeout(() => stopAutoPlay(), 6500);
      return () => window.clearTimeout(t);
    }
  }, [
    activeStop,
    autoGalleryIndex,
    autoIndex,
    autoStage,
    isPlaying,
    scrollToStop,
    stopAutoPlay,
  ]);

  // Lightbox klavye kontrolü
  useEffect(() => {
    if (!lightbox) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setLightbox(null);
      } else if (event.key === "ArrowRight") {
        setLightbox((prev) =>
          prev
            ? { ...prev, index: (prev.index + 1) % prev.tur.galeri.length }
            : null,
        );
      } else if (event.key === "ArrowLeft") {
        setLightbox((prev) =>
          prev
            ? {
                ...prev,
                index:
                  (prev.index - 1 + prev.tur.galeri.length) %
                  prev.tur.galeri.length,
              }
            : null,
        );
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [lightbox]);

  const startAutoPlay = () => {
    const startIdx = activeStop >= 1 ? activeStop - 1 : 0;
    unlockSceneAudio(TURLER[startIdx]?.habitat);
    setAutoIndex(startIdx);
    setAutoGalleryIndex(0);
    setManualRightView(null);
    setAutoStage("earth");
    setIsPlaying(true);
  };

  const fullscreenExplorer = () => {
    const el = explorerFrameRef.current;
    if (!el) return;
    if (document.fullscreenElement === el) {
      void toggleFullscreen(el).catch(() => {
        setPseudoFullscreen(false);
      });
      return;
    }
    if (pseudoFullscreen) {
      setPseudoFullscreen(false);
      return;
    }
    if (typeof el.requestFullscreen === "function") {
      void toggleFullscreen(el).catch(() => {
        setPseudoFullscreen(true);
      });
    } else {
      setPseudoFullscreen(true);
    }
  };

  const prevExplorerTur =
    TURLER[(explorerIndex - 1 + TURLER.length) % TURLER.length];
  const nextExplorerTur = TURLER[(explorerIndex + 1) % TURLER.length];
  const effectiveFullscreen = isExplorerFullscreen || pseudoFullscreen;

  const stepRightGallery = (delta: number) => {
    if (!activeTur) return;
    const count = Math.max(1, activeTur.galeri.length);
    const next = (rightPhotoIdx + delta + count) % count;
    lastManualScrollYRef.current = window.scrollY;
    setManualRightView({ mode: "gallery", photoIdx: next });
  };

  const statusDisplayIdx =
    autoStage === "explorer"
      ? explorerIndex
      : autoStage === "map"
        ? arcgisSelectedIndex
        : activeStop >= 1
          ? activeStop - 1
          : autoIndex;
  const statusTransitioning =
    autoStage === "earth" && activeStop !== autoIndex + 1;
  const statusTur = TURLER[statusDisplayIdx] ?? TURLER[0];

  const activeGalleryItem = activeTur?.galeri[rightPhotoIdx] ?? null;

  useEffect(() => {
    if (textCardRef.current) textCardRef.current.scrollTop = 0;
  }, [activeStop]);

  return (
    <>
      <header className="site-header">
        <a
          className="wordmark"
          href="#baslangic"
          aria-label="Başlangıca dön"
          onClick={(event) => {
            event.preventDefault();
            if (isPlaying) stopAutoPlay();
            scrollToStop(0);
          }}
        >
          <AtlasMark />
          <span>Kanat İzleri</span>
        </a>

        <div className="header-actions">
          <button
            type="button"
            className={`header-button${isPlaying ? " is-active" : ""}`}
            onClick={() => (isPlaying ? stopAutoPlay() : startAutoPlay())}
            aria-pressed={isPlaying}
          >
            {isPlaying ? "Sunumu durdur" : "Otomatik sunum"}
          </button>
          <ThemeButton theme={theme} onToggle={onThemeToggle} />
        </div>
      </header>

      {isPlaying && (
        <div className="autoplay-pill" role="status" aria-live="polite">
          <span className="autoplay-dot" />
          <span>
            {statusTransitioning ? (
              <>
                {statusDisplayIdx + 1}/{TURLER.length} · {statusTur.ad} →{" "}
                <strong>{TURLER[autoIndex]?.ad}</strong>
              </>
            ) : (
              <>
                {statusDisplayIdx + 1}/{TURLER.length} · {statusTur.ad} ·{" "}
                <strong>{STAGE_LABEL[autoStage]}</strong>
              </>
            )}
          </span>
          <button type="button" onClick={stopAutoPlay}>
            Durdur
          </button>
        </div>
      )}

      <main>
        {/* İki sütunlu uzayda 3B Dünya + sağ çerçevede fade'li galeri scrollytelling alanı */}
        <section
          ref={trackRef}
          className="space-story-track"
          aria-label="3B Dünya Kelebek Yolculuğu"
        >
          <div
            className={`space-story-sticky${activeStop === 0 ? " is-space-cover" : ""}${explorerActive ? " is-away" : ""}`}
            style={
              {
                "--wing-primary": activeTur
                  ? activeTur.kanatRenk.birincil
                  : "transparent",
                "--wing-secondary": activeTur
                  ? activeTur.kanatRenk.ikincil
                  : "transparent",
                "--wing-accent": activeTur
                  ? activeTur.kanatRenk.vurgu
                  : "transparent",
              } as CSSProperties
            }
          >
            <div className="space-cover-sky" aria-hidden="true" />
            <PresentationBgVideo
              activeStop={activeStop}
              active={!explorerActive}
            />
            <Suspense fallback={null}><SolarSystemSky visible={activeStop === 0} /></Suspense>
            <div className="space-two-col">
              {/* Sol Sütun: Dikey ilerleme + ortalı ve sığan tek aktif metin bloğu */}
              <div className="story-left-pane">
                <nav
                  className="story-progress-rail"
                  aria-label="Konum adımları"
                >
                  <button
                    type="button"
                    aria-label="Uzay görünümü"
                    title="Uzay görünümü"
                    className={`rail-dot${activeStop === 0 ? " is-active" : ""}`}
                    onClick={() => {
                      if (isPlaying) stopAutoPlay();
                      setManualRightView(null);
                      scrollToStop(0);
                    }}
                  />
                  {TURLER.map((tur, idx) => (
                    <button
                      key={tur.id}
                      type="button"
                      aria-label={`${tur.siraNo}. ${tur.ad}`}
                      title={`${tur.siraNo}. ${tur.ad}`}
                      className={`rail-dot${activeStop === idx + 1 ? " is-active" : ""}`}
                      style={
                        {
                          "--dot-color": RENK[tur.kat],
                        } as CSSProperties
                      }
                      onClick={() => {
                        if (isPlaying) stopAutoPlay();
                        setManualRightView(null);
                        scrollToStop(idx + 1);
                      }}
                    />
                  ))}
                </nav>

                <div
                  className="story-text-stage"
                  ref={textCardRef}
                  aria-live="polite"
                  tabIndex={0}
                  aria-label="Tür hikâyesi"
                >
                  <PresentationFade step={activeStop}>
                  {activeStop === 0 || !activeTur ? (
                    <div className="story-hero-block">
                      <h1>Kanat İzleri</h1>
                      <p className="cover-subtitle">
                        Anadolu’ya özgü 11 kelebek türünün izini sürün.
                        Yayılım alanlarını keşfedin, yaşam alanlarına 3B
                        olarak yaklaşın.
                      </p>
                      <p className="hero-context-note">
                        Dar yayılım alanları olan endemik kelebekler,
                        çevresel değişimlere karşı özellikle hassastır.
                      </p>
                      <div
                        className="category-key"
                        aria-label="Tehlike kategorileri"
                      >
                        {(["CR", "EN", "VU"] as const).map((category) => (
                          <span key={category}>
                            <i style={{ backgroundColor: RENK[category] }} />
                            <strong>{category}</strong> {KAT_AD[category]}
                          </span>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <article
                      key={activeTur.id}
                      className="story-species-block"
                      style={
                        {
                          "--category-color": RENK[activeTur.kat],
                        } as CSSProperties
                      }
                    >
                      <div className="species-meta-top">
                        <span className="species-index">
                          {String(activeTur.siraNo).padStart(2, "0")} /{" "}
                          {TURLER.length}
                        </span>
                        <span className="risk-pill">
                          <i style={{ backgroundColor: RENK[activeTur.kat] }} />
                          <strong>{activeTur.kat}</strong>
                          <span>{KAT_AD[activeTur.kat]}</span>
                        </span>
                        <nav className="mobile-species-nav" aria-label="Türler arasında gezin">
                          <button
                            type="button"
                            aria-label="Önceki durağa git"
                            onClick={() => {
                              if (isPlaying) stopAutoPlay();
                              setManualRightView(null);
                              scrollToStop(activeStop - 1);
                            }}
                          >
                            <Icon name="chevron-left" />
                          </button>
                          <button
                            type="button"
                            aria-label="Sonraki türe git"
                            disabled={activeStop >= TURLER.length}
                            onClick={() => {
                              if (isPlaying) stopAutoPlay();
                              setManualRightView(null);
                              scrollToStop(activeStop + 1);
                            }}
                          >
                            <Icon name="chevron-right" />
                          </button>
                        </nav>
                      </div>

                      <h2>{activeTur.ad}</h2>
                      <p className="latin-name">{activeTur.latin}</p>

                      <div className="species-details-grid">
                        <div className="species-detail-block">
                          <h3>Fiziksel özellikler</h3>
                          <p>{activeTur.fiziksel}</p>
                        </div>
                        <div className="species-detail-block">
                          <h3>Yaşam alanı</h3>
                          <p>{activeTur.yasamAlani}</p>
                        </div>
                      </div>

                      <dl className="species-facts-inline">
                        <div>
                          <dt>Bölge</dt>
                          <dd>{activeTur.bolge}</dd>
                        </div>
                        <div>
                          <dt>Yükselti</dt>
                          <dd>{activeTur.rakim} m</dd>
                        </div>
                        <div>
                          <dt>Uçuş dönemi</dt>
                          <dd>{activeTur.ucusDonemi}</dd>
                        </div>
                        <div>
                          <dt>Yayılım alanı</dt>
                          <dd>
                            {activeTur.ysaKm2} km²{" "}
                            <span>· r = {activeTur.yaricapKm} km</span>
                          </dd>
                        </div>
                        <div>
                          <dt>Kanat açıklığı</dt>
                          <dd>~{activeTur.aciklikCm.toFixed(1)} cm</dd>
                        </div>
                        <div>
                          <dt>Koordinat</dt>
                          <dd>
                            {activeTur.lat.toFixed(2)}° K,{" "}
                            {activeTur.lon.toFixed(2)}° D
                          </dd>
                        </div>
                      </dl>

                      <div className="species-threats">
                        <h3>Neden tehlikede?</h3>
                        <p>{activeTur.nedenTehlikede}</p>
                      </div>
                    </article>
                  )}
                  </PresentationFade>
                </div>
              </div>

              {/* Sağ Sütun: YouTube ambient glow + kompakt çerçeve — 3B Dünya ve kaydırınca fade in/out Galeri */}
              <div className="story-right-ambient-wrap">
                <RightFrameAmbientGlow
                  containerRef={rightPaneRef}
                  active={activeStop >= 1 && !explorerActive}
                  galleryVisible={rightGalleryVisible}
                  activeStop={activeStop}
                  photoIdx={rightPhotoIdx}
                />
                <div className="story-right-pane" ref={rightPaneRef}>
                <div
                  className={`right-stage-earth${rightGalleryVisible ? " is-dimmed" : ""}`}
                >
                  <div ref={earthFadeRef} className="earth-presentation-fade">
                  <Suspense
                    fallback={
                      <div className="earth-fallback">3B Dünya yükleniyor…</div>
                    }
                  >
                    <SpaceEarthCanvas
                      scrollProgressRef={scrollProgressRef}
                      directTargetRef={directEarthTargetRef}
                      activeStop={activeStop}
                      active={!explorerActive}
                    />
                  </Suspense>
                  </div>

                  {activeTur && !rightGalleryVisible && activeTur.galeri.length > 0 && (
                    <button
                      type="button"
                      className="right-frame-switch right-frame-switch-bottom"
                      onClick={() => {
                        lastManualScrollYRef.current = window.scrollY;
                        setManualRightView({ mode: "gallery", photoIdx: 0 });
                      }}
                    >
                      <Icon name="photo" size={14} />
                      <span>Fotoğraflar ({activeTur.galeri.length})</span>
                    </button>
                  )}

                  {activeTur && activeTur.galeri.length === 0 && (
                    <div className="right-no-photo-badge">
                      Doğrulanmış açık lisanslı saha fotoğrafı kaydı yok
                    </div>
                  )}
                </div>

                {activeTur && activeTur.galeri.length > 0 && (
                  <div
                    className={`right-stage-gallery${rightGalleryVisible ? " is-visible" : ""}`}
                    aria-hidden={!rightGalleryVisible}
                    aria-label={`${activeTur.ad} fotoğraf galerisi`}
                  >
                    <div
                      className="right-gallery-slides"
                      onClick={() => {
                        if (rightGalleryVisible) {
                          setLightbox({ tur: activeTur, index: rightPhotoIdx });
                        }
                      }}
                    >
                      {activeTur.galeri.map((item, idx) => (
                        <img
                          key={item.src}
                          src={item.src}
                          alt={item.caption}
                          loading="lazy"
                          className={`right-gallery-slide${idx === rightPhotoIdx ? " is-active" : ""}`}
                        />
                      ))}
                    </div>

                    <div className="right-gallery-topbar">
                      <button
                        type="button"
                        className="right-frame-switch"
                        tabIndex={rightGalleryVisible ? 0 : -1}
                        onClick={() => {
                          lastManualScrollYRef.current = window.scrollY;
                          setManualRightView({ mode: "earth" });
                        }}
                      >
                        <Icon name="globe" size={14} />
                        <span>3B Dünya</span>
                      </button>
                      <button
                        type="button"
                        className="right-frame-icon-btn"
                        tabIndex={rightGalleryVisible ? 0 : -1}
                        aria-label="Fotoğrafı büyüt"
                        title="Fotoğrafı büyüt"
                        onClick={() =>
                          setLightbox({ tur: activeTur, index: rightPhotoIdx })
                        }
                      >
                        <Icon name="expand" size={14} />
                      </button>
                    </div>

                    {activeTur.galeri.length > 1 && (
                      <>
                        <button
                          type="button"
                          className="right-gallery-arrow is-prev"
                          tabIndex={rightGalleryVisible ? 0 : -1}
                          aria-label="Önceki fotoğraf"
                          onClick={() => stepRightGallery(-1)}
                        >
                          <Icon name="chevron-left" size={16} />
                        </button>
                        <button
                          type="button"
                          className="right-gallery-arrow is-next"
                          tabIndex={rightGalleryVisible ? 0 : -1}
                          aria-label="Sonraki fotoğraf"
                          onClick={() => stepRightGallery(1)}
                        >
                          <Icon name="chevron-right" size={16} />
                        </button>
                      </>
                    )}

                    {activeGalleryItem && (
                      <div className="right-gallery-caption">
                        <div className="right-gallery-meta">
                          <strong>{activeGalleryItem.caption}</strong>
                          <small>{activeGalleryItem.credit}</small>
                        </div>
                        <div className="right-gallery-dots" aria-label="Galeri fotoğrafları">
                          {activeTur.galeri.map((item, idx) => (
                            <button
                              key={item.src}
                              type="button"
                              tabIndex={rightGalleryVisible ? 0 : -1}
                              aria-label={`${idx + 1}. fotoğraf`}
                              className={`right-gallery-dot${idx === rightPhotoIdx ? " is-active" : ""}`}
                              onClick={() => {
                                lastManualScrollYRef.current = window.scrollY;
                                setManualRightView({
                                  mode: "gallery",
                                  photoIdx: idx,
                                });
                              }}
                            />
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
                </div>
              </div>
            </div>
          </div>

          {/* Parçalı zaman çizelgesi yüksekliği ve tür çapa noktaları */}
          <div
            className="space-scroll-sentinels"
            style={{ height: `${TOTAL_UNITS * SENTINEL_VH}svh` }}
            aria-hidden="true"
          >
            <div
              id="baslangic"
              className="space-sentinel-anchor"
              style={{ top: "0%" }}
            />
            {TURLER.map((tur, idx) => {
              const pct =
                (stopToTimelineUnit(idx + 1) / TOTAL_UNITS) * 100;
              return (
                <div
                  key={tur.id}
                  id={tur.id}
                  className="space-sentinel-anchor"
                  style={{ top: `${pct.toFixed(3)}%` }}
                />
              );
            })}
          </div>
        </section>

        {/* ArcGIS Pro Paketi: Harita (Sol) ve Öznitelik Tablosu (Sağ) */}
        <ArcGisAttributeSection
          selectedIndex={arcgisSelectedIndex}
          theme={theme}
          onSelectSpecies={setArcgisSelectedIndex}
          onOpenIn3D={openSpeciesIn3D}
        />

        {/* Tam Ekrana Sığan Yeniden Tasarlanmış 3B Sahne + Buffer Harita Bölümü */}
        <section
          ref={explorerSectionRef}
          id="sahne-3b"
          className={`explorer-section${explorerRevealed ? " is-visible" : ""}`}
          style={{ "--category-color": RENK[explorerTur.kat] } as CSSProperties}
        >
          <div className="explorer-topbar">
            <h2>3B Yaşam Alanı</h2>
          </div>

          <div
            className={`unified-explorer-frame${pseudoFullscreen ? " is-pseudo-fullscreen" : ""}`}
            ref={explorerFrameRef}
          >
            <div className="unified-explorer-body">
              <ExplorerBufferMap
                activeTur={explorerTur}
                overview={explorerMapOverview}
                theme={theme}
                onToggleOverview={() => setExplorerMapOverview((v) => !v)}
                onSelectSpecies={selectExplorerIndex}
              />

              <div className="explorer-scene-pane">
                {explorerActive ? (
                  <Suspense
                    fallback={
                      <div className="scene-loading-placeholder">
                        3B habitat sahnesi yükleniyor…
                      </div>
                    }
                  >
                    <HabitatScene
                      tur={explorerTur}
                      onFullscreen={fullscreenExplorer}
                      embedded
                      onPrevSpecies={() => stepExplorerSpecies(-1)}
                      onNextSpecies={() => stepExplorerSpecies(1)}
                      prevLabel={`Önceki tür: ${prevExplorerTur.ad}`}
                      nextLabel={`Sonraki tür: ${nextExplorerTur.ad}`}
                      isFullscreen={effectiveFullscreen}
                      audioActive={explorerAudioActive}
                    />
                  </Suspense>
                ) : (
                  <div className="scene-loading-placeholder">
                    3B sahne hazırlanıyor…
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>

        <ButterflyShowcase theme={theme} />

        <footer
          className={`closing${footerVisible ? " is-visible" : ""}`}
          id="bitis"
        >
          <p>
            Tür kayıtları ve yayılım poligonları çalışma coğrafi veritabanından
            alınmıştır; 3B kayalık ortam görselleştirmesi temsili niteliktedir.
          </p>
          <div className="closing-links">
            <a
              href="#baslangic"
              onClick={(event) => {
                event.preventDefault();
                if (isPlaying) stopAutoPlay();
                scrollToStop(0);
              }}
            >
              Başa dön
            </a>
            <a href="#kaynakca">Kaynakça</a>
          </div>
        </footer>
      </main>

      {lightbox && lightbox.tur.galeri[lightbox.index] && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={`${lightbox.tur.ad} galeri önizleme`}
          onClick={() => setLightbox(null)}
        >
          <div
            className="lightbox-card"
            onClick={(event) => event.stopPropagation()}
          >
            <button
              type="button"
              className="modal-close"
              onClick={() => setLightbox(null)}
              aria-label="Kapat"
            >
              <Icon name="close" />
            </button>
            <div className="lightbox-stage">
              <button
                type="button"
                className="lightbox-nav"
                aria-label="Önceki fotoğraf"
                onClick={() =>
                  setLightbox((prev) =>
                    prev
                      ? {
                          ...prev,
                          index:
                            (prev.index - 1 + prev.tur.galeri.length) %
                            prev.tur.galeri.length,
                        }
                      : null,
                  )
                }
              >
                <Icon name="chevron-left" size={18} />
              </button>
              <img
                src={lightbox.tur.galeri[lightbox.index].src}
                alt={lightbox.tur.galeri[lightbox.index].caption}
              />
              <button
                type="button"
                className="lightbox-nav"
                aria-label="Sonraki fotoğraf"
                onClick={() =>
                  setLightbox((prev) =>
                    prev
                      ? {
                          ...prev,
                          index: (prev.index + 1) % prev.tur.galeri.length,
                        }
                      : null,
                  )
                }
              >
                <Icon name="chevron-right" size={18} />
              </button>
            </div>
            <div className="lightbox-meta">
              <strong>{lightbox.tur.ad}</strong>
              <span>
                {lightbox.tur.galeri[lightbox.index].caption} ·{" "}
                {lightbox.tur.galeri[lightbox.index].credit}
              </span>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

type EmbedMode = "tam" | "sunum" | "harita" | "3b" | "sergi";

interface EmbedConfig {
  mode: EmbedMode | null;
  turIndex: number | null;
  theme: Theme | null;
  hideUi: boolean;
}

function readEmbedConfig(): EmbedConfig {
  if (typeof window === "undefined") {
    return { mode: null, turIndex: null, theme: null, hideUi: false };
  }
  const params = new URLSearchParams(window.location.search);
  const rawEmbed = (params.get("embed") ?? "").toLowerCase().trim();
  let mode: EmbedMode | null = null;
  if (rawEmbed === "tam" || rawEmbed === "full") mode = "tam";
  else if (
    rawEmbed === "sunum" ||
    rawEmbed === "presentation" ||
    rawEmbed === "earth"
  ) {
    mode = "sunum";
  } else if (rawEmbed === "harita" || rawEmbed === "map") {
    mode = "harita";
  } else if (
    rawEmbed === "3b" ||
    rawEmbed === "scene" ||
    rawEmbed === "habitat"
  ) {
    mode = "3b";
  } else if (rawEmbed === "sergi" || rawEmbed === "showcase") {
    mode = "sergi";
  }

  const rawTur = Number(params.get("tur"));
  const turIndex =
    Number.isInteger(rawTur) && rawTur >= 1 && rawTur <= TURLER.length
      ? rawTur - 1
      : null;

  const rawTheme = params.get("theme");
  const theme: Theme | null =
    rawTheme === "light" || rawTheme === "dark" ? rawTheme : null;

  return {
    mode,
    turIndex,
    theme,
    hideUi: params.get("ui") === "minimal",
  };
}

function EmbedView({
  embed,
  initialTurIndex,
  hideUi,
  theme,
  onThemeToggle,
}: {
  embed: Exclude<EmbedMode, "tam">;
  initialTurIndex: number | null;
  hideUi: boolean;
  theme: Theme;
  onThemeToggle: () => void;
}) {
  const [localView, setLocalView] = useState<Exclude<EmbedMode, "tam">>(embed);
  const [activeStop, setActiveStop] = useState(
    initialTurIndex !== null ? initialTurIndex + 1 : 0,
  );
  const [selectedIdx, setSelectedIdx] = useState(initialTurIndex ?? 0);
  const [mapOverview, setMapOverview] = useState(false);
  const [galleryState, setGalleryState] = useState<{
    open: boolean;
    photoIdx: number;
  }>({ open: false, photoIdx: 0 });
  const [lightbox, setLightbox] = useState<{ tur: Tur; index: number } | null>(
    null,
  );
  const [isFs, setIsFs] = useState(false);
  const [pseudoFs, setPseudoFs] = useState(false);
  const [docHidden, setDocHidden] = useState(
    () => typeof document !== "undefined" && document.hidden,
  );

  const scrollProgressRef = useRef(
    initialTurIndex !== null ? initialTurIndex + 1 : 0,
  );
  const directEarthTargetRef = useRef<number | null>(null);
  const rightPaneRef = useRef<HTMLDivElement>(null);
  const explorerFrameRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollProgressRef.current = activeStop;
  }, [activeStop]);

  useEffect(() => {
    if (localView !== "3b") {
      stopSceneAudio();
      return;
    }
    const nextTur = TURLER[(selectedIdx + 1) % TURLER.length];
    const prevTur = TURLER[(selectedIdx - 1 + TURLER.length) % TURLER.length];
    if (nextTur) preloadSpeciesModel(nextTur.model);
    if (prevTur) preloadSpeciesModel(prevTur.model);
  }, [localView, selectedIdx]);

  useEffect(() => {
    const onVis = () => setDocHidden(document.hidden);
    const onFs = () => {
      const nativeActive =
        document.fullscreenElement === explorerFrameRef.current;
      if (nativeActive) setPseudoFs(false);
      setIsFs(nativeActive);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        if (lightbox) setLightbox(null);
        else if (pseudoFs) setPseudoFs(false);
      }
    };
    document.addEventListener("visibilitychange", onVis);
    document.addEventListener("fullscreenchange", onFs);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("visibilitychange", onVis);
      document.removeEventListener("fullscreenchange", onFs);
      window.removeEventListener("keydown", onKey);
    };
  }, [lightbox, pseudoFs]);

  const activeTur = activeStop >= 1 ? TURLER[activeStop - 1] ?? null : null;
  const explorerTur = TURLER[selectedIdx] ?? TURLER[0];
  const prevExplorerTur =
    TURLER[(selectedIdx - 1 + TURLER.length) % TURLER.length];
  const nextExplorerTur = TURLER[(selectedIdx + 1) % TURLER.length];
  const galleryVisible =
    activeTur !== null && activeTur.galeri.length > 0 && galleryState.open;
  const photoCount = Math.max(1, activeTur?.galeri.length ?? 1);
  const photoIdx = activeTur
    ? ((galleryState.photoIdx % photoCount) + photoCount) % photoCount
    : 0;
  const activeGalleryItem = activeTur?.galeri[photoIdx] ?? null;

  const goToStop = (stop: number) => {
    const safe = Math.max(0, Math.min(TURLER.length, stop));
    setActiveStop(safe);
    setGalleryState({ open: false, photoIdx: 0 });
  };

  const selectExplorerIndex = useCallback((idx: number) => {
    const safeIdx = Math.max(0, Math.min(TURLER.length - 1, idx));
    unlockSceneAudio(TURLER[safeIdx].habitat);
    setSelectedIdx(safeIdx);
    setMapOverview(false);
  }, []);

  const stepExplorerSpecies = useCallback((delta: number) => {
    setMapOverview(false);
    setSelectedIdx((prev) => {
      const next = (prev + delta + TURLER.length) % TURLER.length;
      unlockSceneAudio(TURLER[next].habitat);
      return next;
    });
  }, []);

  const handleFullscreen = () => {
    const el = explorerFrameRef.current;
    if (!el) return;
    if (document.fullscreenElement === el) {
      void toggleFullscreen(el).catch(() => setPseudoFs(false));
      return;
    }
    if (pseudoFs) {
      setPseudoFs(false);
      return;
    }
    if (typeof el.requestFullscreen === "function") {
      void toggleFullscreen(el).catch(() => setPseudoFs(true));
    } else {
      setPseudoFs(true);
    }
  };

  return (
    <div className={`embed-shell embed-mode-${localView}`}>
      {(!hideUi || (embed === "harita" && localView === "3b")) && (
        <div className="embed-floating-bar">
          {embed === "harita" && localView === "3b" && (
            <button
              type="button"
              className="embed-floating-btn"
              onClick={() => {
                stopSceneAudio();
                setLocalView("harita");
              }}
            >
              ← Haritaya dön
            </button>
          )}
          {!hideUi && (
            <button
              type="button"
              className="embed-floating-btn"
              onClick={onThemeToggle}
              aria-pressed={theme === "light"}
              aria-label={theme === "light" ? "Koyu temaya geç" : "Açık temaya geç"}
            >
              <Icon name={theme === "light" ? "moon" : "sun"} size={14} />
              <span>{theme === "light" ? "Koyu" : "Açık"}</span>
            </button>
          )}
        </div>
      )}

      {localView === "sunum" && (
        <>
          <div
            className={`space-story-sticky${activeStop === 0 ? " is-space-cover" : ""}`}
            style={
              {
                "--wing-primary": activeTur
                  ? activeTur.kanatRenk.birincil
                  : "transparent",
                "--wing-secondary": activeTur
                  ? activeTur.kanatRenk.ikincil
                  : "transparent",
                "--wing-accent": activeTur
                  ? activeTur.kanatRenk.vurgu
                  : "transparent",
              } as CSSProperties
            }
          >
            <div className="space-cover-sky" aria-hidden="true" />
            <PresentationBgVideo activeStop={activeStop} active={!docHidden} />
            <Suspense fallback={null}>
              <SolarSystemSky visible={activeStop === 0} />
            </Suspense>
            <div className="space-two-col">
              <div className="story-left-pane">
                <nav className="story-progress-rail" aria-label="Konum adımları">
                  <button
                    type="button"
                    aria-label="Uzay görünümü"
                    title="Uzay görünümü"
                    className={`rail-dot${activeStop === 0 ? " is-active" : ""}`}
                    onClick={() => goToStop(0)}
                  />
                  {TURLER.map((tur, idx) => (
                    <button
                      key={tur.id}
                      type="button"
                      aria-label={`${tur.siraNo}. ${tur.ad}`}
                      title={`${tur.siraNo}. ${tur.ad}`}
                      className={`rail-dot${activeStop === idx + 1 ? " is-active" : ""}`}
                      style={{ "--dot-color": RENK[tur.kat] } as CSSProperties}
                      onClick={() => goToStop(idx + 1)}
                    />
                  ))}
                </nav>

                <div
                  className="story-text-stage"
                  aria-live="polite"
                  tabIndex={0}
                  aria-label="Tür hikâyesi"
                >
                  <PresentationFade step={activeStop}>
                    {activeStop === 0 || !activeTur ? (
                      <div className="story-hero-block">
                        <h1>Kanat İzleri</h1>
                        <p className="cover-subtitle">
                          Anadolu’ya özgü 11 kelebek türünün izini sürün.
                          Yayılım alanlarını keşfedin, yaşam alanlarına 3B
                          olarak yaklaşın.
                        </p>
                        <p className="hero-context-note">
                          Dar yayılım alanları olan endemik kelebekler,
                          çevresel değişimlere karşı özellikle hassastır.
                        </p>
                        <div
                          className="category-key"
                          aria-label="Tehlike kategorileri"
                        >
                          {(["CR", "EN", "VU"] as const).map((category) => (
                            <span key={category}>
                              <i style={{ backgroundColor: RENK[category] }} />
                              <strong>{category}</strong> {KAT_AD[category]}
                            </span>
                          ))}
                        </div>
                      </div>
                    ) : (
                      <article
                        key={activeTur.id}
                        className="story-species-block"
                        style={
                          {
                            "--category-color": RENK[activeTur.kat],
                          } as CSSProperties
                        }
                      >
                        <div className="species-meta-top">
                          <span className="species-index">
                            {String(activeTur.siraNo).padStart(2, "0")} /{" "}
                            {TURLER.length}
                          </span>
                          <span className="risk-pill">
                            <i
                              style={{ backgroundColor: RENK[activeTur.kat] }}
                            />
                            <strong>{activeTur.kat}</strong>
                            <span>{KAT_AD[activeTur.kat]}</span>
                          </span>
                        </div>
                        <h2>{activeTur.ad}</h2>
                        <p className="latin-name">{activeTur.latin}</p>
                        <div className="species-details-grid">
                          <div className="species-detail-block">
                            <h3>Fiziksel özellikler</h3>
                            <p>{activeTur.fiziksel}</p>
                          </div>
                          <div className="species-detail-block">
                            <h3>Yaşam alanı</h3>
                            <p>{activeTur.yasamAlani}</p>
                          </div>
                        </div>
                        <dl className="species-facts-inline">
                          <div>
                            <dt>Bölge</dt>
                            <dd>{activeTur.bolge}</dd>
                          </div>
                          <div>
                            <dt>Yükselti</dt>
                            <dd>{activeTur.rakim} m</dd>
                          </div>
                          <div>
                            <dt>Uçuş dönemi</dt>
                            <dd>{activeTur.ucusDonemi}</dd>
                          </div>
                          <div>
                            <dt>Yayılım alanı</dt>
                            <dd>
                              {activeTur.ysaKm2} km²{" "}
                              <span>· r = {activeTur.yaricapKm} km</span>
                            </dd>
                          </div>
                          <div>
                            <dt>Kanat açıklığı</dt>
                            <dd>~{activeTur.aciklikCm.toFixed(1)} cm</dd>
                          </div>
                          <div>
                            <dt>Koordinat</dt>
                            <dd>
                              {activeTur.lat.toFixed(2)}° K,{" "}
                              {activeTur.lon.toFixed(2)}° D
                            </dd>
                          </div>
                        </dl>
                        <div className="species-threats">
                          <h3>Neden tehlikede?</h3>
                          <p>{activeTur.nedenTehlikede}</p>
                        </div>
                      </article>
                    )}
                    <div className="embed-step-controls">
                      <button
                        type="button"
                        className="embed-step-btn"
                        disabled={activeStop <= 0}
                        onClick={() => goToStop(activeStop - 1)}
                      >
                        <Icon name="chevron-left" size={14} />
                        <span>Önceki</span>
                      </button>
                      <span className="embed-step-count">
                        {activeStop === 0
                          ? "Giriş"
                          : `${String(activeStop).padStart(2, "0")} / ${TURLER.length}`}
                      </span>
                      <button
                        type="button"
                        className="embed-step-btn"
                        disabled={activeStop >= TURLER.length}
                        onClick={() => goToStop(activeStop + 1)}
                      >
                        <span>{activeStop === 0 ? "Başla" : "Sonraki"}</span>
                        <Icon name="chevron-right" size={14} />
                      </button>
                    </div>
                  </PresentationFade>
                </div>
              </div>

              <div className="story-right-ambient-wrap">
                <RightFrameAmbientGlow
                  containerRef={rightPaneRef}
                  active={activeStop >= 1 && !docHidden}
                  galleryVisible={galleryVisible}
                  activeStop={activeStop}
                  photoIdx={photoIdx}
                />
                <div className="story-right-pane" ref={rightPaneRef}>
                  <div
                    className={`right-stage-earth${galleryVisible ? " is-dimmed" : ""}`}
                  >
                    <Suspense
                      fallback={
                        <div className="earth-fallback">3B Dünya yükleniyor…</div>
                      }
                    >
                      <SpaceEarthCanvas
                        scrollProgressRef={scrollProgressRef}
                        directTargetRef={directEarthTargetRef}
                        activeStop={activeStop}
                        active={!docHidden}
                      />
                    </Suspense>
                    {activeTur &&
                      !galleryVisible &&
                      activeTur.galeri.length > 0 && (
                        <button
                          type="button"
                          className="right-frame-switch right-frame-switch-bottom"
                          onClick={() =>
                            setGalleryState({ open: true, photoIdx: 0 })
                          }
                        >
                          <Icon name="photo" size={14} />
                          <span>Fotoğraflar ({activeTur.galeri.length})</span>
                        </button>
                      )}
                  </div>

                  {activeTur && activeTur.galeri.length > 0 && (
                    <div
                      className={`right-stage-gallery${galleryVisible ? " is-visible" : ""}`}
                      aria-hidden={!galleryVisible}
                    >
                      <div
                        className="right-gallery-slides"
                        onClick={() => {
                          if (galleryVisible) {
                            setLightbox({ tur: activeTur, index: photoIdx });
                          }
                        }}
                      >
                        {activeTur.galeri.map((item, idx) => (
                          <img
                            key={item.src}
                            src={item.src}
                            alt={item.caption}
                            loading="lazy"
                            className={`right-gallery-slide${idx === photoIdx ? " is-active" : ""}`}
                          />
                        ))}
                      </div>
                      <div className="right-gallery-topbar">
                        <button
                          type="button"
                          className="right-frame-switch"
                          onClick={() =>
                            setGalleryState({ open: false, photoIdx })
                          }
                        >
                          <Icon name="globe" size={14} />
                          <span>3B Dünya</span>
                        </button>
                        <button
                          type="button"
                          className="right-frame-icon-btn"
                          aria-label="Fotoğrafı büyüt"
                          onClick={() =>
                            setLightbox({ tur: activeTur, index: photoIdx })
                          }
                        >
                          <Icon name="expand" size={14} />
                        </button>
                      </div>
                      {activeTur.galeri.length > 1 && (
                        <>
                          <button
                            type="button"
                            className="right-gallery-arrow is-prev"
                            aria-label="Önceki fotoğraf"
                            onClick={() =>
                              setGalleryState({
                                open: true,
                                photoIdx:
                                  (photoIdx - 1 + photoCount) % photoCount,
                              })
                            }
                          >
                            <Icon name="chevron-left" size={16} />
                          </button>
                          <button
                            type="button"
                            className="right-gallery-arrow is-next"
                            aria-label="Sonraki fotoğraf"
                            onClick={() =>
                              setGalleryState({
                                open: true,
                                photoIdx: (photoIdx + 1) % photoCount,
                              })
                            }
                          >
                            <Icon name="chevron-right" size={16} />
                          </button>
                        </>
                      )}
                      {activeGalleryItem && (
                        <div className="right-gallery-caption">
                          <div className="right-gallery-meta">
                            <strong>{activeGalleryItem.caption}</strong>
                            <small>{activeGalleryItem.credit}</small>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

          {lightbox && lightbox.tur.galeri[lightbox.index] && (
            <div
              className="modal-backdrop"
              role="dialog"
              aria-modal="true"
              onClick={() => setLightbox(null)}
            >
              <div
                className="lightbox-card"
                onClick={(event) => event.stopPropagation()}
              >
                <button
                  type="button"
                  className="modal-close"
                  onClick={() => setLightbox(null)}
                  aria-label="Kapat"
                >
                  <Icon name="close" />
                </button>
                <div className="lightbox-stage">
                  <img
                    src={lightbox.tur.galeri[lightbox.index].src}
                    alt={lightbox.tur.galeri[lightbox.index].caption}
                  />
                </div>
                <div className="lightbox-meta">
                  <strong>{lightbox.tur.ad}</strong>
                  <span>
                    {lightbox.tur.galeri[lightbox.index].caption} ·{" "}
                    {lightbox.tur.galeri[lightbox.index].credit}
                  </span>
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {localView === "harita" && (
        <ArcGisAttributeSection
          selectedIndex={selectedIdx}
          theme={theme}
          initialPanelOpen={initialTurIndex !== null}
          onSelectSpecies={setSelectedIdx}
          onOpenIn3D={(idx) => {
            unlockSceneAudio(TURLER[idx].habitat);
            setSelectedIdx(idx);
            setLocalView("3b");
          }}
        />
      )}

      {localView === "3b" && (
        <section
          className="explorer-section is-visible"
          style={{ "--category-color": RENK[explorerTur.kat] } as CSSProperties}
        >
          <div
            className={`unified-explorer-frame${pseudoFs ? " is-pseudo-fullscreen" : ""}`}
            ref={explorerFrameRef}
          >
            <div className="unified-explorer-body">
              <ExplorerBufferMap
                activeTur={explorerTur}
                overview={mapOverview}
                theme={theme}
                onToggleOverview={() => setMapOverview((v) => !v)}
                onSelectSpecies={selectExplorerIndex}
              />
              <div className="explorer-scene-pane">
                <Suspense
                  fallback={
                    <div className="scene-loading-placeholder">
                      3B habitat sahnesi yükleniyor…
                    </div>
                  }
                >
                  <HabitatScene
                    tur={explorerTur}
                    onFullscreen={handleFullscreen}
                    embedded
                    onPrevSpecies={() => stepExplorerSpecies(-1)}
                    onNextSpecies={() => stepExplorerSpecies(1)}
                    prevLabel={`Önceki tür: ${prevExplorerTur.ad}`}
                    nextLabel={`Sonraki tür: ${nextExplorerTur.ad}`}
                    isFullscreen={isFs || pseudoFs}
                    audioActive={!docHidden}
                  />
                </Suspense>
              </div>
            </div>
          </div>
        </section>
      )}

      {localView === "sergi" && (
        <ButterflyShowcase theme={theme} initialSelected={initialTurIndex} />
      )}
    </div>
  );
}

function readInitialTheme(forcedTheme: Theme | null): Theme {
  if (forcedTheme === "light" || forcedTheme === "dark") return forcedTheme;
  try {
    const saved = localStorage.getItem("kanat-izleri-theme");
    if (saved === "light" || saved === "dark") return saved;
  } catch {
    // Depolama kullanılamıyor
  }
  if (
    typeof window !== "undefined" &&
    window.matchMedia?.("(prefers-color-scheme: light)").matches
  ) {
    return "light";
  }
  return "dark";
}

function App() {
  const [embedConfig] = useState<EmbedConfig>(readEmbedConfig);
  const [theme, setTheme] = useState<Theme>(() =>
    readInitialTheme(embedConfig.theme),
  );
  const [manualTheme, setManualTheme] = useState<boolean>(() => {
    if (embedConfig.theme) return false;
    try {
      const saved = localStorage.getItem("kanat-izleri-theme");
      return saved === "light" || saved === "dark";
    } catch {
      return false;
    }
  });
  const [isReferencesPage, setIsReferencesPage] = useState(isKaynakcaLocation);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute("content", theme === "dark" ? "#1a1f24" : "#f7f7f2");
    if (manualTheme) {
      try {
        localStorage.setItem("kanat-izleri-theme", theme);
      } catch {
        // Depolama kullanılamıyor
      }
    }
  }, [manualTheme, theme]);

  useEffect(() => {
    if (manualTheme || embedConfig.theme || !window.matchMedia) return;
    const media = window.matchMedia("(prefers-color-scheme: light)");
    const onChange = (event: MediaQueryListEvent) => {
      setTheme(event.matches ? "light" : "dark");
    };
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, [embedConfig.theme, manualTheme]);

  useEffect(() => {
    const updateRoute = () => {
      setIsReferencesPage(isKaynakcaLocation());
    };
    window.addEventListener("popstate", updateRoute);
    window.addEventListener("hashchange", updateRoute);
    return () => {
      window.removeEventListener("popstate", updateRoute);
      window.removeEventListener("hashchange", updateRoute);
    };
  }, []);

  const handleBackFromReferences = useCallback(() => {
    if (window.location.pathname.replace(/\/+$/, "").endsWith("/kaynakca")) {
      window.history.pushState(null, "", import.meta.env.BASE_URL);
    } else if (window.location.hash === "#kaynakca") {
      window.location.hash = "#baslangic";
    }
    setIsReferencesPage(false);
  }, []);

  useEffect(() => {
    if (
      embedConfig.mode &&
      embedConfig.mode !== "tam"
    ) {
      return;
    }
    if (
      !isReferencesPage &&
      (!window.location.hash || window.location.hash === "#baslangic")
    ) {
      window.scrollTo({ top: 0, behavior: "instant" });
    }
  }, [embedConfig.mode, isReferencesPage]);

  const toggleTheme = () => {
    setManualTheme(true);
    setTheme((current) => (current === "dark" ? "light" : "dark"));
  };

  if (embedConfig.mode && embedConfig.mode !== "tam") {
    return (
      <EmbedView
        embed={embedConfig.mode}
        initialTurIndex={embedConfig.turIndex}
        hideUi={embedConfig.hideUi}
        theme={theme}
        onThemeToggle={toggleTheme}
      />
    );
  }

  return (
    <div className="site-shell">
      {isReferencesPage ? (
        <ReferencePage
          theme={theme}
          onThemeToggle={toggleTheme}
          onBack={handleBackFromReferences}
        />
      ) : (
        <Story
          theme={theme}
          onThemeToggle={toggleTheme}
          initialTurIndex={embedConfig.turIndex}
        />
      )}
    </div>
  );
}

export default App;
