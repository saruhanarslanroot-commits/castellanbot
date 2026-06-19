# Discord Guard Bot

Discord sunucuları için gelişmiş koruma, aktivite takibi, reklam engelleme ve otomatik rol yönetimi botu.

## Özellikler

### 🛡 Guard Sistemi
- Audit log izleme ile sunucu koruması
- Yetkisiz bot ekleme, kanal/rol silme/değiştirme engelleme
- Whitelist sistemi
- Otomatik ceza (ban / rol alma)

### 🎤 Ses Takibi
- Ses kanalı giriş/çıkış takibi
- Kullanıcı bazında ses istatistikleri
- Anlık oturum yönetimi

### ⏱ Inaktivite Takibi (YENİ)
- Kullanıcıların son aktivitelerini (mesaj, ses, tepki) Supabase'de kayıt altına alır
- **4 gün** boyunca hiçbir aktivite yapmayan üyeleri tespit eder
- Inaktif üyelerin tüm rollerini alır (bot rolleri ve @everyone hariç)
- **1479247419735675023** ID'li rolü (inactive rolü) verir
- Varsayılan silinecek roller: `1509214116613586964`, `1479248277290619128`
- Tüm işlemler Supabase'e kaydedilir, veri kaybı olmaz
- **Tüm tarih/saat işlemleri İstanbul (Europe/Istanbul) saat dilimine göre yapılır**
- Her 24 saatte bir kontrol yapar

### 🚫 Anti-Reklam (YENİ)
- Yönetici yetkisi OLMAYAN kullanıcıların `discord.gg/`, `discord.com/invite/`, vb. linkler atmasını engeller
- Reklam içeren mesajları otomatik siler
- Kullanıcıya uyarı mesajı gönderir (5 saniye sonra silinir)
- Bot owner ve guard adminleri etkilenmez
- ** ve __ gibi biçimlendirme karakterlerini temizleyerek link kontrolü yapar
- Embed içindeki linkleri de kontrol eder

### 📊 Bot Durum Raporu (YENİ)
- Her **12 saatte bir** belirtilen kullanıcılara özel mesaj olarak embed rapor gönderir
- Rapor içeriği:
  - ⏱ Uptime süresi
  - 📡 Anlık ping ve bağlantı durumu
  - 📊 Sunucu sayısı, toplam üye, komut sayısı
  - 💾 RAM kullanımı (MB/GB ve yüzde)
  - 🖥 CPU modeli ve çekirdek sayısı
  - 🛠 Platform, Node.js sürümü, Discord.js sürümü
  - ⚠️ Son 12 saatteki hata/uyarı sayısı
  - 🌐 Hostname ve IP adresi
  - 📅 Rapor tarihi (İstanbul saat dilimi)
- Rapor alıcıları: `578816597054193664`, `1313475119716368485`

## 📁 GitHub'a Gönderilmesi Gereken Dosyalar

Railway'e deploy etmek için aşağıdaki dosyaları GitHub reposuna gönderin:

```
.env.example          # Ortam değişkenleri şablonu
.gitignore            # Git ignore dosyası
package.json          # Bağımlılıklar ve scriptler
package-lock.json     # Kilitli bağımlılıklar
railway.toml          # Railway yapılandırması
src/                  # Tüm kaynak kodları (klasör)
database/schema.sql   # Supabase veritabanı şeması
```

## 🚀 Railway'e Deploy Etme

### 1. GitHub'a Yükleme
```bash
git init
git add .
git commit -m "Initial commit"
git branch -M main
git remote add origin https://github.com/KULLANICI_ADIN/REPO_ADI.git
git push -u origin main
```

### 2. Railway'de Proje Oluşturma
1. [Railway Dashboard](https://railway.com/dashboard)'a gidin
2. **New Project** > **Deploy from GitHub repo** seçin
3. GitHub reposunu seçin
4. **Deploy** butonuna tıklayın

### 3. Ortam Değişkenlerini Ayarlama
Railway'de proje ayarlarından **Variables** bölümüne gidin ve şunları ekleyin:

| Variable | Açıklama |
|----------|----------|
| `DISCORD_TOKEN` | Discord bot token'ı |
| `DISCORD_CLIENT_ID` | Discord bot client ID |
| `SUPABASE_URL` | Supabase proje URL'i |
| `SUPABASE_KEY` | Supabase anon/secret key |
| `BOT_OWNER_ID` | Bot owner Discord ID (578816597054193664) |
| `GUARD_ADMIN_IDS` | Guard admin ID'leri (virgülle ayırın) |

### 4. Supabase Veritabanı
1. [Supabase](https://supabase.com)'de proje oluşturun
2. **SQL Editor** bölümüne gidin
3. `database/schema.sql` dosyasının tamamını kopyalayıp çalıştırın
4. Bu işlem, inactivity takibi için gerekli tüm tabloları oluşturacaktır

## Bot Yetkileri (Discord Developer Portal)

Bot'un aşağıdaki intent'lere ihtiyacı vardır:
- ✅ Presence Intent
- ✅ Server Members Intent
- ✅ Message Content Intent

**Bot Invite Linki için gerekli izinler:**
- `Manage Roles` (Rol yönetimi - inactivity için)
- `Manage Messages` (Mesaj silme - anti-reklam için)
- `View Audit Log` (Guard sistemi için)
- `Send Messages`, `Read Message History`
- `Connect`, `Speak` (Voice takibi için)
- `Ban Members` (Guard cezaları için)

## 🛠 Teknik Detaylar

- **Node.js**: >= 18.0.0
- **Discord.js**: v14
- **Veritabanı**: Supabase (PostgreSQL)
- **Canvas**: @napi-rs/canvas (guard log kartları için)
- **Hosting**: Railway
- **Saat Dilimi**: 🇹🇷 Tüm tarih/saat işlemleri **İstanbul (Europe/Istanbul)** saat dilimine göre yapılır

## Inactivity Süresi Değiştirme

Varsayılan **4 gün**. Değiştirmek için:
1. Supabase'de `inactivity_settings` tablosunda `inactivity_days` sütununu güncelleyin
2. Veya `src/services/activityTracker.js` dosyasında `INACTIVITY_THRESHOLD_MS` sabitini değiştirin

## İletişim

Bot owner: 578816597054193664
