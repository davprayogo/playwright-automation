# Lumina Playwright Automation
 
E2E automation (Playwright + TypeScript) untuk menu Lumina (MOM/WMS), dibangun dari **Section 9 feature FSD** dan dijalankan oleh **TCMS** lewat Jenkins (FSD ZSN_ETCMS001).
 
Aturan lengkap: [`docs/AUTOMATION_RULES.md`](docs/AUTOMATION_RULES.md) (Page Object, locator, assertion, evidence) dan [`docs/AUTOMATION_RULES_TCMS.md`](docs/AUTOMATION_RULES_TCMS.md) (data set, tag TC, fase, reporter). README ini hanya peta project dan cara menjalankan.
 
> **Status migrasi (24 Nov 2026):** selesai di project. Di repository, `table-helper.ts` masih perlu dipindah manual ke `src/core/` (file itu tidak ada di project). Riwayat perpindahan: [Migrasi dari struktur lama](#migrasi-dari-struktur-lama).
>
> **Multi login:** login per user, lihat [Login dan multi user](#login-dan-multi-user). Sejak 21 Des 2026 daftar user disimpan di **TCMS › Test Users**, bukan di repository. `SessionPage.ts` ada di repository, tidak di project.
 
## Struktur folder
 
Prinsip: **satu menu = satu folder** di `src/menus/`. Page Object, tipe data, dan adapter TCMS sebuah menu ada di folder yang sama. Kode bersama ada di `src/core/`, integrasi TCMS di `src/tcms/` (tidak tahu menu apa pun), dokumen di `docs/`.
 
```
automations/
├── docs/                                  # semua dokumen, terpisah dari kode
│   ├── AUTOMATION_RULES.md
│   ├── AUTOMATION_RULES_TCMS.md
│   ├── TEST_USERS.md                      # akun test yang harus dibuat di Lumina
│   └── plan/                              # gap review (FSD TCMS: lihat catatan migrasi)
├── src/
│   ├── core/                              # dipakai semua menu
│   │   ├── BasePage.ts                    # aksi & assertion umum Lumina
│   │   ├── constants.ts                   # STD_MESSAGES, STD_DIALOGS, deleteConfirmMessage, ...
│   │   ├── table-helper.ts                # klik / centang baris berdasarkan nilai kolom
│   │   ├── users.ts                       # membaca file user dari TCMS, kredensial dari env
│   │   ├── AccessPage.ts                  # menu & tombol tampil / tersembunyi per user (otorisasi)
│   │   ├── LoginPage.ts                   # login SSO / Operator Login Key, sampai "All Modules"
│   │   └── SessionPage.ts                 # pilih server / module
│   ├── tcms/                              # integrasi TCMS (FSD ZSN_ETCMS001 Section 8.9)
│   │   ├── fixtures.ts                    # `test` + fixture `data` (setup / test / cleanup) + `asUser`
│   │   ├── dataProvider.ts                # data.get("DS-..."), created, deactivate, remove, cleanup by record no
│   │   ├── adapter.ts                     # kontrak MenuAdapter, FieldSpec, toModel()
│   │   ├── RecordPage.ts                  # buka / hapus / nonaktifkan record by nomor record (menu apa pun)
│   │   ├── registry.ts                    # daftar adapter menu: 1 baris per menu
│   │   ├── runSetup.ts                    # tipe & loader run-setup.json (RUN_SETUP_FILE)
│   │   ├── reporter.ts                    # custom reporter -> results.json untuk TCMS
│   │   └── errors.ts                      # SetupError / requireData -> hasil Blocked
│   ├── utils/
│   │   ├── screenshot.ts                  # attachScreenshot(): evidence di akhir setiap test
│   │   ├── network.ts                     # failApi(): simulasi server error
│   │   └── import-file.ts                 # file import dari template Lumina (SheetJS)
│   └── menus/                             # 1 folder = 1 menu (contoh; daftar lengkap: src/tcms/registry.ts)
│       ├── area-masters/
│       │   ├── AreaMastersPage.ts         # Page Object, extend BasePage
│       │   ├── area-master.data.ts        # tipe data input (FSD 7.5.2)
│       │   └── area-master.tcms.ts        # adapter TCMS: label Section 9.1 -> field, create
│       ├── storage-locations/
│       │   ├── StorageLocationsPage.ts
│       │   ├── storage-location.data.ts
│       │   └── storage-location.tcms.ts
│       ├── process-masters/
│       │   ├── ProcessMastersPage.ts
│       │   ├── process-master.data.ts
│       │   └── process-master.tcms.ts
│       └── production-line-masters/
│           ├── ProductionLineMastersPage.ts
│           ├── production-line-master.data.ts
│           └── production-line-master.tcms.ts
├── tests/                                 # 1 menu = 1 spec (rules 1.1), datar (contoh)
│   ├── auth.setup.ts                      # setup project: login setiap user sekali -> .auth/{user}.json
│   ├── area-masters.spec.ts               # format TCMS (data.get, @TC-MOM98-xxx)
│   └── production-line-masters.spec.ts    # format TCMS (data.get, @TC-MOM99-xxx)
├── test-data/
│   ├── data-sets/                         # katalog data set per menu (usulan Section 9.1 jika FSD belum punya)
│   │   └── MOM-98 Area Masters - Data Set.md
│   └── run-setup/                         # contoh run setup (sample statis) dan hasil generator (local.json)
│       ├── mom98.sample.json
│       └── mom99.sample.json
├── tools/
│   ├── generate-run-setup.mjs             # SEMENTARA: pengganti API test-data TCMS, nilai baru setiap generate
│   ├── pull-users.mjs                     # ambil daftar user dari TCMS ke .tcms/users.json (laptop)
│   └── test-users.mjs                     # cek / tulis annotation `users` dari asUser()
├── jenkins/
│   └── tcms-pipeline.groovy               # pipeline job TCMS
├── .tcms/                                 # users.json dari TCMS, WAJIB di .gitignore
├── .auth/                                 # sesi login per user (dibuat auth.setup), WAJIB di .gitignore
├── README.md
├── playwright.config.ts
├── tsconfig.json
└── package.json
```
 
### Isi per folder menu
 
| File | Isi | Aturan |
|---|---|---|
| `{MenuName}Page.ts` | Page Object: `readonly path`, locator `{prefix}-{field}-input`, `DETAIL_TITLE_FIELD`, `DETAIL_LABELS`, alur create/update/delete, wrapper assertion | Rules 1–10 |
| `{menu}.data.ts` | `interface` data input; Required = Yes → wajib, No → `?` | Rules 3 |
| `{menu}.tcms.ts` | `export const adapter: MenuAdapter`: `menu` (persis kolom Menu Section 9.1), `path`, `titleLabel`, `detailLabels`, `listKeyFields`, mapping label → field, `create` | TCMS 13.7 |
 
Nama folder = nama menu kebab-case, sama dengan nama file spec di `tests/`. Contoh: menu *Production Line Masters* → `src/menus/production-line-masters/` dan `tests/production-line-masters.spec.ts`.
 
### Alias import (`tsconfig.json`)
 
```json
"paths": {
  "@core/*":  ["src/core/*"],
  "@tcms/*":  ["src/tcms/*"],
  "@menus/*": ["src/menus/*"],
  "@utils/*": ["src/utils/*"]
}
```
 
```typescript
import { BasePage } from "@core/BasePage";
import { STD_MESSAGES, deleteConfirmMessage } from "@core/constants";
import { ProductionLineMastersPage } from "@menus/production-line-masters/ProductionLineMastersPage";
import type { ProductionLineMaster } from "@menus/production-line-masters/production-line-master.data";
import { test } from "@tcms/fixtures";
import { attachScreenshot } from "@utils/screenshot";
```
 
Selalu import lewat alias, bukan path relatif (`../../`), agar memindahkan file tidak merusak import lain.
 
### Konvensi utama
 
| Hal | Aturan | Rules |
|---|---|---|
| Page Object | `src/menus/{menu}/{MenuName}Page.ts`, extend `BasePage`, `readonly path` = route aktual (kebab-case) | 1, 2, 5 |
| Kode bersama | Function yang dipakai >1 menu pindah ke `src/core/BasePage.ts`; konstanta pesan ke `src/core/constants.ts` | 5 |
| Spec | `tests/{menu}.spec.ts`, **satu file per menu**, positive + negative bercampur, urut FSD Section 9 lalu TC ID. Tidak ada folder/file per tipe test | 1.1 |
| Locator | `getByTestId` (`testIdAttribute: "id"`), input `{prefix}-{field}-input` | 4 |
| Field | Hanya dari FSD Section 7.5; beda dengan UI dicatat sebagai temuan | 3 |
| Evidence | Baris terakhir setiap test: `attachScreenshot(page, testInfo, "{Menu} - {TC ID} ...")` | 11 |
| Data (spec TCMS) | Hanya `data.get("DS-...")`; tanpa `uid()` / `Date.now()` | TCMS 13.3 |
| User lain | `asUser("readonly")`; spec tidak login sendiri, kredensial tidak pernah di kode | — |
| `src/tcms/` | Tidak boleh import dari `src/menus/` kecuali `registry.ts` | — |
 
## Tag
 
| Tag | Arti | Contoh |
|---|---|---|
| `@positive` / `@negative` | Kolom Type di FSD Section 9 | `--grep @negative` |
| `@TC-{JIRA}-{nnn}` | ID test case; TCMS menjalankan test berdasarkan tag ini | `--grep "@TC-MOM99-007\|@TC-MOM99-017"` |
| `@QA-{JIRA}-{nnn}` | Additional QA Recommendation (bukan TC di FSD); hanya jalan dari run setup lokal | `--grep @QA-MOM98-010a` |
| annotation `users` | User lain yang dipakai test lewat `asUser()` (rules TCMS 13.10.7) | `{ type: "users", description: "readonly" }` |
 
Tidak ada tag `@crud` / `@sanity` / `@seed`. Pemilihan test memakai tag di atas, bukan folder.
 
## Mulai
 
```bash
npm install
npx playwright install chromium
cp .env.example .env      # isi BASE_URL, SERVER_NAME, TCMS_URL dan kredensial user test (lihat Login dan multi user)
node tools/pull-users.mjs # daftar user dari TCMS -> .tcms/users.json; mencetak variabel .env yang belum diisi
```
 
Login: setup project `tests/auth.setup.ts` login setiap user sekali dan menyimpan sesinya ke `.auth/{user}.json`. Spec tidak login sendiri.
 
## Login dan multi user
 
### Aturan
 
- **Role (permission) diatur per user** di Lumina, bukan oleh cara login.
- **Login SSO: satu sesi per akun** (dialog "Sign In and End Other Session"). Dua run dengan akun SSO yang sama (dua build Jenkins, atau Jenkins dan laptop) saling mengakhiri sesi, test gagal acak.
- **Login Operator Login Key: boleh banyak sesi bersamaan.**
- **Build Jenkins berjalan satu per satu** (`disableConcurrentBuilds()` di pipeline), karena sebagian user memakai SSO. Jenkins dan laptop tetap bisa bentrok jika memakai akun SSO yang sama.
- **SSO down:** set `SSO_DOWN=true`. User SSO lalu login dengan Operator Login Key cadangannya (`{ENV}_LOGIN_KEY`). Tidak otomatis: fallback diam-diam menyembunyikan bahwa SSO mati dan mengubah jalur login tanpa diketahui.
- **Kredensial hanya dari env** (`.env` lokal yang tidak di-commit, credential Jenkins di CI). Key atau password yang pernah tertulis di kode atau ter-commit harus diganti di Lumina.
- Akun test SSO sebaiknya di-assign **minimal 2 server**, agar halaman "Welcome, {Full_Name}!" muncul dan nama user bisa dicek (user dengan 1 server kemungkinan langsung masuk tanpa halaman itu).
 
### Keputusan sementara: user default = akun operator dengan akses admin (10 Des 2026)
 
User default (`admin`, dipakai `page` di semua spec) adalah **akun operator yang diberi akses admin**, login dengan **Operator Login Key**. Alasan awalnya agar build Jenkins bisa paralel; pipeline sekarang menjalankan build satu per satu, jadi alasan itu tidak berlaku lagi dan keputusan ini bisa ditinjau ulang.
 
Risiko yang diterima:
 
- Operator Login Key adalah kredensial **tanpa password** yang sekarang punya **hak admin**. Simpan hanya di Jenkins credentials / `.env` lokal, dan ganti segera jika bocor (key lama yang sempat tertulis di `auth.setup.ts` harus diganti).
- Test berjalan dengan kombinasi role yang tidak dimiliki user nyata: masalah konfigurasi permission role admin asli tidak tertangkap.
 
Target berikutnya: user default SSO admin. Caranya: ubah Login `admin` ke SSO di TCMS › Test Users dan ganti credential Jenkins-nya ke *Username with password*. Di laptop: jalankan lagi `node tools/pull-users.mjs`, lalu isi `ADMIN_USER` / `ADMIN_PASS` di `.env`.
 
### Alur login (`LoginPage.login`)
 
1. SSO (Keycloak) atau Operator Login Key.
2. Jika muncul "Sign In and End Other Session": konfirmasi.
3. Jika muncul "Welcome, {Full_Name}!": cek nama = `{ENV}_FULL_NAME` (jika diisi), pilih server `SERVER_NAME`.
4. Login selesai **hanya** jika "All Modules" tampil. Tidak ada error yang ditelan: login yang gagal berhenti di langkah yang tidak muncul.
 
### Daftar user (TCMS › Test Users)
 
Daftar user, cara login, awalan env, dan ID credential Jenkins disimpan di **TCMS › Test Users**. `src/core/users.ts` hanya membaca dan memvalidasi file dari TCMS:
 
| Tempat | File user | Kredensial |
|---|---|---|
| Jenkins | Dikirim TCMS lewat parameter `TCMS_USERS`; pipeline menulis `.tcms/users.json` dan mengisi `USERS_FILE` | Credential Jenkins, diikat dari ID yang ditulis di TCMS |
| Laptop | `node tools/pull-users.mjs [qa\|uat]` menulis `.tcms/users.json` | `.env` lokal |
 
- Daftar akun, permission, dan langkah menambah atau mengubah user: [`docs/TEST_USERS.md`](docs/TEST_USERS.md). Tidak ada perubahan TypeScript atau pipeline.
- Aturan pemakaian di spec: [`docs/AUTOMATION_RULES_TCMS.md`](docs/AUTOMATION_RULES_TCMS.md) Section 13.10.
 
Hasil setup per user:
 
- **Default user (`admin`)** gagal login atau kredensialnya kosong: setup gagal, tidak ada spec yang jalan.
- **User lain** kredensialnya kosong atau gagal login: run tetap jalan. Alasannya ditulis ke `.auth/{user}.error`; hanya test yang memanggil `asUser(user)` yang berakhir **Blocked** dengan alasan itu.
- Sesi lama selalu dihapus dulu, jadi test tidak pernah memakai sesi run sebelumnya.
 
### Memakai user lain di test
 
```typescript
test("TC-MOM189-035 Buttons are hidden for a Read only user",
  { tag: ["@negative", "@TC-MOM189-035"],
    annotation: { type: "users", description: "readonly" } },
  async ({ data, asUser }, testInfo) => {
    const page = await asUser("readonly");           // context sendiri, sesi readonly
    const dtPage = new DigiTagMastersPage(page);
    await dtPage.open();
    // ... assertion
    await attachScreenshot(page, testInfo, "Digi Tag Masters - TC-MOM189-035 List view (Read only)");
  });
```
 
- User yang dipanggil `asUser()` wajib tercantum di annotation `users`; jika tidak, test gagal. Cek dengan `node tools/test-users.mjs --check`.
- `page` tetap user default. Data provider (setup dan cleanup) selalu memakai `page`.
- Video dan screenshot-on-failure dari config hanya untuk `page`: evidence page `asUser` ambil dengan `attachScreenshot`.
- "Another user" yang memang harus user berbeda (mis. nama user di pesan "Data Outdated") memakai `asUser`, bukan `page.context().newPage()`.
 
### `playwright.config.ts`
 
```typescript
import { defineConfig } from "@playwright/test";
import "dotenv/config";
import { DEFAULT_USER, authFile } from "./src/core/users";
 
export default defineConfig({
  testDir: "./tests",
  use: {
    baseURL: process.env.BASE_URL,
    testIdAttribute: "id",
    screenshot: "only-on-failure",
    trace: "on",
    video: "on",
  },
  projects: [
    { name: "setup", testMatch: /auth\.setup\.ts/, timeout: 120_000, retries: 0 },
    {
      name: "chromium",
      dependencies: ["setup"],
      testIgnore: /auth\.setup\.ts/,
      use: { storageState: authFile(DEFAULT_USER) },
    },
  ],
  retries: process.env.RUN_SETUP_FILE ? 0 : undefined, // retry membuat dummy yang sama lagi
  reporter: [["html"], ["./src/tcms/reporter.ts", { outputFile: "results.json" }]],
});
```
 
- Timeout setup 120 detik: satu login bisa menunggu sampai 30 detik di setiap langkah (Keycloak, Welcome, All Modules), lebih lama dari timeout test default 30 detik.
- `--grep "@TC-..."` tidak menyaring project `setup` (dicek di Playwright 1.63): login tetap jalan lebih dulu. Reporter TCMS mengabaikan test login (tidak punya tag `@TC-`).
- `dotenv` tidak menimpa variable yang sudah ada: di Jenkins, credentials menang atas `.env`.
 
`.gitignore`: tambahkan `.auth/`, `.tcms/` dan `.env`.
 
## Menjalankan
 
```bash
# 0. Daftar user dari TCMS (sekali, dan lagi setiap kali user diubah di TCMS)
node tools/pull-users.mjs
 
# Spec TCMS memakai data dari file run setup (PowerShell; Linux/macOS: RUN_SETUP_FILE=... npx ...).
# 1. Buat data BARU untuk run ini (unique code baru setiap kali; pengganti TCMS sementara)
node tools/generate-run-setup.mjs --source "test-data/data-sets/MOM-98 Area Masters - Data Set.md" `
  --out test-data/run-setup/local.json
# 2. Jalankan dengan file itu
$env:RUN_SETUP_FILE = "test-data/run-setup/local.json"
npx playwright test tests/area-masters.spec.ts
npx playwright test tests/area-masters.spec.ts --grep @negative
 
# Beberapa menu dalam 1 run: beri beberapa --source (katalog atau FSD format Section 9 baru)
node tools/generate-run-setup.mjs --source "test-data/data-sets/MOM-98 Area Masters - Data Set.md" `
  --source "<path FSD MOM-99>.md" --tc TC-MOM98-008,TC-MOM99-007 --out test-data/run-setup/local.json
 
# Spec TCMS (data dari run setup). Ganti unique code di file sample dulu,
# atau pastikan run sebelumnya sudah cleanup.
RUN_SETUP_FILE=test-data/run-setup/mom99.sample.json \
  npx playwright test tests/production-line-masters.spec.ts --grep "@TC-MOM99-007"   # sample statis: code selalu sama
 
# Login saja (cek kredensial semua user)
npx playwright test --project=setup
 
# Lain-lain
npx playwright test --headed
npx playwright test --ui
npx playwright codegen <BASE_URL>    # cari locator; tetap ikuti aturan locator di rules Section 4
```
 
| Variabel env | Fungsi |
|---|---|
| `BASE_URL` | URL Lumina QA / UAT. Production tidak boleh dipakai (TCMS Section 5.3) |
| `SERVER_NAME` | Server yang dipilih setelah login (halaman Welcome). Wajib, tidak ada nilai default |
| `{ENV}_USER`, `{ENV}_PASS`, `{ENV}_LOGIN_KEY`, `{ENV}_FULL_NAME`, `{ENV}_HOME_PATH` | Kredensial dan data user test; `{ENV}` = awalan env user di TCMS (contoh `ADMIN`, `READONLY`). Lihat [Login dan multi user](#login-dan-multi-user) |
| `TCMS_URL`, `TCMS_ENV` | Dipakai `tools/pull-users.mjs` di laptop: alamat TCMS dan environment (`qa` default, atau `uat`) |
| `USERS_FILE` | File user yang dibaca `users.ts`. Default `.tcms/users.json`; diisi pipeline di Jenkins |
| `SSO_DOWN` | `true` hanya saat server SSO mati: user SSO login dengan Operator Login Key cadangan |
| `RUN_SETUP_FILE` | File run setup TCMS. Wajib untuk spec TCMS |
| `TCMS_RUN_ID` | Nomor run TCMS (dari Jenkins), ditulis ke `results.json` |
| `BUILD_URL` | Dari Jenkins; reporter mengubah path evidence menjadi alamat artifact |
 
## Laporan
 
- HTML: `npx playwright show-report`, berisi screenshot evidence, trace, video.
- `results.json` (dari `src/tcms/reporter.ts`): hasil per test case (pass / fail / blocked / skipped / prepared / setup_failed), status setup–test–cleanup, data snapshot, log, alamat evidence. Di Jenkins bernama `results-<RUN_ID>.json`, di-archive, lalu dibaca TCMS dari artifact.
- Belum ditangani: jika login user default gagal, spec tidak jalan dan kemungkinan tercatat sebagai skipped, tanpa pesan bahwa penyebabnya login (perlu perbaikan di `reporter.ts`).
 
## Menambah menu baru
 
1. **Folder menu:** buat `src/menus/{menu}/`.
2. **Page Object:** `{MenuName}Page.ts`, extend `BasePage`. Cek `src/core/BasePage.ts` dulu sebelum menulis function baru; function yang dipakai >1 menu dipindah ke `BasePage` (rules Section 5).
3. **Tipe data:** `{menu}.data.ts`, field dan Required dari FSD Section 7.5.2.
4. **Adapter TCMS** (jika menu ini dipakai sebagai data set di Section 9.1 FSD mana pun): `{menu}.tcms.ts`, lalu tambahkan **1 baris** di `src/tcms/registry.ts`. Tanpa adapter, test yang butuh data set dari menu ini berakhir **Blocked** dengan note nama menunya.
5. **Spec:** `tests/{menu}.spec.ts`, satu file, header komentar berisi TC automated / partial / tidak diotomasi + alasan. Jika feature FSD sudah format Section 9.1 / 9.2: import `test` dari `@tcms/fixtures`, tulis tag `@TC-...` literal di setiap test.
6. Jalankan checklist rules Section 12 dan TCMS 13.8 sebelum commit.
 
Menghapus menu: hapus folder `src/menus/{menu}/`, spec-nya, dan barisnya di `registry.ts`.
 
## Penulisan test (TCMS)
 
```typescript
import { test } from "@tcms/fixtures";
import { toProductionLine } from "@menus/production-line-masters/production-line-master.tcms";
import { attachScreenshot } from "@utils/screenshot";
 
test("TC-MOM99-007 Create a line with all fields",
  { tag: ["@positive", "@TC-MOM99-007"] },
  async ({ page, data }, testInfo) => {
    const line = toProductionLine(data.get("DS-MOM99-29").values);
    await plPage.open();
    await plPage.create(line);
    await data.created("DS-MOM99-29");      // cleanup akan menghapusnya by record number
    // ... assertion
    await attachScreenshot(page, testInfo, "Production Line Masters - TC-MOM99-007 Detail view setelah Create");
  });
```
 
Seeding data untuk test manual **tidak** dibuat sebagai spec terpisah: pakai mode TCMS **Prepare data only** (Setup data set dibuat dan disimpan) atau **Run and keep data**.
 
## CI/CD (Jenkins, dipicu TCMS)
 
Pipeline: `jenkins/tcms-pipeline.groovy`. TCMS memulai build dengan `buildWithParameters`; Jenkins **tidak** memanggil balik TCMS. Parameter utama: `TCMS_RUN_ID`, `TAG`, `BASE_URL`, `SERVER_NAME`, `RUN_SETUP_GZ_B64` (run setup, gzip + base64), `TCMS_USERS` (daftar user dan ID credential, tanpa rahasia), `SSO_DOWN`.
 
Langkah job:
 
1. Checkout repository automation (branch `dev`), lalu `npm ci`.
2. `node tools/test-users.mjs --check`: annotation `users` yang salah menandai build UNSTABLE, tidak menghentikan run.
3. Decode `RUN_SETUP_GZ_B64` ke `test-data/run-setup/<RUN_ID>.json`.
4. Tulis `TCMS_USERS` ke `.tcms/users.json`, isi `USERS_FILE`, dan ikat credential Jenkins setiap user. `TCMS_USERS` kosong menghentikan build.
5. `npx playwright test --grep "$TAG" --retries=0` dengan `RUN_SETUP_FILE`. Login setup project berjalan otomatis lebih dulu. Test gagal = build UNSTABLE; FAILURE hanya untuk pipeline yang rusak.
6. Archive `results-<RUN_ID>.json` (berisi `buildError` jika hasil tidak terbentuk), run setup, evidence dan `playwright-report/**`, lalu hapus `.auth` dan `.tcms`.
 
TCMS memantau status build lewat Jenkins API, lalu membaca `results-<RUN_ID>.json` dari artifact. Build berjalan satu per satu (`disableConcurrentBuilds()`), dengan timeout 60 menit; build dan artifact disimpan 90 hari.
 
Secret (token Git, Jenkins, TCMS, password dan Operator Login Key user Lumina) hanya di credential store Jenkins / server TCMS, tidak di repo atau `.env` yang di-commit.
 
## Migrasi dari struktur lama
 
| Lama | Baru |
|---|---|
| `AUTOMATION_RULES.md`, `AUTOMATION_RULES_TCMS.md`, `plan/` | `docs/` |
| `BasePage.ts` | `src/core/BasePage.ts` (konstanta dipecah ke `src/core/constants.ts`) |
| `utils/table-helper.ts` | `src/core/table-helper.ts` |
| `utils/screenshot.ts`, `utils/network.ts` | `src/utils/` |
| `AreaMastersPage.ts` + `data/wms/areaMaster.ts` | `src/menus/area-masters/AreaMastersPage.ts` + `area-master.data.ts` |
| `StorageLocationsPage.ts` + `data/wms/storageLocation.ts` | `src/menus/storage-locations/` |
| `ProcessMastersPage.ts` + `data/wms/processMaster.ts` | `src/menus/process-masters/` |
| `ProductionLineMastersPage.ts` + `data/wms/productionLineMaster.ts` | `src/menus/production-line-masters/` |
| `tcms/menus.ts` (semua menu dalam 1 file) | `src/tcms/adapter.ts` + `src/tcms/RecordPage.ts` + `src/tcms/registry.ts` + `{menu}.tcms.ts` per folder menu |
| `tcms/*.ts` lainnya | `src/tcms/` |
| `tcms/samples/run-setup.mom99.sample.json` | `test-data/run-setup/mom99.sample.json` |
| `tests/fixtures/productionLineRefs.ts` | Dihapus (diganti provider TCMS; tidak dipakai spec lain) |
| Import `@data/wms/*`, `../BasePage` | Alias `@core/*`, `@tcms/*`, `@menus/*`, `@utils/*` |
| `auth.setup.ts` 1 user, operator key tertulis di kode; `LoginPage` dengan `.catch(() => {})` | `tests/auth.setup.ts` per user dari `src/core/users.ts` (env), `LoginPage.login()` tanpa error yang ditelan, fixture `asUser` (10 Des 2026) |
 
Yang sudah diperbarui: import di semua file (lewat alias), `docs/AUTOMATION_RULES.md` (Section 0 baru, 1, 5, 6.7, 11, 12), `docs/AUTOMATION_RULES_TCMS.md` (13.1, 13.2, 13.6, 13.7, 13.8), `docs/plan/TCMS - Automation Gap Review.md`. Perilaku kode tidak berubah, kecuali konstanta yang dipindah dari `BasePage.ts` ke `constants.ts` (import-nya ikut berubah).
 
Belum dipindah:
 
- FSD ZSN_ETCMS001 (3 bagian) masih di `automations/plan/`. Dokumen sumber ini tidak disalin ulang agar isinya tidak berubah; pindahkan dengan upload ulang ke `docs/plan/`. Referensi `automations/AUTOMATION_RULES.md` di Section 2 FSD itu perlu diganti ke `docs/AUTOMATION_RULES.md` oleh pemilik FSD.
- `src/core/table-helper.ts` dan `src/core/SessionPage.ts`: ada di repository, tidak di project.