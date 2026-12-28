import { useMemo, useRef, useState } from "react";
import { TURLER } from "@/data";
import { RENK } from "@/theme";

interface ThreatCase {
  id: string;
  title: string;
  location: string;
  summary: string;
  eventNote: string;
  speciesNumbers: number[];
  beforeSrc: string;
  afterSrc: string;
  beforeLabel: string;
  afterLabel: string;
  beforeCredit: string;
  afterCredit: string;
}

const BASE = import.meta.env.BASE_URL;

const THREAT_CASES: ThreatCase[] = [
  {
    id: "coruh",
    title: "Nehir vadilerinde su altında kalan yamaçlar",
    location: "Yusufeli Vadisi ve Barajı, Artvin",
    summary:
      "Çoruh Vadisi boyunca ardışık kurulan hidroelektrik barajlar, sıcak mikro-iklimli kayalık yamaçları ve nehir kenarı uçuş koridorlarını doğrudan su altında bıraktı.",
    eventNote:
      "Yusufeli Barajı öncesinde (2018) Çoruh–Barhal vadisi boyunca uzanan eski ilçe ve kayalık yamaçlar, su tutma sonrasında baraj gölü altında kaldı. Merhaba Çokgözlüsü ve Artvin Çokgözlüsü’nün dar vadi habitatları bu dönüşümden doğrudan etkilenir.",
    speciesNumbers: [6, 7],
    beforeSrc: `${BASE}threats/coruh-before.jpg`,
    afterSrc: `${BASE}threats/coruh-after.jpg`,
    beforeLabel: "2018 · Baraj öncesi",
    afterLabel: "Baraj gölü sonrası",
    beforeCredit: "Yusufeli · Ahmet Semen (2018, Google Earth)",
    afterCredit: "Yusufeli Barajı · Google Earth fotoğraf galerisi",
  },
  {
    id: "maden",
    title: "Taşlık dağ sırtlarında yüzey kaybı",
    location: "Torul ve Mastra Maden Sahası, Gümüşhane",
    summary:
      "Kısa yaz uçuş penceresine sahip endemik türlerin tek bir koloni alanı bile taş ocağı veya açık ocak madenciliğiyle geri dönüşsüz biçimde yok olabiliyor.",
    eventNote:
      "Torul Çokgözlüsü’nün 12 km²’lik sınırlı alanında madencilik başlıca risktir; Gümüşhane’deki doğal dağ sırtlarının Mastra maden sahası ve tesislerine dönüşümü, bölgedeki endemik türlerin konukçu bitki örtüsünü doğrudan tehdit eder.",
    speciesNumbers: [2, 5, 10, 11],
    beforeSrc: `${BASE}threats/maden-before.jpg`,
    afterSrc: `${BASE}threats/maden-after.jpg`,
    beforeLabel: "Doğal Gümüşhane yamacı",
    afterLabel: "Mastra Madeni tesisleri",
    beforeCredit: "Torul, Gümüşhane · Dr. Zeynel Cebeci (CC BY-SA 3.0)",
    afterCredit: "Mastra Madeni · Google Earth fotoğraf galerisi",
  },
  {
    id: "toros",
    title: "Yol koridorları ve genişleyen yapılaşma",
    location: "Gülek Boğazı, Toroslar (Mersin–Adana)",
    summary:
      "Otoyol genişletmeleri, yeni bağlantı yolları ve kentsel yayılma; zaten birkaç kilometrekareye sıkışmış kelebek kolonilerini birbirinden koparıyor.",
    eventNote:
      "Sadece 4 km² yaşam alanına sahip Çokgözlü Teresya ile Adana–Mersin hattındaki Wiskott’un Akdeniz Melikesi ve Çokgözlü Hatay Mavisi, Gülek Boğazı gibi dar kireçtaşı geçitlerinden geçen otoyol koridorları ve yapılaşma baskısına karşı en kırılgan türlerdir.",
    speciesNumbers: [1, 3, 4, 8, 9],
    beforeSrc: `${BASE}threats/toros-before.jpg`,
    afterSrc: `${BASE}threats/toros-after.jpg`,
    beforeLabel: "Doğal kireçtaşı geçidi",
    afterLabel: "Otoyol koridoru",
    beforeCredit: "Gülek Boğazı · Google Earth fotoğraf galerisi",
    afterCredit: "Gülek Boğazı · Hasan Yüksel (2018, Google Earth)",
  },
];

function ThreatSwipeRow({ item }: { item: ThreatCase }) {
  const [pos, setPos] = useState(50);
  const stageRef = useRef<HTMLDivElement>(null);
  const draggingRef = useRef(false);

  const affectedSpecies = useMemo(
    () =>
      item.speciesNumbers
        .map((num) => TURLER.find((t) => t.siraNo === num))
        .filter((t): t is (typeof TURLER)[number] => Boolean(t)),
    [item],
  );

  const updateFromClientX = (clientX: number) => {
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return;
    const pct = ((clientX - rect.left) / rect.width) * 100;
    setPos(Math.max(4, Math.min(96, pct)));
  };

  return (
    <article className="space-two-col editorial-two-col editorial-stack-row">
      <div className="editorial-left-pane">
        <div className="editorial-copy-block">
          <h3>{item.title}</h3>
          <p className="editorial-location">{item.location}</p>
          <p className="editorial-lead">{item.summary}</p>
          <p className="editorial-note">{item.eventNote}</p>

          <div className="threat-species-row" aria-label="Etkilenen türler">
            {affectedSpecies.map((tur) => (
              <span key={tur.id} className="threat-species-pill">
                <i style={{ backgroundColor: RENK[tur.kat] }} />
                <span>{tur.ad}</span>
              </span>
            ))}
          </div>
        </div>
      </div>

      <div className="editorial-right-pane">
        <div
          ref={stageRef}
          className="swipe-stage"
          onPointerDown={(e) => {
            draggingRef.current = true;
            e.currentTarget.setPointerCapture(e.pointerId);
            updateFromClientX(e.clientX);
          }}
          onPointerMove={(e) => {
            if (!draggingRef.current) return;
            updateFromClientX(e.clientX);
          }}
          onPointerUp={() => {
            draggingRef.current = false;
          }}
          onPointerCancel={() => {
            draggingRef.current = false;
          }}
        >
          <img
            src={item.afterSrc}
            alt={`${item.title} — ${item.afterLabel}`}
            className="swipe-img swipe-after-img"
            loading="lazy"
            draggable={false}
          />
          <div
            className="swipe-before-layer"
            style={{ clipPath: `inset(0 ${100 - pos}% 0 0)` }}
          >
            <img
              src={item.beforeSrc}
              alt={`${item.title} — ${item.beforeLabel}`}
              className="swipe-img"
              loading="lazy"
              draggable={false}
            />
          </div>

          <div
            className="swipe-divider"
            style={{ left: `${pos}%` }}
            aria-hidden="true"
          >
            <span className="swipe-handle">‹ ›</span>
          </div>

          <span className="swipe-badge is-left">{item.beforeLabel}</span>
          <span className="swipe-badge is-right">{item.afterLabel}</span>

          <input
            type="range"
            min={4}
            max={96}
            value={Math.round(pos)}
            aria-label={`${item.title}: önce ve sonra görseli karşılaştır`}
            className="swipe-range-input"
            onChange={(e) => setPos(Number(e.target.value))}
          />

          <div className="swipe-credit-bar">
            <span>{item.beforeCredit}</span>
            <span>{item.afterCredit}</span>
          </div>
        </div>
      </div>
    </article>
  );
}

export function ThreatsSwipeSection() {
  return (
    <section
      id="tehditler"
      className="story-editorial-section"
      aria-labelledby="threats-heading"
    >
      <div className="editorial-section-head">
        <h2 id="threats-heading">Başlıca tehditler</h2>
      </div>

      <div className="editorial-stack">
        {THREAT_CASES.map((item) => (
          <ThreatSwipeRow key={item.id} item={item} />
        ))}
      </div>
    </section>
  );
}
