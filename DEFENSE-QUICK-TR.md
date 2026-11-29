# Savunma için kısa çalışma notu

Metehan Güdücü — 273223008. 29 Kasım 2026.

Canlı uygulama: https://fip-club-events-273223008.austriaeast.cloudapp.azure.com

Bu metni ezberlemek yerine kendi cümlelerinle anlat. Çalışan uygulama ve test sonuçları, kişisel olarak her ayrıntıyı bildiğin anlamına gelmez. Anlamadığın dosyayı savunmadan önce açıp incele.

## Bir dakikalık İngilizce giriş

> My project is a university club events management system. Students can sign in using a local account or Google. They verify a university email address before using student features. They can discover events, register while places are available, join clubs and read announcements. Organizers can manage their own events and record attendance after an event starts. The application also recommends real upcoming events using Google Gemini, with a fallback if the provider fails. It runs on an Azure virtual machine with Docker and HTTPS. I tested automatic startup and data persistence after a real server reboot.

## Beş dakikalık gösterim sırası

1. Azure adresini aç, giriş yap ve korunmuş üniversite doğrulamasını göster. Şifre, kod, özel anahtar veya MCP token gösterme.
2. Etkinlikleri ara/filtrele; kendine ait gelecekteki etkinliğin yönetim düğmelerini göster. Geçmiş/dolu/iptal etkinliklerin neden kayıt kabul etmediğini açıkla.
3. FIP Coding Club ve üyelere açık duyurusunu göster. Kulübe üyelik ile etkinliğe kayıt farklıdır.
4. AI önerisi iste. Etkinlik başlığı/tarih/yer/boş kontenjan veritabanından, eşleşme gerekçesi modelden gelir. Hata olursa görünen fallback mesajını dürüstçe açıkla.
5. Manage attendance bölümünü aç. Gelecekteki etkinlikte yazma işlemi kapalıdır. Gerçek katılım olmadan kayıt üretme veya saati değiştirme; işaretleme/geri alma davranışını otomatik testle açıklayabilirsin.
6. GitHub CI sonucunu ve `/health` yanıtını göster. Azure yeniden başlatma testinde tüm tablo özetlerinin eşleştiğini anlat.

Savunma günü örnek etkinliğin hâlâ gelecekte olduğunu kontrol et. Kayıt/iptal gösterimi gerekiyorsa açıkça gösterim amacı taşıyan bir etkinlik kullan; iptal için en az 24 saat kalmalı. Silinmiş veya iptal edilmiş eski etkinliği gerçek geçmişi değiştirmek için düzeltme.

## Sık sorular — kısa İngilizce yanıtlar

| Soru | Kısa cevap |
| --- | --- |
| What problem does it solve? | It brings event discovery, registration, club announcements and organizer management into one university application. |
| Authentication vs authorization? | Authentication identifies the signed-in user. Authorization checks whether that user may perform an action, such as editing an event they own. |
| Why separate university verification? | Google sign-in identifies an account, but does not prove ownership of a university mailbox. Student features require separate email verification. |
| Where are the rules enforced? | Shared services enforce the rules. HTTP routes and MCP tools call the same services; hiding a button is not a security check. |
| How do you prevent overbooking? | A transaction checks the current event, duplicate registration and capacity before inserting. SQLite serializes writers, and a unique constraint prevents duplicate registrations. |
| What does BEGIN IMMEDIATE do? | It obtains the write transaction before the checks, so competing writes cannot both use the same last place. A failure rolls the transaction back. |
| Are passwords encrypted? | Passwords are hashed with bcrypt. They are not stored as plaintext or decrypted during login. |
| How are verification codes protected? | The account-bound codes are stored as HMAC hashes, expire after ten minutes and have attempt and request limits. Confirmed university proof is stored separately. |
| Can the AI invent an event? | Generated IDs must belong to the original candidate list and still be eligible when rechecked. Displayed event facts come from SQLite. |
| What if Gemini fails? | There is a three-second deadline and a deterministic upcoming-event fallback with a visible message. |
| Is private history sent to Gemini? | No. Optional past-registration matching runs locally after the provider response. Private history, membership and attendance records are not sent to Gemini. |
| Does a registration prove attendance? | No. Attendance is a separate organizer-recorded check-in. Not recorded does not mean absent. |
| How is MCP authenticated? | Project tools require a short-lived token issued by a signed-in verified session. Only its hash is stored; expiry, replacement, logout and revocation are checked. |
| Why Docker and Caddy? | Docker packages the application runtime. Caddy terminates HTTPS and forwards requests to the app on the Docker network. |
| What happens after a reboot? | Docker starts both services automatically. SQLite data remains on the persistent VM disk. In-memory login sessions are lost, so users sign in again. |
| What are the limitations? | It is a single-instance course project. It has no high availability, external push notifications or independent proof of physical attendance. Membership-based recommendation ranking is not implemented. |

## Gerçekte doğruladığımız kanıt

- Uygulama commit'i: `615956891bdce80e02310be0bc309c32153ca962`.
- CI: https://github.com/metehanguducu-hue/fip-club-events/actions/runs/46245853845
- 136 test; servislerde satır/dal/fonksiyon kapsamı %100. Genel kapsam: satır %96,84; dal %92,20; fonksiyon %97,32.
- Azure üzerinde HTTPS, giriş/korunmuş üniversite doğrulaması, etkinlikler, kulüp/duyuru ve öneri ekranı görüldü.
- Gerçek VM yeniden başlatmasından sonra 11 tablonun satır sayısı ve SHA-256 özeti aynı kaldı; uygulama/HTTPS servisi kendiliğinden açıldı.
- Azure'da yeni SMTP kodu gönderimi, gerçek MCP istemci çağrısı ve tam mobil/erişilebilirlik denetimi ayrıca doğrulanmış sayılmaz. Sadece doğruladığın işlemi gösterilmiş olarak anlat.

## Son prova

Notlara bakmadan şunları açıklayabilmelisin: kapasite yarışını nasıl engellediğin; Google girişi ile üniversite doğrulamasının farkı; model çıktısını neden yeniden doğruladığın; kayıt ile katılımın farkı; sunucu yeniden başladığında hangi verinin kaldığı. Sonra ilgili servis/repository dosyasındaki kodu göster.
