# Akun Test Lumina (Multi Login)
 
Sumber kebenaran: **TCMS › Test Users** (sejak 21 Des 2026, menggantikan `test-data/users.json`). Isinya: daftar user, cara login, awalan env, user default, dan per environment (QA/UAT) **ID credential Jenkins**, full name, dan home path. **Tidak ada password atau login key di TCMS maupun di repo.** Aturan pemakaian: `docs/AUTOMATION_RULES_TCMS.md` Section 13.10. Dokumen ini adalah daftar akun yang perlu dibuat di Lumina, untuk diteruskan ke admin Lumina. Diperbarui 21 Des 2026.
 
## Cara kerjanya
 
| Tempat | Dari mana daftar user | Dari mana kredensial |
|---|---|---|
| Jenkins | TCMS mengirim daftar user untuk environment run itu di parameter `TCMS_USERS`. Pipeline menulisnya ke `.tcms/users.json` dan mengisi `USERS_FILE` | Credential Jenkins dengan ID yang ditulis di TCMS, diikat dinamis: SSO → `{ENV}_USER`/`{ENV}_PASS`, key → `{ENV}_LOGIN_KEY` |
| Laptop QA | `node tools/pull-users.mjs [qa\|uat]` mengambil daftar dari TCMS (`TCMS_URL` di `.env`) ke `.tcms/users.json` (tidak di-commit) | `.env` lokal. Script mencetak variabel yang belum diisi |
 
- Format file sama seperti `users.json` lama (`default`, `users.{nama}.login/env/description`), jadi `src/core/users.ts` dan spec tidak berubah (`asUser("readonly")`).
- File dari TCMS punya kunci tambahan (`$comment`, `environment`, `env`, `accounts`) yang diabaikan oleh `users.ts`.
- User tanpa credential untuk environment itu tetap ada di daftar, tapi login-nya di-skip dan test yang memakainya berakhir **Blocked** (bukan Fail).
- User default wajib punya credential untuk environment run. Kalau tidak, TCMS menolak run sebelum apa pun disimpan.
 
## Prinsip
 
- Permission Lumina diatur per **menu** dan **aksi** (Read, Create, Update, Delete), lewat role. Satu user bisa punya beberapa role.
- Setiap akun di bawah memegang aksinya di **semua menu yang diuji** (Area Masters, Storage Locations, Digi Tag Masters, Bin Masters, Rack Masters, Production Line Masters, ...), supaya satu akun dipakai untuk semua menu. Pengecualian: `noread`.
- Akun test login lewat **SSO**. Satu akun SSO = satu sesi: akun Jenkins dan akun yang dipakai QA di laptop harus berbeda, atau tidak dijalankan bersamaan. Akun QA dan UAT diisi terpisah di TCMS.
- Full name diisi persis seperti di "Welcome, {Full_Name}!". Login memakainya untuk memastikan akun yang benar, dan test Data Outdated memakainya untuk mengecek nama user di pesan.
- Setiap akun sebaiknya di-assign **minimal 2 server** (termasuk `SERVER_NAME`, mis. `dev2`), agar halaman Welcome muncul. Akun yang tidak di-assign ke `SERVER_NAME` gagal login di langkah pilih server.
 
## Daftar akun
 
Kolom "User" = nama di TCMS › Test Users. ID credential QA di bawah sudah diisi di TCMS (migrasi `005`); yang lain belum.
 
| User | Login | Permission di menu yang diuji | Credential Jenkins (QA) | Dipakai oleh |
|---|---|---|---|---|
| `admin` (default) | key | Semua aksi. **Sementara:** akun operator dengan akses admin | `lumina-qa-admin-key` (Secret text) | Semua test (`page`), setup & cleanup data, langkah kontrol test otorisasi |
| `admin2` | sso | Read, Create, Update, Delete. **Akun berbeda** dari `admin`, nama lengkap berbeda | `lumina-qa-admin2` | "User lain" menghapus / mengubah / menonaktifkan / mengaktifkan (semua menu, Section 13.10.6) |
| `readonly` | sso | Read saja | `lumina-qa-readonly` | Tombol tersembunyi (semua menu) |
| `noread` | sso | **Tidak ada** akses di menu mana pun yang diuji. **Read di satu menu lain** di modul Master Data yang **tidak** diuji (menu "home"-nya). Home path diisi di TCMS | `lumina-qa-noread` | Menu tersembunyi (semua menu) |
| `createOnly` | sso | Read + Create | belum | QA-041a (hanya New tampil) |
| `updateOnly` | sso | Read + Update | belum | QA-041b (hanya Edit tampil) |
| `deleteOnly` | sso | Read + Delete | belum | QA-041c (hanya Delete tampil) |
| `importOnly` | sso | **Tidak** di grup Superuser. Read + **Import** di Master Plants saja (15 Des 2026) | belum | TC-MOM0001-094 (import tanpa grup Superuser) |
| `operator` | key | Role operator saja | belum | Belum dipakai (menu shop floor) |
 
Cadangan saat SSO down (`SSO_DOWN=true`): isi "Login key credential ID" di TCMS untuk akun SSO (Secret text), atau `{ENV}_LOGIN_KEY` di `.env` lokal.
 
## Menambah atau mengubah akun
 
1. **Jenkins** › Manage Jenkins › Credentials: buat credential baru. SSO = *Username with password*, key = *Secret text*. Contoh ID `lumina-qa-qc-approver`.
2. **TCMS › Test Users › New user**: nama (yang dipakai spec), login, awalan env (otomatis dari nama, mis. `QC_APPROVER`), deskripsi, lalu per environment: ID credential, full name, home path.
3. **Dokumen ini**: satu baris di tabel di atas, agar admin Lumina tahu permission akun itu.
4. Spec memakainya dengan `asUser("qcApprover")`. Tidak ada perubahan TypeScript, pipeline, atau file JSON.
 
- Mengganti akun di balik nama yang sama: buat credential baru di Jenkins, lalu ganti ID-nya di TCMS. Spec tidak berubah.
- Pindah cara login (contoh `admin` ke SSO): ubah Login di TCMS dan ganti credential-nya (*Username with password*).
- **Mengganti nama** user di TCMS memutus spec yang memanggil nama lama (TCMS memperingatkan). **Mengganti awalan env** mengubah nama variabel di `.env` lokal.
- Laptop: jalankan lagi `node tools/pull-users.mjs` setelah user diubah di TCMS.
 
### Kenapa `noread` butuh menu "home"
 
`noread` tidak boleh punya Read di menu yang diuji (termasuk Storage Locations, karena MOM-113 juga punya TC "menu tersembunyi"). Tanpa satu menu yang bisa dibuka, user itu hanya mendapat "Page Not Found" dan tidak bisa membuka burger menu modul Master Data. Jadi beri Read di **satu** menu Master Data yang tidak diotomasi (pilih bersama admin Lumina), lalu isi path-nya sebagai **Home path** `noread` di TCMS (lokal: `NOREAD_HOME_PATH`). Jika menu itu kelak diotomasi dan punya TC "menu tersembunyi", ganti home-nya.
 
## Prioritas
 
1. `admin2` dan `readonly`: membuka TC FSD "user lain" dan "Read only" di semua menu.
2. `noread` + home path: TC "menu tersembunyi".
3. `createOnly`, `updateOnly`, `deleteOnly`: Additional QA Recommendation (tidak ada di FSD Section 9). Boleh menyusul.
 
## `.env` lokal (contoh)
 
```
TCMS_URL=http://<server-tcms>:3000
TCMS_ENV=qa
SERVER_NAME=dev2
ADMIN_LOGIN_KEY=<key>
ADMIN_FULL_NAME=<nama>
ADMIN2_USER=<user>
ADMIN2_PASS=<password>
READONLY_USER=<user>
READONLY_PASS=<password>
NOREAD_USER=<user>
NOREAD_PASS=<password>
NOREAD_HOME_PATH=/master-data/<grup>/<menu>
```
 
Lalu `node tools/pull-users.mjs`. `.tcms/` dan `.env` ada di `.gitignore`.
 
## Asumsi yang perlu dicek
 
- Tidak butuh plugin tambahan: `TCMS_USERS` dibaca dengan `node` (sudah ada di agent untuk Playwright). ID credential yang ditulis di TCMS tapi tidak ada di Jenkins menghentikan build di stage Run tests dengan ID itu di log.
- Burger menu: grup yang tidak punya menu untuk user tidak ditampilkan; grup yang ditampilkan punya minimal satu item. `AccessPage.expectMenuShown` bergantung pada ini.
- Delete di list: untuk user tanpa Delete, dicek tanpa mencentang baris. Jika Lumina baru menampilkan Delete setelah baris dicentang, langkah itu dicek manual (annotation `partial`).
- Menu yang tampil tapi disabled (`aria-disabled`) dihitung **tampil**: test "menu tersembunyi" gagal, dan itu temuan terhadap FSD 8.2.