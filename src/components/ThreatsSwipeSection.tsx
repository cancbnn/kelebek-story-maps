import { useMemo, useRef, useState } from "react";
import { TURLER } from "@/data";
import { RENK } from "@/theme";

interface ThreatCase {
  id: string;
  title: string;
  location: string;
  paragraphs: string[];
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
    title: "Baraj ve Enerji Santrallerinin Etkisi",
    location: "Yusufeli Vadisi ve Barajı, Artvin",
    paragraphs: [
      "Ülkemizin hidroelektrik santralleri (HES) için potansiyeli yüksek olsa da yapılan baraj ve santraller kelebeklerin yaşam alanlarını tahrip etmekle beraber ekolojik sistemlerin değişiminde rol oynamaktadır. Çoruh Nehri ve Tortum Nehri gibi büyük, hızlı akan akarsularda kurulan büyük ve küçük ölçekli hidroelektrik santraller ile bunlar için açılan şantiye yolları ve enerji nakil hatları, bölgede yaşayan Merhaba Çokgözlüsü ve Artvin Çokgözlüsü’nün yaşam alanlarını tahrip etmekte ve daraltmaktadır (Karaçetin vd., 2011, s. 25–26).",
    ],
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
    title: "Madencilik Faaliyetleri ve Taş Ocaklarının Etkisi",
    location: "Torul ve Mastra Maden Sahası, Gümüşhane",
    paragraphs: [
      "Madenler ve taş ocakları, yaşam alanı kaybında büyük bir etki bırakmaktadır. Tek bir maden ocağının bile bıraktığı etki, dar yayılışlı bir türün sonu anlamına gelebilir. Gümüşhane Demirkaynak’ta açılan altın madeni Torul Çokgözlüsü’nün ilk keşfedildiği tip lokalitesini tamamen yok etmiş (Karaçetin ve Welch, 2011, s. 27–28); Amanoslar’da ofiyolit kuşağındaki krom madenleri Çokgözlü Hatay Mavisi’ni (CR), Kop Dağı’ndaki madenler Tanker’in Çokgözlüsü’nü, Ceyhan’daki taş ocakları ise Wiskott’un Akdeniz Melikesi’ni sıkıştırmıştır. Buna dayalı olarak açık ocakların yaydığı yoğun toz da konakçı bitkilerin yapraklarını kaplayarak tırtılların beslenmesine engel olmaktadır.",
    ],
    speciesNumbers: [2, 1, 5, 10],
    beforeSrc: `${BASE}threats/maden-before.jpg`,
    afterSrc: `${BASE}threats/maden-after.jpg`,
    beforeLabel: "Doğal Gümüşhane yamacı",
    afterLabel: "Mastra Madeni tesisleri",
    beforeCredit: "Torul, Gümüşhane · Dr. Zeynel Cebeci (CC BY-SA 3.0)",
    afterCredit: "Mastra Madeni · Google Earth fotoğraf galerisi",
  },
  {
    id: "toros",
    title: "Tarımsal Alanlar, Biyolojik Kaynakların Aşırı Kullanımı ve Kaçakçılığın Etkisi",
    location: "Gülek Boğazı, Toroslar (Mersin–Adana)",
    paragraphs: [
      "Kelebeklerin kendini yenileme hızı yüksek olduğundan yasa dışı kelebek kaçakçılığının tek başına yaygın türler üzerinde yıkıcı etkisi olmayacağı düşünülse de, kelebeklerin besinleri için gerekli konakçı bitkilerin ticari satış amacıyla toplanmasının daha fazla etki bıraktığı bilinmektedir. Bununla birlikte Mezopotamya Çokgözlüsü gibi yaşam alanı tahribatını ağır yaşayan dar yayılışlı kelebek türlerinin, ek bir toplayıcılık baskısı ile popülasyonlarında gözle görülür düşüş yaşaması öngörülmektedir (Karaçetin ve Welch, 2011; Ambarlı ve Bursalı Karakaş, 2011).",
      "Türkiye’de tehlike altındaki her üç kelebek türünden biri yoğun monokültür tarım veya tarım ilacı (pestisit/herbisit) kirliliği tehdidi altındadır (Carbonell Mavisi, Wiskott’un Akdeniz Melikesi) (Karaçetin vd., 2011, s. 25). Öte yandan kelebeklerin mineral ve nektar koridoru olarak kullandığı dağ yollarının doğa koruma gözetilmeden genişletilmesi (P. theresiae, P. dama, A. torulensis) mikro-habitatları bir gecede kazıyabilmektedir.",
    ],
    speciesNumbers: [3, 4, 8, 10, 2],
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
          {item.paragraphs.map((paragraph, idx) => (
            <p
              key={idx}
              className={idx === 0 ? "editorial-lead" : "editorial-note"}
            >
              {paragraph}
            </p>
          ))}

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
        <h2 id="threats-heading">
          Kelebeklerin Başlıca Tehlike Altında Kaldıkları Durumlar
        </h2>
      </div>

      <div className="editorial-stack">
        {THREAT_CASES.map((item) => (
          <ThreatSwipeRow key={item.id} item={item} />
        ))}
      </div>
    </section>
  );
}
