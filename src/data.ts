export type Kat = "VU" | "EN" | "CR";
export type Habitat =
  | "orman"
  | "bozkir"
  | "alpin"
  | "kiyi"
  | "kayalik"
  | "sulak"
  | "makilik";

export type RotaTipi =
  | "sekiz"
  | "kayalik-devriye"
  | "sirt-turu"
  | "alcak-sicrama"
  | "genis-sarmal";

export interface GaleriOgesi {
  src: string;
  caption: string;
  credit: string;
}

export interface Tur {
  id: string;
  siraNo: number;
  ad: string;
  latin: string;
  kat: Kat;
  bolge: string;
  rakim: string;
  ucusDonemi: string;
  tehditler: string;
  ozet: string;
  fiziksel: string;
  yasamAlani: string;
  nedenTehlikede: string;
  anlatim: string[];
  ysaKm2: number;
  yaricapKm: number;
  lon: number;
  lat: number;
  habitat: Habitat;
  rotaTipi: RotaTipi;
  model: string;
  video: string;
  kanatRenk: {
    birincil: string;
    ikincil: string;
    vurgu: string;
  };
  ses: string;
  aciklikCm: number;
  yawOffset: number;
  galeri: GaleriOgesi[];
  yillar?: Record<string, number>;
  kanat: {
    genlik: number;
    hiz: number;
    olcek: number;
  };
}

const modelYollari = [
  "polyommatus%20bolandi.glb",
  "aricia%20torulensis.glb",
  "Polyommatus%20dama.glb",
  "polyommatus%20theresiae/model.glb",
  "Polyommatus%20tankeri/model.glb",
  "Polyommatus%20merhaba/model.glb",
  "Polyommatus%20artvinensis/model.glb",
  "Polyommatus%20lycius/model.glb",
  "Polyommatus%20iphicarmon.glb",
  "Melanargia%20wiskotti/model.glb",
  "hyponephele%20urartua.glb",
];

// Görsel eksen doğrulaması:
// 01, 02, 03, 11 -> baş +X, kanatlar Z ekseninde -> +Z hizalaması için -Math.PI / 2
// 04..10 -> baş +Z, kanatlar X ekseninde -> 0
const yawOffsets = [
  -Math.PI / 2,
  -Math.PI / 2,
  -Math.PI / 2,
  0,
  0,
  0,
  0,
  0,
  0,
  0,
  -Math.PI / 2,
];

const acikliklarCm = [3.2, 3.0, 3.6, 3.2, 3.4, 3.2, 3.4, 3.2, 3.0, 5.2, 4.2];
const kanatHizlari = [4.0, 4.2, 3.8, 4.0, 3.9, 4.0, 3.9, 4.0, 4.2, 3.0, 3.3];

const kanatRenkleri: Tur["kanatRenk"][] = [
  { birincil: "#3a6ef0", ikincil: "#5c52d6", vurgu: "#e08a3c" },
  { birincil: "#8c5a38", ikincil: "#e68634", vurgu: "#d8c5a2" },
  { birincil: "#3da8f5", ikincil: "#65c6ff", vurgu: "#a67f5a" },
  { birincil: "#25b5c4", ikincil: "#3c8ce0", vurgu: "#9ab3bd" },
  { birincil: "#6db4ec", ikincil: "#9ad2f5", vurgu: "#cbb08a" },
  { birincil: "#7c74e8", ikincil: "#5988eb", vurgu: "#c8a57a" },
  { birincil: "#2f95f2", ikincil: "#56bbf7", vurgu: "#a99d88" },
  { birincil: "#57b8f5", ikincil: "#8fd4fc", vurgu: "#d4e4ed" },
  { birincil: "#5b6fd1", ikincil: "#8a6142", vurgu: "#de883a" },
  { birincil: "#e2ded2", ikincil: "#59636a", vurgu: "#d4b66a" },
  { birincil: "#9c5f32", ikincil: "#e3832b", vurgu: "#d9a04e" },
];

const rotaTipleri: RotaTipi[] = [
  "kayalik-devriye",
  "sirt-turu",
  "sekiz",
  "alcak-sicrama",
  "genis-sarmal",
  "kayalik-devriye",
  "sirt-turu",
  "sekiz",
  "alcak-sicrama",
  "genis-sarmal",
  "kayalik-devriye",
];

const rawGaleri: Record<number, GaleriOgesi[]> = {
  1: [
    { src: "gallery/tur-01/1.jpg", caption: "Çokgözlü Hatay Mavisi — saha fotoğrafı", credit: "Mehmet Çelik (CC-BY-NC, iNaturalist)" },
    { src: "gallery/tur-01/2.jpg", caption: "Çokgözlü Hatay Mavisi — saha fotoğrafı", credit: "Mehmet Çelik (CC-BY-NC, iNaturalist)" },
    { src: "gallery/tur-01/3.jpg", caption: "Çokgözlü Hatay Mavisi — saha fotoğrafı", credit: "Mehmet Çelik (CC-BY-NC, iNaturalist)" },
    { src: "gallery/tur-01/4.jpg", caption: "Çokgözlü Hatay Mavisi — saha fotoğrafı", credit: "Murat Kurtel (CC-BY-NC, iNaturalist)" },
  ],
  2: [
    { src: "gallery/tur-02/1.jpg", caption: "Torul Çokgözlüsü — saha fotoğrafı", credit: "Murat Kurtel (CC-BY-NC, iNaturalist)" },
    { src: "gallery/tur-02/2.jpg", caption: "Torul Çokgözlüsü — saha fotoğrafı", credit: "Lale Çaktı (CC-BY-NC, iNaturalist)" },
    { src: "gallery/tur-02/3.jpg", caption: "Torul Çokgözlüsü — saha fotoğrafı", credit: "Murat Kurtel (CC-BY-NC, iNaturalist)" },
    { src: "gallery/tur-02/4.jpg", caption: "Torul Çokgözlüsü — saha fotoğrafı", credit: "Murat Kurtel (CC-BY-NC, iNaturalist)" },
  ],
  3: [
    { src: "gallery/tur-03/1.jpg", caption: "Mezopotamya Çokgözlüsü — saha fotoğrafı", credit: "Emine Aksoy (CC-BY-NC, iNaturalist)" },
    { src: "gallery/tur-03/2.jpg", caption: "Mezopotamya Çokgözlüsü — saha fotoğrafı", credit: "Tülay Özdemir (CC-BY-NC, iNaturalist)" },
    { src: "gallery/tur-03/3.jpg", caption: "Mezopotamya Çokgözlüsü — saha fotoğrafı", credit: "Lale Çaktı (CC-BY-NC, iNaturalist)" },
    { src: "gallery/tur-03/4.jpg", caption: "Mezopotamya Çokgözlüsü — saha fotoğrafı", credit: "Murat Kurtel (CC-BY-NC, iNaturalist)" },
  ],
  4: [
    { src: "gallery/tur-04/1.jpg", caption: "Çokgözlü Teresya — saha fotoğrafı", credit: "Mehmet Çelik (CC-BY-NC, iNaturalist)" },
    { src: "gallery/tur-04/2.jpg", caption: "Çokgözlü Teresya — saha fotoğrafı", credit: "Mehmet Çelik (CC-BY-NC, iNaturalist)" },
    { src: "gallery/tur-04/3.jpg", caption: "Çokgözlü Teresya — saha fotoğrafı", credit: "Murat Kurtel (CC-BY-NC, iNaturalist)" },
    { src: "gallery/tur-04/4.jpg", caption: "Çokgözlü Teresya — saha fotoğrafı", credit: "Murat Kurtel (CC-BY-NC, iNaturalist)" },
  ],
  5: [
    { src: "gallery/tur-05/1.jpg", caption: "Tanker’in Çokgözlüsü — saha fotoğrafı", credit: "Murat Kurtel (CC-BY-NC, iNaturalist)" },
    { src: "gallery/tur-05/2.jpg", caption: "Tanker’in Çokgözlüsü — saha fotoğrafı", credit: "ufuk karaca (CC-BY-NC, iNaturalist)" },
    { src: "gallery/tur-05/3.jpg", caption: "Tanker’in Çokgözlüsü — saha fotoğrafı", credit: "Markus Dumke (CC-BY-NC, iNaturalist)" },
    { src: "gallery/tur-05/4.jpg", caption: "Tanker’in Çokgözlüsü — saha fotoğrafı", credit: "Markus Dumke (CC-BY-NC, iNaturalist)" },
  ],
  6: [
    { src: "gallery/tur-06/1.jpg", caption: "Merhaba Çokgözlüsü — saha fotoğrafı", credit: "Murat Kurtel (CC-BY-NC, iNaturalist)" },
    { src: "gallery/tur-06/2.jpg", caption: "Merhaba Çokgözlüsü — saha fotoğrafı", credit: "Markus Dumke (CC-BY-NC, iNaturalist)" },
    { src: "gallery/tur-06/3.jpg", caption: "Merhaba Çokgözlüsü — saha fotoğrafı", credit: "ufuk karaca (CC-BY-NC, iNaturalist)" },
    { src: "gallery/tur-06/4.jpg", caption: "Merhaba Çokgözlüsü — saha fotoğrafı", credit: "Emine Aksoy (CC-BY-NC, iNaturalist)" },
  ],
  7: [
    { src: "gallery/tur-07/1.jpg", caption: "Artvin Çokgözlüsü — saha fotoğrafı", credit: "Mehmet Çelik (CC-BY-NC, iNaturalist)" },
    { src: "gallery/tur-07/2.jpg", caption: "Artvin Çokgözlüsü — saha fotoğrafı", credit: "Markus Dumke (CC-BY-NC, iNaturalist)" },
    { src: "gallery/tur-07/3.jpg", caption: "Artvin Çokgözlüsü — saha fotoğrafı", credit: "Markus Dumke (CC-BY-NC, iNaturalist)" },
    { src: "gallery/tur-07/4.jpg", caption: "Artvin Çokgözlüsü — saha fotoğrafı", credit: "ufuk karaca (CC-BY-NC, iNaturalist)" },
  ],
  8: [
    { src: "gallery/tur-08/1.jpg", caption: "Carbonell Mavisi — saha fotoğrafı", credit: "Murat Kurtel (CC-BY-NC, iNaturalist)" },
    { src: "gallery/tur-08/2.jpg", caption: "Carbonell Mavisi — saha fotoğrafı", credit: "Murat Kurtel (CC-BY-NC, iNaturalist)" },
    { src: "gallery/tur-08/3.jpg", caption: "Carbonell Mavisi — saha fotoğrafı", credit: "Mehmet Çelik (CC-BY-NC, iNaturalist)" },
    { src: "gallery/tur-08/4.jpg", caption: "Carbonell Mavisi — saha fotoğrafı", credit: "Emine Aksoy (CC-BY-NC, iNaturalist)" },
  ],
  9: [
    { src: "gallery/tur-09/1.jpg", caption: "Çokgözlü İfikarmon — saha fotoğrafı", credit: "Graeme Davis (CC-BY-NC, iNaturalist)" },
    { src: "gallery/tur-09/2.jpg", caption: "Çokgözlü İfikarmon — saha fotoğrafı", credit: "Lale Çaktı (CC-BY-NC, iNaturalist)" },
    { src: "gallery/tur-09/3.jpg", caption: "Çokgözlü İfikarmon — saha fotoğrafı", credit: "Mehmet Çelik (CC-BY-NC, iNaturalist)" },
    { src: "gallery/tur-09/4.jpg", caption: "Çokgözlü İfikarmon — saha fotoğrafı", credit: "Murat Kurtel (CC-BY-NC, iNaturalist)" },
  ],
  10: [
    { src: "gallery/tur-10/1.png", caption: "Wiskott’un Akdeniz Melikesi — saha fotoğrafı", credit: "Türkiye Yaban Hayatı (turkiyeyabanhayati.org)" },
    { src: "gallery/tur-10/2.jpg", caption: "Wiskott’un Akdeniz Melikesi — saha fotoğrafı (Adana)", credit: "Zeynel Cebeci (AdaMerOs Kelebek Türkiye)" },
    { src: "gallery/tur-10/3.jpg", caption: "Wiskott’un Akdeniz Melikesi — saha fotoğrafı (Adana)", credit: "Zeynel Cebeci (AdaMerOs Kelebek Türkiye)" },
    { src: "gallery/tur-10/4.jpg", caption: "Wiskott’un Akdeniz Melikesi — saha fotoğrafı (Adana)", credit: "Zeynel Cebeci (AdaMerOs Kelebek Türkiye)" },
    { src: "gallery/tur-10/5.jpg", caption: "Wiskott’un Akdeniz Melikesi — saha fotoğrafı (Adana)", credit: "Zeynel Cebeci (AdaMerOs Kelebek Türkiye)" },
  ],
  11: [
    { src: "gallery/tur-11/1.jpg", caption: "Urartu Esmer Perisi — saha fotoğrafı (Hakkâri)", credit: "Olcay Yeğin (AdaMerOs Kelebek Türkiye)" },
    { src: "gallery/tur-11/2.jpg", caption: "Urartu Esmer Perisi — saha fotoğrafı (Hakkâri)", credit: "Halil İbrahim Sarı (AdaMerOs Kelebek Türkiye)" },
    { src: "gallery/tur-11/3.jpg", caption: "Urartu Esmer Perisi — yakın görünüm (Hakkâri)", credit: "Halil İbrahim Sarı (AdaMerOs Kelebek Türkiye)" },
    { src: "gallery/tur-11/4.jpg", caption: "Urartu Esmer Perisi — saha fotoğrafı (Hakkâri)", credit: "Hayri Yıldırım (AdaMerOs Kelebek Türkiye)" },
    { src: "gallery/tur-11/5.jpg", caption: "Urartu Esmer Perisi — yakın görünüm (Hakkâri)", credit: "Hayri Yıldırım (AdaMerOs Kelebek Türkiye)" },
    { src: "gallery/tur-11/6.jpg", caption: "Urartu Esmer Perisi — saha fotoğrafı (Hakkâri)", credit: "Hayri Yıldırım (AdaMerOs Kelebek Türkiye)" },
  ],
};

const turKayitlari: Omit<
  Tur,
  "id" | "model" | "video" | "kanatRenk" | "ses" | "kanat" | "yawOffset" | "aciklikCm" | "rotaTipi" | "galeri"
>[] = [
  {
    siraNo: 1,
    ad: "Çokgözlü Hatay Mavisi",
    latin: "Polyommatus bollandi",
    kat: "CR",
    bolge: "Hatay",
    rakim: "1500",
    ucusDonemi: "Mayıs, Haziran, Temmuz",
    tehditler:
      "Konutlar ve kentsel alanlar, hayvancılık ve çiftçilik, enerji üretimi ve madencilik, ulaşım ve hizmet koridorları, kirlilik, doğal sistemlerdeki değişiklikler",
    ozet:
      "Yalnızca Hatay'ın yüksek kayalık yamaçlarından bilinen bu çok nadir mavi kelebek, dar bir 10 km² alanda tutunmaya çalışıyor. Kentsel baskı ve madencilik nedeniyle kritik tehlike altında.",
    fiziksel:
      "Erkeklerin üst kanadı koyu parıltılı mavi-menekşe, kenarları ince koyu bantlıdır; alt yüz gri-kahverengi zeminde belirgin siyah-beyaz benek sırası ve kenarda turuncu lekeler taşır (~3,2 cm).",
    yasamAlani:
      "Hatay çevresinde ~1500 m yükseltideki güneşli, taşlık ve seyrek bitki örtülü kireçtaşı yamaçlarında yaşar.",
    nedenTehlikede:
      "Bilinen yayılımı yalnızca 10 km² ile sınırlıdır; kentsel büyüme, hayvancılık, madencilik, yol koridorları ve kirlilik tekil yaşam alanını doğrudan parçalamaktadır.",
    anlatim: [
      "Çokgözlü Hatay Mavisi, dünyada yalnızca Hatay’ın yüksek kesimlerindeki güneşli ve taşlık kireçtaşı yamaçlarından bilinen, Türkiye’nin en nadir endemik kelebeklerinden biridir. Yaklaşık 3,2 cm kanat açıklığına sahip erkeklerin üst yüzü koyu parıltılı mavi-menekşe tonlarında ve ince koyu kenar bantlıdır; alt yüzde gri-kahverengi zemin üzerinde belirgin siyah-beyaz benek sıraları ile kenarlarda turuncu lekeler dikkat çeker.",
      "1500 metre civarındaki seyrek bitki örtülü kayalık yamaçlarda yaşayan tür, ergin olarak mayıs, haziran ve temmuz ayları boyunca uçar. Bilinen yaşam alanı yalnızca 10 km² ile sınırlıdır; bu kadar dar bir alana sıkışmış olması, kelebeği yerel ölçekteki her türlü çevresel müdahaleye karşı son derece kırılgan kılar.",
      "Konut ve kentsel alan genişlemesi, hayvancılık ve çiftçilik baskısı, enerji üretimi ile madencilik faaliyetleri, ulaşım ve hizmet koridorları, kirlilik ve doğal sistemlerdeki değişiklikler türün tekil yaşam alanını doğrudan parçalamakta ve geleceğini kritik tehlike altına sokmaktadır.",
    ],
    ysaKm2: 10,
    yaricapKm: 1.78,
    lat: 36.3,
    lon: 36.03,
    habitat: "kayalik",
  },
  {
    siraNo: 2,
    ad: "Torul Çokgözlüsü",
    latin: "Aricia torulensis",
    kat: "EN",
    bolge: "Gümüşhane, Sivas, Tokat, Yozgat",
    rakim: "1100 - 1200",
    ucusDonemi: "Temmuz sonu - Ağustos ortası",
    tehditler: "Madencilik",
    ozet:
      "Kuzeydoğu Anadolu'nun taşlık yamaçlarında yaz ortasında kısa bir uçuş penceresine sahip endemik tür. Kayıtlı popülasyonları özellikle madencilik faaliyetlerinin doğrudan etkisi altında.",
    fiziksel:
      "Küçük yapılı (~3,0 cm); kanat üstü koyu kahverengi ve kenarları turuncu ayçıklı, alt yüz krem-boz zeminde belirgin koyu benekler ve arka kanatta beyaz kama izi taşır.",
    yasamAlani:
      "1100–1200 m bandındaki kuru, taşlık ve seyrek çalılıklı dağ etekleri ile vadi yamaçlarında uçar.",
    nedenTehlikede:
      "Toplam yayılım alanı yaklaşık 12 km²'dir; çok kısa yaz uçuş dönemi nedeniyle madencilik kaynaklı habitat tahribatı yerel kolonileri hızla yok edebilir.",
    anlatim: [
      "Torul Çokgözlüsü, Gümüşhane, Sivas, Tokat ve Yozgat çevresindeki kuru, taşlık ve seyrek çalılıklı dağ etekleri ile vadi yamaçlarında yaşayan endemik bir türdür. Yaklaşık 3,0 cm kanat açıklığıyla küçük yapılıdır; kanat üstü koyu kahverengi ve turuncu ayçıklı kenarlara, alt yüzü ise krem-boz zemin üzerinde belirgin koyu beneklere ve arka kanatta ayırt edici beyaz bir kama izine sahiptir.",
      "Türün ergin bireyleri 1100–1200 metre yükselti bandında yalnızca temmuz sonu ile ağustos ortası arasındaki çok kısa yaz döneminde gözlenir. Bilinen yaşam alanı yaklaşık 12 km² gibi sınırlı bir yüzeye yayıldığından, yerel popülasyonların tamamı dar ve birbirinden hassas mikro-habitatlara bağımlıdır.",
      "Kayıtlı yaşam alanları üzerindeki başlıca baskı madencilik faaliyetleridir. Uçuş penceresinin çok kısa olması nedeniyle habitat tahribatına yol açan tek bir kazı ya da yüzey bozulması, bölgedeki kolonilerin üreme döngüsünü keserek hızla yok olmalarına neden olabilir.",
    ],
    ysaKm2: 12,
    yaricapKm: 1.95,
    lat: 40.55,
    lon: 39.27,
    habitat: "kayalik",
  },
  {
    siraNo: 3,
    ad: "Mezopotamya Çokgözlüsü",
    latin: "Polyommatus dama",
    kat: "EN",
    bolge: "Adıyaman, Erzincan, Malatya",
    rakim: "1100 - 1900",
    ucusDonemi: "Temmuz ortası - Ağustos başı",
    tehditler:
      "Tarım ve su ürünleri yetiştiriciliği, ulaşım ve hizmet koridorları, biyolojik kaynakların kullanımı, doğal sistemlerdeki değişiklikler, konutlar ve kentsel alanlar",
    ozet:
      "Doğu ve Güneydoğu Anadolu'nun yüksek kayalık bozkırlarında yaşayan gösterişli bir endemik. Kısa uçuş mevsimi ve parçalanan yaşam alanları popülasyonları kırılgan kılıyor.",
    fiziksel:
      "Orta boy (~3,6 cm); erkeklerin üst kanadı parlak gök mavisi ve siyah kenar çizgilidir, alt yüz sıcak sütlü kahverengi zeminde kalın beyaz kenarlı göz benekleri barındırır.",
    yasamAlani:
      "1100–1900 m arası açık kayalık bozkırlar, gevenli yüksek sırtlar ve kurak dağ yamaçlarını tercih eder.",
    nedenTehlikede:
      "Kısa uçuş penceresine sahiptir; tarımsal genişleme, yol koridorları ve kentsel baskı kopuk popülasyonların genetik bağlantısını zayıflatmaktadır.",
    anlatim: [
      "Mezopotamya Çokgözlüsü, Doğu ve Güneydoğu Anadolu’nun açık kayalık bozkırlarını, gevenli yüksek sırtlarını ve kurak dağ yamaçlarını yurt edinmiş gösterişli bir endemiktir. Yaklaşık 3,6 cm kanat açıklığıyla orta boylu sayılır; erkeklerin üst yüzü parlak gök mavisi ve siyah kenar çizgilidir, alt yüzü ise sıcak sütlü kahverengi zeminde kalın beyaz kenarlı göz benekleri taşır.",
      "Adıyaman, Erzincan ve Malatya hattında 1100–1900 metre yükseltiler arasında yaşayan tür, ergin olarak temmuz ortası ile ağustos başı arasındaki kısa pencerede uçar. Toplam yaşam alanı yaklaşık 160 km² olarak değerlendirilse de bu alan birbirinden kopuk dağ yamaçları halinde parçalı bir dağılım gösterir.",
      "Tarım ve su ürünleri yetiştiriciliği kaynaklı arazi dönüşümü, ulaşım ve hizmet koridorları, biyolojik kaynakların kullanımı, doğal sistemlerdeki değişiklikler ile kentsel baskı türün yaşam alanlarını parçalayarak kopuk koloniler arasındaki genetik bağlantıyı zayıflatmaktadır.",
    ],
    ysaKm2: 160,
    yaricapKm: 7.14,
    lat: 37.83,
    lon: 38.7,
    habitat: "alpin",
  },
  {
    siraNo: 4,
    ad: "Çokgözlü Teresya",
    latin: "Polyommatus theresiae",
    kat: "EN",
    bolge: "Doğu Akdeniz, Adana",
    rakim: "1200 - 1750",
    ucusDonemi: "Haziran sonu - Ağustos ortası",
    tehditler:
      "Ulaşım ve hizmet koridorları, biyolojik kaynakların kullanımı, konutlar ve kentsel alanlar",
    ozet:
      "Toroslar'ın Adana kesiminde yalnızca 4 km² civarındaki sınırlı kayalık alanlarda kaydedilmiştir. Yol koridorları ve yapılaşma türün küçük yaşam alanını daraltıyor.",
    fiziksel:
      "Küçük-orta boy (~3,2 cm); erkeklerin üst yüzü metalik turkuaz-mavi, alt yüzü açık gri-kahverengi üzerinde keskin siyah benekler ve arka kanatta soluk beyaz şeritlidir.",
    yasamAlani:
      "Doğu Toroslar'da 1200–1750 m yükseltilerdeki taşlık açıklıklar ve çalılıklar arası güneşli yamaçlarda bulunur.",
    nedenTehlikede:
      "Listedeki en dar yayılım alanına (~4 km²) sahiptir; yol çalışmaları, biyolojik kaynak kullanımı ve yapılaşma tek bir küçük müdahalede ağır kayıp riski yaratır.",
    anlatim: [
      "Çokgözlü Teresya, Doğu Toroslar’ın Adana kesimindeki taşlık açıklıklar ve çalılıklar arasındaki güneşli yamaçlardan bilinen, Türkiye’nin en dar yayılımlı endemik kelebeklerinden biridir. Yaklaşık 3,2 cm kanat açıklığına sahip erkeklerin üst yüzü metalik turkuaz-mavi parıltılıdır; alt yüzünde açık gri-kahverengi zemin üzerinde keskin siyah benekler ve arka kanatta soluk beyaz bir şerit bulunur.",
      "1200–1750 metre yükseltiler arasında yaşayan tür, haziran sonu ile ağustos ortası arasında erginleşir. Listedeki en dar yaşam alanına — yalnızca yaklaşık 4 km²’ye — sahip olması, onu en küçük ölçekli arazi değişimlerine karşı bile savunmasız bırakmaktadır.",
      "Ulaşım ve hizmet koridorlarının genişlemesi, biyolojik kaynakların kullanımı ve konut ile kentsel yapılaşma baskısı, bu küçük yaşam alanını doğrudan daraltmakta; tek bir müdahalede dahi popülasyonda ağır kayıp riski oluşturmaktadır.",
    ],
    ysaKm2: 4,
    yaricapKm: 1.13,
    lat: 37.82,
    lon: 35.92,
    habitat: "kayalik",
  },
  {
    siraNo: 5,
    ad: "Tanker’in Çokgözlüsü",
    latin: "Polyommatus tankeri",
    kat: "EN",
    bolge: "Ağrı, Erzurum, Kars, Bayburt, Iğdır",
    rakim: "1400 - 1600",
    ucusDonemi: "Temmuz - Ağustos ortası",
    tehditler:
      "Biyolojik kaynakların kullanımı, madencilik, hayvancılık ve çiftçilik",
    ozet:
      "Doğu Anadolu'nun serin ve rüzgârlı yüksek yaylalarında yazın ikinci yarısında görülür. Aşırı otlatma ve madencilik faaliyetleri konukçu bitkilerini tehdit ediyor.",
    fiziksel:
      "Orta boy (~3,4 cm); erkek üst kanat parlak gümüşi-mavi, alt yüz açık boz-bej tonda ince beyaz halkalı küçük benekler ve silik turuncu kenar desenleriyle tanınır.",
    yasamAlani:
      "1400–1600 m bandındaki serin, rüzgârlı Doğu Anadolu yaylaları ve otsu bozkır sırtlarında yaşar.",
    nedenTehlikede:
      "80 km²'lik parçalı yayılımında aşırı otlatma, hayvancılık baskısı ve madencilik faaliyetleri tırtıl konukçu bitkilerini azaltarak üremeyi sınırlandırmaktadır.",
    anlatim: [
      "Tanker’in Çokgözlüsü, Doğu Anadolu’nun serin ve rüzgârlı yüksek yaylaları ile otsu bozkır sırtlarında yaşayan endemik bir türdür. Yaklaşık 3,4 cm kanat açıklığına sahiptir; erkeklerin üst kanadı parlak gümüşi-mavi tonlardadır, alt yüzü ise açık boz-bej zeminde ince beyaz halkalı küçük benekler ve silik turuncu kenar desenleriyle ayırt edilir.",
      "Ağrı, Erzurum, Kars, Bayburt ve Iğdır hattında 1400–1600 metre bandında kaydedilen kelebek, yazın ikinci yarısında — temmuz ile ağustos ortası arasında — uçar. Yaklaşık 80 km²’lik parçalı yaşam alanındaki varlığı, yüksek yayla çayırlarının doğal yapısının korunmasına doğrudan bağlıdır.",
      "Biyolojik kaynakların kullanımı, hayvancılık ve çiftçilikten kaynaklanan aşırı otlatma baskısı ile madencilik faaliyetleri, tırtılların gelişimi için vazgeçilmez olan konukçu bitkileri azaltarak türün üreme başarısını ciddi biçimde sınırlandırmaktadır.",
    ],
    ysaKm2: 80,
    yaricapKm: 5.05,
    lat: 40.59,
    lon: 40.93,
    habitat: "alpin",
  },
  {
    siraNo: 6,
    ad: "Merhaba Çokgözlüsü",
    latin: "Polyommatus merhaba",
    kat: "EN",
    bolge: "Artvin ile Erzurum arasında, Çoruh Nehri",
    rakim: "670 - 1400",
    ucusDonemi: "Temmuz - Ağustos başı",
    tehditler: "Enerji üretimi, özellikle hidroelektrik barajları",
    ozet:
      "Çoruh Vadisi'nin sarp ve sıcak kayalık yamaçlarına özgü endemik kelebek. Vadi boyunca kurulan hidroelektrik barajları yaşam alanlarının su altında kalmasına yol açıyor.",
    fiziksel:
      "Zarif yapılı (~3,2 cm); erkek üst kanat açık eflatun-mavi ve kenarlara doğru koyulaşan tonlardadır; alt yüz kum-kahve zeminde ince siyah noktalar ve arka kanatta açık beyaz çizgi taşır.",
    yasamAlani:
      "Çoruh Vadisi boyunca 670–1400 m arasındaki sarp, sıcak ve mikro-iklimli kayalık yamaçlarda yaşar.",
    nedenTehlikede:
      "Yayılımı doğrudan dar bir nehir vadisiyle (~48 km²) örtüşür; hidroelektrik baraj projeleri kıyı yamaçlarını su altında bırakarak habitatını hızla daraltmaktadır.",
    anlatim: [
      "Merhaba Çokgözlüsü, Artvin ile Erzurum arasında uzanan Çoruh Vadisi’nin sarp, sıcak ve özgün mikro-iklimli kayalık yamaçlarına özgü endemik bir kelebektir. Yaklaşık 3,2 cm kanat açıklığıyla zarif yapılıdır; erkeklerin üst yüzü açık eflatun-mavi ve kenarlara doğru koyulaşan tonlarda, alt yüzü ise kum-kahve zeminde ince siyah noktalar ve arka kanatta açık beyaz bir çizgiyle belirgindir.",
      "Vadi boyunca 670–1400 metre arasındaki güneşli yamaçlarda yaşayan tür, ergin olarak temmuz ile ağustos başı arasındaki dönemde uçar. Bilinen yaşam alanının tamamı yaklaşık 48 km²’lik dar bir nehir vadisi hattıyla örtüştüğünden, bu koridordaki her yapısal değişiklik türü doğrudan etkiler.",
      "Başlıca tehdit enerji üretimi, özellikle de Çoruh Nehri üzerinde ardışık kurulan hidroelektrik barajlarıdır. Su seviyesinin yükselmesi, türün üreme ve beslenme alanı olarak kullandığı sıcak kıyı yamaçlarını ve vadi tabanındaki uçuş koridorlarını doğrudan su altında bırakarak habitatını hızla daraltmaktadır.",
    ],
    ysaKm2: 48,
    yaricapKm: 3.91,
    lat: 40.31,
    lon: 41.54,
    habitat: "kiyi",
  },
  {
    siraNo: 7,
    ad: "Artvin Çokgözlüsü",
    latin: "Polyommatus artvinensis",
    kat: "VU",
    bolge: "Artvin ve Erzurum, Çoruh ve Tortum nehirleri",
    rakim: "900 - 2400",
    ucusDonemi: "Haziran ortası - Ağustos başı",
    tehditler: "Enerji üretimi, özellikle hidroelektrik barajları",
    ozet:
      "Çoruh ve Tortum havzalarının geniş yükselti bandında yaşayan parlak mavi endemik. Nehir ekosistemlerindeki baraj projeleri türün geleceği açısından başlıca risk kaynağı.",
    fiziksel:
      "Orta boy (~3,4 cm); erkeklerin üst yüzü canlı parlak gök mavisi ve koyu damar uçlu, alt yüzü açık gri-bej üzerinde düzgün sıralanmış beyaz halkalı beneklere sahiptir.",
    yasamAlani:
      "Çoruh ve Tortum havzalarında 900–2400 m gibi geniş bir yükselti bandında, vadi yamaçları ve çiçekli çayırlıklarda uçar.",
    nedenTehlikede:
      "Yalnızca 40 km²'lik dar havza alanına sıkışmıştır; özellikle alt kotlardaki hidroelektrik barajları nehir koridorundaki göç ve üreme alanlarını parçalamaktadır.",
    anlatim: [
      "Artvin Çokgözlüsü, Artvin ve Erzurum çevresinde Çoruh ve Tortum nehir havzalarının vadi yamaçları ile çiçekli çayırlıklarında yaşayan parlak mavi bir endemik türdür. Yaklaşık 3,4 cm kanat açıklığına sahip erkeklerin üst yüzü canlı gök mavisi ve koyu damar uçludur; alt yüzünde ise açık gri-bej zemin üzerinde düzgün sıralanmış beyaz halkalı benekler yer alır.",
      "900–2400 metre gibi oldukça geniş bir yükselti bandında yaşayabilmesine karşın, ergin bireyler haziran ortası ile ağustos başı arasında uçar ve toplam yaşam alanı yalnızca yaklaşık 40 km²’lik dar bir havza kuşağına sıkışmıştır.",
      "Nehir ekosistemleri üzerinde yürütülen enerji projeleri, özellikle hidroelektrik barajları, türün geleceği açısından en büyük riski oluşturmaktadır. Özellikle alt kotlardaki baraj gölleri, vadi hattı boyunca uzanan göç ve üreme alanlarını parçalamakta ve yerel popülasyonlar arasındaki bağlantıyı kesmektedir.",
    ],
    ysaKm2: 40,
    yaricapKm: 3.57,
    lat: 40.78,
    lon: 41.57,
    habitat: "kiyi",
  },
  {
    siraNo: 8,
    ad: "Carbonell Mavisi",
    latin: "Polyommatus lycius",
    kat: "VU",
    bolge: "Antalya, Denizli, Isparta, Burdur",
    rakim: "1000 - 1500",
    ucusDonemi: "Temmuz ortası - Ağustos ortası",
    tehditler: "Tarım ve su ürünleri yetiştiriciliği, kirlilik",
    ozet:
      "Göller Yöresi ve Batı Toroslar'ın güneşli taşlık yamaçlarında uçan zarif bir çokgözlü. Tarımsal yayılma ve kimyasal kirlilik lokal kolonilerini baskılıyor.",
    fiziksel:
      "Küçük-orta boy (~3,2 cm); erkeklerin üst yüzü parlak açık mavi ve beyaz saçaklı kenarlı, alt yüzü soluk gri-kahve üzerinde belirgin siyah benekler ve arka kanatta beyaz şeritlidir.",
    yasamAlani:
      "Göller Yöresi ve Batı Toroslar'da 1000–1500 m arası güneşli, kireçtaşı taşlık yamaçlar ve kuru otlaklarda bulunur.",
    nedenTehlikede:
      "Yaklaşık 20 km²'lik sınırlı yayılımında tarımsal faaliyetlerin genişlemesi ve zirai/çevresel kirlilik duyarlı yerel kolonileri baskılamaktadır.",
    anlatim: [
      "Carbonell Mavisi, Göller Yöresi ve Batı Toroslar’ın güneşli kireçtaşı taşlık yamaçları ile kuru otlaklarında uçan zarif bir endemik kelebektir. Yaklaşık 3,2 cm kanat açıklığına sahip erkeklerin üst yüzü parlak açık mavi ve beyaz saçaklı kenarlıdır; alt yüzü soluk gri-kahve zemin üzerinde belirgin siyah benekler ve arka kanatta beyaz bir şerit taşır.",
      "Antalya, Denizli, Isparta ve Burdur çevresinde 1000–1500 metre yükseltiler arasında dağılan tür, ergin olarak temmuz ortası ile ağustos ortası arasında gözlenir. Yaşam alanı yaklaşık 20 km² ile sınırlıdır ve bu durum onu bölgesel arazi kullanım değişikliklerine karşı oldukça duyarlı kılar.",
      "Sınırlı habitatı üzerindeki başlıca baskılar tarım ve su ürünleri yetiştiriciliği kaynaklı faaliyetlerin genişlemesi ile zirai ve çevresel kirliliktir. Kimyasal ilaç kalıntıları ve doğal çayırların dönüşümü, özellikle dar yamaçlara tutunan hassas kolonileri baskı altında tutmaktadır.",
    ],
    ysaKm2: 20,
    yaricapKm: 2.52,
    lat: 37.9,
    lon: 30.44,
    habitat: "kayalik",
  },
  {
    siraNo: 9,
    ad: "Çokgözlü İfikarmon",
    latin: "Polyommatus iphicarmon",
    kat: "VU",
    bolge: "Isparta",
    rakim: "1500 - 2100",
    ucusDonemi: "Haziran sonu - Ağustos ortası",
    tehditler:
      "Tarım ve su ürünleri yetiştiriciliği, ulaşım ve hizmet koridorları, biyolojik kaynakların kullanımı, doğal sistemlerdeki değişiklikler, konutlar ve kentsel alanlar",
    ozet:
      "Isparta'nın yüksek dağ kuşağında, 1500 metre üzerindeki açık kayalık çayırlarda gözlenir. Dar yayılımı nedeniyle bölgesel arazi kullanım değişikliklerine karşı hassastır.",
    fiziksel:
      "Küçük yapılı (~3,0 cm); üst yüzü koyu kahverengi-mavi geçişli (eşeyler arası belirgin renk farkıyla), alt yüzü soluk boz zeminde net koyu noktalar ve turuncu kenar benekleri taşır.",
    yasamAlani:
      "Isparta'da 1500–2100 m arası yüksek dağ çayırlıkları ve rüzgâra açık kayalık sırtlarda yaşar.",
    nedenTehlikede:
      "Tek il sınırındaki 20 km²'lik dar alanında tarım, ulaşım koridorları, yapılaşma ve arazi kullanım değişiklikleri popülasyonu doğrudan kırılganlaştırmaktadır.",
    anlatim: [
      "Çokgözlü İfikarmon, yalnızca Isparta’nın yüksek dağ kuşağında, rüzgâra açık kayalık sırtlar ve yüksek dağ çayırlıklarında kaydedilen küçük yapılı bir endemik türdür. Yaklaşık 3,0 cm kanat açıklığına sahiptir; üst yüzü koyu kahverengi-mavi geçişli olup eşeyler arasında belirgin renk farkı gösterir, alt yüzü ise soluk boz zeminde net koyu noktalar ve turuncu kenar benekleri taşır.",
      "1500–2100 metre bandındaki serin yüksek dağ alanlarında yaşayan kelebek, haziran sonu ile ağustos ortası arasında uçar. Bilinen yaşam alanı tek bir il sınırları içinde yaklaşık 20 km²’lik dar bir bölgeye sıkışmış durumdadır.",
      "Tarım ve su ürünleri yetiştiriciliği, ulaşım ve hizmet koridorları, biyolojik kaynakların kullanımı, doğal sistemlerdeki değişiklikler ile konut ve kentsel yapılaşma türün küçük yaşam alanını doğrudan baskılayarak popülasyonunu kırılgan hale getirmektedir.",
    ],
    ysaKm2: 20,
    yaricapKm: 2.52,
    lat: 37.66,
    lon: 31.29,
    habitat: "alpin",
  },
  {
    siraNo: 10,
    ad: "Wiskott’un Akdeniz Melikesi",
    latin: "Melanargia wiskotti",
    kat: "VU",
    bolge: "Mersin, Adana",
    rakim: "1000",
    ucusDonemi: "Mayıs sonu - Haziran sonu",
    tehditler: "Madencilik, taş ocakları, kentsel alanlar, tarım",
    ozet:
      "Siyah-beyaz dama desenli geniş kanatlarıyla Mersin ve Adana'nın kireçtaşı yamaçlarında dikkat çeker. Taş ocakları ve kırsal yapılaşma doğal kayalıklarını parçalıyor.",
    fiziksel:
      "İri ve gösterişli (~5,2 cm); beyaz zemin üzerinde kalın siyah dama desenleri, arka kanat altında belirgin damarlar ve sarı-siyah halkalı mavi-beyaz göz benekleri bulunur.",
    yasamAlani:
      "Doğu Akdeniz'de ~1000 m civarındaki kireçtaşı kayalık yamaçlar, seyrek makilik açıklıkları ve kuru çayırlarda uçar.",
    nedenTehlikede:
      "Nispeten geniş (560 km²) görünse de madencilik, taş ocakları, kentsel genişleme ve tarımsal dönüşüm kayalık yaşam alanlarını parçalayarak üreme bölgelerini daraltmaktadır.",
    anlatim: [
      "Wiskott’un Akdeniz Melikesi, listedeki en iri endemik türlerden biridir ve yaklaşık 5,2 cm kanat açıklığıyla Mersin ile Adana’nın kireçtaşı yamaçlarında kolaylıkla fark edilir. Beyaz zemin üzerindeki kalın siyah dama desenleri, arka kanat altındaki belirgin damar yapısı ve sarı-siyah halkalı mavi-beyaz göz benekleriyle özgün bir görünüme sahiptir.",
      "Doğu Akdeniz’de yaklaşık 1000 metre civarındaki kireçtaşı kayalık yamaçlarda, seyrek makilik açıklıkları ve kuru çayırlarda yaşar. Ergin uçuş dönemi bahar sonu ile yaz başına — mayıs sonu ile haziran sonu arasına — denk gelir.",
      "Bilinen yaşam alanı 560 km² ile listedeki diğer türlere kıyasla daha geniş görünse de madencilik, taş ocakları, kentsel alanların yayılması ve tarımsal dönüşüm doğal kayalıkları parçalayarak türün üreme bölgelerini giderek daraltmaktadır.",
    ],
    ysaKm2: 560,
    yaricapKm: 13.35,
    lat: 37.12,
    lon: 35.27,
    habitat: "kayalik",
  },
  {
    siraNo: 11,
    ad: "Urartu Esmer Perisi",
    latin: "Hyponephele urartua",
    kat: "VU",
    bolge: "Erzurum, Hakkâri, Şırnak",
    rakim: "1600 - 2300",
    ucusDonemi: "Temmuz başı - Ağustos başı",
    tehditler: "Madencilik, tarım, biyolojik kaynakların kullanımı",
    ozet:
      "Doğu'nun 2000 metreyi aşan sarp ve kuru kayalık sırtlarında yaşayan turuncu-kahverengi endemik. Kısa dağ yazında kayalar arasında alçaktan süzülerek dolaşır.",
    fiziksel:
      "Orta-iri boy (~4,2 cm); kanat üstü sıcak kahverengi ve ön kanatta koyu turuncu alan ile tek göz beneği, arka kanat altı gri-kahverengi benekli/mermerimsi kamuflaj desenlidir.",
    yasamAlani:
      "Doğu Anadolu'da 1600–2300 m arasındaki sarp, açık, taşlık ve kuru vadi yamaçlarında yaşar.",
    nedenTehlikede:
      "96 km²'lik sınırlı yüksek dağ alanlarında madencilik, tarım ve doğal kaynak kullanımı hassas otlak ve kayalık mikro-habitatlarını baskı altına almaktadır.",
    anlatim: [
      "Urartu Esmer Perisi, Doğu Anadolu’nun yüksek ve sarp kayalık sırtlarında yaşayan, yaklaşık 4,2 cm kanat açıklığına sahip orta-iri boylu bir endemik türdür. Kanat üstü sıcak kahverengi tonlarında olup ön kanatta koyu turuncu bir alan ve tek bir göz beneği taşır; arka kanat altı ise taşlık zeminle bütünleşen gri-kahverengi, benekli ve mermerimsi bir kamuflaj desenine sahiptir.",
      "Erzurum, Hakkâri ve Şırnak çevresinde 1600–2300 metre arasındaki açık, taşlık ve kuru vadi yamaçlarında yaşar. Kısa dağ yazında — temmuz başı ile ağustos başı arasında — kayaların üzerinde alçaktan süzülerek dolaşır ve bilinen yaşam alanı yaklaşık 96 km²’dir.",
      "Bu sınırlı yüksek dağ habitatlarında madencilik faaliyetleri, tarımsal baskı ve biyolojik kaynakların kullanımı, türün beslenme ve barınma için ihtiyaç duyduğu hassas otlaklar ile kayalık mikro-habitatları giderek daha fazla baskı altına almaktadır.",
    ],
    ysaKm2: 96,
    yaricapKm: 5.53,
    lat: 37.5,
    lon: 43.8,
    habitat: "alpin",
  },
];

const sesler = [
  "ruzgar",
  "ruzgar",
  "ruzgar",
  "ruzgar",
  "ruzgar",
  "su",
  "su",
  "ruzgar",
  "ruzgar",
  "ruzgar",
  "ruzgar",
];

export const TURLER: Tur[] = turKayitlari.map((kayit, index) => ({
  ...kayit,
  id: `tur-${String(kayit.siraNo).padStart(2, "0")}`,
  model: `${import.meta.env.BASE_URL}models/${modelYollari[index]}`,
  video: `${import.meta.env.BASE_URL}videos/tur-${String(kayit.siraNo).padStart(2, "0")}.mp4`,
  kanatRenk: kanatRenkleri[index],
  ses: sesler[index],
  aciklikCm: acikliklarCm[index],
  yawOffset: yawOffsets[index],
  rotaTipi: rotaTipleri[index],
  galeri: (rawGaleri[kayit.siraNo] ?? []).map((item) => ({
    ...item,
    src: `${import.meta.env.BASE_URL}${item.src}`,
  })),
  kanat: {
    genlik: 1,
    hiz: kanatHizlari[index],
    olcek: 1,
  },
}));
