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
import { ButterflyShowcase } from "@/components/ButterflyShowcase";
import { PresentationBgVideo } from "@/components/PresentationBgVideo";
import { RightFrameAmbientGlow } from "@/components/RightFrameAmbientGlow";
import { ThreatsSwipeSection } from "@/components/ThreatsSwipeSection";
import { ConservationActionsSection } from "@/components/ConservationActionsSection";
import { useScrollAnimations } from "@/useScrollAnimations";
import gsap from "gsap";
import "./space-cover.css";

const SolarSystemSky = lazy(() =>
  import("@/components/scene/SolarSystemDock").then(module => ({ default: module.SolarSystemSky })),
);
import { ArcGisAttributeSection } from "@/components/ArcGisAttributeSection";

function PresentationFade({ step, children }: { step: number; children: ReactNode }) {
  const previous = useRef({ step, children });
  const timer = useRef<number | null>(null);
  const inRef = useRef<HTMLDivElement>(null);
  const [leaving, setLeaving] = useState<{ step: number; children: ReactNode } | null>(null);
  useLayoutEffect(() => {
    if (previous.current.step !== step) {
      setLeaving(previous.current);
      if (timer.current !== null) window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => {
        setLeaving(null);
        timer.current = null;
      }, 460);
    }
    previous.current = { step, children };
  }, [step, children]);
  useEffect(() => {
    const el = inRef.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const ctx = gsap.context(() => {
      const targets = el.querySelectorAll(
        ":scope > * > h1, :scope > * > h2, :scope > * > .species-latin-row, :scope > * > .cover-subtitle, :scope > * > .hero-context-note, :scope > * > .category-key, :scope > * > .species-prose > p",
      );
      if (targets.length > 0) {
        gsap.fromTo(
          targets,
          { opacity: 0, y: 16 },
          {
            opacity: 1,
            y: 0,
            stagger: 0.055,
            duration: 0.52,
            ease: "power2.out",
            clearProps: "transform",
          },
        );
      }
    }, el);
    return () => ctx.revert();
  }, [step]);
  useEffect(() => () => {
    if (timer.current !== null) window.clearTimeout(timer.current);
  }, []);
  return <div className="presentation-fade">
    {leaving && <div key={`out-${leaving.step}`} className="presentation-fade-out" inert aria-hidden="true">
      {leaving.children}
    </div>}
    <div ref={inRef} key={`in-${step}`} className={leaving ? "presentation-fade-in" : undefined}>{children}</div>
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

// Parçalı kaydırma zaman çizelgesi sabitleri (ekran yüksekliği birimi cinsinden)
const HERO_UNITS = 1.0;
const SPECIES_SPAN = 1.4;
const LAST_SPECIES_SPAN = 1.0;
const TOTAL_UNITS =
  HERO_UNITS + (TURLER.length - 1) * SPECIES_SPAN + LAST_SPECIES_SPAN; // 16.0
const SENTINEL_VH = 44; // 1 birim ≈ 44svh -> daha hafif ve akıcı kaydırma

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

function AtlasMark() {
  return (
    <img
      className="atlas-mark"
      src={`${import.meta.env.BASE_URL}kanat-izleri-icon.png`}
      alt=""
      width={42}
      height={42}
      aria-hidden="true"
    />
  );
}

type IconName =
  | "chevron-left"
  | "chevron-right"
  | "close"
  | "arrow-down"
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

function ReferencePage({ onBack }: { onBack: () => void }) {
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
          <span>Türkiye'nin Minik Kanatlarının İzleri</span>
        </a>
        <span className="reference-header-title">Kaynakça</span>
      </header>
      <main className="references-page">
        <h1>Kaynakça</h1>
        <p className="references-lead">
          3B uzay Dünya dokuları, etkileşimli harita altlıkları, yüksek detaylı
          3B habitat sahnesi, tür fotoğrafları ve açık kaynak yazılımlar.
        </p>

        <section className="reference-section">
          <h2>Proje katkıları ve 3B model notu</h2>
          <ul>
            <li>
              <strong>3B kelebek modelleri:</strong> 11 endemik kelebek türüne
              ait 3B modeller <strong>Özgür Can Çoban</strong> tarafından
              hazırlanmıştır. Bu modeller, kelebeklerin fotoğraflarından
              örneklenerek 3B modellere dönüştürülmüştür; görsel temsil
              amaçlıdır ve türlerin morfolojik açıdan tam gerçekliğini
              sağlamamaktadır.
            </li>
            <li>
              <strong>Harita verileri:</strong> Yayılım haritasında ve
              mekânsal katmanlarda kullanılan tüm harita verileri{" "}
              <strong>Sefa Dönmez</strong> tarafından hazırlanmıştır.
            </li>
          </ul>
        </section>

        <section className="reference-section">
          <h2>Bilimsel ve veri kaynakları</h2>
          <ul>
            <li>
              AdaMerOs Kelebek Türkiye. (2026).{" "}
              <em>Türkiye kelebekleri gözlem ve tür bilgi veri tabanı.</em>{" "}
              <a href="http://www.adamerkelebek.org" target="_blank" rel="noreferrer">
                http://www.adamerkelebek.org
              </a>
            </li>
            <li>
              Akpınar, A., Kömürcü, M. İ., Kankal, M., &amp; Filiz, M. H. (2009).
              Çoruh Havzası’ndaki küçük hidroelektrik santrallerin durumu.{" "}
              <em>V. Yenilenebilir Enerji Kaynakları Sempozyumu Bildiriler Kitabı</em>{" "}
              içinde (ss. 249–254). TMMOB Elektrik Mühendisleri Odası.
            </li>
            <li>
              Ambarlı, D., &amp; Bursalı Karakaş, Ö. (2011).{" "}
              <em>Kelebek kaçakçılığı ile mücadele kılavuzu.</em> Doğa Koruma
              Merkezi.
            </li>
            <li>
              Baytaş, A. (2008).{" "}
              <em>Türkiye’nin kelebekleri doğa rehberi.</em> NTV Yayınları.
            </li>
            <li>
              Carbonell, F. (1996). Contribution à la connaissance du genre{" "}
              <em>Agrodiaetus</em> Hübner (1822): <em>A. lycius</em> n. sp. en
              Turquie méridionale (Lepidoptera: Lycaenidae).{" "}
              <em>Linneana Belgica</em>, 15(7), 281–285.
            </li>
            <li>
              Carbonell, F. (1997). Contribution à la connaissance du genre{" "}
              <em>Agrodiaetus</em> Hübner (1822): <em>A. actis artvinensis</em>{" "}
              nouvelle sous-espèce en Turquie orientale (Lepidoptera:
              Lycaenidae). <em>Linneana Belgica</em>, 16(4), 139–142.
            </li>
            <li>
              de Prins, W., van der Poorten, D., Borie, J.-P., van Oorschot, H.,
              Riemis, A., &amp; Coenen, F. (1991). Rhopalocera of Turkey. 7. On a
              new species of <em>Polyommatus</em> Latreille, 1804 subgenus{" "}
              <em>Agrodiaetus</em> Hübner, [1822] from north-eastern Turkey
              (Lepidoptera: Lycaenidae). <em>Phegea</em>, 19(4), 141–148.
            </li>
            <li>
              Doğa Koruma Merkezi [DKM] &amp; Doğa Koruma ve Milli Parklar Genel
              Müdürlüğü [DKMPGM]. (2026).{" "}
              <em>Türkiye canlıları kırmızı listesi – Hızlı değerlendirme veri seti.</em>{" "}
              Doğa Koruma Merkezi.{" "}
              <a href="https://www.dkm.org.tr" target="_blank" rel="noreferrer">
                https://www.dkm.org.tr
              </a>
            </li>
            <li>
              Dumont, D. (1998). Une nouvelle espèce de Lycaenidae du sud de la
              Turquie: <em>Polyommatus bollandi</em> n. sp. (Lepidoptera:
              Lycaenidae). <em>Linneana Belgica</em>, 16(8), 335–338.
            </li>
            <li>
              Eckweiler, W., &amp; Rose, K. (1993). Zwei neue Lycaeniden aus der
              Südwesttürkei (Lepidoptera: Lycaenidae).{" "}
              <em>Nachrichten des Entomologischen Vereins Apollo</em>, 13(3a),
              355–364.
            </li>
            <li>
              Eken, G., Bozdoğan, M., İsfendiyaroğlu, S., Kılıç, D. T., &amp;
              Lise, Y. (Ed.). (2006).{" "}
              <em>Türkiye’nin önemli doğa alanları</em> (Cilt 1–2). Doğa Derneği.
            </li>
            <li>
              Esri. (2026). <em>World Imagery Wayback</em> [Uydu görüntüsü
              arşivi]. ArcGIS Living Atlas of the World.{" "}
              <a href="https://livingatlas.arcgis.com/wayback/" target="_blank" rel="noreferrer">
                https://livingatlas.arcgis.com/wayback/
              </a>
            </li>
            <li>
              GBIF.org. (2026).{" "}
              <em>
                GBIF occurrence download (2011–2026 Türkiye endemik kelebek
                gözlem kayıtları; İndirme No: 0018571-261214114630708)
              </em>{" "}
              [Veri seti]. Global Biodiversity Information Facility.{" "}
              <a href="https://www.gbif.org" target="_blank" rel="noreferrer">
                https://www.gbif.org
              </a>
            </li>
            <li>
              Ghazanfar, M., Malik, M. F., Hussain, M., Iqbal, R., &amp; Younas,
              M. (2016). Butterflies and their contribution in ecosystem: A
              review. <em>Journal of Entomology and Zoology Studies</em>, 4(2),
              115–118.
            </li>
            <li>
              Hesselbarth, G., &amp; Siepe, W. (1993).{" "}
              <em>Polyommatus (Aricia) torulensis</em> – eine bisher nicht
              bekannte Lycaenide aus Anatolien (Lepidoptera: Lycaenidae).{" "}
              <em>Phegea</em>, 21(2), 47–53.
            </li>
            <li>
              Hesselbarth, G., van Oorschot, H., &amp; Wagener, S. (1995).{" "}
              <em>
                Die Tagfalter der Türkei unter Berücksichtigung der angrenzenden
                Länder
              </em>{" "}
              (Cilt 1–3). Selbstverlag Sigbert Wagener.
            </li>
            <li>
              iNaturalist. (2026).{" "}
              <em>
                iNaturalist Research Grade observations: Aricia torulensis ve
                Polyommatus artvinensis Türkiye kayıtları (Dışa aktarım No:
                836811, 836813)
              </em>{" "}
              [Veri seti].{" "}
              <a href="https://www.inaturalist.org" target="_blank" rel="noreferrer">
                https://www.inaturalist.org
              </a>
            </li>
            <li>
              IUCN. (2026).{" "}
              <em>The IUCN Red List of Threatened Species (Version 2026-1).</em>{" "}
              International Union for Conservation of Nature.{" "}
              <a href="https://www.iucnredlist.org" target="_blank" rel="noreferrer">
                https://www.iucnredlist.org
              </a>
            </li>
            <li>
              Karaçetin, E., &amp; Welch, H. J. (2011).{" "}
              <em>Türkiye’deki kelebeklerin kırmızı kitabı.</em> Doğa Koruma
              Merkezi.
            </li>
            <li>
              Karaçetin, E., Welch, H. J., Turak, A., Balkız, Ö., &amp; Welch, G.
              (2011). <em>Türkiye’deki kelebeklerin koruma stratejisi.</em> Doğa
              Koruma Merkezi.
            </li>
            <li>
              Muluk, Ç. B., Turak, A., Yılmaz, D., Zeydanlı, U., &amp; Bilgin, C.
              C. (2009).{" "}
              <em>Hidroelektrik santral etkileri uzman raporu: Barhal Vadisi.</em>{" "}
              TEMA Vakfı &amp; Doğa Koruma Merkezi.
            </li>
            <li>
              Nazari, V., ten Hagen, W., &amp; Bozano, G. C. (2010). Molecular
              systematics and phylogeny of the ‘Marbled Whites’ (Lepidoptera:
              Nymphalidae, Satyrinae, <em>Melanargia</em> Meigen) with support
              for a new endemic species from Turkey.{" "}
              <em>Systematic Entomology</em>, 35(1), 136–154.
            </li>
            <li>
              Numa, C., van Swaay, C., Wynhoff, I., Wiemers, M., Barrios, V.,
              Allen, D., Sayer, C., López Munguira, M., Balletto, E., Benyamini,
              D., Beshkov, S., Bonelli, S., Caruana, R., Dapporto, L., Franeta,
              F., Garcia-Pereira, P., Karaçetin, E., Katbeh-Bader, A., Maes, D.,
              … Warren, M. (2016).{" "}
              <em>The status and distribution of Mediterranean butterflies.</em>{" "}
              IUCN Centre for Mediterranean Cooperation.
            </li>
            <li>
              Olivier, A., Puplesiene, J., van der Poorten, D., De Prins, W.,
              &amp; Wiemers, M. (1999a). Revision of some taxa of the{" "}
              <em>Polyommatus (Agrodiaetus) transcaspicus</em> group with
              description of a new species from Central Anatolia (Lepidoptera:
              Lycaenidae). <em>Phegea</em>, 27(1), 1–24.
            </li>
            <li>
              Olivier, A., van der Poorten, D., Puplesiene, J., &amp; De Prins,
              W. (1999b). On the identity of{" "}
              <em>Polyommatus (Agrodiaetus) dama</em>, with lectotype designation
              and redescription of its karyotype (Lepidoptera: Lycaenidae).{" "}
              <em>Nota Lepidopterologica</em>, 22(3), 197–211.
            </li>
            <li>
              Schurian, K. G., van Oorschot, H., &amp; van den Brink, H. (1992).{" "}
              <em>Polyommatus (Agrodiaetus) poseidon</em> (H.-S., [1851]) and{" "}
              <em>Polyommatus (Agrodiaetus) theresiae</em> sp. nov. from Turkey
              (Lepidoptera: Lycaenidae).{" "}
              <em>Nachrichten des Entomologischen Vereins Apollo</em>, 12(4),
              217–232.
            </li>
            <li>
              TRAKEL. (2026).{" "}
              <em>
                Türkiye’nin Anonim Kelebekleri (TRAKEL) ulusal gözlem ve tür
                veri tabanı.
              </em>{" "}
              <a href="https://www.trakel.org" target="_blank" rel="noreferrer">
                https://www.trakel.org
              </a>
            </li>
            <li>
              Türkiye Yaban Hayatı. (2026).{" "}
              <em>Türkiye yaban hayatı ve kelebek türleri dijital arşivi.</em>{" "}
              <a href="https://www.turkiyeyabanhayati.org" target="_blank" rel="noreferrer">
                https://www.turkiyeyabanhayati.org
              </a>
            </li>
          </ul>
        </section>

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
              Yakınlaştırmada tüm dünya yüzeyi dinamik{" "}
              <a
                href="https://www.esri.com/en-us/arcgis/products/arcgis-online/overview"
                target="_blank"
                rel="noreferrer"
              >
                Esri World Imagery
              </a>{" "}
              uydu karolarıyla yüklenir.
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
              Harita verileri <strong>Sefa Dönmez</strong> tarafından
              hazırlanmıştır. Tür kayıtları <code>kelebek_analiz.gdb</code>{" "}
              içindeki <code>kelebek_turleri_yya1</code> (Yayılım Alanı),{" "}
              <code>kelebek_turleri_ysa1</code> (Yaşam Alanı) ve{" "}
              <code>kelebek_turleri_nokta2</code> (Tür Noktaları) katmanları ile{" "}
              <code>kelebek_turleri_buffer2.lyrx</code> /{" "}
              <code>kelebek_turleri_nokta2.lyrx</code> semboloji paketlerinden
              WGS84 GeoJSON biçimine aktarılmıştır.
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
              3B kelebek modelleri <strong>Özgür Can Çoban</strong> tarafından
              kelebeklerin fotoğraflarından örneklenerek dönüştürülmüştür;
              görsel temsil amaçlıdır ve tam gerçekliği sağlamamaktadır.
            </li>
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
                href="https://turkiyeyabanhayati.org/"
                target="_blank"
                rel="noreferrer"
              >
                Türkiye Yaban Hayatı
              </a>{" "}
              ve{" "}
              <a
                href="https://www.adamerkelebek.org/"
                target="_blank"
                rel="noreferrer"
              >
                AdaMerOs Kelebek Türkiye
              </a>{" "}
              (Zeynel Cebeci, Adana) arşivinden; 11. tür (
              <em>Hyponephele urartua</em>) saha fotoğrafları ise{" "}
              <a
                href="https://www.adamerkelebek.org/"
                target="_blank"
                rel="noreferrer"
              >
                AdaMerOs Kelebek Türkiye
              </a>{" "}
              (Olcay Yeğin, Halil İbrahim Sarı, Hayri Yıldırım — Hakkâri)
              arşivinden alınmıştır. Fotoğrafçı atıfları her galeri
              önizlemesinde gösterilir.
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
            <li>
              Tehdit karşılaştırma uydu görüntüleri ve tarım fotoğrafı:{" "}
              <a
                href="https://earth.google.com/"
                target="_blank"
                rel="noreferrer"
              >
                Google Earth Geçmiş Görüntüler
              </a>{" "}
              (Yusufeli Barajı ve Çoruh Vadisi: 29.10.2013 / 10.11.2025),{" "}
              <a
                href="https://earthexplorer.usgs.gov/"
                target="_blank"
                rel="noreferrer"
              >
                USGS Landsat 5 TM
              </a>{" "}
              (<code>LT05_L2SP_173032_20060811_02_T1</code>, 11.08.2006) ve{" "}
              <a
                href="https://livingatlas.arcgis.com/wayback/"
                target="_blank"
                rel="noreferrer"
              >
                Esri World Imagery Wayback
              </a>{" "}
              (Mastra Altın Madeni, Demirkaynak / Torul: 17.12.2026);
              Ceyhan–Çukurova tarım alanları fotoğrafı için Zeynel Cebeci (CC
              BY-SA 4.0, Wikimedia Commons). Koruma görselleri (Wikimedia
              Commons): Sinan Şahin (CC BY 3.0), Yasinybayol (CC BY-SA 4.0), Dr.
              Zeynel Cebeci (CC BY-SA 3.0 / 4.0).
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

function ExplorerInfoPane({ tur }: { tur: Tur }) {
  return (
    <aside className="explorer-info-pane" aria-label={`${tur.ad} tür bilgileri`}>
      <h3>{tur.ad}</h3>
      <p className="explorer-info-latin">{tur.latin}</p>
      {tur.anlatim.map((paragraph, idx) => (
        <p key={idx} className="explorer-info-text">
          {paragraph}
        </p>
      ))}
    </aside>
  );
}

function Story({
  initialTurIndex = null,
}: {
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

  const mainRef = useRef<HTMLElement>(null);
  const trackRef = useRef<HTMLElement>(null);
  useScrollAnimations(mainRef);
  const textCardRef = useRef<HTMLDivElement>(null);
  const earthFadeRef = useRef<HTMLDivElement>(null);
  const rightPaneRef = useRef<HTMLDivElement>(null);
  const previousEarthStep = useRef(activeStop);
  const scrollProgressRef = useRef(0);
  const directEarthTargetRef = useRef<number | null>(null);
  const scrollTweenRef = useRef<number | null>(null);
  const explorerSectionRef = useRef<HTMLElement>(null);
  const explorerFrameRef = useRef<HTMLDivElement>(null);
  const lastManualScrollYRef = useRef(0);
  const prevStopRef = useRef(0);

  // Tür değişince manuel sağ-çerçeve geçersiz kılmasını sıfırla
  useEffect(() => {
    if (prevStopRef.current !== activeStop) {
      prevStopRef.current = activeStop;
      setManualRightView(null);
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
      [{ opacity: 1 }, { opacity: 0.58, offset: 0.35 }, { opacity: 1 }],
      { duration: 520, easing: "ease-out" },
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

  const cancelScrollTween = useCallback(() => {
    if (scrollTweenRef.current !== null) {
      window.cancelAnimationFrame(scrollTweenRef.current);
      scrollTweenRef.current = null;
    }
  }, []);

  const scrollToStop = useCallback(
    (stopIdx: number, durationMs = 850) => {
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
  }, []);


  const openSpeciesIn3D = useCallback(
    (idx: number) => {
      selectExplorerIndex(idx);
      document
        .getElementById("sahne-3b")
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
    },
    [selectExplorerIndex],
  );

  const stepExplorerSpecies = useCallback((delta: number) => {
    setExplorerRevealed(true);
    setExplorerActive(true);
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
      if (scrollTweenRef.current !== null) return;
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
      const durationMs = 300;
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
          : displayU + (targetU - displayU) * (1 - Math.exp(-dt * 7.5));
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
      if (Math.abs(window.scrollY - lastManualScrollYRef.current) > 40) {
        lastManualScrollYRef.current = window.scrollY;
        setManualRightView((prev) => (prev === null ? prev : null));
      }
      clearSnapTimer();
      if (scrollTweenRef.current === null) {
        snapTimer = window.setTimeout(() => {
          snapTimer = null;
          runGentleSnap();
        }, 180);
      }
      if (!rafId) {
        lastTime = performance.now();
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const onManualInput = () => {
      clearSnapTimer();
      cancelScrollTween();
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
  }, [cancelScrollTween]);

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
            scrollToStop(0);
          }}
        >
          <AtlasMark />
          <span>Türkiye'nin Minik Kanatlarının İzleri</span>
        </a>
        <div className="scroll-progress-bar" aria-hidden="true" />
      </header>

      <main ref={mainRef}>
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
                      <h1>Türkiye'nin Minik Kanatlarının İzleri</h1>
                      <p className="cover-subtitle">
                        Türkiye, zengin coğrafyası ve çeşitli iklimlerin
                        görülmesiyle beraber Avrupa'da en fazla kelebek türüne
                        ev sahipliği yapmaktadır. Toplam yaklaşık 380 türe ev
                        sahipliği yapan Türkiye'de, bu türlerin yaklaşık
                        45–50'si Anadolu'ya özgü endemik türlerdir (Karaçetin ve
                        Welch, 2011). Bu endemik türler arasında IUCN ölçütleri
                        ile nesli tehlike altında olduğu belgelenmiş 11 türe
                        çalışmamızda yer vermekteyiz.
                      </p>
                      <p className="hero-context-note">
                        Kelebekler farklı familyalara mensuptur. Çeşitli
                        renkleri bir arada bulunduran kelebekler, insan gözünü
                        büyülemekle beraber biyoçeşitlilik açısından önemli
                        rollere sahiptir. Gelin beraber bu 11 türü inceleyelim.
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
                      <h2>{activeTur.ad}</h2>
                      <div className="species-latin-row">
                        <p className="latin-name">{activeTur.latin}</p>
                        <span className="risk-pill">
                          <i style={{ backgroundColor: RENK[activeTur.kat] }} />
                          <strong>{activeTur.kat}</strong>
                          <span>{KAT_AD[activeTur.kat]}</span>
                        </span>
                      </div>

                      <div className="species-prose">
                        {activeTur.anlatim.map((paragraph, idx) => (
                          <p key={idx}>{paragraph}</p>
                        ))}
                      </div>

                      <nav className="mobile-species-nav" aria-label="Türler arasında gezin">
                        <button
                          type="button"
                          aria-label="Önceki durağa git"
                          onClick={() => {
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
                            setManualRightView(null);
                            scrollToStop(activeStop + 1);
                          }}
                        >
                          <Icon name="chevron-right" />
                        </button>
                      </nav>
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

        {/* Başlıca tehditler — gerçek olaylar ve önce/sonra kaydırmalı görsel */}
        <ThreatsSwipeSection />

        {/* ArcGIS Pro Paketi: YYA / YSA / Nokta Haritası ve Türkçe Öznitelik Tablosu */}
        <ArcGisAttributeSection
          selectedIndex={arcgisSelectedIndex}
          theme="dark"
          onSelectSpecies={setArcgisSelectedIndex}
          onOpenIn3D={openSpeciesIn3D}
        />

        {/* Koruma ve Gelecek — Neler yapılabilir? */}
        <ConservationActionsSection />

        {/* Tam Ekrana Sığan 3B Yaşam Alanı Bölümü (Sol bilgi paneli + Sağ 3B sahne) */}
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
              <ExplorerInfoPane tur={explorerTur} />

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

        <ButterflyShowcase theme="dark" />

        <footer
          className={`closing${footerVisible ? " is-visible" : ""}`}
          id="bitis"
        >
          <div className="closing-links">
            <a
              href="#baslangic"
              onClick={(event) => {
                event.preventDefault();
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

type EmbedMode = "tam" | "sunum" | "tehditler" | "harita" | "koruma" | "3b" | "sergi";

interface EmbedConfig {
  mode: EmbedMode | null;
  turIndex: number | null;
}

function readEmbedConfig(): EmbedConfig {
  if (typeof window === "undefined") {
    return { mode: null, turIndex: null };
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
  } else if (rawEmbed === "tehditler" || rawEmbed === "threats") {
    mode = "tehditler";
  } else if (rawEmbed === "harita" || rawEmbed === "map") {
    mode = "harita";
  } else if (rawEmbed === "koruma" || rawEmbed === "conservation") {
    mode = "koruma";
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

  return {
    mode,
    turIndex,
  };
}

function EmbedView({
  embed,
  initialTurIndex,
}: {
  embed: Exclude<EmbedMode, "tam">;
  initialTurIndex: number | null;
}) {
  const [localView, setLocalView] = useState<Exclude<EmbedMode, "tam">>(embed);
  const [activeStop, setActiveStop] = useState(
    initialTurIndex !== null ? initialTurIndex + 1 : 0,
  );
  const [selectedIdx, setSelectedIdx] = useState(initialTurIndex ?? 0);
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

  const stepExplorerSpecies = useCallback((delta: number) => {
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
      {embed === "harita" && localView === "3b" && (
        <div className="embed-floating-bar">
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
                        <h1>Türkiye'nin Minik Kanatlarının İzleri</h1>
                        <p className="cover-subtitle">
                          Türkiye, zengin coğrafyası ve çeşitli iklimlerin
                          görülmesiyle beraber Avrupa'da en fazla kelebek türüne
                          ev sahipliği yapmaktadır. Toplam yaklaşık 380 türe ev
                          sahipliği yapan Türkiye'de, bu türlerin yaklaşık
                          45–50'si Anadolu'ya özgü endemik türlerdir (Karaçetin
                          ve Welch, 2011). Bu endemik türler arasında IUCN
                          ölçütleri ile nesli tehlike altında olduğu belgelenmiş
                          11 türe çalışmamızda yer vermekteyiz.
                        </p>
                        <p className="hero-context-note">
                          Kelebekler farklı familyalara mensuptur. Çeşitli
                          renkleri bir arada bulunduran kelebekler, insan gözünü
                          büyülemekle beraber biyoçeşitlilik açısından önemli
                          rollere sahiptir. Gelin beraber bu 11 türü inceleyelim.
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
                        <h2>{activeTur.ad}</h2>
                        <div className="species-latin-row">
                          <p className="latin-name">{activeTur.latin}</p>
                          <span className="risk-pill">
                            <i
                              style={{ backgroundColor: RENK[activeTur.kat] }}
                            />
                            <strong>{activeTur.kat}</strong>
                            <span>{KAT_AD[activeTur.kat]}</span>
                          </span>
                        </div>
                        <div className="species-prose">
                          {activeTur.anlatim.map((paragraph, idx) => (
                            <p key={idx}>{paragraph}</p>
                          ))}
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

      {localView === "tehditler" && <ThreatsSwipeSection />}

      {localView === "harita" && (
        <ArcGisAttributeSection
          selectedIndex={selectedIdx}
          theme="dark"
          initialPanelOpen={initialTurIndex !== null}
          onSelectSpecies={setSelectedIdx}
          onOpenIn3D={(idx) => {
            unlockSceneAudio(TURLER[idx].habitat);
            setSelectedIdx(idx);
            setLocalView("3b");
          }}
        />
      )}

      {localView === "koruma" && <ConservationActionsSection />}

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
              <ExplorerInfoPane tur={explorerTur} />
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
        <ButterflyShowcase theme="dark" initialSelected={initialTurIndex} />
      )}
    </div>
  );
}

function App() {
  const [embedConfig] = useState<EmbedConfig>(readEmbedConfig);
  const [isReferencesPage, setIsReferencesPage] = useState(isKaynakcaLocation);

  useEffect(() => {
    document.documentElement.dataset.theme = "dark";
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute("content", "#1a1f24");
  }, []);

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

  if (embedConfig.mode && embedConfig.mode !== "tam") {
    return (
      <EmbedView
        embed={embedConfig.mode}
        initialTurIndex={embedConfig.turIndex}
      />
    );
  }

  return (
    <div className="site-shell">
      {isReferencesPage ? (
        <ReferencePage onBack={handleBackFromReferences} />
      ) : (
        <Story initialTurIndex={embedConfig.turIndex} />
      )}
    </div>
  );
}

export default App;
