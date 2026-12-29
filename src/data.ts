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
      "Hatay Kızıldağ yakınlarında keşfedilen (Dumont, 1998) ve güncel gözlemler ile Osmaniye Amanos Dağları'nda yoğunlaşan bu tür, yaklaşık 10 km²'lik dar bir yaşam alanına sahiptir. Kanat altı siyah benekleri ile gözükürken, asıl çarpıcı özelliği onu öne çıkaran parlak mavi kanat üstü rengidir. Mayıs, Haziran ve Temmuz aylarında uçan bu tür; genellikle yaklaşık 1500 metre rakımlı çayırlık, orman açıklığı ve su kenarlarında uçmaktadır.",
      "Kontrolsüz çöp boşaltımı, madencilik faaliyetleri ve su kaynaklarının değiştirilmesi gibi etmenlerden dolayı bu türümüz CR (Kritik) olarak sınıflandırılmıştır (Karaçetin ve Welch, 2011).",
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
      "Bu türümüz Aricia cinsine ait olduğu kabul edilmekle birlikte aslen Polyommatus [Aricia] torulensis olarak tanımlanmıştır (Hesselbarth ve Siepe, 1993).",
      "Bu türün genel görünüşü olarak erkeklerde ve dişilerde kanat üstü koyu kahverengi olup kenarlarında turuncu lekeler yer alır (bazı yerel popülasyonlarda koyu mavimsi yansıma görülebilir). Kanat altında siyah beneklerden oluşan bir görünüme sahiptir. Temmuz sonu ve Ağustos ortası arasında uçan bu türümüz, genellikle 1100 ila 1200 metre rakımda sarp kayalık dağ yamaçlarında uçmaktadır. Bölgede bulunan yoğun madencilikten dolayı en son gözlemlerin 2019 yılında yapıldığı görülmüştür ve son 7 yıldır gözlemlenmemiştir. Gümüşhane Demirkaynak'taki ilk keşif vadisi altın madeni nedeniyle yok olduğundan yaşam alanı 12 km²'ye gerilemiş ve EN (Tehlikede) olarak sınıflandırılmıştır (Karaçetin ve Welch, 2011).",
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
      "Türkiye'ye özgü endemik bir tür olan Mezopotamya Çokgözlüsü; görünüş olarak erkeklerde parlak ve ışıltılı bir mavi renge sahip iken, dişilerde kahverengi olup kanat kenarlarında turuncu renge sahiptir. Dağılım olarak Malatya, Adıyaman ve Erzincan'da bulunurken uçuş dönemleri Temmuz ortası ve Ağustos başıdır. 1100 ila 1900 metre rakımlarda hızlı uçan bu tür; çamurluk alanlar, dağ bozkırları ve üzüm bağları arasında çeşitli bir habitata sahiptir.",
      "Akdeniz ölçeğinde türün yok olduğu (CR*) düşünülse de, güncel gözlem kayıtlarında 160 km²'lik parçalı yaşam alanında hâlâ yaşamına tutunmaktadır. Çevrede yapılan baraj ve yol yapım faaliyetleri ile yoğun tarım ve sulama gibi etmenler tür için tehlike oluşturmakta olup Türkiye Kırmızı Listesi'nde EN (Tehlikede) olarak sınıflandırılmıştır.",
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
      "Agrodiaetus altcinsinde yer alan bir türdür. Erkeklerin kanat üstleri canlı ve parlak mavi renktedir. Dişilerin kanatları ise kahverengimsi olup kenar kısımlarında turuncu ve mavi benekler taşıyabilir. Yaşam alanı ve yayılış alanı 4 km²'dir. Oldukça dar bir yaşam alanına sahip olan bu tür kış aylarını tırtıl olarak geçirir. Adana'nın kuzeyinde (Doğu Akdeniz), 1200 ila 1750 metre rakımda açık çam ormanlarında, kumluk alanlarda ve vadilerde bulunur. Haziran sonu ve Ağustos ortasına kadar uçarlar. Bölgede aşırı otlatma, bilinçsizce toplanma ve yerleşim alanlarının genişletilmesi gibi etmenler nedeniyle IUCN değerlendirmesinde EN (Tehlikede) olarak belirtilmiştir.",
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
      "Kışı tırtıl olarak geçiren bu tür, Temmuz ortasından Ağustos ortasına kadar uçmaktadır. Erzurum, Bayburt ve Artvin başta olmak üzere Kuzeydoğu Anadolu'da, 1500 ila 2600 metre rakımda görülmektedir. Yaşam alanı 80 km² olan bu tür, zengin alpin çayırlarda kekik çiçekleri üzerinde yere yakın ve kısa mesafeli uçan bir endemik türdür. Erkeklerde mavi kanatların dış yarısı ve damarları biraz daha fazla siyah pulla kaplıdır. Yayılış alanı boyunca türün tehlike durumunu etkileyen birçok faktör bulunmaktadır. Bunlar arasında Palandöken kış spor tesislerine yönelik inşaatlar, madencilik faaliyetleri, aşırı otlatma ve hidroelektrik santralleri yer alır. Tür, Kırmızı Liste'ye göre EN (Tehlikede) olarak listelenmiştir.",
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
      "1991 yılında de Prins ve ark. tarafından tanımlanan bu tür, geçerli bir endemik tür olarak kabul edilmektedir. Ancak bazı uzmanlara göre Polyommatus cyaneus ile yakın benzerlik göstermesinden dolayı aynı tür olabileceği düşünülmektedir.",
      "Orta büyüklükte bir kelebektir. Erkeklerin kanat üstleri canlı ve parlak mavi renktedir. Dişilerin kanatları ise kahverengidir ve kanat altlarındaki karakteristik siyah benekli desen, onu diğer benzer türlerden ayıran önemli bir özelliktir.",
      "670 ila 1400 metre rakımlarda uçan bu tür, Çoruh Nehri ve ona bağlı akarsularda taşlık ve dik yamaçlar doğrultusunda yayılır. Genellikle yere yakın uçtukları gözlemlenmiştir.",
      "Yaşam alanı 48 km² olan bu türün, Çoruh Nehri boyunca hedeflenen baraj ve hidroelektrik santrallerinden dolayı popülasyonlarının %50 kayba uğrayacağı öngörülmüştür. Kırmızı Liste'ye göre EN (Tehlikede) olarak belirtilmiştir.",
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
      "Küçük bir kelebek türü olan Artvin Çokgözlüsü; erkeklerde parlak mor-mavi kanat üst yüzeyine sahipken, dişilerde bu renk daha mat ve kahverengidir, ancak kanatların iç kısmında mavi bir ışıltı görülebilir. Alt kanat yüzeyi ise grimsi-beyaz bir zemin üzerinde dağınık, küçük siyah benekler ve turuncu lekeler içerir.",
      "Artvin ve Erzurum sınırları içerisinde yer alan Çoruh ve Tortum vadileri arasında sıcak, nemli çiçekli çayırlarda 40 km²'lik yaşam alanı içerisinde bulunur. Yılda tek nesil veren bu türün 900 ila 2400 metre arasındaki yüksekliklerde, Haziran ortasından Ağustos başına kadar uçtuğu görülmüştür.",
      "Türkiye'deki Kelebeklerin Kırmızı Kitabı'na göre VU (Duyarlı) olarak belirtilen bu türün karşılaştığı başlıca tehlikeler; Yusufeli Barajı gibi büyük barajlar ve küçük ölçekli hidroelektrik santrallerdir (HES). Bu büyük ve küçük ölçekli HES'lerin kelebeğin yaşam alanı tahribatına ve bundan dolayı popülasyonda %30 veya daha fazla bir azalmaya yol açacağı düşünülmektedir.",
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
      "Orta-küçük boy bir kelebek olan Carbonell Mavisi; erkeklerde parlak ve canlı bir mavi kanat üstüne sahiptir. Dişilerin ise daha mat kahverengi kanatlara ve kenar kısımlarında turuncu noktalara sahip oldukları gözlemlenmiştir.",
      "Antalya, Isparta ve Burdur illerinin kesiştiği Toros Dağları'nın batı ve orta kısımlarında yaklaşık 1000 ila 1500 metre arasında kayalık yamaçlarda, su pınarları çevresinde ve dağ açıklıklarında yaşarlar. Temmuz ortası ile Ağustos ortasına kadar uçtukları bilinmektedir.",
      "Yaşam alanı 20 km² olarak hesaplanan bu türün; tahıl tarlalarının genişlemesi, bölgede yoğun zirai ilaç kullanımının olması ve yapılaşmanın artması karşılaştığı başlıca tehditler arasındadır. IUCN listesine göre VU (Duyarlı) olarak sınıflandırılmıştır.",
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
      "Orta büyüklükte bir kelebek olan Çokgözlü İfikarmon; erkeklerde kanat üstleri göz alıcı bir mavi renkteyken, dişilerininki daha mat kahverengidir ve kanat kenarlarında turuncu lekelere sahiptir.",
      "Sadece Isparta ili sınırlarındaki Dedegöl Dağları'ndaki subalpin çayırlarda uçmaktadır. Eldeki kayıtlara göre yapılan hesaplara dayalı olarak yaşam alanı 20 km² düşünülen bu tür, 1500 ila 2100 metre rakımlarda görülmekle beraber Haziran sonu ile Ağustos ortası arasında uçmaktadır.",
      "IUCN listesine göre VU (Duyarlı) olarak belirtilmiştir. Bölgedeki ormancılık faaliyetleri ve dağ çayırlarının tarım alanlarına dönüştürülmesinden dolayı tür tehlike altındadır.",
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
      "Orta büyüklükte olan Wiskott'un Akdeniz Melikesi; kanatlarındaki karmaşık ve hassas desenleri ile gözleri büyülemektedir. Kanatlarının üzerindeki siyah-beyaz mermer desenleri onu diğer türlerden ayırmaktadır.",
      "Mersin, Adana ve Osmaniye'nin gelişmiş kıyı bölgelerinde, Çukurova Deltası'ndan içeriye doğru 1000 metreye kadar görülen bu türün Mayıs sonu ile Haziran sonu arasında uçtuğu gözlemlenmiştir.",
      "Yaşam alanı değerinin (her 100 km²'de 40 km² olarak yapılan ölçek düzenlemesi sonucunda) 560 km² olduğu düşünülmektedir. Türkiye'deki Kelebeklerin Kırmızı Kitabı'na göre yapılan değerlendirmede VU (Duyarlı) olarak etiketlenmiştir. Tür; kıyı kuşağında yaşaması, yoğun tarım baskısı, zirai ilaçlama, taş ocakları ve kıyı yapılaşmasından dolayı tehlike altındadır.",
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
      "Orta büyüklükte ve adını Antik Urartu Krallığı'ndan alan bir kelebek olan Urartu Esmer Perisi'nin kanat üst yüzeyi koyu kahverengi veya gri tonlardadır. Ön kanadın dış kenarında genellikle belirgin bir siyah göz beneği ve onu çevreleyen açık kahverengi bir halka bulunur. Kanat alt yüzeyi ise gri-kahverengi tonlarda mermer desenli olup, bu desenler sayesinde doğada kolayca kamufle olabilir.",
      "Devasa bir yayılış alanına (24.372 km²) sahip olsa da bu tür 96 km²'lik dar bir yaşam alanına sahiptir. Erzurum, Hakkâri ve Şırnak'ta gözlemlenmiş olup, 1600 ila 2300 metre arasında Temmuz başı ve Ağustos başına kadar uçmaktadır. 2011 ve 2026 arasındaki açık veri tabanlarında gözlem kayıtlarının olmamasından dolayı türün sessiz bir yok oluş tehlikesinde olduğuna ve izleme açığına işaret edilmektedir. Madencilik faaliyetleri, arazi baskıları ve uzun yıllardır yeni kayıt alınamaması nedeniyle Türkiye'deki Kelebeklerin Kırmızı Kitabı'na göre VU (Duyarlı) olarak etiketlenmiştir (Karaçetin ve Welch, 2011).",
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
