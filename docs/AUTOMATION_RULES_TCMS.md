# Playwright Automation Rules: TCMS Addendum
 
Tambahan untuk `docs/AUTOMATION_RULES.md`, sesuai FSD **ZSN_ETCMS001 Section 8.9**. Berlaku untuk spec yang data set-nya sudah ada: dari Section 9.1 FSD (MOM-99), atau dari usulan katalog di `test-data/data-sets/` selama FSD belum diperbarui (MOM-98).
Referensi implementasi: `src/tcms/*.ts`, `src/menus/*/*.tcms.ts`, `tests/production-line-masters.spec.ts`. Multi login dan otorisasi: Section 13.10, referensi `tests/area-masters.spec.ts`.
 
Addendum ini **menggantikan** untuk spec TCMS:
 
- Section 1.1 poin "Data referensi dari menu lain": untuk spec TCMS data referensi dibuat oleh provider dari data set (`tests/fixtures/productionLineRefs.ts` sudah dihapus).
- Section 6.7 "Membuat data tidak aktif untuk test" dan cleanup `showInactiveOnly()`: data set dengan State Inactive dibuat dan dinonaktifkan oleh provider; cleanup menghapus lewat nomor record.
 
---
 
## 13.1 Struktur
 
| File | Isi |
|---|---|
| `src/tcms/runSetup.ts` | Tipe dan loader `run-setup.json` (dari `RUN_SETUP_FILE`) |
| `src/tcms/adapter.ts` | Kontrak `MenuAdapter`, `FieldSpec`, `toModel()` (label Section 9.1 → field Page Object) |
| `src/tcms/RecordPage.ts` | Akses record menu apa pun: cari by identity key, buka/hapus/nonaktifkan by nomor record, baca detail |
| `src/tcms/registry.ts` | Daftar adapter menu, 1 baris per menu. Satu-satunya file `src/tcms` yang import dari `src/menus` |
| `src/menus/{menu}/{menu}.tcms.ts` | Adapter satu menu: `menu`, `path`, `titleLabel`, `detailLabels`, `listKeyFields`, mapping label → field, `create`, dan converter (contoh `toProductionLine`) |
| `src/tcms/dataProvider.ts` | Provider: setup, `get`, `created`, `deactivate`, `remove`, `removedByTest`, cleanup, data snapshot |
| `src/tcms/fixtures.ts` | `test` dengan fixture `data`, `asUser` dan option `runSetupFile`; menjalankan fase setup / test / cleanup dan mode delete / keep / prepare |
| `src/tcms/reporter.ts` | Custom reporter → `results.json` (result, fase, note, data snapshot, log, evidence, `steps` dan `annotations` untuk pemetaan step FSD, Section 13.9) |
| `src/tcms/errors.ts` | `SetupError`, `requireData()` → hasil **Blocked**, bukan Fail |
| TCMS › Test Users | **Daftar user test** (sejak 21 Des 2026, menggantikan `test-data/users.json`): nama, cara login, awalan env, user default, dan per environment ID credential Jenkins, full name, home path. Tanpa kredensial (Section 13.10.2) |
| `src/core/users.ts` | Membaca dan memvalidasi file users dari TCMS (`USERS_FILE` di Jenkins, `.tcms/users.json` di laptop); kredensial setiap user dari env (Section 13.10) |
| `tools/pull-users.mjs` | Mengambil daftar user dari TCMS ke `.tcms/users.json` untuk run di laptop, dan mencetak variabel `.env` yang belum diisi |
| `src/core/LoginPage.ts`, `tests/auth.setup.ts` | Login setiap user sekali (setup project) → `.auth/{user}.json` (Section 13.10) |
| `src/core/AccessPage.ts` | Pengecekan menu dan tombol per user (otorisasi, Section 13.10) |
| `test-data/run-setup/*.json` | Contoh run setup statis (`*.sample.json`) dan hasil generator (`local.json`) |
| `tools/generate-run-setup.mjs` | Pengganti sementara API test-data TCMS: file run setup dengan nilai baru setiap generate |
| `tools/wrap_steps.py`, `tools/scopecheck.cjs` | Alat bantu Section 13.9: membungkus body test per step FSD, dan mengecek variabel yang dipakai di luar grup step-nya |
| `tools/test-users.mjs` | Membaca, mengecek dan menulis annotation `users` setiap test dari pemanggilan `asUser()` (Section 13.10.7) |
 
## 13.2 Test
 
```typescript
import { test } from "@tcms/fixtures";
import { toProductionLine } from "@menus/production-line-masters/production-line-master.tcms";
 
test("TC-MOM99-007 Create a line with all fields",
  { tag: ["@positive", "@TC-MOM99-007"] },
  async ({ page, data }, testInfo) => {
    const line = toProductionLine(data.get("DS-MOM99-31").values);
 
    await test.step("Step 1-2", async () => {   // createLine = New + isi field + Save (step FSD 1 dan 2)
      await plPage.open();
      await plPage.create(line);
      await data.created("DS-MOM99-31");     // detail view terbuka: simpan nomor record untuk cleanup
      ...
    });
 
    await test.step("Step 3", async () => {
      ...
    });
  });
```
 
- **Tag wajib:** `@positive`/`@negative` **dan** `@{TC ID}`. Test Additional QA Recommendation (tidak ada di FSD) memakai `@QA-{JIRA}-{nnn}`; TCMS tidak mengirimnya, jadi hanya jalan dari run setup lokal. Tag & annotation ditulis **literal** (bukan lewat helper), karena TCMS membacanya dari file spec (FR-80).
- **Tidak ada versi test case** (keputusan 1 Des 2026; dihapus dari script 22 Des 2026). Annotation `tc-version` **tidak ditulis lagi** di test baru. Yang masih ada di spec lama diabaikan dan boleh dihapus. Perubahan test case di FSD tidak terdeteksi otomatis: tim automation memantau commit FSD sendiri.
- Import `test` dari `@tcms/fixtures`, bukan dari `@playwright/test`. Setiap test meminta fixture `data`, juga test tanpa data set (agar test yang tidak dicentang di run menjadi Skipped).
- Body test dikelompokkan per step FSD dengan `test.step("Step n", ...)`: aturan lengkap di **Section 13.9**.
 
## 13.3 Data
 
- Data **hanya** dari `data.get("DS-...")`. Tidak ada `uid()`, `Date.now()`, atau nilai acak di spec/fixture.
- Nilai dibaca dengan label Section 9.1: `data.get("DS-MOM99-14").value("Line No")`. Label yang tidak ada → `SetupError` (Blocked).
- **Variasi** (lowercase, spasi depan/belakang, gabungan nilai data set lain, `+ " X"` sesuai step FSD) dibuat di script **dari nilai TCMS**, dan diberi annotation `variation` (open item TCMS #14).
- Nilai literal hanya jika tertulis di step FSD (contoh `EXT-NEW`).
- Data yang kurang untuk tujuan test (contoh DS-MOM99-30 tidak melebihi max length) dicek dengan `requireData()` → Blocked.
 
## 13.4 Mengubah data
 
| Kebutuhan | Pakai | Catatan |
|---|---|---|
| Test membuat record Input | `await data.created(ds)` setelah Save, saat detail view terbuka | Wajib, agar cleanup menghapusnya |
| "User lain" menonaktifkan record | `await data.deactivate(ds, await asUser("admin2"))` | Hanya record milik run (owned). User lain = **akun lain** (Section 13.10) |
| "User lain" menghapus record | `await data.remove(ds, await asUser("admin2"))` | Hapus by nomor record |
| "User lain" mengubah record lewat menu | `new {MenuName}Page(await asUser("admin2"))` lalu alur Page menu (`update`, ...) | Contoh TC-MOM98-026 |
| Step test menghapus record lewat menu yang diuji | `data.removedByTest(ds)` setelah delete berhasil | Cleanup tidak mencoba lagi |
 
- `deactivate` / `remove` **menolak** record yang bukan dibuat run ini (existing data). Jika ditolak: data set itu harus diberi `(mutates)` di FSD.
- Jangan menonaktifkan atau menghapus data referensi dengan Page Object langsung di spec.
- **Jangan** memakai `page.context().newPage()` sebagai "user lain": page itu login dengan akun yang sama, jadi pesan yang menyebut user (Data Outdated `{User}`) dan pengecekan izin tidak teruji. Semua spec sudah dipindah ke `asUser` (Section 13.10.6).
 
## 13.5 Fase dan hasil
 
| Fase | Di mana | Gagal → |
|---|---|---|
| Login | setup project `tests/auth.setup.ts`, sebelum semua spec (Section 13.10) | User default: **tidak ada spec yang jalan**. User lain: test yang memanggil `asUser(user)` **Blocked** |
| Setup | fixture `data`, sebelum body test: cek existing (FR-210), buat Setup data set (urutan Depends On), lalu nonaktifkan yang State Inactive | **Blocked** (Prepare: Setup failed) |
| Test | body test (grup `Precondition` dan `Step n`, Section 13.9) | **Fail** (kecuali `SetupError` → Blocked) |
| Cleanup | teardown fixture `tcmsProvider`, setelah `afterEach`, hapus by nomor record, terbaru dulu. **Juga jalan saat setup gagal atau timeout**: record yang sempat dibuat ikut dihapus, jadi file run setup yang sama bisa langsung dijalankan ulang | Tidak mengubah hasil; snapshot `failed` + note record yang tertinggal |
 
- `afterEach` di spec hanya untuk `unrouteAll`. Page user lain (`asUser`) ditutup oleh fixture. **Jangan** menghapus data di `afterEach`.
- Timeout fase setup dan cleanup terpisah dari timeout test: `TCMS_TIMEOUT` di `src/tcms/fixtures.ts` (setup 180 detik, cleanup 120 detik). Setup yang timeout → **Blocked**, dan cleanup tetap jalan.
- Record yang tersimpan tapi langkah create-nya gagal sesudah Save (contoh: cek H6 timeout) tetap dihapus, selama detail view record itu sudah terbuka. Jika tidak, snapshot memberi note record yang mungkin perlu dihapus manual.
- Rerun dengan data yang sama hanya aman jika cleanup run sebelumnya `done`. Jika `failed`, hapus record di note snapshot dulu, atau ganti unique code di file run setup.
- Assertion pada menu bersama: cek record milik test sendiri saja. Jangan cek jumlah baris persis atau list kosong.
 
## 13.6 Run
 
Run lokal **sebelum API TCMS tersedia**: buat file run setup baru setiap run dengan generator, supaya setiap run memakai nilai berbeda (unique code baru, FSD FR-115 / 8.6):
 
```powershell
node tools/generate-run-setup.mjs --source "test-data/data-sets/MOM-98 Area Masters - Data Set.md" `
  [--source "<FSD lain>.md"] [--tc TC-MOM98-008,TC-MOM98-009] [--mode delete|keep|prepare] [--env qa|uat] `
  --out test-data/run-setup/local.json
$env:RUN_SETUP_FILE = "test-data/run-setup/local.json"
npx playwright test --grep "@TC-MOM98-008|@TC-MOM98-009"
```
 
- `--source` bisa feature FSD format Section 9 baru (9.1 + `**Data Sets:**` per TC) atau katalog di `test-data/data-sets/`. Beberapa `--source` = beberapa menu dalam 1 file.
- TC yang tidak ada di file run setup berakhir **Skipped** (annotation `tcms-not-in-run`), juga TC tanpa data set (contoh TC-MOM98-040): buat ulang file run setup dengan `--tc` yang memuatnya.
- Generator hanya **pengganti sementara TCMS**, bukan bagian script test: nilai diputuskan sebelum run dan tersimpan di file, jadi aturan 13.3 (script tidak membuat nilai) tetap berlaku. Hapus saat `GET {TCMS_URL}/api/test-data` tersedia.
- Template yang bukan token valid (contoh DS-MOM99-30, temuan F04) disalin apa adanya; test yang bergantung padanya berakhir **Blocked** lewat `requireData`.
- `test-data/run-setup/*.sample.json` tetap ada sebagai contoh statis (unique code selalu sama).
- Cek login semua user saja: `npx playwright test --project=setup`.
- Playwright dijalankan dari folder automation (tempat `playwright.config.ts`): file users dibaca dari `.tcms/users.json` relatif ke folder itu (buat dengan `node tools/pull-users.mjs`), kecuali `USERS_FILE` diisi (Section 13.10.2).
 
`playwright.config.ts` (tambahan):
 
```typescript
reporter: [["html"], ["./src/tcms/reporter.ts", { outputFile: "results.json" }]],
retries: process.env.RUN_SETUP_FILE ? 0 : undefined, // retry membuat dummy yang sama lagi
use: { trace: "on", video: "on", screenshot: "only-on-failure" },
projects: [
  { name: "setup", testMatch: /auth\.setup\.ts/, timeout: 120_000, retries: 0 },
  { name: "chromium", dependencies: ["setup"], testIgnore: /auth\.setup\.ts/,
    use: { storageState: authFile(DEFAULT_USER) } },
],
```
 
## 13.7 Menambah menu
 
Data set dari menu yang belum ada di `src/tcms/registry.ts` membuat test **Blocked** dengan note nama menunya. Untuk menambah:
 
1. Buat folder `src/menus/{menu}/` dengan Page Object dan `{menu}.data.ts` (rules Section 1).
2. Buat `{menu}.tcms.ts` yang meng-export `adapter: MenuAdapter`: `menu` (persis kolom Menu di Section 9.1), `path` (dari Page Object), `titleLabel`, `detailLabels`, `listKeyFields`, mapping label → field (`FieldSpec`), `create`. Pakai `toModel()` dari `@tcms/adapter`.
3. Tambahkan 1 baris import + 1 entri di `ADAPTERS` pada `src/tcms/registry.ts`.
4. Jika FSD menu punya test case otorisasi: siapkan `MenuRef` menu itu (`{ group, path }`, Section 13.10.4).
 
## 13.8 Checklist tambahan
 
- [ ] `test` di-import dari `@tcms/fixtures`; setiap test meminta `data`
- [ ] Tag `@{TC ID}` literal di setiap test; tidak ada annotation `tc-version` di test baru
- [ ] Tidak ada `uid()` / `Date.now()` / nilai buatan sendiri; variasi diberi annotation `variation`
- [ ] Setiap record Input yang dibuat test diikuti `data.created(ds)`
- [ ] Nonaktif/hapus data referensi hanya lewat `data.deactivate` / `data.remove`
- [ ] Tidak ada cleanup data di `afterEach`
- [ ] Body test dikelompokkan `test.step("Step n")` / `"Step n-m"` sesuai nomor step FSD Section 9.2; setiap step FSD masuk satu grup, atau ditandai tidak diotomasi di annotation `partial` (Section 13.9)
- [ ] Precondition FSD yang dijalankan script (contoh "user lain menghapus record") ada di grup `test.step("Precondition")`
- [ ] Pengecekan Expected Result "Step n:" ada di dalam grup step n, bukan di grup step berikutnya
- [ ] `node tools/scopecheck.cjs tests/{menu}.spec.ts` tidak melaporkan error (variabel tidak dipakai di luar grup yang mendeklarasikannya)
- [ ] "User lain" memakai `asUser("admin2")`, bukan `page.context().newPage()` (Section 13.10)
- [ ] Setiap test yang memanggil `asUser()` punya annotation `users` literal, dan `node tools/test-users.mjs --check` lolos (Section 13.10.7)
- [ ] Isi annotation `users` sesuai Preconditions FSD (contoh "The tester has the Read action only" → `readonly`, "Another user ..." → `admin2`): dicek reviewer, tidak bisa otomatis
- [ ] Test otorisasi: langkah kontrol sebagai user default dulu, lalu user yang diuji, lewat `AccessPage` (Section 13.10.4)
- [ ] Tidak ada kredensial, nama akun, atau key di kode; spec hanya memakai nama user yang ada di TCMS › Test Users
- [ ] User baru ditambahkan di TCMS › Test Users (bukan di kode), lengkap dengan credential Jenkins per environment, env-nya di `.env` lokal, dan barisnya di `docs/TEST_USERS.md`
- [ ] Header spec menyebut user yang dipakai setiap test
 
## 13.9 Pemetaan step FSD (`test.step`)
 
**Tujuan:** saat test gagal, TCMS menunjukkan **step FSD mana yang gagal** di card "FSD steps" halaman hasil run, lengkap dengan teks step dan Expected Result dari FSD. Orang yang tidak membaca trace langsung tahu letak masalahnya. Reporter membaca grup `test.step` di body test; TCMS mengambil teks step dari FSD berdasarkan **nomor** step, dari snapshot FSD yang disimpan saat run dimulai.
 
### 13.9.1 Aturan
 
Kelompokkan body test per nomor step FSD Section 9.2. Cukup nomornya, teks step **tidak** ditulis di script.
 
```typescript
await test.step("Step 1", async () => { ... });
await test.step("Step 2", async () => { ... });
```
 
| Kasus | Tulis |
|---|---|
| Satu step FSD | `test.step("Step 2", ...)` |
| Helper yang mengerjakan beberapa step FSD sekaligus (`createLine()` = New + isi field + Save, `update()` = buka + Edit + ubah + Save, `deleteFromDetail()` = buka + Delete + konfirmasi) | `test.step("Step 1-2", ...)`, `"Step 1-3"`. Helper **tidak** dipecah hanya untuk pemetaan |
| **Preconditions** FSD yang dijalankan script sebelum step 1 (contoh: user lain menghapus atau mengubah record setelah tester membuka form) | `test.step("Precondition", ...)`. Tanpa grup ini, kegagalan di situ tampil sebagai "gagal di luar step" |
| Langkah **kontrol** test otorisasi (Section 13.10.4) | `test.step("Control: ...", ...)`. Bukan step FSD: reporter tidak menghitungnya, kegagalan di situ tampil sebagai "gagal di luar step" (script atau data, bukan izin) |
| Satu step FSD per data set di dalam loop (contoh TC-MOM99-051, TC-MOM95-033) | `for (const [i, ds] of [...].entries()) { await test.step(\`Step ${i + 1}\`, async () => { ... }); }` |
| Pengecekan **Expected Result** "Step n: ..." | Di dalam grup step n. Contoh: Expected Result "Step 1: Nothing is saved" dicek di grup `Step 1`, **bukan** di awal grup `Step 2` |
| Expected Result tanpa "Step n:" di FSD (contoh "Nothing is saved") | Di grup terakhir |
| Step FSD yang **tidak diotomasi** | Annotation `partial` yang **diawali nomor step**: `"Step 4 (clear Repair Storage Location) is not automated: ..."` atau `"Steps 4 and 5 ... are not automated: ..."`. TCMS menampilkannya sebagai "Not automated, check manually" |
| Data test (`data.get`, `lineInput`), `partial()`, `variation()`, cek `requireData()`, `failApi()` untuk simulasi server error | **Sebelum** grup pertama. `requireData` yang gagal di sini tampil sebagai "Blocked before step 1" |
| Variabel dipakai di dua grup (contoh `const stop = await failApi(...)` lalu `await stop()`) | Deklarasikan sebelum grup pertama, atau taruh kedua pemakaian di grup yang sama: `const` di dalam satu grup tidak terlihat di grup berikutnya |
 
- `test.step` di dalam Page Object atau helper boleh. Hanya judul yang diawali `Step n` atau `Precondition` yang dihitung reporter.
- Nama screenshot evidence tetap memakai nomor step FSD (contoh `"TC-MOM99-017 Step 2 Detail view after Update refused"`).
- Test **tanpa** grup tetap jalan: TCMS menampilkan step FSD tanpa status, dan error seperti biasa.
- Label ditulis dengan bahasa Inggris persis seperti di atas (`Step`, `Precondition`), karena reporter mencocokkannya dengan pola `^Steps? n(-m)?` dan `^Precondition`.
 
### 13.9.2 Yang dikirim reporter
 
`src/tcms/reporter.ts` menambahkan per test:
 
```json
"steps": [
  { "label": "Precondition", "from": 0, "to": 0, "status": "passed", "durationMs": 2100 },
  { "label": "Step 1-2", "from": 1, "to": 2, "status": "passed", "durationMs": 5210 },
  { "label": "Step 3", "from": 3, "to": 3, "status": "failed", "durationMs": 830,
    "error": "expect(locator).toHaveText(expected) failed\nExpected: \"Active\"\nReceived: \"Inactive\"" }
],
"annotations": [{ "type": "partial", "description": "Steps 4 and 5 (...) are not automated: ..." }]
```
 
`Precondition` dikirim sebagai step 0. `error` berisi beberapa baris pertama pesan error (pesan, locator, Expected/Received), tanpa stack.
 
### 13.9.3 Yang tampil di TCMS
 
| Kondisi | Kalimat ringkas di card "FSD steps" | Status per step |
|---|---|---|
| Pass | "All n steps passed." (atau "All automated steps passed. n step(s) not automated: check them manually.") | ✓, dan ! untuk step tidak diotomasi |
| Fail di satu grup | "Failed at Step 3." + pesan error di step itu | ✓ sebelum, ✕ di step itu, – sesudahnya |
| Fail di grup gabungan | "Failed at Step 1-2 (the script runs these steps as one part)." | ✕ di semua step grup itu |
| `SetupError` / `requireData` di dalam grup | "Blocked at Step n: ..." | ✕ (warna kuning) di step itu |
| `requireData` sebelum grup pertama | "Blocked before step 1: ..." + alasannya | – di semua step |
| Grup `Precondition` gagal | "Failed in the precondition, before step 1: ..." | – di semua step |
| Gagal sesudah grup terakhir (di luar grup) | "Failed outside the steps marked by the script ..." | sesuai grup yang lolos |
| Script belum punya grup | "The script does not mark the FSD steps yet ..." | tanpa status |
 
### 13.9.4 Alat bantu
 
- `tools/wrap_steps.py`: membungkus body test dengan grup dari tabel per test case (teks penanda → label). Dipakai untuk MOM-99, MOM-98 dan MOM-95; bisa dipakai untuk menu berikutnya.
- `tools/scopecheck.cjs`: type-check satu spec saja dan melaporkan variabel yang dipakai di luar grup yang mendeklarasikannya (`Cannot find name ...`).
 
```bash
node tools/scopecheck.cjs tests/production-line-masters.spec.ts
```
 
### 13.9.5 Status per menu (3 Des 2026)
 
Semua test otomatis MOM-99 (38), MOM-98 (32) dan MOM-95 (32) sudah dikelompokkan. Label dicek terhadap jumlah step setiap test case di FSD. QA-MOM98-010a/b/c tidak dikelompokkan (bukan test case FSD).
 
Ketidaktepatan yang diketahui (dibiarkan, pengecekan tetap di tempatnya):
 
- TC-MOM99-027, 028: Expected Result step 2 ("saved with the toggle off") dicek setelah Edit, di grup `Step 3`. Jika pengecekan itu gagal, TCMS menyebut step 3.
- TC-MOM95-005: step 2 FSD (klik Edit) tidak dijalankan script dan tidak ditandai tidak diotomasi; tampil tanpa status.
 
### 13.9.6 Risiko
 
Nomor step di script terikat ke FSD. Jika step disisipkan di FSD, nomornya bergeser. TCMS menampilkan teks FSD **dari snapshot saat run dimulai** dan memberi peringatan jika FSD berubah sesudah run, tetapi script tetap harus diperbarui manual saat step FSD berubah.
 
## 13.10 Multi Login dan Otorisasi
 
Berlaku sejak 11 Des 2026, daftar user pindah ke config sejak 14 Des 2026, dan ke **TCMS › Test Users** sejak 21 Des 2026. Referensi: TCMS › Test Users, `tools/pull-users.mjs`, `src/core/users.ts`, `src/core/LoginPage.ts`, `tests/auth.setup.ts`, `src/core/AccessPage.ts`, fixture `asUser` di `src/tcms/fixtures.ts`, `tests/area-masters.spec.ts` (TC-MOM98-025, 026, 038, 040, 041). Daftar akun yang harus dibuat di Lumina: `docs/TEST_USERS.md`.
 
### 13.10.1 Kapan dipakai
 
| Test case FSD | User |
|---|---|
| Semua test biasa | `page` = user default (diatur di TCMS › Test Users, sekarang `admin`). Tidak perlu apa-apa |
| "Another user deletes / changes / deactivates / activates ..." (Record Deleted, Data Outdated) | `asUser("admin2")` |
| "The tester has the Read action only" (tombol tersembunyi) | `asUser("readonly")` |
| "None of the tester's roles has the Read action" (menu tersembunyi) | `asUser("noread")` |
| Satu aksi saja (Additional QA Recommendation) | `asUser("createOnly" \| "updateOnly" \| "deleteOnly")` |
| Approval berlevel (beberapa approver dalam satu test) | Ditunda (Section 13.10.5) |
| Request API tanpa izin (HTTP 403) | Belum: butuh API client. Tetap **Manual** |
 
### 13.10.2 User dan login
 
**Daftar user = config, bukan kode, dan disimpan di TCMS › Test Users** (sejak 21 Des 2026; `test-data/users.json` dihapus dari repo). Menambah, menghapus, atau mengubah user cukup di TCMS; `src/core/users.ts` hanya membaca dan memvalidasi file yang dibuat TCMS:
 
- **Jenkins:** TCMS mengirim daftar user environment run itu di parameter `TCMS_USERS`. Pipeline menulisnya ke `.tcms/users.json`, mengisi `USERS_FILE`, dan mengikat credential Jenkins dari ID yang ditulis di TCMS (SSO → `{ENV}_USER`/`{ENV}_PASS`, key → `{ENV}_LOGIN_KEY`; full name dan home path sebagai env biasa). Menambah user tidak mengubah pipeline.
- **Laptop:** `node tools/pull-users.mjs [qa|uat]` (butuh `TCMS_URL` di `.env`) menulis `.tcms/users.json` dan mencetak variabel `.env` yang belum diisi.
- Format di bawah tetap berlaku untuk file itu. Kunci tambahan dari TCMS di tingkat atas (`$comment`, `environment`, `env`, `accounts`) diabaikan.
- File ini **hasil ambil dari TCMS**: jangan diedit manual dan jangan di-commit (`.tcms/` ada di `.gitignore`). Detail dan langkah menambah akun: `docs/TEST_USERS.md`.
 
```json
{
  "default": "admin",
  "users": {
    "admin":    { "login": "key", "env": "ADMIN",    "description": "Default user of every spec." },
    "readonly": { "login": "sso", "env": "READONLY", "description": "Read only on every menu under test." }
  }
}
```
 
| Field | Isi | Aturan |
|---|---|---|
| nama (key di `users`) | Nama yang dipakai spec: `asUser("readonly")` | Huruf, angka, `_`, `-`; diawali huruf. Jadi nama file `.auth/{nama}.json` |
| `login` | `"sso"` atau `"key"` | Cara login, bukan role. Role diatur per user di Lumina |
| `env` | Awalan env kredensial (`READONLY` → `READONLY_USER`, `READONLY_PASS`, ...) | Huruf besar, angka, `_`. **Unik** antar user |
| `description` | Aksi yang boleh dilakukan akun itu | Opsional, teks bebas |
| `default` (di luar `users`) | User yang menjadi `page` di semua spec | Wajib salah satu nama di `users` |
 
- Field lain di user **ditolak**, sehingga password atau key tidak mungkin masuk ke file ini tanpa sengaja.
- File yang rusak (JSON salah, `login` bukan sso/key, `env` dobel, `default` tidak ada di `users`) menghentikan run **sebelum test apa pun jalan**, dengan pesan alasannya.
- Lokasi file: `.tcms/users.json` relatif ke folder tempat Playwright dijalankan (folder automation), atau `USERS_FILE=<path>` untuk file lain. Pipeline Jenkins selalu mengisi `USERS_FILE`. Akun QA dan UAT dibedakan per environment di TCMS, bukan dengan file terpisah.
- **Menambah user:** (1) credential di Jenkins (*Username with password* untuk SSO, *Secret text* untuk key), (2) user baru di TCMS › Test Users dengan ID credential itu per environment, (3) env-nya di `.env` lokal bila dijalankan di laptop, (4) satu baris di `docs/TEST_USERS.md` untuk admin Lumina. Tidak ada perubahan TypeScript, pipeline, atau file JSON.
- Nama user tidak lagi dicek saat compile (`UserName` = `string`). Nama yang tidak ada di TCMS › Test Users membuat test yang memakainya **Blocked** dengan pesan `Test user "x" is not in .../users.json`. Salah ketik di spec terlihat di hasil run, bukan di editor.
- **Kredensial hanya dari env**: `{ENV}_USER`, `{ENV}_PASS` (SSO), `{ENV}_LOGIN_KEY` (key), `{ENV}_FULL_NAME`, `{ENV}_HOME_PATH`. `.env` lokal tidak di-commit; di Jenkins lewat `withCredentials` (`jenkins/tcms-pipeline.groovy`). **Dilarang** menulis username, password, atau key di spec, Page Object, `auth.setup.ts`, file users, maupun TCMS (TCMS hanya menyimpan ID credential Jenkins).
- User test login lewat **SSO**. Satu akun SSO hanya boleh satu sesi: akun Jenkins dan akun laptop QA harus berbeda, atau tidak jalan bersamaan. Login Operator Login Key boleh banyak sesi.
- User default saat ini (keputusan sementara 10 Des 2026): akun operator dengan akses admin, login key. Alasan awalnya agar build Jenkins bisa paralel, tetapi pipeline sekarang menjalankan build satu per satu (`disableConcurrentBuilds()`). Pindah ke SSO: ubah Login `admin` di TCMS › Test Users dan ganti credential Jenkins-nya (*Username with password*); di laptop jalankan lagi `tools/pull-users.mjs` dan isi `ADMIN_USER` / `ADMIN_PASS`.
- **SSO down:** `SSO_DOWN=true` membuat user SSO login dengan `{ENV}_LOGIN_KEY`. Tidak pernah otomatis.
- `{ENV}_FULL_NAME` diisi persis seperti "Welcome, {Full_Name}!": login gagal jika akun tertukar, dan test yang mengecek nama user di pesan (Data Outdated) memakainya.
- **Login sekali per run** oleh setup project (`tests/auth.setup.ts`) untuk **setiap user di daftar TCMS**, bukan di `beforeEach`. Spec tidak pernah login sendiri. User tanpa kredensial di-skip, jadi menambah user di TCMS tidak memperlambat run sampai kredensialnya diisi.
- Login selesai hanya jika "All Modules" tampil. Tidak ada `.catch(() => {})` yang menelan error login.
- Login direkam **tanpa** trace dan video (key / password ikut terekam). Login yang gagal melampirkan screenshot `login-failed {user}` dengan kolom password tertutup.
 
| Hasil login | Akibat |
|---|---|
| File users rusak / tidak ditemukan (laptop: jalankan `tools/pull-users.mjs`) | Run berhenti di awal dengan alasannya, **tidak ada test yang jalan** |
| User default gagal / kredensial kosong | Setup merah, **tidak ada spec yang jalan** |
| User lain kredensial kosong | Test login `-` Skipped ("credentials not set"); test yang memakai user itu **Blocked** |
| User lain gagal login | Test login `-` Skipped ("LOGIN FAILED (...)") + screenshot; test yang memakai user itu **Blocked** |
| Spec memakai nama yang tidak ada di TCMS › Test Users | Test itu **Blocked** ("is not in .../users.json") |
 
### 13.10.3 Memakai user lain di test
 
```typescript
test("TC-MOM98-025 ...", { tag: [...] }, async ({ page, data, asUser }, testInfo) => {
  await test.step("Precondition", async () => {
    await areaPage.open();
    await areaPage.startEdit(name, {});
    await data.remove("DS-MOM98-01", await asUser("admin2")); // user lain, akun sendiri
  });
  ...
});
```
 
- `asUser(user)` membuka **browser context baru** dengan sesi user itu dan mengembalikan `Page`. Context ditutup oleh fixture setelah test.
- `page` tetap user default. Data provider (setup, cleanup, `created`) selalu memakai `page`.
- Konstanta user lain di spec: `const OTHER_USER: UserName = "admin2";` (const **top-level** dengan string literal, agar `tools/test-users.mjs` bisa membacanya). Nama harus ada di TCMS › Test Users.
- User yang dipakai **wajib** tercantum di annotation `users` test itu (Section 13.10.7).
- Evidence page user lain diambil dengan `attachScreenshot(otherPage, testInfo, ...)`: video dan screenshot-on-failure config hanya untuk `page`.
- Pesan yang menyebut user (`{User}` di Data Outdated): cek dengan `fullNameOf(OTHER_USER)`. Jika `ADMIN2_FULL_NAME` kosong, tambahkan annotation `partial` untuk langkah itu.
- User tanpa sesi atau tidak ada di TCMS › Test Users → `SetupError` → **Blocked** dengan alasannya. Jangan diganti diam-diam dengan `page`.
 
### 13.10.4 Test otorisasi (menu dan tombol)
 
Pengecekan apakah menu atau tombol tampil untuk user **selalu** lewat `AccessPage` (`src/core/AccessPage.ts`), bukan ditulis ulang di Page menu atau spec.
 
| FSD | `AccessPage` | Locator |
|---|---|---|
| Menu tampil / tersembunyi (Section 8.2 "Without it, the menu is hidden") | `expectMenuShown(menu: MenuRef, shown)` | Burger `module-menu` → grup `module-menu-item-*` → `a[href="{path}"]` di `module-menu-popper` |
| New di list (Create) | `expectNewAction(shown)` | `button-create` |
| Delete di list (Delete) | `expectListDeleteAction(shown, column, value)` | `record-action-btn-more` → `record-action-btn-delete` |
| Edit di halaman record (Update) | `expectEditAction(shown)` | `btn-detail-edit` |
| Delete di halaman record (Delete) | `expectDetailDeleteAction(shown)` | `btn-detail-more` → `record-action-btn-delete` |
| Export, checkbox baris | Belum ada | Locator belum diketahui: annotation `partial` |
 
**Wajib: langkah kontrol dulu.** "Tidak tampil" saja tidak bisa membedakan tombol yang benar tersembunyi dari locator yang rusak atau halaman yang belum termuat. Setiap test otorisasi pertama-tama mengecek menu/tombol yang **sama** sebagai user default (`shown = true`), lalu baru user yang diuji (`shown = false`):
 
```typescript
test("TC-MOM98-041 Buttons are hidden with the Read action only", { tag: [...] },
  async ({ page, data, asUser }, testInfo) => {
    partial(LIST_DELETE_PARTIAL);
    const { name } = area(data, "DS-MOM98-01");
    const admin = new AccessPage(page);
 
    await test.step("Control: a user with every action sees the buttons", async () => {
      await areaPage.open();
      await admin.expectNewAction(true);
      await admin.expectListDeleteAction(true, "Name", name);
      ...
    });
 
    const readOnlyPage = await asUser("readonly");
    const readOnly = new AccessPage(readOnlyPage);
    await test.step("Step 1", async () => {
      await new AreaMastersPage(readOnlyPage).open();   // Page menu tetap yang navigasi
      await readOnly.expectNewAction(false);
      ...
    });
  });
```
 
Aturan:
 
- **`MenuRef`** = `{ group, path }`. `group` = level menu di atas nama menu di FSD (Section 7.4 atau step TC, contoh `Master Data > Plant Structures > Area Masters` → `"Plant Structures"`), `path` = `path` Page Object. Dua cara, keduanya benar:
  - Page menu meng-export `{PREFIX}_MENU: MenuRef` (Area Masters: `AM_MENU`).
  - Spec membentuknya dari konstanta grup dan `path` Page Object, tanpa mengubah Page Object: `const PL_GROUP = "Plant Structures";` dan `const plMenu = (): MenuRef => ({ group: PL_GROUP, path: plPage.path });` (dipakai di Storage Locations, Rack, Production Line, Bin, Digi Tag).
- **Menu tersembunyi** (TC "menu is hidden"): user `noread` tidak punya Read di menu mana pun yang diuji, jadi tidak bisa membuka halaman menu yang diuji. Test membuka halaman "home"-nya dulu (`homePathOf("noread")` = env `NOREAD_HOME_PATH`, satu menu di modul Master Data yang **tidak** diuji), lalu `expectMenuShown(MENU, false)`. `NOREAD_HOME_PATH` kosong → `requireData` → Blocked.
- Item menu yang **tampil tapi disabled** (`aria-disabled="true"`) dihitung **tampil**, jadi test "menu hidden" gagal. FSD 8.2 meminta tersembunyi: laporkan sebagai temuan, jangan longgarkan test-nya.
- **Menu halaman yang sedang dibuka** tampil disabled di burger menu (Lumina menandai halaman aktif, terlihat 15 Des 2026). `expectMenuShown(menu, true)` menerima disabled **hanya** jika URL halaman adalah menu itu (list `/…/area-masters` atau record `/…/area-masters/12`). Di halaman lain, item disabled tetap gagal ("is in the burger menu but disabled").
- Delete di list untuk user **tanpa** Delete dicek tanpa mencentang baris (user itu mungkin tidak punya checkbox). Test memberi annotation `partial(LIST_DELETE_PARTIAL)`.
- Save tersembunyi untuk user Read only tidak dicek terpisah: Save hanya ada di mode edit, yang butuh Edit (sudah dicek tersembunyi). Beri annotation `partial`.
- Setelah langkah user yang diuji, ambil screenshot evidence dari **page user itu**.
- Additional QA Recommendation yang disarankan untuk setiap menu: satu aksi saja (`createOnly`, `updateOnly`, `deleteOnly`), agar setiap tombol terbukti mengikuti aksinya sendiri (contoh QA-MOM98-041a..c).
 
### 13.10.5 Yang belum dicakup
 
- **Peran per test dan approval berlevel** (ditunda 14 Des 2026, sampai ada test case yang membutuhkannya, contoh TC-MOM116-066): test menyebut peran (`approverL1`, `approverL2`) dan config memetakan peran → akun. Annotation `users` (Section 13.10.7) sudah bisa memuat peran itu. Syarat sebelum dibuat: cara menjadikan akun approver di approval workflow Lumina (manual atau API) harus jelas, karena itu precondition di luar automation.
- Request API tanpa izin (HTTP 403, contoh TC-MOM98-042..044, TC-MOM113-043..046, TC-MOM96-049..052): butuh API client yang memakai token sesi user. Tetap Manual.
- Locator Export dan checkbox baris belum ada di `AccessPage`: langkah "Export / checkbox tidak tampil" ditandai `partial`.
- Membuka URL menu langsung tanpa Read: Lumina menampilkan "Page Not Found" (terlihat 11 Des 2026). FSD belum mengatur perilakunya; menunggu clarification SA sebelum dijadikan test.
 
### 13.10.6 Status per menu (11 Des 2026)
 
Semua spec sudah memakai `asUser` untuk "user lain"; tidak ada lagi `page.context().newPage()`. Spec selain Area Masters belum di-type check dan belum dijalankan.
 
| Menu | User lain (`admin2`) | Otorisasi (`noread` / `readonly`) |
|---|---|---|
| MOM-98 Area Masters | 025, 026, 038 | 040, 041, QA-041a..c (`createOnly` / `updateOnly` / `deleteOnly`) |
| MOM-189 Digi Tag Masters | 023, 024, 032 | 034, 035 |
| MOM-99 Production Line Masters | 031, 032, 037, 048 | 003, 040 (Export, checkbox baris: partial) |
| MOM-113 Storage Locations | 018, 023, 026, 027, 038 | 041, 042 (Export: partial). 043–046 API: Manual |
| MOM-95 Rack Masters | 017, 018, 024, 027, 028, 029 (step 3), 035 | 038, 039 (Export: partial) |
| MOM-96 Bin Masters | 019, 035, 036, 044, 056 | 047, 048 (Export: partial). 049–052 API: Manual |
 
TC otorisasi yang baru diotomasi harus diubah dari Manual ke Automated di TCMS, dan file run setup lokal dibuat ulang dengan `--tc` yang memuatnya.
 
### 13.10.7 Annotation `users`: siapa yang perlu login
 
Setiap test mencantumkan user yang dipakainya lewat `asUser()`, seperti test mencantumkan data set-nya. User default (`page`) tidak ditulis. Tujuannya: daftar "siapa yang perlu login" bisa dibaca **sebelum** run, dari file spec saja (FSD Section 9 tidak diubah: keputusan SA, 15 Des 2026).
 
```typescript
test("TC-MOM98-041 Buttons are hidden with the Read action only",
  { tag: ["@negative", "@TC-MOM98-041"],
    annotation: { type: "users", description: "readonly" } },
  async ({ page, data, asUser }, testInfo) => { ... await asUser("readonly") ... });
```
 
| Aturan | Alasan |
|---|---|
| Ditulis **literal** di objek options test, `{ type: "users", description: "a, b" }`, nama dipisah koma | TCMS dan `tools/test-users.mjs` membaca spec sebagai teks, tanpa menjalankan Playwright (sama seperti tag) |
| Berisi **semua** user yang dipanggil `asUser()` di test itu, tidak lebih | `asUser()` menolak user yang tidak tercantum: test **Fail** dengan pesan "is not declared in the users annotation". Daftar di spec selalu sama dengan yang dipakai script |
| Test tanpa `asUser()` tidak punya annotation `users` | |
| Argumen `asUser()` = string literal (`asUser("readonly")`) atau const top-level (`asUser(OTHER_USER)`) | Variabel lain tidak bisa dibaca dari teks |
| Isi sesuai Preconditions FSD | Tidak bisa dicek mesin: tugas reviewer (checklist 13.8) |
| Test yang dibuat dari **loop** (judul template string, contoh QA-MOM98-041a..c): annotation ditulis di loop, `{ type: "users", description: c.user }` | Boleh, tapi tidak bisa dibaca sebagai teks: `--check` / `--fix` melewatinya ("note: test made in a loop"), dan `--list` / login selektif nanti tidak melihatnya. `asUser()` tetap mengeceknya saat run. Hanya untuk test `@QA-...` (tidak dikirim TCMS); test `@TC-...` wajib literal (13.2) |
 
Alat bantu (dari folder automation):
 
```bash
node tools/test-users.mjs --check   # annotation = asUser() di setiap test? exit 1 jika tidak (sebelum commit)
node tools/test-users.mjs --fix     # tulis / perbaiki annotation dari asUser(); tag dan annotation lain tidak diubah
node tools/test-users.mjs --list    # TC -> users (dasar login selektif nanti)
```
 
- `--fix` menambah atau memperbaiki annotation `users`, menghapus `users` yang sudah tidak dipakai, dan mempertahankan annotation lain. Jalankan ulang tidak mengubah apa-apa.
- Reporter hanya mengirim annotation `partial` dan `variation` ke `results.json`; `users` tidak ikut terkirim ke TCMS.
 
Tahap berikutnya (belum dibuat): setup project hanya login user yang tercantum di TC yang dipilih (`--list` + run setup), lalu kunci per akun di Jenkins agar build yang tidak berbagi akun bisa paralel.