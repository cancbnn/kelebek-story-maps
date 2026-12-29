interface ConservationAction {
  title: string;
  paragraphs: string[];
  photoSrc: string;
  caption: string;
  credit: string;
}

const BASE = import.meta.env.BASE_URL;

const ACTIONS: ConservationAction[] = [
  {
    title: "Kırmızı Liste ve güncel saha izleme",
    paragraphs: [
      "Kelebekler yüzyıllar boyu doğal güzellikleri ile insanları büyülemeye devam etmektedir. Türkiye’de birçok endemik tür yukarıda bahsettiğimiz tehditlerin etkisindedir. İncelediğimiz 11 endemik türün 6’sı (A. torulensis, P. tankeri, P. merhaba, P. artvinensis, M. wiskotti, H. urartua) IUCN Küresel Kırmızı Listesi’nde hâlâ değerlendirilmemiştir. Özellikle Mezopotamya Çokgözlüsü (P. dama) bölgesel ölçekte nesli muhtemelen tükenmiş olarak gözükse de, kelebek gözlemcilerinin 2026 yılında yaptıkları yeni gözlemler ile bu türün hayata tutunmaya çalıştığı görülmüştür. Peki bizleri büyüleyen bu muhteşem canlıları nasıl koruyabiliriz?",
    ],
    photoSrc: `${BASE}threats/koruma-gozlem.jpg`,
    caption: "Bolkar Mavisi (Polyommatus molleti) saha kaydı",
    credit: "Dr. Zeynel Cebeci (CC BY-SA 4.0, Wikimedia Commons)",
  },
  {
    title: "Öncelikli Kelebek Alanları ve koruma eylem planları",
    paragraphs: [
      "Öncelikle biyolojik kaynakların kullanımında kelebeklerin besin kaynaklarının aşırı şekilde tüketilmesi ve toplanması önlenmelidir. Bununla birlikte taş ocakları ve madencilik faaliyetleri Öncelikli Kelebek Alanları’na (ÖKeA) göre kısıtlanmalıdır. Kırmızı Listelerin en güncel hale getirilmesi ve türler için gerekli koruma eylem planlarının güncellenmesi gerekmektedir.",
    ],
    photoSrc: `${BASE}threats/koruma-habitat.jpg`,
    caption: "Artabel Dağları yüksek kır çiçeği çayırları",
    credit: "Sinan Şahin (CC BY 3.0, Wikimedia Commons)",
  },
  {
    title: "ÇED süreçleri ve vadi yaşam koridorları",
    paragraphs: [
      "Özellikle Çoruh ve Tortum gibi dar vadi ekosistemlerinde planlanan baraj ve HES projelerinin Çevresel Etki Değerlendirmesi (ÇED) süreçlerinde endemik kelebeklerin yaşam alanları zorunlu kriter olarak dikkate alınmalıdır. Dereleri tamamen borulara hapsedip vadi tabanını kurutan uygulamalar yerine ekolojik can suyu korunmalı; şantiye yolları ve enerji nakil hatları kelebeklerin vadi içi yaşam koridorlarını koparmayacak şekilde sınırlandırılmalıdır (Karaçetin vd., 2011).",
    ],
    photoSrc: `${BASE}threats/koruma-toros.jpg`,
    caption: "Aladağlar yüksek kuşağı ve vadi geçitleri",
    credit: "Yasinybayol (CC BY-SA 4.0, Wikimedia Commons)",
  },
  {
    title: "Tozlaşma ve ekolojik bütünlük",
    paragraphs: [
      "Kelebekler bitki çeşitliliğinin artmasında kritik rol oynarlar. Besin için nektar emmeye gittikleri çiçeklerden üzerlerine bulaşan polenleri taşıyarak diğer çiçeklerin üremesinde etkili olurlar. Kelebek türlerinin azalması demek, kuşlardan bitkilere kadar tüm besin ağının çöktüğü anlamına gelir (Ghazanfar vd., 2016). Buna dayalı olarak ekolojik sistemler bir bütün halinde ilerlemektedir. Unutmayın; ulusların güzelliklerini betimleyen şey yalnızca biz insanlar değil; hayvanlar, böcekler ve bitkilerdir.",
    ],
    photoSrc: `${BASE}threats/koruma-torul.jpg`,
    caption: "Torul dağ sırtları ve doğal yüksek otlaklar",
    credit: "Dr. Zeynel Cebeci (CC BY-SA 3.0, Wikimedia Commons)",
  },
];

export function ConservationActionsSection({
  onExplore3D,
}: {
  onExplore3D?: () => void;
}) {
  return (
    <section
      id="neler-yapilabilir"
      className="story-editorial-section"
      aria-labelledby="conservation-heading"
    >
      <div className="editorial-section-head">
        <h2 id="conservation-heading">
          Endemik Kelebek Türlerinin Neslinin Devamı İçin Atılması Gereken Adımlar
        </h2>
      </div>

      <div className="editorial-stack">
        {ACTIONS.map((item) => (
          <article
            key={item.title}
            className="space-two-col editorial-two-col editorial-stack-row"
          >
            <div className="editorial-left-pane">
              <div className="editorial-copy-block">
                <h3>{item.title}</h3>
                <div className="conservation-body-stack">
                  {item.paragraphs.map((paragraph, idx) => (
                    <p key={idx} className="conservation-paragraph">
                      {paragraph}
                    </p>
                  ))}
                </div>
              </div>
            </div>

            <div className="editorial-right-pane">
              <div className="conservation-photo-frame">
                <img
                  src={item.photoSrc}
                  alt={item.caption}
                  className="conservation-photo-img"
                  loading="lazy"
                />
                <div className="conservation-photo-caption">
                  <strong>{item.caption}</strong>
                  <small>{item.credit}</small>
                </div>
              </div>
            </div>
          </article>
        ))}
      </div>

      <p className="conservation-motto">
        UNUTMAYALIM: HER BİR CANLI, DİĞER BİR CANLININ YAŞAMINDA ETKİ BIRAKIR.
      </p>

      {onExplore3D && (
        <div className="editorial-section-footer">
          <button
            type="button"
            className="btn-primary conservation-cta"
            onClick={onExplore3D}
          >
            3B yaşam alanını keşfet ↓
          </button>
        </div>
      )}
    </section>
  );
}
