# Kanat İzleri

Türkiye'de tehlike altındaki endemik kelebekler için editoryal akışta hazırlanmış
etkileşimli hikâye sitesi. Koyu tema varsayılandır. Her bölüm tek Cesium
haritasını paylaşır; **3B sahneyi aç** ile kamera hedef noktaya eğimli bir
dalış yapar ve atmosferik geçişle 3B habitat sahnesine bağlanır.

Tür adları ve nitelikleri sağlanan Excel tablosundan; nokta, yayılım ve il
sınırları coğrafi veritabanından alınmıştır. Excel'de habitat alanı bulunmadığı
için 3B orman ortamı görsel yorumdur; doğrulanmış habitat kaydı değildir.

## Geliştirme

```bash
npm install
npm run dev
```

Üretim derlemesi (TypeScript kontrolü dahil) ve lint:

```bash
npm run build
npm run lint
```

## Hikâye kullanımı

- Üst menüdeki tür seçici ve önceki/sonraki düğmeleri ilgili türe gider.
- Her tür bölümünde harita o türün noktasına otomatik yaklaşır ve noktada
  sabitlenir.
- **3B sahneyi aç** tıklandığında ilgili GLB arka planda ön yüklemeye alınır;
  Cesium kamerası eğimli dalış yaparak yumuşak bir sis geçişiyle 3B sahneyi açar.
- **Haritaya dön** ile aynı noktadaki tepe görünümüne dönülür.
- 3B sahnede **Takip açık/kapalı**, **Ses**, **Tam ekran** ve **Haritaya dön**
  kontrolleri bulunur. Sürükleyerek veya tekerlekle kamera döndürülür;
  Ctrl+tekerlek yakınlaştırma yapar.
- Kelebek konduğunda kanatlarını ağır ağır açıp kapatarak güneşlenir; üzerine
  dokunulduğunda/tıklandığında havalanır.
- **Otomatik sunum** yaklaşık 8,5 saniyede bir sonraki tür bölümüne ilerler.
- Tema tercihi tarayıcı depolamasında tutulur; varsayılan koyu temadır.
- Alttaki **Kaynakça** bağlantısı `#kaynakca` görünümünü açar.

## Modeller ve performans

- `public/models/` altındaki 11 kelebek ve orman GLB dosyası `@gltf-transform/cli`
  ile sadeleştirilip 1K/512 WebP dokular ve Meshopt sıkıştırmasıyla küçültülmüştür.
- Orijinal ağır GLB dosyaları ve kullanılmayan 24 gevşek PNG
  (`296 MB`) proje dışındaki yedek klasörüne taşınmıştır.
- Zayıf cihazlarda akıcılık için **Rapier** fizik motoru ve
  **EffectComposer/Bloom/DepthOfField** geçişleri kaldırılmış, gölge haritası ve
  piksel oranı (`dpr={[1, 1.5]}`) sınırlandırılmıştır.
- Her 11 kelebek modeli tarayıcıda ön/yan/üst eksen görünümleriyle tek tek
  incelenmiş, `src/data.ts` içinde `yawOffset` (`-Math.PI / 2` veya `0`) ve
  yaklaşık kanat açıklığı (`aciklikCm`) değerleri tanımlanmıştır.
- Modeller dikey V dinlenme pozunda olduğu için vertex shader deformasyonu
  kanonik uzay (`+Z` baş, `±X` kanatlar, `+Y` üst) dönüşüm matrisiyle kanatları
  dışa doğru açıp kapatır; böylece sol ve sağ kanat orta hatta iç içe geçmez.
- Orman sahnesi düz açıklık merkezine (`Dirt_Road_Bare_0`) hizalanır ve
  `0.5` ölçeğiyle gerçekçi ağaç (~16–18 m) / yol oranlarına oturtulur.

## Kaynaklar ve lisanslar

Sitedeki **Kaynakça** sayfasında harita altlığı, model, ses ve yazılım atıfları
bulunur. Ses dosyaları:

- `forest-ambience.mp3`: Gravity Sound, CC BY 4.0, Wikimedia Commons.
- `stream-water.mp3`: jackthemurray, CC0 1.0, Wikimedia Commons.
- `gale-wind.mp3`: LanDub, CC0 1.0, Freesound.

Familjen Grotesk OFL lisansı `src/assets/fonts/FamiljenGrotesk-OFL.txt`
içindedir.
