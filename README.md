# KamuSM Zaman Damgasi Web Uygulamasi

RFC 3161 uyumlu web tabanli zaman damgasi istemcisi. TUBiTAK BiLGEM Kamu Sertifikasyon Merkezi (KamuSM) Zaman Damgasi sunuculari ile entegre calisir.

Java MA3 API (v2.3.11.7) kimlik dogrulama protokolunun Node.js/TypeScript'e aktarilmis halidir. KamuSM'nin ozel ESYAReqEx kimlik dogrulama mekanizmasini tam olarak destekler.

---

## Ozellikler

- Dosya yukleme ile zaman damgasi alma (SHA-256 / SHA-512)
- Mevcut .zd dosyalarini dogrulama (TimeStampResp ve raw ContentInfo formatlari)
- Otomatik sunucu yedeklemesi (uretim ve test sunuculari arasinda gecis)
- Sunucu sagligi izleme paneli
- Detayli ASN.1 yapisi goruntuleme ve hata ayiklama loglari
- Responsive tasarim (mobil ve masaustu uyumlu)

## Teknik Detaylar

### Kimlik Dogrulama Protokolu

KamuSM standart HTTP Basic Auth kullanmaz. Ozel bir `identity` HTTP header'i uzerinden kimlik dogrulama yapar:

```
POST / HTTP/1.1
Host: zd.kamusm.gov.tr
Content-Type: application/timestamp-query
User-Agent: UEKAE TSS Client
identity: <hex-encoded ESYAReqEx>
```

ESYAReqEx ASN.1 yapisi:

```
ESYAReqEx ::= SEQUENCE {
    userid                   INTEGER,
    salt                     OCTET STRING (8 byte),
    iterationCount           INTEGER (100),
    iv                       OCTET STRING (16 byte),
    encryptedMessageImprint  OCTET STRING
}
```

Sifreleme adimlari:

1. PBKDF2-HMAC-SHA256 ile musteri sifresinden AES anahtari turetilir (salt: 8 byte, iterasyon: 100, anahtar: 32 byte)
2. Dosya hash'i AES-256-CBC ile sifrelenir (IV: 16 rastgele byte)
3. ESYAReqEx yapisi DER formatinda kodlanir ve hex string'e donusturulur

### Sunucular

| Sunucu | Adres | Aciklama |
|--------|-------|----------|
| Uretim | `http://zd.kamusm.gov.tr` | Nitelikli zaman damgasi (5070 sayili kanun uyumlu) |
| Test | `http://tzd.kamusm.gov.tr` | Test ortami |

### Teknoloji Yigini

| Katman | Teknoloji |
|--------|-----------|
| Framework | Next.js 16 (App Router, Turbopack) |
| Dil | TypeScript 5 |
| Stil | Tailwind CSS 4 |
| ASN.1 | asn1-ts (BER/DER kodlama ve cozumleme) |
| Sifreleme | Node.js crypto (PBKDF2, AES-256-CBC) |
| Protokol | RFC 3161 Time-Stamp Protocol |

---

## Kurulum

### Gereksinimler

- Node.js 18 veya uzeri
- npm 9 veya uzeri
- KamuSM zaman damgasi hesabi (musteri numarasi ve sifre)

### 1. Bagimliliklari Yukleyin

```bash
cd timestamp-web
npm install
```

### 2. Ortam Degiskenlerini Yapilandirin

`.env.example` dosyasini `.env.local` olarak kopyalayin ve KamuSM hesap bilgilerinizi girin:

```bash
cp .env.example .env.local
```

`.env.local` dosyasini duzenleyin:

```
ZAMANE_TSS_ADDRESS=http://zd.kamusm.gov.tr
ZAMANE_TSS_ADDRESS_FALLBACK=http://tzd.kamusm.gov.tr
ZAMANE_HASH_ALGORITHM=SHA-256
ZAMANE_CUSTOMER_NO=<musteri_numaraniz>
ZAMANE_CUSTOMER_PASSWORD=<sifreniz>
```

KamuSM test hesabi almak icin `bilgi@kamusm.gov.tr` adresine e-posta gonderin.
Telefon destegi: 444 5 576 / 0850 460 55 76

### 3. Gelistirme Sunucusunu Baslatin

```bash
npm run dev
```

Uygulama `http://localhost:3000` adresinde calisir.

### 4. Uretim Derlemesi

```bash
npm run build
npm start
```

---

## Proje Yapisi

```
timestamp-web/
  src/
    app/
      page.tsx                          Ana sayfa
      layout.tsx                        Sayfa duzeni ve metadata
      api/
        timestamp/
          route.ts                      Zaman damgasi alma API'si
          validate/
            route.ts                    Zaman damgasi dogrulama API'si
        health/
          route.ts                      Sunucu sagligi kontrol API'si
    components/
      HeroSection.tsx                   Baslik ve tanitim alani
      TabSwitcher.tsx                   Damgala/Dogrula sekme gecisi
      FileUploader.tsx                  Dosya surukle-birak yukleme alani
      TimestampResult.tsx               Damgalama sonucu gorunumu
      ValidationPanel.tsx               Dogrulama paneli ve ASN.1 detaylari
      InfoCard.tsx                      Sunucu durumu ve bilgi karti
    lib/
      timestamp.ts                      TSA istemci (ESYAReqEx, RFC 3161)
      api-client.ts                     Frontend API istemcisi
      hash.ts                           Istemci tarafi hash hesaplama
  .env.local                            Ortam degiskenleri (gizli)
  .env.example                          Ornek ortam degiskenleri
```

## API Referansi

### POST /api/timestamp

Dosya veya hash icin zaman damgasi talep eder.

**Dosya yukleme:**

```bash
curl -X POST http://localhost:3000/api/timestamp \
  -F "file=@belge.pdf"
```

**Hash gonderme:**

```bash
curl -X POST http://localhost:3000/api/timestamp \
  -H "Content-Type: application/json" \
  -d '{"hash": "<sha256-hex>"}'
```

**Basarili yanit:**

```json
{
  "success": true,
  "timestamp": "<base64-encoded-token>",
  "fileName": "belge.pdf",
  "hashHex": "abc123...",
  "algorithm": "SHA-256",
  "serverUsed": "http://zd.kamusm.gov.tr"
}
```

### POST /api/timestamp/validate

Mevcut bir zaman damgasi tokenini (.zd dosyasi) dogrular.

```bash
curl -X POST http://localhost:3000/api/timestamp/validate \
  -H "Content-Type: application/json" \
  -d '{"timestamp": "<base64-encoded-token>"}'
```

### GET /api/health

KamuSM sunucularinin erisim durumunu kontrol eder.

```bash
curl http://localhost:3000/api/health
```

---

## Java MA3 API Karsilastirmasi

| Ozellik | Java (MA3 API) | Web (Bu Proje) |
|---------|----------------|-----------------|
| TSSettings | `new TSSettings(url, id, pass, alg)` | `.env.local` ortam degiskenleri |
| Kimlik dogrulama | ESYAReqEx (otomatik) | ESYAReqEx (reverse-engineered) |
| ASN.1 kodlama | `com.objsys.asn1j` | `asn1-ts` (DER/BER) |
| Sifreleme | `CipherUtil.encrypt(PBE_AES256_SHA256)` | `crypto.pbkdf2Sync` + `aes-256-cbc` |
| HTTP istemci | `java.net.HttpURLConnection` | Node.js `http/https` modulleri |
| Kullanim | Kutuphane (JAR) | Web uygulamasi + REST API |

---

## Lisans

Bu proje KamuSM MA3 API orneklerinden turetilmistir. KamuSM zaman damgasi hizmeti kullanim kosullari icin:
https://kamusm.bilgem.tubitak.gov.tr

---

Powered by Solvena Yazilim A.S.
