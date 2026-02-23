# E-Onam Zaman Damgasi Entegrasyon Kurgusu

Bu dokuman, mevcut e-onam sistemindeki hash zinciri yapisinin KamuSM (TUBiTAK BiLGEM) zaman damgasi servisi ile nasil butunlestirilecegini tanimlar. Amac: her hasta onam kaydinin belirli bir tarihte var oldugunu hukuken kanitlanabilir sekilde muhurlemek.

---

## 1. Genel Mimari

```
Hasta Onami
    |
    v
+---------------------+
|  Onam Kaydini Olustur |
|  (approvals tablosu)  |
+---------------------+
    |
    v
+---------------------+
|  Hash Hesapla        |
|  SHA-256(kayit JSON) |
+---------------------+
    |
    +---> hash_logs tablosuna yaz (previous_hash -> current_hash zinciri)
    |
    v
+---------------------+
|  approvals tablosu   |
|  timestamp_status =  |
|  "pending"           |
+---------------------+
    |
    v  (async / batch)
+---------------------+
|  Zaman Damgasi       |
|  Servisi             |
|  (KamuSM TSA)        |
+---------------------+
    |
    v
+---------------------+
|  approvals tablosu   |
|  timestamp_status =  |
|  "stamped"           |
|  timestamp_token =   |
|  <base64 token>      |
|  timestamp_hash =    |
|  <damgalanan hash>   |
+---------------------+
```

### Akis Ozeti

1. Hasta dijital onam verir.
2. Onam verisi JSON olarak serialize edilir ve SHA-256 hash'i hesaplanir.
3. Hash, bir onceki kaydin hash'i ile zincirlenir (blockchain benzeri).
4. Kayit `timestamp_status = "pending"` olarak DB'ye yazilir.
5. Arka plan servisi (cron / queue) bekleyen kayitlari toplar.
6. Her kaydin `current_hash` degeri KamuSM TSA'ya gonderilir.
7. Donen zaman damgasi tokeni (`timestamp_token`) DB'ye yazilir.
8. `timestamp_status` "stamped" olarak guncellenir.

---

## 2. Veritabani Semalari

### 2.1 approvals Tablosu (Mevcut)

Asagidaki alanlar zaten mevcut ve kullanima hazir:

| Alan | Tip | Aciklama |
|------|-----|----------|
| id | integer (PK) | Onam kayit ID |
| patient_id | integer | Hasta ID |
| patient_tc | varchar | TC Kimlik No |
| consent_id | integer (FK) | Onam formu ID |
| previous_hash | varchar(64) | Bir onceki kaydin SHA-256 hash'i |
| current_hash | varchar(64) | Bu kaydin SHA-256 hash'i |
| hash_algorithm | varchar(16) | "SHA-256" |
| hash_version | integer | Hash sema versiyonu |
| timestamp_token | text | KamuSM zaman damgasi tokeni (base64) |
| timestamp_hash | varchar(64) | Damgalanan hash degeri |
| timestamp_status | varchar(16) | "pending" / "processing" / "stamped" / "failed" |
| approval_date | timestamptz | Onam tarihi |
| created_at | timestamptz | Kayit olusturma tarihi |

### 2.2 approvals Tablosuna Eklenecek Alanlar

| Alan | Tip | Aciklama |
|------|-----|----------|
| timestamp_server | varchar(255) | Damgayi veren sunucu adresi |
| timestamp_date | timestamptz | TSA'nin verdigi resmi zaman (token icinden parse edilir) |
| timestamp_serial | varchar(64) | TSA seri numarasi |
| timestamp_retry_count | integer DEFAULT 0 | Basarisiz deneme sayisi |
| timestamp_error | text | Son hata mesaji (varsa) |

### 2.3 hash_logs Tablosu (Mevcut)

| Alan | Tip | Aciklama |
|------|-----|----------|
| id | integer (PK) | Log ID |
| approval_id | integer (FK) | Ilgili onam kaydi |
| hash | varchar(64) | Hesaplanan hash |
| previous_hash | varchar(64) | Bir onceki hash |
| hash_algorithm | varchar(16) | "SHA-256" |
| created_at | timestamptz | Kayit tarihi |

Bu tablo degisiklik gerektirmez. Hash zinciri dogrulamasi icin oldugu gibi kullanilir.

### 2.4 timestamp_batch_logs Tablosu (Yeni, Opsiyonel)

Toplu damgalama islemlerinin takibi icin:

| Alan | Tip | Aciklama |
|------|-----|----------|
| id | serial (PK) | Batch ID |
| started_at | timestamptz | Baslanma zamani |
| completed_at | timestamptz | Bitirme zamani |
| total_count | integer | Toplam islenecek kayit |
| success_count | integer | Basarili damgalama |
| fail_count | integer | Basarisiz damgalama |
| server_used | varchar(255) | Kullanilan TSA sunucusu |
| error_summary | text | Toplu hata ozeti |

---

## 3. Damgalama Akisi (Tekil Kayit)

Bir hasta onami verildiginde:

```
[1] Hasta formu onaylar (dijital imza / onay butonu)
         |
[2] Backend onam verisini JSON'a cevirir:
         |
         |   {
         |     "id": 10988,
         |     "patient_tc": "63730021844",
         |     "consent_id": 21,
         |     "approval_date": "2026-02-23T15:41:35.181Z",
         |     "answers": "[]",
         |     "previous_hash": "27cede7b..."
         |   }
         |
[3] SHA-256 hash hesaplanir:
         |   hash = SHA-256(JSON.stringify(veri))
         |   -> "c233ea586b308cfe43f447f459b7eb9b43e993821be1f69bb1a083c466d70096"
         |
[4] DB'ye yazilir:
         |   INSERT INTO approvals (..., current_hash, timestamp_status)
         |   VALUES (..., 'c233ea58...', 'pending')
         |
         |   INSERT INTO hash_logs (approval_id, hash, previous_hash, ...)
         |   VALUES (10988, 'c233ea58...', '27cede7b...', ...)
         |
[5] Zaman damgasi istegi (senkron veya async):
         |
         |   POST /api/timestamp
         |   Content-Type: application/json
         |   { "hash": "c233ea586b308cfe43f447f459b7eb9b43e993821be1f69bb1a083c466d70096" }
         |
[6] KamuSM TSA yaniti alinir:
         |   {
         |     "success": true,
         |     "timestamp": "<base64 token>",
         |     "hashHex": "c233ea58...",
         |     "serverUsed": "http://zd.kamusm.gov.tr"
         |   }
         |
[7] DB guncellenir:
         |   UPDATE approvals SET
         |     timestamp_token = '<base64 token>',
         |     timestamp_hash = 'c233ea58...',
         |     timestamp_status = 'stamped',
         |     timestamp_server = 'http://zd.kamusm.gov.tr',
         |     timestamp_date = <token icinden parse edilen tarih>
         |   WHERE id = 10988
```

### 3.1 Hash Hesaplama Kurali

Hash'e dahil edilecek alanlar (sirali, deterministik):

```
hashInput = JSON.stringify({
  id:             approval.id,
  patient_tc:     approval.patient_tc,
  consent_id:     approval.consent_id,
  version_id:     approval.version_id,
  approval_date:  approval.approval_date,
  approval_method: approval.approval_method,
  answers:        approval.answers,
  previous_hash:  approval.previous_hash
})

current_hash = SHA-256(hashInput)
```

Onemli kurallar:

- Alanlar her zaman ayni sirada olmali (JSON key siralama).
- `null` degerler bos string ("") olarak dahil edilmeli.
- Tarihler ISO 8601 formatinda tutulmali.
- `hash_version` alani ilerde sema degisikliklerini yonetir. Versiyon degistiginde eski kayitlar eski kuralla, yeniler yeni kuralla dogrulanir.

---

## 4. Toplu Damgalama (Batch)

KamuSM'ye her kayit icin ayri HTTP istegi gonderilir (TSA toplu istegi desteklemez). Ancak backend tarafinda toplu islem yonetilebilir.

### 4.1 Batch Cron Job Akisi

```
Her 5 dakikada bir (veya kuyruk tetiklemesi ile):

[1] SELECT * FROM approvals
    WHERE timestamp_status = 'pending'
    AND timestamp_retry_count < 5
    ORDER BY created_at ASC
    LIMIT 100

[2] Her kayit icin sirayla:
    a) POST /api/timestamp { "hash": kayit.current_hash }
    b) Basarili ise:
       UPDATE approvals SET
         timestamp_status = 'stamped',
         timestamp_token = <token>,
         timestamp_hash = kayit.current_hash,
         timestamp_server = <server>,
         timestamp_date = <tsa_date>,
         timestamp_error = NULL
       WHERE id = kayit.id

    c) Basarisiz ise:
       UPDATE approvals SET
         timestamp_status = 'failed',
         timestamp_retry_count = timestamp_retry_count + 1,
         timestamp_error = <hata mesaji>
       WHERE id = kayit.id

[3] Batch log kaydini olustur:
    INSERT INTO timestamp_batch_logs (...)
    VALUES (baslanma, bitis, toplam, basarili, basarisiz, ...)
```

### 4.2 Retry Politikasi

| Durum | Aksiyon |
|-------|---------|
| ECONNRESET / ETIMEDOUT | 30 saniye bekle, tekrar dene (max 5) |
| HTTP 500 (sunucu hatasi) | 60 saniye bekle, tekrar dene (max 5) |
| TSA rejection (status=2) | Kimlik bilgisi hatasi, retry yapma, alert gonder |
| 5 basarisiz denemeden sonra | timestamp_status = "failed", manuel mudahale gerekir |

### 4.3 Status Gecis Diyagrami

```
                  +---> "processing" ---+
                  |                     |
"pending" --------+                     +---> "stamped"  (basarili)
                  |                     |
                  +---> "failed" -------+---> "pending"  (retry / manuel tetik)
```

Gecis kurallari:

- pending -> processing: Batch job kaydi islemeye aldiginda
- processing -> stamped: TSA basarili yanit dondugunde
- processing -> failed: TSA hata dondugunde veya baglanti basarisiz oldugunda
- failed -> pending: Manuel tetikleme ile tekrar kuyruga alindiginda

---

## 5. Dogrulama Akisi

Bir onam kaydinin butunlugunu dogrulamak icin iki katmanli kontrol yapilir:

### 5.1 Hash Zinciri Dogrulamasi

```
[1] Kaydi DB'den cek
[2] Hash input alanlarindan hash'i yeniden hesapla
[3] Hesaplanan hash == current_hash mi?  (veri butunlugu)
[4] previous_hash == bir onceki kaydin current_hash'i mi?  (zincir butunlugu)
```

### 5.2 Zaman Damgasi Dogrulamasi

```
[1] timestamp_token'i base64'ten decode et
[2] ASN.1 yapiyi parse et (TimeStampResp veya ContentInfo)
[3] TSTInfo icindeki messageImprint hash'ini cikart
[4] messageImprint == timestamp_hash == current_hash mi?
[5] TSTInfo icindeki genTime degerini kontrol et
[6] TSA sertifikasini dogrula (opsiyonel, ileri seviye)
```

### 5.3 Toplu Dogrulama (Audit)

Tum zinciri bastan sona dogrulamak icin:

```
[1] SELECT * FROM approvals ORDER BY id ASC

[2] Her kayit icin:
    a) Hash yeniden hesapla -> current_hash ile karsilastir
    b) previous_hash == onceki kaydin current_hash mi?
    c) timestamp_status == 'stamped' ise token'i dogrula
    d) Sonuclari raporla

[3] Rapor ciktisi:
    {
      "total_records": 10988,
      "hash_valid": 10988,
      "hash_broken": 0,
      "chain_valid": 10988,
      "chain_broken": 0,
      "timestamped": 10850,
      "timestamp_pending": 100,
      "timestamp_failed": 38,
      "timestamp_verified": 10850
    }
```

---

## 6. Hata Yonetimi

### 6.1 TSA Baglanti Hatalari

| Hata | Anlami | Aksiyon |
|------|--------|---------|
| ECONNRESET | Sunucu baglanti reddetti | User-Agent header'i kontrol et, retry |
| ETIMEDOUT | Sunucu cevap vermedi | Timeout suresi artir, retry |
| HTTP 500 | Sunucu ic hatasi | Kimlik dogrulama veya istek formati hatasi |
| TSA status=2 | Talep reddedildi | Hesap bilgileri / kredi kontrol et |

### 6.2 Veri Tutarsizligi Hatalari

| Hata | Anlami | Aksiyon |
|------|--------|---------|
| Hash uyusmazligi | Kayit verisi degismis | Veri manipulasyonu alarmi |
| Zincir kirigi | previous_hash eslesmemesi | Kayip/silinmis kayit arastir |
| Token icindeki hash farkli | Damga farkli veri icin alinmis | Ciddi tutarsizlik, denetim gerekir |

### 6.3 Bildirim Mekanizmasi

- `timestamp_status = "failed"` ve `timestamp_retry_count >= 3` olan kayitlar icin sistem yoneticisine e-posta / webhook bildirimi gonderilmeli.
- Hash zinciri kirilmasi durumunda aninda alarm tetiklenmeli.

---

## 7. API Endpoint Tasarimi

Mevcut `/api/timestamp` endpoint'ine ek olarak backend'e entegre edilecek endpoint'ler:

### 7.1 POST /api/timestamp/hash

Tek bir hash degeri icin zaman damgasi talep eder. Mevcut endpoint zaten bunu destekliyor:

```
POST /api/timestamp
Content-Type: application/json

{
  "hash": "c233ea586b308cfe43f447f459b7eb9b43e993821be1f69bb1a083c466d70096"
}
```

Yanit:

```json
{
  "success": true,
  "timestamp": "<base64 token>",
  "hashHex": "c233ea58...",
  "algorithm": "SHA-256",
  "serverUsed": "http://zd.kamusm.gov.tr"
}
```

### 7.2 POST /api/timestamp/batch

Bekleyen kayitlari toplu olarak damgalar:

```
POST /api/timestamp/batch
Content-Type: application/json

{
  "limit": 100,
  "filter": "pending"
}
```

Yanit:

```json
{
  "batchId": 42,
  "processed": 100,
  "stamped": 97,
  "failed": 3,
  "duration_ms": 12500,
  "errors": [
    { "approvalId": 10501, "error": "ECONNRESET" },
    { "approvalId": 10502, "error": "ECONNRESET" },
    { "approvalId": 10503, "error": "TSA rejection: status=2" }
  ]
}
```

### 7.3 POST /api/timestamp/verify/:approvalId

Belirli bir onam kaydinin hash ve zaman damgasi butunlugunu dogrular:

```
GET /api/timestamp/verify/10988
```

Yanit:

```json
{
  "approvalId": 10988,
  "hashValid": true,
  "chainValid": true,
  "timestampValid": true,
  "details": {
    "computedHash": "c233ea58...",
    "storedHash": "c233ea58...",
    "previousHashMatch": true,
    "timestampStatus": "stamped",
    "tsaDate": "2026-02-23T15:41:36.000Z",
    "tsaServer": "http://zd.kamusm.gov.tr",
    "tsaSerial": "12345678"
  }
}
```

### 7.4 GET /api/timestamp/audit

Tum hash zincirinin ve zaman damgalarinin toplu dogrulama raporu:

```
GET /api/timestamp/audit?from=2026-02-01&to=2026-02-28
```

Yanit:

```json
{
  "period": "2026-02-01 / 2026-02-28",
  "totalRecords": 4664,
  "hashIntegrity": { "valid": 4664, "broken": 0 },
  "chainIntegrity": { "valid": 4664, "broken": 0 },
  "timestamps": {
    "stamped": 4600,
    "pending": 50,
    "failed": 14
  },
  "generatedAt": "2026-02-23T16:00:00.000Z"
}
```

---

## 8. Ornek Senaryo: Uctan Uca Akis

Hasta Gizem Gorhan, Lazer Epilasyon Onam Formu'nu imzalar:

```
Adim 1 - Onam Verisi Olusur:
  {
    id: 10988,
    patient_tc: "63730021844",
    consent_id: 21,
    approval_date: "2026-02-23T15:41:35.181Z",
    answers: "[]",
    previous_hash: "27cede7b8f9087bad728081d7c15e65987447e8e1aea42caacbfec7b7e8ecfc8"
  }

Adim 2 - Hash Hesaplanir:
  current_hash = SHA-256(JSON) = "c233ea586b308cfe43f447f459b7eb9b43e993821be1f69bb1a083c466d70096"

Adim 3 - DB'ye Yazilir:
  approvals.current_hash = "c233ea58..."
  approvals.timestamp_status = "pending"
  hash_logs kaydı eklenir

Adim 4 - Batch Job Calisir (5 dk icinde):
  POST /api/timestamp { "hash": "c233ea58..." }
  KamuSM zd.kamusm.gov.tr'den yanit gelir:
    - 2368 byte zaman damgasi tokeni
    - TSA tarihi: 2026-02-23T15:41:36.000Z
    - Seri no: BF102084

Adim 5 - DB Guncellenir:
  approvals.timestamp_token = "MIIJPDAYAgEA..." (base64, ~3KB)
  approvals.timestamp_hash = "c233ea58..."
  approvals.timestamp_status = "stamped"
  approvals.timestamp_server = "http://zd.kamusm.gov.tr"
  approvals.timestamp_date = "2026-02-23T15:41:36.000Z"
  approvals.timestamp_serial = "BF102084"

Adim 6 - Dogrulama (herhangi bir zamanda):
  1. Hash yeniden hesaplanir -> "c233ea58..." (eslesir)
  2. previous_hash kontrol edilir -> "27cede7b..." (onceki kayitla eslesir)
  3. Token parse edilir -> TSTInfo.messageImprint = "c233ea58..." (eslesir)
  4. Sonuc: GECERLI
```

---

## 9. Guvenlik Notlari

- `timestamp_token` alani readonly olmali; uygulama katmaninda guncelleme sadece damgalama servisi tarafindan yapilmali.
- Hash hesaplamasinda kullanilan alan listesi ve sirasi `hash_version` ile versiyonlanmali.
- KamuSM kimlik bilgileri (ZAMANE_CUSTOMER_NO, ZAMANE_CUSTOMER_PASSWORD) sadece sunucu tarafinda tutulmali, istemciye acilmamali.
- Zaman damgasi tokenleri yasal delil niteligindedir; DB yedeklemesi ve token arsivlemesi zorunludur.
- Periyodik audit (ornegin haftada bir) ile hash zinciri ve damga butunlugu otomatik kontrol edilmeli.

---

## 10. Veritabani Migration Ornegi (SQL)

```sql
-- Mevcut approvals tablosuna yeni alanlar eklenmesi
ALTER TABLE approvals
  ADD COLUMN IF NOT EXISTS timestamp_server VARCHAR(255),
  ADD COLUMN IF NOT EXISTS timestamp_date TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS timestamp_serial VARCHAR(64),
  ADD COLUMN IF NOT EXISTS timestamp_retry_count INTEGER DEFAULT 0,
  ADD COLUMN IF NOT EXISTS timestamp_error TEXT;

-- Batch log tablosu
CREATE TABLE IF NOT EXISTS timestamp_batch_logs (
  id SERIAL PRIMARY KEY,
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ,
  total_count INTEGER NOT NULL DEFAULT 0,
  success_count INTEGER NOT NULL DEFAULT 0,
  fail_count INTEGER NOT NULL DEFAULT 0,
  server_used VARCHAR(255),
  error_summary TEXT
);

-- Performans icin indeksler
CREATE INDEX IF NOT EXISTS idx_approvals_timestamp_status
  ON approvals (timestamp_status)
  WHERE timestamp_status IN ('pending', 'failed');

CREATE INDEX IF NOT EXISTS idx_approvals_timestamp_retry
  ON approvals (timestamp_retry_count)
  WHERE timestamp_status = 'failed' AND timestamp_retry_count < 5;
```

---

Powered by Solvena Yazilim A.S.
