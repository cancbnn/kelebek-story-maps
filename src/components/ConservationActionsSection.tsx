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
    title: "Mikro-habitat ve konukçu bitki koruması",
    paragraphs: [
      "Anadolu’ya özgü endemik kelebekler, geniş ormanlık alanlar yerine yalnızca belirli rakımlarda oluşan sıcak kireçtaşı yamaçlara, taşlık bozkır sırtlara ve geven, korunga ya da yerli dağ otları gibi özel konukçu bitkilere bağımlıdır. Bu bitkilerin yok olduğu bir yamaçta ergin kelebek uçabilse bile yeni kuşak tırtıllar gelişimini tamamlayamaz.",
      "Özellikle yalnızca 4 km² yaşam alanına sahip Çokgözlü Teresya (Polyommatus theresiae) ve 10 km²’de tutunan Çokgözlü Hatay Mavisi (Polyommatus bollandi) gibi tek bir bölgede sıkışmış türlerde, küçük çaplı bir yüzey kazısı, dolgu ya da altyapı müdahalesi bile bütün koloniyi tek seferde ortadan kaldırabilir.",
      "Çözüm; geniş yasaklar koymaktan çok bu kritik noktaları hassas mikro-koruma alanları olarak tanımlamak, çevrelerinde doğal bitki örtüsünün korunduğu tampon şeritler oluşturmak ve birbirine yakın yamaçlar arasındaki uçuş koridorlarını kesintisiz tutmaktan geçer.",
    ],
    photoSrc: `${BASE}threats/koruma-habitat.jpg`,
    caption: "Artabel Dağları yüksek kır çiçeği çayırları",
    credit: "Sinan Şahin (CC BY 3.0, Wikimedia Commons)",
  },
  {
    title: "ÇED süreçlerinde endemik tür izleme",
    paragraphs: [
      "Endemik kelebeklerin önemli bir bölümü yılın yalnızca üç ila altı haftalık kısa bir döneminde — çoğunlukla haziran sonu ile ağustos ortası arasında — ergin olarak uçar. Standart takvimle yılın herhangi bir ayında yapılan genel arazi incelemeleri, bu türleri sahada hiç görmeden rapor tamamlanmasına yol açabilir.",
      "Çoruh Havzası’ndaki baraj projeleri, Torul ve Doğu Anadolu’daki maden ve taş ocağı sahaları ile Toroslar’daki otoyol genişletmeleri öncesinde her türün kendi uçuş takvimine göre planlanmış, en az iki farklı sezon boyunca tekrarlanan uzman entomoloji etütlerinin zorunlu olması büyük önem taşır.",
      "Bağımsız bilim insanlarının doğruladığı bu gözlem raporları sayesinde güzergâh değişiklikleri, ocak sınırı daraltmaları ve üreme dönemi kısıtlamaları proje başlamadan uygulanabilir; böylece geri dönüşü olmayan habitat kayıpları önlenir.",
    ],
    photoSrc: `${BASE}threats/koruma-toros.jpg`,
    caption: "Aladağlar yüksek kuşağı ve vadi geçitleri",
    credit: "Yasinybayol (CC BY-SA 4.0, Wikimedia Commons)",
  },
  {
    title: "Sürdürülebilir otlatma ve tarım",
    paragraphs: [
      "Yüksek yaylalarda kontrolsüz ve yoğun otlatma, kelebek tırtıllarının beslendiği genç sürgünleri ve erginlerin nektar topladığı kır çiçeklerini yaz ortası gelmeden tüketir. Vadi tabanları ve eteklerde ise doğal çayırların tarım arazisine dönüştürülmesi ile geniş spektrumlu pestisit kullanımı koloniler üzerinde doğrudan yıkıcı etki yaratır.",
      "Tarımsal kimyasallar yalnızca zararlıları değil, aynı bölgedeki yumurta ve tırtıl evrelerini de yok ederek yerel popülasyonları hızla çökertir. Rüzgârla sürüklenen ilaçlar, sürülmeyen sınır yamaçlardaki hassas kelebek topluluklarına bile ulaşabilir.",
      "Uçuş ve larval gelişim dönemleriyle uyumlu dönüşümlü otlatma planları, tarla kenarlarında ilaçsız doğal çiçek şeritlerinin bırakılması ve doğa dostu üretim yapan yerel üreticilerin desteklenmesi; hem kırsal geçimi hem de biyolojik çeşitliliği birlikte ayakta tutar.",
    ],
    photoSrc: `${BASE}threats/koruma-torul.jpg`,
    caption: "Torul dağ sırtları ve doğal yüksek otlaklar",
    credit: "Dr. Zeynel Cebeci (CC BY-SA 3.0, Wikimedia Commons)",
  },
  {
    title: "Vatandaş bilimi ve açık gözlem kayıtları",
    paragraphs: [
      "Türkiye’nin sarp ve birbirinden uzak dağ silsilelerinde yaşayan tüm endemik kelebek kolonilerini yalnızca akademik ekiplerle her yaz düzenli olarak izlemek mümkün değildir. Doğa fotoğrafçıları, dağcılar ve amatör gözlemciler, geniş coğrafyalardan gelen güncel verilerle bu boşluğu kapatmada kritik rol üstlenir.",
      "Tarih, rakım ve tür doğrulaması içeren fotoğraflı gözlem kayıtları; iklim değişikliğine bağlı yükselti kaymalarını, uçuş takvimindeki öne çekilmeleri ve bölgesel popülasyon düşüşlerini yıllar öncesinden fark etmeye olanak tanır.",
      "Bununla birlikte kritik tehlike altındaki türlerde kesin koordinatların herkese açık biçimde paylaşılması yasa dışı toplama riskini artırabilir. Bu nedenle gözlemlerin kamuya bulanıklaştırılmış konumlarla sunulması, tam verilerin ise yalnızca koruma kurumları ve araştırmacılara açılması en güvenli dengedir.",
    ],
    photoSrc: `${BASE}threats/koruma-gozlem.jpg`,
    caption: "Bolkar Mavisi (Polyommatus molleti) saha kaydı",
    credit: "Dr. Zeynel Cebeci (CC BY-SA 4.0, Wikimedia Commons)",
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
        <h2 id="conservation-heading">Neler yapılabilir?</h2>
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
