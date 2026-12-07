# Zaiko Envanter Yönetimi — Türkçe Kullanıcı Kılavuzu

Bu kılavuz, depo operatörleri, satın alma uzmanları ve envanter yöneticileri için **Zaiko** (Android, Web ve Windows Masaüstü) üzerinde tüm envanter iş akışlarını adım adım açıklar.

---

## 1. Resmi Excel Şablonunu İndirme ve Doldurma

1. **Envanter** sekmesinde üst araç çubuğundan **Toplu Excel / CSV Aktarım** düğmesine tıklayın.
2. **Adım 1** ekranında **Resmi Şablonu İndir (.xlsx)** düğmesine tıklayarak `Zaiko-Stok-Sablon-v1.0.xlsx` dosyasını bilgisayarınıza kaydedin.
3. Excel dosyasındaki 4 çalışma sayfası şu amaçlarla kullanılır:
   - **Talimatlar:** Zorunlu alanlar, tarih/sayı biçimleri ve önemli uyarılar.
   - **Stok Kartları:** Ürün tanımları (SKU, Ürün Adı, Kategori, Marka, Temel/Satın Alma/Satış Birimleri, Barkod, Minimum/Sipariş/Hedef Stok, Fiyatlar ve Ana Görsel Dosya Adı). Birim, para birimi ve durum sütunlarında hazır açılır listeler bulunur.
   - **Açılış Stokları:** Yeni ürünlere başlangıç stoğu eklemek için kullanılır. Her satır denetim izli bir **Açılış Bakiyesi Hareketi (`OPENING_BALANCE`)** olarak işlenir; bakiye hiçbir zaman doğrudan ezilmez.
   - **Listeler:** Açılır listelerin beslendiği referans değerlerdir; değiştirmemeniz önerilir.

> **Önemli:** Türkiye standardındaki ondalık virgül biçimi (ör. `12,50` veya `1.250,00`) sistem tarafından otomatik olarak normalize edilir.

---

## 2. Akıllı Toplu Ürün / Stok Aktarım Sihirbazı

1. **Dosya Yükleme:** Doldurduğunuz `.xlsx` veya `.csv` dosyasını seçin. İsterseniz ürün görsellerinizi içeren bir `.zip` arşivi de yükleyebilirsiniz — arşivdeki dosya adları, `Ana Görsel Dosya Adı` sütunu ile tam eşleştiğinde görseller ürünlere otomatik bağlanır.
2. **Sütun Eşleştirme:** Sistem bilinen sütun başlıklarını otomatik eşleştirir. Farklı başlık isimleri varsa açılır menülerden ilgili Zaiko alanını seçerek güncelleyin.
3. **Doğrulama ve Mükerrer Kontrolü:** **Doğrula ve Önizle** düğmesine tıklayın.
   - Hatalı satırlar kırmızı, uyarı veya olası mükerrer adayları sarı olarak listelenir.
   - AI hiçbir ürünü otomatik birleştirmez; benzerlik uyarıları son karar için size sunulur.
   - Hatalı satırları indirmek için **Hata Raporu (.csv)** düğmesini kullanabilirsiniz.
4. **Güvenli Aktarım (Commit):** Yalnızca geçerli satırları aktarmak için **Hatalıları Atla** seçeneğini işaretleyip **Aktarımı Onayla** düğmesine basın. İşlem tamamlandığında **Sonuç Raporu (.csv)** indirilebilir ve işlem tekrar çalıştırılsa bile mükerrer kayıt oluşmaz.
5. **İptal:** Tamamlanmamış bir aktarım işini istediğiniz an **İşi İptal Et** düğmesiyle güvenle iptal edebilirsiniz.

---

## 3. 9 Adımlı Tekil Ürün / Stok Kartı Sihirbazı

Yeni bir ürünü tek seferde eksiksiz oluşturmak için **+ Yeni Ürün (9 Adım)** düğmesine tıklayın:
1. **Temel Bilgiler:** SKU, Ürün Adı, Kısa Açıklama ve Kategori.
2. **Marka & Model:** Marka, Üretici, Model ve Varyant.
3. **Barkod & Tanımlayıcılar:** Kamera veya USB barkod okuyucu (`SmartIdentifierInput`) ile EAN-13 / QR okutun; GS1 kontrol basamağı anında doğrulanır.
4. **Birimler & Dönüşüm:** Temel birim, satın alma/satış birimleri ve dönüşüm katsayıları (ör. `1 KOLI = 12 ADET`).
5. **Stok Politikası:** Minimum stok, yeniden sipariş noktası ve hedef stok eşikleri.
6. **Tedarik & Fiyat:** Tercih edilen tedarikçi, tedarikçi ürün kodu, para birimi ve birim maliyet/satış fiyatı.
7. **Takip & Lojistik:** Lot/Seri takibi, ağırlık ve boyut bilgileri.
8. **Görseller & Belgeler:** Ürüne birden fazla görsel (PNG/JPEG/WEBP) ekleyin; ilk görsel ana görsel olarak işaretlenir.
9. **AI Kontrolü & Açılış Stoku:** Sistem eksik alan ve olası mükerrer kontrolü yapar. İsterseniz açılış stoğu miktarını ve hedef depoyu girerek ürünle birlikte ilk `OPENING_BALANCE` hareketini güvenle kaydedebilirsiniz.

---

## 4. Dinamik Akıllı Stok Listesi ve Ürün Detay Kartı

- **Doğal Dil ve Barkod Arama:** Arama kutusuna SKU, ürün adı, barkod veya Türkçe doğal dil yazabilirsiniz (ör. *"kritik stoklar"*, *"elektrik"*, *"tükenenler"*).
- **Kanıt Destekli İçgörüler:** Liste üzerindeki bildirim kartları **Deterministik Kural** (kesin stok eşiği ihlalleri) ile **AI Önerisi** (ikmal hipotezleri) arasında net ayrım yapar; her kart zaman damgası ve kaynak URI kanıtı taşır. **Filtreyi Uygula** ile ilgili ürünlere tek tıkla geçebilirsiniz.
- **Kayıtlı Görünümler & Sütunlar:** Filtre ve sıralamalarınızı **Görünümü Kaydet** ile saklayabilir, **Yoldaki** / **Birim Maliyet** sütunlarını açıp kapatabilir, sayfa boyutunu (`25 / 50 / 100`) seçebilir ve mevcut listeyi **Listeyi Dışa Aktar (.csv)** ile indirebilirsiniz.
- **Bakiye Güvenliği:** Stok miktarları listede **salt okunurdur**; bakiye hücresine tıkladığınızda doğrudan **Birleşik Hareket Sihirbazı** açılır.
- **Güvenli Toplu İşlem:** Birden fazla satırı işaretleyip yalnızca kategori, etiket veya durum gibi metadata alanlarını denetimli biçimde güncelleyebilirsiniz.
- **Zengin Ürün Kartı:** Herhangi bir satırda **Kart** düğmesine basarak 8 sekmeli ürün detayına (eksik kritik alan uyarıları, canlı barkod/QR önizleme, görsel galerisinde *Ana Görsel Yap / Sil* işlemleri ve tam denetim izi) ulaşabilirsiniz.

---

## 5. Birleşik Stok Hareket Sihirbazı ve Belge OCR

**Birleşik Hareket & Belge OCR** düğmesi ile tüm stok hareketlerini (Mal Kabul, Çıkış, Depolar Arası Transfer, Sayım Düzeltmesi, İade, Fire/Hurda) tek bir ekrandan yönetebilirsiniz:

1. **Belge OCR ile Otomatik Doldurma (İsteğe Bağlı):** İrsaliye, fatura veya sayım listesi belgesini yükleyin. Sistem çok sayfalı belgelerde satırları ayrıştırır, eşleşen ürünleri **Çözümlenen Satırlar** altında, eşleşmeyenleri ise belirgin biçimde ayrılmış **Çözümlenmemiş Satırlar** panelinde sunar. Çözümlenmemiş satırlarda doğru ürünü ve miktarı seçmeden hareket kesinleştirilemez.
2. **Barkod veya Manuel Satır Ekleme:** USB barkod okuyucu veya kamera ile ürün ekleyin; satır bazında birim dönüşüm katsayısını (`×1`, `×6`, `×12`, `×24`) seçin — sistem temel birim miktarını deterministik olarak hesaplar.
3. **Görevler Ayrılığı (SoD) Yönetici Onayı:** Yüksek tutarlı veya kritik hareketlerde **Yönetici Onayı Gerektir (SoD)** seçeneğini işaretleyin. Taslağı oluşturan kullanıcı kendi taslağını onaylayamaz; farklı bir yönetici **Yönetici Onayı Ver (SoD)** adımını tamamladıktan sonra hareket kesinleştirilebilir.
4. **Hata Düzeltme (Ters Kayıt):** Kesinleşmiş bir hareket silinemez; hata durumunda yetkili yönetici hareket için **Ters Kayıt (`REVERSAL`)** oluşturarak bakiyeyi ve denetim geçmişini eksiksiz korur.
