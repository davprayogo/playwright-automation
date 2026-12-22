# Playwright Automation Script Rules (Page Object)
 
Standar penulisan Page Object untuk automation Lumina menggunakan Playwright + TypeScript.
Referensi implementasi: `src/core/BasePage.ts`, `src/menus/area-masters/AreaMastersPage.ts`, `tests/area-masters.spec.ts`.
Struktur folder lengkap: `README.md`. Aturan TCMS (data set, tag TC, fase, **multi login & otorisasi**): `docs/AUTOMATION_RULES_TCMS.md`.
 
---
 
## 0. Struktur Folder (ringkas)
 
| Lokasi | Isi |
|---|---|
| `src/core/` | `BasePage.ts`, `constants.ts` (teks & nilai standar Lumina), `table-helper.ts`; login & user: `users.ts`, `LoginPage.ts`, `SessionPage.ts`; otorisasi: `AccessPage.ts` |
| `src/menus/{menu}/` | Semua milik satu menu: `{MenuName}Page.ts`, `{menu}.data.ts`, `{menu}.tcms.ts` |
| `src/tcms/` | Integrasi TCMS (termasuk fixture `asUser`). Tidak import dari `src/menus/` kecuali `registry.ts` |
| `src/utils/` | `screenshot.ts`, `network.ts`, `import-file.ts` (file import dari template Lumina, SheetJS) |
| `tests/` | `{menu}.spec.ts`, satu file per menu; `auth.setup.ts` (login semua user sekali, setup project) |
| `.auth/` | Sesi login per user, dibuat `auth.setup.ts`. **Wajib** di `.gitignore`, tidak di-archive Jenkins |
| `.tcms/` | `users.json`: daftar user dari TCMS › Test Users (`tools/pull-users.mjs` di laptop, pipeline di Jenkins). **Wajib** di `.gitignore` |
| `test-data/run-setup/` | Contoh run setup manual |
| `docs/` | Rules, `TEST_USERS.md` (akun test yang harus dibuat di Lumina) dan dokumen plan |
 
- Nama folder menu = nama menu kebab-case = nama file spec. *Production Line Masters* → `src/menus/production-line-masters/` dan `tests/production-line-masters.spec.ts`.
- Import selalu lewat alias `@core/*`, `@tcms/*`, `@menus/*`, `@utils/*`, bukan path relatif lintas folder (`../../`). Di dalam satu folder menu boleh `./`.
- Nama file di import ditulis **persis** sama dengan nama file, termasuk huruf besar-kecil (`@core/users`, bukan `@core/Users`). Windows tidak membedakan, tetapi agent Jenkins (Linux) gagal dengan `Cannot find module`.
 
---
 
## 1. Struktur File & Class
 
- Satu menu = satu folder `src/menus/{menu}/` dan satu file Page Object di dalamnya, nama file & class dalam **PascalCase** + suffix `Page`.
  - Contoh: menu *Area Masters* → `src/menus/area-masters/AreaMastersPage.ts` → `export class AreaMastersPage`.
- Setiap Page **wajib** meng-import dan meng-extend `BasePage` (abstract class) agar bisa memanggil base functions:
 
```typescript
import { BasePage, type DetailFieldMap } from "@core/BasePage";
import { deleteConfirmMessage } from "@core/constants";
import type { AreaMaster } from "./area-master.data";
 
export class AreaMastersPage extends BasePage { ... }
```
 
- Tipe data input ada di folder menu yang sama: `{menu}.data.ts`, contoh `src/menus/area-masters/area-master.data.ts`.
- `page` sudah tersedia dari `BasePage` (`protected readonly page`). Jangan buat constructor baru di Page menu kecuali ada kebutuhan khusus.
- Page Object bekerja pada `page` yang diberikan, user siapa pun. Untuk user lain cukup `new AreaMastersPage(await asUser("readonly"))`; Page Object **tidak** tahu dan tidak memilih user (`docs/AUTOMATION_RULES_TCMS.md` 13.10).
 
### 1.1 File Spec (Test): Satu Menu = Satu File
 
- Semua test case satu menu, **positive dan negative**, ditulis di **satu file spec**: `tests/{nama-menu-kebab-case}.spec.ts`.
  - Contoh: *Production Line Masters* → `tests/production-line-masters.spec.ts`.
  - **Jangan** memisah file per tipe test (contoh: `production-line-masters.negative.spec.ts` atau `*.positive.spec.ts` tidak boleh), dan jangan memisah folder per tipe (`tests/crud/`, `tests/seed/`). Test otorisasi dan multi login juga di file spec menu itu.
- Satu `test.describe("MOM-xx {Nama Menu}")` per file. Helper, `beforeEach` dan `afterEach` dipakai bersama oleh semua test di file itu.
- **Urutan test** mengikuti FSD Section 9:
  - Dikelompokkan per subsection dengan komentar `// ---------- 9.x {Judul} ----------`.
  - Di dalam kelompok, diurutkan berdasarkan **TC ID**. Positive dan negative bercampur sesuai urutan TC ID, tidak dipisah per tipe.
- Setiap test **wajib diberi tag** sesuai kolom Type di FSD Section 9: `@positive` atau `@negative`. Spec TCMS juga memberi tag `@{TC ID}` (lihat `docs/AUTOMATION_RULES_TCMS.md`).
 
  ```typescript
  const POSITIVE = { tag: "@positive" };
  const NEGATIVE = { tag: "@negative" };
 
  test("TC-MOM98-008 Create an area with all fields", POSITIVE, async ({ page }, testInfo) => { ... });
  test("TC-MOM98-010 Factory and Name with only spaces are refused", NEGATIVE, async ({ page }, testInfo) => { ... });
  ```
 
  Untuk menjalankan sebagian saja, pakai `--grep`, bukan file terpisah:
 
  ```bash
  npx playwright test tests/production-line-masters.spec.ts --grep @negative
  ```
 
- **Komentar header** di awal file berisi: TC yang diotomasi per tag, TC yang hanya sebagian (*partial*), TC yang tidak diotomasi beserta alasannya, dan **user** yang dipakai test (multi login).
- Test yang hanya mengotomasi sebagian step diberi annotation `partial` dengan alasan step yang tidak diotomasi:
 
  ```typescript
  test.info().annotations.push({ type: "partial", description: "Step 2 not automated: ..." });
  ```
 
- **Data referensi dari menu lain** (contoh: Area → Storage Location → Process Master):
  - Spec TCMS (feature FSD sudah format Section 9.1 / 9.2): dibuat oleh provider TCMS dari data set, **tidak** oleh helper di spec.
  - Spec lama: dibuat lewat Page Object menu itu (`@menus/{menu}/...`) langsung di spec. Jangan membuat folder helper per menu (`tests/fixtures/` tidak dipakai lagi).
 
---
 
## 2. Rule Path Menu
 
- `path` mengikuti **menu path di FSD**, ditulis dalam **kebab-case** (huruf kecil, antar kata dipisah tanda `-`, antar level dipisah `/`).
- Dideklarasikan sebagai `readonly path`.
 
| Menu path di FSD | `path` |
|---|---|
| Master Data > Plant Structures > Area Masters | `/master-data/plant-structures/area-masters` |
 
```typescript
readonly path = "/master-data/plant-structures/area-masters";
```
 
- **Cek URL aktual di browser** sebelum menulis `path`. Route di UI bisa berbeda dari nama menu di FSD. Contoh: menu *Production Line Masters* memakai route `/master-data/plant-structures/production-lines`.
  - Jika berbeda, pakai **URL aktual** (agar test bisa jalan), tulis komentar di atas `path` yang menyebut sumbernya, dan **catat sebagai temuan** ke pemilik FSD.
- Nama **folder menu** tetap mengikuti nama menu di FSD (`production-line-masters`), bukan route.
- Menu yang punya test case otorisasi juga meng-export posisinya di burger menu: `export const AM_MENU: MenuRef = { group: "Plant Structures", path: AM_PATH };` (`group` = level di atas nama menu di FSD Section 7.4). `path` yang sama dipakai `readonly path`, agar keduanya tidak berbeda.
 
---
 
## 3. Sumber Field: FSD Section 7.5
 
Daftar field untuk UI **list** dan **detail** diambil dari FSD **Section 7.5 System Design User Interface**. Jangan menebak field dari UI atau dari menu lain.
 
| Bagian FSD | Dipakai untuk | Yang diambil |
|---|---|---|
| **7.5.1 List View** | Kolom tabel di list | Nama **Column** → parameter `columnName` di `openDetailByColumn` / `selectRowsByColumn`, assertion kolom list (`expectListColumns`). Kolom **Quick Search** dan **Default Filter** dipakai untuk test search/filter. |
| **7.5.1 Actions on the list** | Button di list | Contoh: New → `openCreatePage`, Delete → `selectRowsByColumn` + `clickDelete`. |
| **7.5.2 Form View – Header fields** (dan tabel/line jika ada) | Input di halaman Create/Edit; label di Detail | Nama **Field** → locator `{prefix}-{field-name}-input` dan `DETAIL_LABELS`; **Required** → field mandatory/optional di tipe data; **Behavior** → max length & aturan input. |
| **7.5.2 Status bar** | Button di halaman detail | Contoh: Edit → `clickEdit`, Save → `clickSave`, Delete → `clickDetailDelete`. |
| **8.2 Action visibility**, **10.1 Action-Level Authorization** | Tombol dan menu per aksi | Test otorisasi lewat `AccessPage` (Section 5.3) |
 
Aturan:
 
- Field yang **read only** di semua mode (contoh: Active) **tidak** dibuat locator input dan tidak di-`fill`.
- Nama field/kolom di script harus **sama persis** dengan Section 7.5 (huruf besar-kecil termasuk).
- Tipe data (`{menu}.data.ts`) memakai field dari 7.5.2: Required = Yes → property wajib, Required = No → property optional (`?`).
- Jika Section 7.5 berbeda dengan UI aktual atau test-id dari tim FE, **catat sebagai temuan** ke pemilik FSD, jangan diam-diam mengikuti salah satunya.
 
Contoh (MOM-98 Area Masters):
 
- List (7.5.1): Factory, Name, Floor, Division, Description, Remark, Active
- Form (7.5.2): Factory*, Name*, Floor, Division, Description, Remark, Active (read only)
 
---
 
## 4. Rule Locator Input
 
> **Config:** `playwright.config.ts` memakai `testIdAttribute: "id"`. Artinya `getByTestId("x")` mencari elemen dengan **`id="x"`**, bukan `data-testid`. Semua test-id di rules ini adalah nilai atribut `id` di HTML.
 
Format test id:
 
```
{prefix-menu}-{field-name}-input
```
 
- **prefix-menu**: huruf awal setiap kata pada nama menu, huruf kecil. *Area Masters* → `am`.
- **field-name**: nama field sesuai FSD, huruf kecil, kebab-case jika lebih dari satu kata (contoh: *Area Code* → `area-code`).
- **Field relasi ke menu lain** (combobox yang memilih record menu lain; di data model FSD kolomnya foreign key berakhiran `_id`, contoh `area_master_id`): field-name **tanpa** akhiran `-id`. Cukup nama relasinya (dikonfirmasi QA, 7 Des 2026).
 
  | Menu | Field | Kolom data model | Test id input | Bukan |
  |---|---|---|---|---|
  | Digi Tag Masters | Area | `area_master_id` | `dtm-area-master-input` | `dtm-area-master-id-input` |
  | Digi Tag Masters | Equipment Digi Tag Template | `equipment_digi_tag_template_id` | `dtm-equipment-digi-tag-template-input` | `dtm-equipment-digi-tag-template-id-input` |
  | Bin Masters | Rack | `rack_master_id` | `bm-rack-master-input` | `bm-rack-master-id-input` |
  | Production Line Masters | Storage Location | `storage_location_id` | `pl-storage-location-input` | `pl-storage-location-id-input` |
 
  - Wrapper field (tempat error inline) mengikuti aturan yang sama, tanpa `-input`: `dtm-area-master`.
  - Field teks yang namanya kebetulan berakhiran "ID" tetapi **bukan** relasi tetap memakai `-id`. Contoh *Shelf ID* (kolom `shelf_id`, teks biasa) → `dtm-shelf-id-input`.
- Locator dideklarasikan sebagai **private arrow function** dengan prefix `input` + nama field (camelCase).
 
```typescript
private inputName = () => this.page.getByTestId("am-name-input");
private inputDescription = () => this.page.getByTestId("am-description-input");
private inputFloor = () => this.page.getByTestId("am-floor-input");
private inputArea = () => this.page.getByTestId("dtm-area-master-input"); // relasi: tanpa "-id"
```
 
> **Id dinamis.** Sebagian id dibuat ulang setiap render, contoh `cf-row-13-field-input` → `cf-row-27-field-input`. Jangan tulis id lengkapnya.
> 1. Cari bagian id yang **tetap** (awalan dan/atau akhiran), lalu batasi pencarian ke wadah yang stabil: `panel.locator('[id^="cf-row-"][id$="-field-input"]')`.
> 2. Jika tidak ada bagian yang tetap: pakai role + nama/placeholder/teks (`getByRole("combobox", { name })`, `getByPlaceholder`), tetap di dalam wadah stabil.
> 3. Jangan pakai id yang sepenuhnya acak (contoh `:r1a:`, `react-select-5-input`). Minta tim FE menambahkan id tetap.
 
> ⚠️ Test id harus disepakati dengan tim Dev (FE). Jika prefix bentrok antar menu (contoh: *Area Masters* & *Asset Maintenance* sama-sama `am`), gunakan prefix yang ditetapkan Dev/FSD.
 
---
 
## 5. BasePage vs Page Menu
 
### 5.1 Apa yang masuk ke mana
 
| Masuk `src/core/BasePage.ts` | Masuk `src/core/constants.ts` | Tetap di Page menu (`src/menus/{menu}/`) |
|---|---|---|
| Locator & aksi yang **sama di semua menu**: button standar (Create, Edit, Save, Delete, More), dialog, tabel list (header, baris), detail view (title H6, baris label/nilai), select option, Custom Filter, pesan standar (load gagal). | Teks & nilai standar Lumina: pesan, teks konfirmasi, empty state, ikon/badge list, kondisi Custom Filter. | Hal yang **khusus menu**: `path`, `{PREFIX}_MENU` (`MenuRef`), locator input `{prefix}-*-input`, `DETAIL_TITLE_FIELD`, `DETAIL_LABELS`, pesan bisnis menu (contoh `AM_MESSAGES`), alur bisnis (`create`, `update`, `delete`, `deleteFromDetail`), wrapper bertipe data menu (`expectDetail`, `expectInList`). |
 
Page Object khusus di `src/core/` (bukan Page menu, extend `BasePage`):
 
| File | Isi | Dipakai oleh |
|---|---|---|
| `LoginPage.ts` | Login SSO / Operator Login Key sampai "All Modules" | `tests/auth.setup.ts` saja |
| `SessionPage.ts` | Pilih server / module | `LoginPage` |
| `AccessPage.ts` | Menu dan tombol tampil / tersembunyi per user (otorisasi) | Test otorisasi di spec menu (Section 5.3) |
 
Aturan:
 
- **Sebelum menulis function baru di Page menu, cek `BasePage` (dan `AccessPage` untuk otorisasi) dulu.** Jika sudah ada, pakai. Jangan menulis ulang locator atau logic yang sama.
- Function yang ditulis di Page menu tapi ternyata dibutuhkan oleh menu kedua → **pindahkan ke `BasePage`** (jangan copy-paste ke Page lain).
- Teks standar yang dipakai >1 menu → **pindahkan ke `constants.ts`**. Jangan ditulis langsung di Page atau spec.
- Function `BasePage` yang hanya dipakai dari dalam Page (locator mentah, helper generik) dibuat `protected`. Aksi & assertion yang dipanggil dari spec dibuat `public`.
- Jangan ubah perilaku function `BasePage` yang sudah dipakai menu lain tanpa mengecek semua pemakainya.
 
### 5.2 Daftar Base Functions
 
**Navigation**
 
| Function | Kegunaan |
|---|---|
| `goto(path)` | Navigasi ke URL menu |
| `openMenu(name)` | Klik menu di navigasi berdasarkan nama |
 
**List view (tabel)**
 
| Function | Kegunaan |
|---|---|
| `expectTableLoaded()` | Tunggu baris **data** pertama **atau** salah satu empty state muncul; baris skeleton tidak dihitung (Section 8.3) |
| `expectTableEmpty()` | Menu **belum punya data**: `TABLE_EMPTY_TEXT` terlihat dan tidak ada baris data |
| `expectNoSearchResult()` | **Search/Filter tanpa hasil**: `TABLE_NO_RESULT_TEXT` terlihat dan tidak ada baris data |
| `tableEmptyState()` / `tableNoResultState()` *(protected)* | Locator teks kedua empty state |
| `tableBody()` / `tableRows()` / `rowByText(text)` | Locator tabel (bawaan) |
| `clickableRows()` | Baris data yang bisa dibuka; baris skeleton tidak ikut |
| `openDetailByColumn(columnName, value)` | Buka detail dari baris dengan nilai kolom tsb (`src/core/table-helper.ts`) |
| `selectRowsByColumn(columnName, values[])` | Centang checkbox baris (`src/core/table-helper.ts`) |
| `expectListColumns(columns[])` | Cek header kolom list ada & terlihat (Section 8.1) |
| `expectRowInList(...values)` | Tepat 1 baris data punya semua nilai sel tsb (persis, case-sensitive) |
| `expectRowNotInList(...values)` | Tidak ada baris data dengan semua nilai sel tsb |
| `listHeader(column)` *(protected)* | Locator `<th>` header |
| `rowByCells(...values)` *(protected)* | Locator baris data berdasarkan nilai sel |
| `listColumnKeys` *(protected, override di Page menu)* | Peta nama kolom → `data-col-key` sel `<td>` (contoh `"Two Step Transfer": "isTwoStepTransfer"`) (Section 8.4) |
| `listCell(rowKey, column)` *(protected)* | Locator sel di kolom `column` pada baris yang punya sel `rowKey` (nilai unik, contoh Code). Kolom yang ada di `listColumnKeys` dicari lewat `data-col-key`; kolom lain lewat posisi header saat test jalan |
| `expectListCell(rowKey, column, value)` | Sel berisi **teks** `value` (persis, case-sensitive) |
| `expectListBoolean(rowKey, column, value)` | Sel Yes/No: ada ikon ceklis (`true`) atau strip (`false`), dan ikon lawannya tidak ada (Section 8.4) |
| `expectListActive(rowKey, active)` | Kolom **Active**: teks badge `Active` / `Inactive` (Section 8.4) |
| `expectListValues(rowKey, values)` | Cek banyak sel 1 baris: `string` → teks, `boolean` → badge (kolom Active) atau ikon (kolom lain) |
 
**Button / action**
 
| Function | Test-id / locator | Kegunaan |
|---|---|---|
| `openCreatePage()` | `button-create` | Buka halaman Create |
| `clickEdit()` | `btn-detail-edit` | Klik Edit di detail view |
| `clickSave()` | `btn-detail-save` | Klik Save di form Create/Edit |
| `clickDelete()` | `record-action-btn-more` → `record-action-btn-delete` | Delete di **list** (baris harus dicentang dulu) |
| `openDetailMore()` | `btn-detail-more` | Buka menu More di **detail view** |
| `clickDetailDelete()` | `btn-detail-more` → `record-action-btn-delete` | Delete di **detail view** |
| `clickDeactivate()` | `record-action-btn-more` → `btn-deactivate` | Deactivate di **list** (baris harus dicentang dulu) |
| `clickDetailDeactivate()` | `btn-detail-more` → `btn-deactivate` | Deactivate di **detail view** |
| `deactivate(columnName, values[], { confirmMessage? })` | `clickDeactivate` → `confirmDialog("Deactivate")` | Alur lengkap Deactivate dari list + assert baris hilang dari list (Section 6.7) |
| `deactivateFromDetail({ confirmMessage? })` | `clickDetailDeactivate` → `confirmDialog("Deactivate")` | Alur Deactivate dari detail view; hasilnya di-assert oleh pemanggil (Section 6.7) |
| `clickActivate()` | `record-action-btn-more` → `btn-activate` | Activate di **list** (baris harus dicentang dulu) |
| `clickDetailActivate()` | `btn-detail-more` → `btn-activate` | Activate di **detail view** |
| `activate(columnName, values[], { confirmMessage? })` | `clickActivate` → `confirmDialog("Activate")` | Alur lengkap Activate dari list yang sudah difilter `showInactiveOnly()` + assert baris hilang dari list tsb (Section 6.7) |
| `activateFromDetail({ confirmMessage? })` | `clickDetailActivate` → `confirmDialog("Activate")` | Alur Activate dari detail view; hasilnya di-assert oleh pemanggil |
 
> Button **More** beda antara list (`record-action-btn-more`) dan detail view (`btn-detail-more`). Item **Delete** di dalam menu More sama di keduanya (`record-action-btn-delete`).
 
**Dialog**
 
| Function | Kegunaan |
|---|---|
| `confirmDialog(buttonName = "Save")` | Tunggu dialog terlihat → klik button → **tunggu proses selesai** (semua request API selesai dan tenang) → tunggu dialog tertutup (Section 7.1) |
| `clickAndWaitForProcessing(button)` *(protected)* | Klik button yang memproses data, lalu tunggu sampai request API (fetch/XHR) yang dimulai sejak klik selesai dan tidak ada request terbuka selama `PROCESSING_WAIT.quietMs` (Section 7.1) |
| `expectDialogText(text)` | Cek teks konfirmasi sebelum klik button dialog (contoh `deleteConfirmMessage(n)`) |
| `expectNoDialog(name)` | Pastikan dialog dengan title tsb tidak muncul (contoh: `"Duplicate Record"`). Memakai `dialogByTitle` |
| `dialog()` *(protected)* | Locator dialog |
| `dialogByTitle(title)` *(protected)* | Dialog dengan nama aksesibel = `title`, **atau** dialog yang memuat elemen dengan teks persis `title`. Dipakai `expectDialogWithTitle`, `expectNoDialog`, preview import. Lihat Section 13.9 |
 
**Detail view**
 
| Function | Kegunaan |
|---|---|
| `expectDetailOpened(title)` | Cek title H6 (Section 9.1) |
| `expectDetailValue(label, value)` | Cek 1 nilai field; `""` → `-` (Section 9.2) |
| `expectDetailFields(expected, map)` *(protected)* | Cek banyak field sekaligus pakai `DetailFieldMap` |
| `detailTitle(text)` / `detailValue(label)` *(protected)* | Locator title & nilai field. Nilai dicari dari label untuk semua layout detail Lumina (label dibungkus, label-nilai berdampingan, `dt`/`dd`); ikon di samping label dilewati (Section 9.2) |
| `detailLink(label)` *(protected)* | Locator hyperlink nilai field: elemen nilai itu sendiri atau link di dalamnya (Section 9.3) |
| `expectDetailLink(label, text)` | **Opsional.** Memastikan nilai field **adalah** hyperlink dengan teks persis. Tidak perlu untuk cek nilai biasa |
| `openDetailLink(label)` | Klik hyperlink nilai field (membuka record yang dituju) |
 
**Custom Filter (list view)** (Section 8.5)
 
| Function | Kegunaan |
|---|---|
| `openCustomFilter()` | Klik `cf-trigger`, tunggu panel, klik `cf-reset` jika ada kondisi sebelumnya |
| `applyCustomFilter(field, operator, value)` | 1 kondisi: pilih field → operator → value → `cf-apply` → tunggu list |
| `showInactiveOnly()` | Tampilkan record tidak aktif saja: `Active` `=` `FALSE` (`CF_INACTIVE_ONLY`) |
| `customFilterPanel()` *(protected)* | Panel filter: `<form>` yang berisi `cf-apply` |
| `customFilterControl(part)` *(protected)* | Kontrol baris kondisi lewat awalan + akhiran id: `field-input`, `operator-combobox`; untuk `value`: elemen `role="combobox"` yang id-nya memuat `-value` (input atau div) |
| `listOption(name)` / `pickListOption(name)` *(protected)* | Option dropdown yang **seluruh teksnya** = `name` (huruf besar-kecil diabaikan, ikon di dalam option tidak mengganggu); option bisa dirender di luar panel |
| `chooseInCombobox(control, name)` *(protected)* | Buka combobox → ketik **hanya jika** option belum tampil dan kontrol bisa diketik → klik option → cek nilai yang tampil |
 
**Pesan error & toast** (Section 10)
 
| Function | Kegunaan |
|---|---|
| `clickSaveConfirmIfAsked()` | Untuk save yang diharapkan **ditolak**: klik Save, klik Save di konfirmasi hanya jika muncul, lalu tunggu jawaban server (Section 7.1) |
| `expectFormStillOpen()` | Save ditolak: form masih terbuka (Save masih tampil) |
| `expectFieldError(fieldId, message)` | Error **inline** di bawah field (di dalam wrapper `{fieldId}`) |
| `expectToast(message)` | **Toast** berisi pesan: teks persis (`string`) atau pola persis (`RegExp`) |
| `expectToastWithTitle(title, texts)` | **Toast dengan judul** (contoh `STD_TOASTS.deleted`): judul dan setiap teks tampil, sebagai elemen terpisah atau satu elemen berisi semuanya (urut). Aturan waktu sama dengan `expectToast` (Section 10.2) |
| `toastScope()` *(protected)* | Wadah toast. Sementara seluruh halaman, dipersempit setelah DOM toast dikonfirmasi |
| `expectDialogWithTitle(title, texts[])` | **Modal** dengan judul dan potongan teks |
| `expectMessage(message)` | Teks persis (`string`) atau pola persis (`RegExp`) ada di halaman, lokasi tidak dicek. Hanya jika lokasi pesan belum diketahui |
| `expectLoadFailed()` | List atau halaman record **gagal load** karena server error (HTTP 5xx): pesan standar `LOAD_FAILED_TEXT` (Section 10.3) |
 
**Import (MOM-0029, list view)** (ditambah 15 Des 2026, menu pertama: Master Plants)
 
| Function | Kegunaan |
|---|---|
| `openImport()` | Klik Import di list (`im-btn-open-import`), dialog import terbuka |
| `downloadImportTemplate(folder)` | Download template dari dialog (`im-btn-download-template`) ke `folder` (mis. `testInfo.outputPath()`), nama file dari Lumina. Return path |
| `uploadImportFile(file)` | Isi file ke `<input type="file" id="im-uploader-file-input">` di drop zone `im-uploader-file` (input tersembunyi, `setInputFiles` tetap bisa; dialog file OS tidak dibuka). Belum dikirim |
| `submitImport()` | Klik **Import** di dialog "Import Records" (button tanpa id: role + nama persis), tunggu proses (`clickAndWaitForProcessing`, Section 7.1), lalu modal **"Preview Import"** harus terbuka. Belum ada yang disimpan |
| `cancelImport()` | Klik **Cancel** di dialog "Import Records" |
| `expectImportPreview({ total?, created?, updated?, errors? })` | Ringkasan preview, hanya jumlah yang diberikan yang dicek (contoh `{n} data to import`, `{n} will be created`, `{n} will be updated`). Teks ada di `IMPORT_PREVIEW` |
| `expectImportRowStatus(row, status)` | Kolom **Import Status** baris data `row` = teks persis, contoh `IMPORT_PREVIEW.status.insert` (`Insert`) |
| `expectImportRowErrors([{ row, message }])` | Import Status baris data `row` memuat pesan error (`string` = sebagian teks sel, `RegExp` = satu elemen di sel) |
| `expectStartImportDisabled()` | Start Import nonaktif selama ada baris gagal (dikonfirmasi) |
| `startImport()` | Klik **Start Import** (`im-btn-start-import`), tunggu proses, preview tertutup. Di sinilah data disimpan |
| `tryStartImportAndClose()` | File dengan baris gagal: klik Start Import **hanya jika enabled**, lalu tutup preview (`im-btn-cancel`). Pemanggil lalu membuktikan di list bahwa tidak ada yang tersimpan |
| `closeImportPreview()` | Klik **Cancel** di preview (`im-btn-cancel`) jika masih terbuka |
| `expectImportDone()` | Import selesai: tidak ada dialog yang tetap terbuka |
| `importButton()` *(protected)* | Locator Import, dipakai juga `AccessPage.expectImportAction` |
 
Function di `@utils/import-file` (bukan `BasePage`, tidak butuh `page`):
 
| Function | Kegunaan |
|---|---|
| `fillImportTemplate(template, out, rows)` | Tulis baris ke template yang di-download, simpan sebagai `out` (format sama dengan template). **Menolak** template yang sudah berisi baris data dan kolom yang tidak ada di template |
| `readImportHeaders(file)` | Header baris 1 (dicek di TC download template) |
| `countImportRows(file)` | Jumlah baris data di bawah header (template harus `0`) |
| `importFileType(file)` | MIME type untuk `testInfo.attach` |
 
Aturan import:
 
- **File selalu dibuat dari template yang di-download dari Lumina**, lalu baris ditulis ke file itu dengan `fillImportTemplate(template, out, rows)` dari `@utils/import-file`. Jangan membuat file import dari nol: sheet, header dan format harus milik Lumina, sehingga kolom yang berubah membuat test gagal dengan pesan jelas.
- **Template harus kosong di bawah header.** SheetJS menulis nilai kosong (`""`) sebagai "tidak ada sel", dan itu **tidak menghapus** sel yang sudah ada. Baris contoh di template akan tercampur ke baris test (contoh: Plant Name yang sengaja dikosongkan terisi nama dari baris contoh, sehingga test "kolom wajib kosong" lolos padahal salah). `fillImportTemplate` menolak template seperti itu, dan TC download template mengecek `countImportRows(template) === 0`. Jika suatu menu memang memberi template dengan baris contoh: tambahkan fungsi pengosong baris di `@utils/import-file`, jangan melonggarkan pengecekan.
- `@utils/import-file` memakai **SheetJS** (dev dependency `xlsx`). Bisa membaca dan menulis `.xlsx`, `.xls` dan `.csv`, termasuk `.xlsx` yang tidak dibuat oleh Excel. **Jangan** kembali ke `exceljs`: library itu gagal membaca template Lumina (`Cannot read properties of undefined (reading 'sheets')`, 16 Des 2026) dan tidak bisa menulis `.xls`.
  - **Pasang build dari CDN SheetJS** (`https://cdn.sheetjs.com/`) dengan versi dikunci di `package.json`, bukan `npm i -D xlsx`. Versi di registry npm berhenti di 0.18.5 dan punya celah keamanan yang sudah diketahui (prototype pollution dan ReDoS saat membaca file). Jenkins harus bisa mengakses `cdn.sheetjs.com` saat `npm ci`; jika tidak, simpan file `.tgz`-nya di repo.
  - Build gratis SheetJS **tidak menyimpan** data validation (dropdown) dan style saat menulis ulang file. Sekarang tidak masalah (template Master Plants tanpa dropdown). Jika template menu lain memakai dropdown dan Lumina memeriksanya, file yang di-upload bisa ditolak: lihat file evidence di laporan.
- Nilai baris hanya dari data set (`data.get`), label data set = nama kolom template. Variasi (kolom kosong, lower case) diberi annotation `variation`.
- Dua file dilampirkan ke laporan (`testInfo.attach`) sebagai evidence: **template asli** dari Lumina (sebelum diisi) dan **file yang di-upload**. Jika template berubah, isinya langsung terlihat di laporan.
- Record yang dibuat import diserahkan ke cleanup seperti record form: buka halaman record lalu `data.created(ds)`.
- **"Nothing is saved"** (import ditolak, save dibatalkan, kode huruf kecil tidak boleh jadi record baru) dicek dengan pola `expectNothingSaved(data, [[ds, code], ...])` di spec, **bukan** hanya `expectNotInList`. Jika aplikasi ternyata menyimpan (bug, justru yang dicari test), record itu diserahkan ke cleanup **dulu**, baru test digagalkan. Tanpa ini record bug tertinggal di Lumina. Page menu menyediakan `countInList(code)` (hitung baris tanpa assertion). Contoh: `tests/master-plants.spec.ts`.
- Import yang membuat banyak record **tanpa** data set per record (contoh 1.000 baris) tidak diotomasi: provider tidak bisa menghapusnya. Tetap Manual sampai ada cleanup massal.
- Test-id import dikonfirmasi QA (16 Des 2026). Dialog "Import Records" punya 2 button: `Cancel` dan `Import`. Uploader menerima `.xls` dan `.xlsx`; `@utils/import-file` menangani keduanya (dan `.csv`). Format lain membuat test gagal dengan pesan jelas.
- **Alur import (dikonfirmasi 16 Des 2026):** Import → upload → Import → modal **"Preview Import"** → **Start Import**. Preview memuat **semua** baris file (bukan hanya yang gagal) dengan kolom Row No, field, dan **Import Status** (`Insert` untuk baris baru, `Update` untuk baris yang mengubah record yang ada). Data baru disimpan setelah Start Import.
  - Sel preview dicari lewat `td[data-col-key]`: `rowNumber`, `code`, `name`, `remark`, `errors` (Import Status). Button: `im-btn-reupload`, `im-btn-cancel`, `im-btn-start-import`.
  - **Row No** = nomor baris spreadsheet (header = baris 1): baris data pertama tampil `2`. Test tetap memberi nomor baris **data**; `IMPORT_ROW_OFFSET = 1` di `@core/constants` (dikonfirmasi).
  - Teks preview ada di `IMPORT_PREVIEW` (`@core/constants`).
  - **Start Import nonaktif** selama ada baris gagal (dikonfirmasi): cek dengan `expectStartImportDisabled()`. Test baris gagal tetap menutup preview lewat `tryStartImportAndClose()` lalu membuktikan di list (`expectNothingSaved`) bahwa tidak ada yang tersimpan.
- Re-Upload (`im-btn-reupload`) belum diotomasi: test membuka dialog import baru untuk file yang diperbaiki.
 
**Form**
 
| Function | Kegunaan |
|---|---|
| `selectOptions(locator, name)` | Pilih option di combobox (ketik untuk filter, klik option, cek nilai) |
| `setToggle(fieldId, on)` / `expectToggle(fieldId, on)` | Toggle Lumina: set / cek status |
| `expectOption(locator, name)` / `expectNoOption(locator, name)` | Combobox menampilkan / tidak menampilkan option |
 
**Tipe yang di-export dari `@core/BasePage`**
 
| Nama | Isi |
|---|---|
| `DetailFieldMap<T>` | `{ titleField?, labels }`: pemetaan field data → tampilan detail view |
 
**Konstanta yang di-export dari `@core/constants`**
 
| Nama | Isi |
|---|---|
| `DETAIL_EMPTY_DISPLAY` | `"-"`: tampilan field kosong di detail view |
| `TABLE_EMPTY_TEXT` | `"No data. Please add it first."`: menu belum punya data |
| `TABLE_NO_RESULT_TEXT` | `"No data found. Please try again with different search criteria."`: Search/Filter tanpa hasil |
| `LIST_BOOLEAN_ICON` | `{ true: "check", false: "minus" }`: `aria-label` ikon Yes/No di list (Section 8.4) |
| `LIST_ACTIVE_COLUMN` / `LIST_ACTIVE_BADGE` | `"Active"` / `{ true: "Active", false: "Inactive" }`: kolom Active dan teks badge-nya |
| `deleteConfirmMessage(count)` | Teks konfirmasi Delete standar: `"Delete 1 Record?"` (1 data) / `"Delete {qty} Records?"` (lebih dari 1) (Section 7) |
| `duplicateRecordMessage(fields)` | Pola pesan duplikat untuk 1 atau lebih field (Section 10.2) |
| `maxLengthMessage(max, entered)` | Pesan inline teks melebihi batas: `"Maximum {max} characters ({entered} entered)"` |
| `apiMaxLengthMessage(field, max, entered)` | Pesan API teks melebihi batas: `"The length of {Field} must be {Max} characters or fewer. You entered {n} characters."` |
| `LOAD_FAILED_TEXT` / `LOAD_FAILED_MESSAGE` | Pesan standar halaman gagal load (2 baris) dan pola persisnya (Section 10.3) |
| `PROCESSING_WAIT` | `{ quietMs: 700, maxMs: 20000 }`: batas tunggu setelah klik button konfirmasi (Section 7.1) |
| `escapeRegExp(text)` | Escape teks untuk dipakai di `RegExp` |
| `CF_INACTIVE_ONLY` | `{ field: "Active", operator: "=", value: "FALSE" }`: kondisi Custom Filter untuk record tidak aktif |
| `STD_MESSAGES` | Pesan standar: `required`, `inactiveRecord`, `recordNotExist` (inline), `deleteInUse`, `deleteInUseList` (toast) |
| `STD_DIALOGS` | Modal standar: `outdated` (Data Outdated) |
| `STD_TOASTS` | Toast standar dengan judul: `deleted` (Record Deleted, dikonfirmasi toast 21 Des 2026) |
 
### 5.3 AccessPage: Menu dan Tombol per User (Otorisasi)
 
Pengecekan "menu / tombol tampil untuk user ini atau tidak" (FSD Section 8.2, 10.1) sama untuk semua menu, jadi ada di `src/core/AccessPage.ts`, **bukan** di Page menu. Aturan lengkap, termasuk langkah kontrol wajib dan user yang dipakai: `docs/AUTOMATION_RULES_TCMS.md` **13.10.4**.
 
| Function | Locator | Kegunaan |
|---|---|---|
| `expectMenuShown(menu: MenuRef, shown)` | Burger `module-menu` → grup `module-menu-item-*` → `a[href="{path}"]` di `module-menu-popper` | Menu tampil (dan tidak `aria-disabled`) / tidak ada di burger menu. Grup dibuka dulu jika tertutup |
| `closeMenu()` | `module-menu` | Tutup burger menu |
| `expectNewAction(shown)` | `button-create` | New di list (Create) |
| `expectListDeleteAction(shown, column, value)` | `record-action-btn-more` → `record-action-btn-delete` | Delete di list (Delete); `shown` mencentang baris dulu |
| `expectEditAction(shown)` | `btn-detail-edit` | Edit di halaman record (Update) |
| `expectDetailDeleteAction(shown)` | `btn-detail-more` → `record-action-btn-delete` | Delete di halaman record (Delete) |
| `expectImportAction(shown)` | `im-btn-open-import` (sama dengan `BasePage.openImport`) | Import di list (Import, MOM-0029) |
| `LIST_DELETE_PARTIAL` | — | Teks annotation `partial` untuk cek Delete list yang tersembunyi (tanpa centang baris) |
 
- Locator tombol sama dengan function `BasePage` (`openCreatePage`, `clickEdit`, `clickDelete`, `clickDetailDelete`). Jika test-id tombol berubah, ubah keduanya.
- Burger menu tidak ada di halaman sampai tombol burger diklik, dan grup bisa tertutup: jangan mencari link menu dengan `getByRole("link")` di halaman.
- Page menu tetap yang membuka halaman (`open()`, `openDetail()`); `AccessPage` hanya mengecek.
 
---
 
## 6. Rule Per Action (di Page menu)
 
### 6.1 Open (list page)
 
```typescript
async open() {
  await this.goto(this.path);
  await this.expectTableLoaded();
}
 
async openDetail(name: string) {
  await this.open();
  await this.openDetailByColumn("Name", name);
  await this.expectDetailOpened(name);
}
```
 
### 6.2 Create
 
Urutan wajib: `openCreatePage` → isi field → `clickSave` → `confirmDialog("Save")` → `expectDetailOpened`.
 
```typescript
async create(data: AreaMaster) {
  await this.openCreatePage();
  await this.fillForm(data);
  await this.clickSave();
  await this.confirmDialog("Save");
  await this.expectDetailOpened(data.name);
}
```
 
### 6.3 Update
 
Urutan wajib: `openDetailByColumn` → `clickEdit` → isi field → `clickSave` → `confirmDialog("Save")` → `expectNoDialog("Duplicate Record")` → `expectDetailOpened`.
 
```typescript
/** Field undefined = not touched, "" = cleared. */
async update(oldName: string, data: Partial<AreaMaster>) {
  await this.openDetailByColumn("Name", oldName);
  await this.clickEdit();
  await this.fillForm(data);
  await this.clickSave();
  await this.confirmDialog("Save");
  await this.expectNoDialog("Duplicate Record");
  await this.expectDetailOpened(data.name ?? oldName);
}
```
 
### 6.4 Delete dari List
 
Data **wajib di-select terlebih dahulu**. Urutan wajib: `selectRowsByColumn` → `clickDelete` → `expectDialogText(deleteConfirmMessage(jumlah))` → `confirmDialog("Delete")` → `expectRowNotInList`.
 
```typescript
import { BasePage } from "@core/BasePage";
import { deleteConfirmMessage } from "@core/constants";
 
/** Checks "Delete 1 Record?" / "Delete {qty} Records?". */
async delete(names: string[]) {
  await this.selectRowsByColumn("Name", names);
  await this.clickDelete();
  await this.expectDialogText(deleteConfirmMessage(names.length));
  await this.confirmDialog("Delete");
  for (const name of names) await this.expectNotInList(name);
}
```
 
- Teks konfirmasi **selalu** dicek di dalam fungsi Page (tidak opsional), dari jumlah baris yang dicentang. Spec tidak perlu (dan tidak boleh) mengirim teks konfirmasi sendiri.
 
### 6.5 Delete dari Detail View (button More)
 
Di detail view, **Delete ada di dalam menu More** (`btn-detail-more`). Pakai `clickDetailDelete()`, yang membuka More detail lalu klik `record-action-btn-delete`.
 
- **Jangan** pakai `clickDelete()` di detail view: function itu membuka More milik **list** (`record-action-btn-more`).
- **Jangan** panggil `openDetailMore()` lalu `clickDelete()`: More akan diklik dua kali dan yang kedua salah tempat.
- Item lain di menu More detail view (contoh: Duplicate, Archive) dibuat sebagai function `BasePage` baru dengan pola yang sama: `openDetailMore()` → klik item.
 
Urutan wajib: `openDetail` → `clickDetailDelete` → `expectDialogText(deleteConfirmMessage(1))` → `confirmDialog("Delete")` → `open` → `expectRowNotInList`.
 
```typescript
async deleteFromDetail(name: string) {
  await this.openDetail(name);
  await this.clickDetailDelete();
  await this.expectDialogText(deleteConfirmMessage(1)); // "Delete 1 Record?"
  await this.confirmDialog("Delete");
  await this.open();
  await this.expectNotInList(name);
}
```
 
### 6.6 Cancel Delete
 
```typescript
async cancelDelete(names: string[]) {
  await this.selectRowsByColumn("Name", names);
  await this.clickDelete();
  await this.expectDialogText(deleteConfirmMessage(names.length));
  await this.confirmDialog("Cancel");
  for (const name of names) await this.expectInList(name);
}
```
 
### 6.7 Deactivate & Activate (proses active/inactive umum Lumina)
 
Deactivate dan Activate memakai menu **More** yang sama dengan Delete, lalu button `btn-deactivate` / `btn-activate`, lalu konfirmasi dengan button **Deactivate** / **Activate**. Karena prosesnya sama di semua menu, alurnya ada di `BasePage` (bukan di Page menu seperti Delete).
 
| Aksi | Dari | Urutan | Function |
|---|---|---|---|
| Deactivate | **List** (default, record aktif) | `selectRowsByColumn` → More (`record-action-btn-more`) → `btn-deactivate` → `confirmDialog("Deactivate")` → `expectRowNotInList` | `deactivate(columnName, values)` |
| Deactivate | **Detail view** | More (`btn-detail-more`) → `btn-deactivate` → `confirmDialog("Deactivate")` | `deactivateFromDetail()` |
| Activate | **List** setelah `showInactiveOnly()` | `selectRowsByColumn` → More → `btn-activate` → `confirmDialog("Activate")` → `expectRowNotInList` | `activate(columnName, values)` |
| Activate | **Detail view** | More (`btn-detail-more`) → `btn-activate` → `confirmDialog("Activate")` | `activateFromDetail()` |
 
```typescript
// List: rows leave the list, because the default filter shows Active = Yes only
await plPage.open();
await plPage.deactivate("Code", [data.code]);
 
// Activate again: inactive rows show only with the Custom Filter
await plPage.open();
await plPage.showInactiveOnly();
await plPage.activate("Code", [data.code]); // rows leave the inactive-only list
await plPage.open();
await plPage.expectInList(data.code);       // back in the default list
 
// Detail view: assert the result yourself
await plPage.openDetail(data.code);
await plPage.deactivateFromDetail();
await plPage.open();
await plPage.expectNotInList(data.code);
```
 
Aturan:
 
- Label button konfirmasi adalah **`Deactivate`** / **`Activate`**, bukan `Yes`/`OK`.
- `deactivate()` dan `activate()` sudah mengakhiri dengan assertion (baris keluar dari list yang sedang tampil). `deactivateFromDetail()` dan `activateFromDetail()` **belum**, karena tampilan halaman sesudahnya belum dikonfirmasi: pemanggil wajib menambahkan assertion (Section 7).
- Teks konfirmasi belum dikonfirmasi. Jika sudah diketahui, kirim lewat `confirmMessage`.
- Di Page menu, boleh dibuat wrapper bertipe data menu (contoh `deactivateLine(code)` → `this.deactivate("Code", [code])`), tetapi jangan menulis ulang langkahnya.
- **Record tidak aktif tersembunyi dari list default.** Cleanup yang menghapus lewat list default **tidak bisa** menemukan record yang sudah di-deactivate. Spec lama: `open()` → `showInactiveOnly()` → hapus dari list itu, dan catat record yang di-deactivate agar cleanup tahu jalurnya. Spec TCMS: cleanup by nomor record oleh provider, tidak perlu filter.
 
**Membuat data tidak aktif untuk test.** Data tidak aktif **tidak** boleh mengandalkan data yang sudah ada di environment. Buat record lewat UI, lalu deactivate.
 
- **Spec TCMS:** data set dengan State *Inactive* di Section 9.1 dibuat aktif lalu dinonaktifkan oleh provider sebelum body test. Menonaktifkan record selama test (contoh "user lain menonaktifkan") lewat `data.deactivate(ds, await asUser("admin2"))` (`docs/AUTOMATION_RULES_TCMS.md` 13.4).
- **Spec lama:** helper di spec memindahkan kode ke daftar "tidak aktif":
 
```typescript
const deactivateArea = async (name: string) => {
  await areaPage.open();
  await areaPage.deactivate("Name", [name]);
  created = created.filter((n) => n !== name);
  inactiveAreas.push(name);
};
 
// afterEach: aktif dari list default, tidak aktif dari showInactiveOnly()
```
 
- Pakai record **cadangan** untuk dinonaktifkan, agar record utama yang dipakai test lain di file yang sama tidak ikut tidak aktif.
- Untuk kasus "record dinonaktifkan / diubah / dihapus **user lain** saat form masih terbuka", jalankan aksi itu di page **user lain** (`await asUser("admin2")`), lalu klik Save di page pertama. **Jangan** pakai `context().newPage()`: page itu login dengan akun yang sama (`docs/AUTOMATION_RULES_TCMS.md` 13.10).
 
---
 
## 7. Rule Umum
 
- **Selalu `await` setiap aksi Playwright** (`click`, `fill`, `expect`, dll.). Aksi tanpa `await` berjalan di latar belakang, dan langkah berikutnya bisa jalan sebelum klik selesai, sehingga test kadang lolos kadang gagal.
- Field **mandatory** selalu di-`fill`; field **optional** di-`fill` hanya jika ada di data (`undefined` = tidak disentuh, `""` = dikosongkan).
- Setiap action yang mengubah data (Create/Update/Delete) **harus diakhiri assertion** (`expect`) yang membuktikan hasilnya.
- **Tidak ada kredensial di kode** (username, password, Operator Login Key), juga tidak di komentar. Login hanya lewat `tests/auth.setup.ts` dengan kredensial dari env (`docs/AUTOMATION_RULES_TCMS.md` 13.10.2).
- **Jangan menelan error** dengan `.catch(() => {})` untuk melanjutkan alur (contoh: login, simpan). Error yang ditelan membuat test gagal di tempat lain dengan pesan yang membingungkan, atau lolos padahal salah. Pengecualian: tunggu terbatas yang hasilnya memang boleh tidak ada (contoh: menunggu menu More terbuka di `AccessPage`), dengan komentar alasannya.
- Label button modal konfirmasi (standar Lumina):
  - Konfirmasi **Save** (Create/Update): `Cancel` & `Save` → `confirmDialog("Save")` atau `confirmDialog("Cancel")`.
  - Konfirmasi **Delete** (list/detail): `Cancel` & `Delete` → `confirmDialog("Delete")` atau `confirmDialog("Cancel")`.
  - Jangan pakai `Yes`/`No`/`OK`, walaupun FSD menulis demikian; catat sebagai temuan FSD.
- **Teks konfirmasi Delete** (standar Lumina, dikonfirmasi dari UI, list dan detail view):
 
  | Jumlah data | Teks | Di script |
  |---|---|---|
  | 1 data | `Delete 1 Record?` | `deleteConfirmMessage(1)` |
  | Lebih dari 1 | `Delete {qty} Records?` (contoh `Delete 2 Records?`) | `deleteConfirmMessage(qty)` |
 
  - Teks ini **menggantikan** teks konfirmasi per menu di FSD (contoh MOM-99 `Delete {N} production lines?` / `Delete production line {Code}?`, MOM-98 `Delete {N} areas?` / `Delete area {Name}?`). Ikuti UI dan **catat sebagai temuan** ke pemilik FSD.
  - Selalu buat lewat `deleteConfirmMessage()` dari `@core/constants`, jangan tulis teksnya langsung di Page atau spec. Jika teks berubah lagi, cukup ganti 1 fungsi.
  - Perhatikan bentuk tunggal/jamak: `Record` (1) vs `Records` (2+).
- Nama header kolom (`openDetailByColumn` / `selectRowsByColumn` / `expectListColumns`) harus sama persis dengan FSD 7.5.1.
- Gunakan `getByTestId` (= atribut `id`, lihat Section 4) untuk input form dan button. **Jangan** tulis `locator("#...")` untuk elemen yang punya id; pakai `getByTestId`. Hindari selector CSS/XPath. Pengecualian:
  - Nilai field di detail view (Section 9.2) memakai XPath berbasis label selama `<p>` belum punya id.
  - Baris data list memakai `clickableRows()` (`tbody > tr[class*="cursor-pointer"]`) dari `BasePage`.
  - Header kolom list memakai `listHeader()`, karena `id="table-sort-btn"` dipakai berulang di setiap kolom (bukan id unik).
  - Sel list memakai `td[data-col-key="..."]` di `listCell()` (Section 8.4), karena `<td>` tidak punya id.
  - Kontrol Custom Filter memakai awalan + akhiran id `[id^="cf-row-"][id$="-..."]` di `customFilterControl()` (Section 8.5), karena angka di tengah id berubah setiap render.
  - Burger menu di `AccessPage` memakai `button[id^="module-menu-item-"]` (grup, angka di id) dan `a[href="{path}"]` (item menu, tanpa id).
 
### 7.1 Menunggu Proses Setelah Konfirmasi
 
**Masalah:** setelah button konfirmasi diklik (Save, Delete, Deactivate, Activate, Reload, ...), aplikasi masih mengirim request ke server dan memuat ulang data. Jika langkah berikutnya langsung jalan (buka list, cek detail, klik Edit), test membaca data **lama** atau mengklik halaman yang belum siap → test gagal padahal aplikasinya benar.
 
**Solusi (sudah di `BasePage`, berlaku otomatis untuk semua menu):** setiap klik button di dialog lewat `confirmDialog()` / `clickSaveConfirmIfAsked()` memakai `clickAndWaitForProcessing()`:
 
1. Mulai mencatat request API (fetch/XHR) **sebelum** klik.
2. Klik button.
3. Tunggu sampai semua request yang tercatat selesai (sukses, gagal, atau digagalkan `failApi`) **dan** tidak ada request terbuka selama `PROCESSING_WAIT.quietMs` (700 ms). Jeda ini juga menangkap request lanjutan, contoh: POST save → GET detail record → GET list.
4. Batas maksimum `PROCESSING_WAIT.maxMs` (20 detik). Jika masih ada request terbuka, test **lanjut** dengan warning di console berisi request yang menggantung; assertion berikutnya yang menentukan lulus/gagal.
 
| Klik | Lama tunggu |
|---|---|
| Save / Delete dengan request ke server | Selama request + request lanjutan berjalan, + 700 ms tenang |
| Cancel (tanpa request) | ± 700 ms |
 
Aturan:
 
- **Jangan** menambah `page.waitForTimeout(...)` (sleep tetap) setelah konfirmasi di Page menu atau spec. Sleep tetap terlalu pendek di server lambat (tetap gagal) dan membuang waktu di server cepat. Waktu tunggu sudah diatur di `BasePage`.
- Klik button konfirmasi **selalu** lewat `confirmDialog(buttonName)` atau `clickSaveConfirmIfAsked()`, jangan `dialog.getByRole("button").click()` langsung.
- Button lain yang memproses data tanpa dialog (contoh Apply di Custom Filter, Import) boleh memakai `clickAndWaitForProcessing(button)` dari Page menu.
- Jika aplikasi butuh jeda lebih lama di antara dua request (test masih gagal karena data belum siap), naikkan `PROCESSING_WAIT.quietMs` di `@core/constants`, satu tempat untuk semua menu.
- **Toast** tetap aman: `expectToast` dipanggil sesudah tunggu ini (± 1 detik setelah request terakhir). Jika toast di aplikasi hilang lebih cepat dari itu, laporkan, karena `quietMs` perlu diturunkan untuk pengecekan toast.
 
---
 
## 8. Rule Expected Result: List View
 
### 8.1 Header Kolom Tabel
 
Header tabel list Lumina bisa di-sort dan di-drag, sehingga `<th>` memakai `role="button"`, **bukan** `columnheader`. Label kolom ada di dalam `<button id="table-sort-btn">`:
 
```html
<thead>
  <tr>
    <th><!-- checkbox select_all --></th>
    <th role="button" aria-roledescription="sortable">
      <span aria-label="drag-nine-dots" role="img">…</span>     <!-- handle drag -->
      <button id="table-sort-btn">Name<div>…ikon sort…</div></button>
    </th>
    …
  </tr>
</thead>
```
 
Aturan:
 
- Pakai `expectListColumns()` dari `BasePage`. **Jangan** pakai `getByRole("columnheader", ...)` karena hasilnya selalu 0 elemen.
- Header dicari dari label dengan nama kolom **persis**, sehingga `SAP` tidak cocok dengan `SAP Reference`. Ada **dua layout header** (dikonfirmasi 16 Des 2026, Master Plants):
  - kolom **bisa di-sort**: label di `<button id="table-sort-btn">` (contoh Plant Code);
  - kolom **tidak bisa di-sort**: label berupa teks biasa tanpa button (contoh Remark).
  `listHeader()` / `listColumnIndex()` menerima keduanya (`headerLabel()` di `BasePage`). Jangan menulis locator header yang hanya mencari button.
- Jangan pakai `#table-sort-btn` sebagai selector, karena id itu dipakai berulang di setiap kolom.
- Nama kolom diambil dari FSD **Section 7.5.1** (kolom dengan Show/Hide = **Show**), ditulis persis.
- Cek **keberadaan** kolom saja, bukan urutan, karena user bisa drag kolom dan urutan bisa tersimpan per user.
 
```typescript
await areaPage.open();
await areaPage.expectListColumns([
  "Factory", "Name", "Floor", "Division", "Description", "Remark", "Active",
]); // FSD MOM-98 Section 7.5.1
```
 
### 8.2 Baris Data di List
 
- Pakai `expectRowInList(...values)` / `expectRowNotInList(...values)` dari `BasePage`.
  - Mencari di `clickableRows()`, jadi baris skeleton (loading) tidak ikut terhitung.
  - Setiap nilai harus sama **persis** dengan isi satu sel (case-sensitive, setelah trim).
  - Beri nilai tambahan untuk membedakan baris yang namanya sama (contoh: Name + Factory).
- Di Page menu, buat wrapper bertipe data menu agar spec mudah dibaca:
 
```typescript
async expectInList(name: string, factory?: string) {
  await this.expectRowInList(...this.rowCells(name, factory));
}
```
 
- Untuk "nothing is saved" pada record yang **dibuat** test (Input data set), pakai pola `expectNothingSaved` (Section 5.2, Aturan import), bukan `expectNotInList` saja: record yang salah tersimpan harus diserahkan ke cleanup sebelum test gagal.
 
### 8.3 List Siap & List Kosong
 
List dianggap siap jika **salah satu** terlihat:
 
1. **Baris data** pertama (`clickableRows()`), atau
2. **Empty state** (tidak punya id, dicari dari teks persis):
 
| Kondisi | Teks | Konstanta (`@core/constants`) | Assertion |
|---|---|---|---|
| Menu **belum punya data** sama sekali | `No data. Please add it first.` | `TABLE_EMPTY_TEXT` | `expectTableEmpty()` |
| **Quick Search / Filter** tanpa hasil | `No data found. Please try again with different search criteria.` | `TABLE_NO_RESULT_TEXT` | `expectNoSearchResult()` |
 
```html
<!-- Empty state (tidak punya id) -->
<div>
  <div><span aria-label="clipboard" role="img">…</span></div>
  <p>No data. Please add it first.</p>
</div>
```
 
```typescript
async expectTableLoaded() {
  await expect(
    this.clickableRows()
      .first()
      .or(this.tableEmptyState())
      .or(this.tableNoResultState()),
  ).toBeVisible();
}
```
 
Aturan:
 
- **Jangan** pakai `tableRows()` untuk menunggu list, karena baris skeleton loading juga `<tr>` sehingga pengecekan bisa lolos sebelum data selesai dimuat.
- Empty state dicari dari **teks persis** (`exact: true`) lewat konstanta di `@core/constants`, karena tidak punya id. Jangan tulis teksnya langsung di Page/spec, dan jangan pakai class Tailwind atau ikon `clipboard`. Jika teks berubah, cukup ganti 1 konstanta.
- Pakai assertion yang **sesuai kondisi**, jangan ditukar:
  - Test Search/Filter tanpa hasil → `expectNoSearchResult()`. Jika yang muncul justru `No data. Please add it first.`, itu bug (filter dianggap menghapus semua data), dan test harus gagal.
  - Test menu tanpa data → `expectTableEmpty()`.
  - Test list **gagal load** (server error) → `expectLoadFailed()` (Section 10.3), bukan empty state.
- Keduanya juga mengecek jumlah baris data = 0.
- `expectTableLoaded()` hanya memastikan list **selesai dimuat**, bukan bahwa data tertentu ada. Untuk memastikan data ada, tetap pakai `expectRowInList`.
- `expectTableLoaded()` yang gagal di halaman user lain sering berarti user itu **tidak punya Read** di menu tersebut: Lumina menampilkan "Page Not Found". Cek snapshot halaman dan akun user di `docs/TEST_USERS.md` sebelum mengubah script.
- Jika tim FE menambahkan id pada empty state (usulan: `table-empty-state` dan `table-no-result-state`), ganti locator ke `getByTestId`.
 
### 8.4 Nilai Yes/No & Active di List
 
Di list view, kolom Yes/No **tidak** tampil sebagai teks `Yes`/`No`:
 
| Kolom | Tampilan di UI | Nilai di spec | Assertion |
|---|---|---|---|
| Kolom Yes/No (contoh: Two Step Transfer, Bin Managed) | Ikon ceklis = `true`, ikon strip = `false` | `true` / `false` | `expectListBoolean()` |
| **Active** | Badge hijau bertuliskan `Active` (`true`); `Inactive` untuk `false` | `true` / `false` | `expectListActive()` |
 
DOM aktual Lumina (dikonfirmasi dari UI):
 
```html
<!-- Kolom Yes/No: ikon, tanpa teks -->
<td data-col-key="isProductionLine" class="py-1.6 text-center break-words">
  <div class="px-4 py-3 text-left"><div class="w-5 flex items-center justify-center">
    <span aria-label="check" role="img" class="… text-success-main">        <!-- true -->
      <svg aria-hidden="true"><use xlink:href="/assets/icon-outline-….svg#check"></use></svg>
      <style>@keyframes spin {…}</style>
    </span>
  </div></div>
</td>
<td data-col-key="isTwoStepTransfer" …>
  … <span aria-label="minus" role="img" class="…">…</span> …            <!-- false -->
</td>
 
<!-- Kolom Active: badge berisi teks (DOM belum dikonfirmasi) -->
<td><span class="…green…">Active</span></td>
```
 
- Setiap ikon Lumina berisi blok `<style>` (keyframes). Playwright mengabaikan isi `<style>` di `toHaveText`, jadi tidak mengganggu pengecekan teks.
 
**Mencari sel: pakai `data-col-key`, bukan posisi header.** Setiap `<td>` Lumina punya `data-col-key` berisi nama field (camelCase, sama dengan nama field di model data). Posisi `<th>` di header tidak selalu sejajar dengan posisi `<td>` di baris (contoh: ada kolom checkbox/aksi yang tidak punya header, atau kolom tambahan di luar FSD), sehingga mencari sel lewat urutan header bisa membaca **sel yang salah**.
 
- Di Page menu, isi `listColumnKeys` untuk setiap kolom yang dicek per sel. Wajib untuk kolom Yes/No dan Active:
 
  ```typescript
  /** <td data-col-key> of the Yes/No list columns, as seen in the UI. */
  protected override readonly listColumnKeys = {
    "Two Step Transfer": "isTwoStepTransfer",
    "Auto Transfer to Repair": "isAutoRepairTransfer",
    Active: "isActive",
  };
  ```
 
- Nilai `data-col-key` diambil dari UI (Inspect sel `<td>`), bukan ditebak dari FSD. Jika key salah, `listCell` gagal dengan pesan `No cell with data-col-key=...`.
- Kolom yang tidak ada di `listColumnKeys` tetap dicari lewat posisi header (perilaku lama). Jika kolom teks juga terbaca dari sel yang salah, tambahkan key-nya.
 
**Ikon dicek keberadaannya, bukan terlihat atau tidak.** Ikon Lumina adalah sprite SVG eksternal (`<use xlink:href="/assets/icon-outline-….svg#check">`). Di trace Playwright dan kadang di headless, ikon ini **tidak tergambar**, padahal elemennya ada.
 
- `expectListBoolean` membaca `aria-label` semua ikon di sel (`getByRole("img", { includeHidden: true })`, hanya elemen yang punya `aria-label`) dan mengharapkan **tepat satu**: `["check"]` atau `["minus"]`.
  - `includeHidden: true`: ikon tetap terhitung walaupun dianggap tersembunyi (contoh: induknya `aria-hidden`).
  - Hanya elemen ber-`aria-label`: `<svg aria-hidden>` di dalam ikon juga ber-role `img` tetapi tanpa label, jadi tidak dihitung.
- Jika gagal, pesan error memuat ikon yang **ditemukan** dan HTML sel (tanpa `<style>`). Cara membacanya:
 
  | Pesan error | Arti | Tindakan |
  |---|---|---|
  | `Received ["check"]` padahal expected `["minus"]` | Nilai tersimpan berbeda dari yang diharapkan | Cek data/aplikasi (kandidat bug), bukan script |
  | `Received []` dan `Cell HTML` tanpa ikon | Sel kosong (nilai belum ada / `null`) | Cek nilai record di detail atau API; kandidat bug |
  | `Received []` tetapi `Cell HTML` berisi ikon | Ikon tidak memakai `role="img"` + `aria-label` | Sesuaikan `LIST_BOOLEAN_ICON` atau minta FE menambahkan atribut |
  | Error `No cell with data-col-key=...` | Key kolom salah | Perbaiki `listColumnKeys` dari Inspect `<td>` |
 
- Ikon tidak tampil di trace viewer itu **normal** dan bukan penyebab test gagal. Untuk mencari penyebab, baca pesan error dan cek tab DOM/Snapshot di trace: elemen `<span aria-label="check">` harus ada di sel.
 
Aturan:
 
- **Jangan** pakai `expectListCell(..., "Yes")` / `"No"` untuk kolom Yes/No: sel ikon tidak punya teks, jadi pasti gagal.
- Ikon dicari dari `role="img"` + `aria-label` lewat konstanta `LIST_BOOLEAN_ICON` (sama seperti ikon `clipboard` di empty state). Jangan pakai class Tailwind, path `<svg>`, atau warna.
- `expectListBoolean` juga memastikan ikon lawannya **tidak** ada di sel yang sama.
- Badge Active dicek dari **teks**, bukan warna: warna hanya dari class Tailwind dan tidak dicek.
- Di spec, tulis nilai Yes/No sebagai `boolean`, bukan string. Di Page menu, buat tipe nilai list agar TypeScript menolak salah tipe:
 
```typescript
/** Yes/No list columns: icon, or the Active badge. */
type PlmBooleanColumn = "Two Step Transfer" | "Auto Transfer to Repair" | "Active";
 
export type PlmListValues = Partial<
  Record<Exclude<PlmListColumn, PlmBooleanColumn>, string> &
    Record<PlmBooleanColumn, boolean>
>;
 
// di dalam class
async expectLine(code: string, values: PlmListValues) {
  await this.expectListValues(code, values);
}
```
 
Pemakaian di spec:
 
```typescript
await plPage.expectLine(data.code, {
  Name: data.name,               // teks
  "Two Step Transfer": false,    // ikon strip
  "Auto Transfer to Repair": true, // ikon ceklis
  Active: true,                  // badge "Active"
});
```
 
- FSD Section 7.5 biasanya menulis kolom ini sebagai `Yes` atau `No`. Tampilan ikon/badge di UI berbeda dari teks FSD: **catat sebagai temuan** ke pemilik FSD (Section 3).
- Jika `aria-label` ikon atau teks badge di UI berbeda, cukup ganti konstanta `LIST_BOOLEAN_ICON` / `LIST_ACTIVE_BADGE` di `@core/constants`.
 
### 8.5 Custom Filter & Record Tidak Aktif
 
List default hanya menampilkan record **aktif** (Default Filter `Active = Yes`, diterapkan otomatis). Record tidak aktif hanya tampil lewat **Custom Filter** yang diterapkan manual.
 
Langkah di UI: `cf-trigger` → pilih field **Active** (`input name="field"`) → pilih operator **=** (`role="combobox"`, teks awal `Operator`) → pilih value **FALSE** (`input name="value"`) → **Apply** (`cf-apply`) → list memuat ulang dan hanya menampilkan record tidak aktif.
 
DOM aktual Lumina (diringkas):
 
```html
<form class="…">
  <p>Custom Filter</p>
  <div id="cf-btn-custom-filter-toggle">…</div>                  <!-- id tetap -->
  …
  <div id="cf-row-13-field" role="group">                        <!-- 13 berubah tiap render -->
    <input id="cf-row-13-field-input" placeholder="Field" role="combobox" name="field">
  </div>
  <div id="cf-row-13-operator" role="group">
    <div id="cf-row-13-operator-combobox" role="combobox" aria-controls="cf-row-13-operator-listbox">Operator</div>
  </div>
  <button id="cf-row-13-btn-delete" aria-label="Delete filter">…</button>
  <button id="cf-btn-add-condition">Condition</button>
  <button id="cf-btn-add-group">Group</button>
  <button id="cf-reset" type="reset">Reset</button>                <!-- id tetap -->
  <button id="cf-apply" type="submit">Apply</button>               <!-- id tetap -->
</form>
```
 
Aturan:
 
- Pakai `showInactiveOnly()` untuk menampilkan record tidak aktif, dan `applyCustomFilter(field, operator, value)` untuk kondisi lain. Jangan menulis ulang langkahnya di Page menu atau spec.
- Teks option ditulis persis seperti di UI: field `Active`, operator `=`, value `FALSE` (huruf besar). Option dipilih dengan nama **persis**, jadi `Active` tidak tertukar dengan option lain yang mengandung kata itu (contoh `Inactive Date`).
- Id baris kondisi (`cf-row-{angka}-…`) **dinamis**: dicari lewat awalan `cf-row-` + akhiran (`-field-input`, `-operator-combobox`, `-value-input`) **di dalam** panel (`<form>` yang berisi `cf-apply`). Id yang tetap (`cf-trigger`, `cf-apply`, `cf-reset`) dicari dengan `getByTestId`.
- Operator nonaktif sampai field dipilih: urutan wajib field → operator → value.
- **Value** adalah dropdown (dikonfirmasi): `TRUE` / `FALSE`, **huruf kapital semua**. Konstanta `CF_INACTIVE_ONLY.value` = `"FALSE"`; jangan tulis `"false"` / `"No"`.
  - Kontrol value baru muncul setelah operator dipilih, dan bentuknya (input atau div) tidak dipatok: `customFilterControl("value")` mengambil elemen `role="combobox"` yang id-nya memuat `-value` di baris kondisi.
  - **Jangan mengetik** ke dropdown pilih-saja: `chooseInCombobox` hanya mengetik jika option belum tampil setelah dropdown dibuka **dan** kontrolnya input yang bisa diketik.
  - Option dicocokkan dari **seluruh teksnya**, tanpa membedakan huruf besar-kecil (UI bisa menampilkan kapital lewat CSS, dan option bisa berisi ikon). Nilai yang tampil setelah dipilih dicek dengan aturan yang sama.
  - Jika value gagal dipilih, pesan error memuat `Options shown: [...]` (option yang benar-benar tampil) dan `Row HTML` (HTML baris filter). Kirim dua baris itu untuk diagnosa, jangan hanya screenshot trace.
- `openCustomFilter()` menekan `cf-reset` jika masih ada kondisi dari langkah sebelumnya, agar filter tidak bertumpuk.
- `applyCustomFilter` hanya menunggu list selesai dimuat. Pemanggil tetap meng-assert baris yang diharapkan (`expectInList` / `expectNotInList`), karena `expectTableLoaded()` bisa lolos sebelum list memuat ulang.
- Filter berlaku sampai halaman dibuka ulang. Panggil `open()` untuk kembali ke list default sebelum langkah yang mengharapkan list default.
- Saat ini hanya 1 kondisi yang didukung (baris pertama). Kondisi ganda (`cf-btn-add-condition`, AND/OR, group) belum diotomasi.
 
---
 
## 9. Rule Expected Result: Detail View
 
### 9.1 Title (H6)
 
Setelah Create/Update berhasil (dan saat membuka detail), halaman **detail view** menampilkan **title berupa `<h6>`** yang berisi **nilai field identitas** record (contoh Area Masters: **Name**).
 
- Pakai `expectDetailOpened(title)` dari `BasePage`: `getByRole("heading", { level: 6, name, exact: true })`.
  - `level: 6` → hanya H6, tidak tertukar dengan heading lain.
  - `exact: true` → sama persis, termasuk huruf besar-kecil (contoh `Main Store` → `MAIN STORE`).
- Nilai dibandingkan **setelah trim**.
- Field identitas yang menjadi title per menu diambil dari FSD (field utama di Section 7.5.2) **dan dicek di UI**. Jika FSD tidak menyebut, konfirmasi ke tim FE dan catat.
 
### 9.2 Nilai Field
 
Di detail view, nilai field **bukan input**, melainkan teks (`<p>`, `<a>`, `<dd>`, ...). Lumina punya **lebih dari satu layout** label/nilai, dan satu halaman bisa memakai beberapa layout sekaligus (contoh Production Lines: field utama memakai layout A, kartu Area/Factory/Floor/Division memakai layout B):
 
```html
<!-- A. Label dibungkus div (field utama) -->
<div>
  <div><p>Factory</p>[ikon info]</div>  <!-- label (+ ikon opsional) -->
  <p>F1</p>                             <!-- nilai: <p>, <a> atau <p><a> -->
</div>
 
<!-- B. Label dan nilai berdampingan (kartu, contoh data Area di Production Lines) -->
<div class="flex w-fit flex-col gap-y-3 rounded-2xl …">
  <div class="flex items-start gap-3"><p>Factory</p><p>GAORM27</p></div>
  <div class="flex items-start gap-3"><p>Area</p><p>AREA B AORM27</p></div>
  <div class="flex items-start gap-3"><p>Floor</p><p>2</p></div>
</div>
 
<!-- C. Pola lain dengan struktur sama, contoh <dl><dt>Label</dt><dd>Nilai</dd></dl> -->
```
 
**Kasus yang pernah terjadi:** locator lama `//div[p[normalize-space()='Area']]/following-sibling::*[1]` hanya cocok untuk layout A. Di layout B, `div` yang berisi `<p>Area</p>` adalah **baris** Area, sehingga "elemen setelahnya" adalah **baris Floor** → test membaca `Floor3`, bukan nilai Area. Test gagal padahal aplikasinya benar.
 
**Cara `detailValue(label)` mencari nilai sekarang (dinamis, satu locator untuk semua layout):**
 
1. **Label** = elemen yang seluruh teksnya persis `{Label}` **dan** elemen pertama di induknya (elemen terdalam, bukan pembungkusnya). Syarat "elemen pertama" membuat nilai yang kebetulan sama dengan nama label lain (contoh Storage Location bernilai `Area`) tidak dianggap label.
2. **Nilai** = elemen pertama **setelah label** yang punya teks terlihat (layout B, C).
3. Jika setelah label tidak ada elemen berteks (layout A), nilai = elemen pertama berteks **setelah induk label**.
4. "Teks terlihat" tidak menghitung isi `<style>`/`<script>`: ikon Lumina (`<span role="img"><svg/><style>…</style></span>`) di samping label **dilewati**, tidak pernah dianggap nilai.
5. Field kosong tampil `-` (teks), jadi tetap ditemukan.
6. Label dengan tanda kutip (contoh `Line's Note`) aman: label diubah ke literal XPath oleh `xpathLiteral()`.
 
Jika gagal, pesan error ditambah baris diagnosa:
 
| Diagnosa | Arti | Tindakan |
|---|---|---|
| `resolved to 1 value(s): ["X"]` dan X bukan nilai yang diharapkan | Locator benar, nilai di aplikasi berbeda | Cek data/aplikasi (kandidat bug), bukan script |
| `resolved to 0 value(s)` | Label tidak ditemukan, atau layout baru yang tidak cocok dengan langkah 1–3 | Cek ejaan label (FSD 7.5.2 vs UI), lalu Inspect DOM detail. Jika layout baru, perbarui `detailValue()` di `BasePage` saja dan tambahkan contohnya di section ini |
| `resolved to 2 value(s)` / `The label shows more than once` | Label yang sama tampil di dua tempat (contoh dua section) | Persempit wadah pencarian (minta id section ke FE) |
 
Aturan:
 
- **Jangan** pakai locator input (`{prefix}-{field}-input`) atau `toHaveValue` untuk detail view. Locator input hanya untuk Create/Edit.
- Nilai dicek lewat `expectDetailValue(label, value)` atau `expectDetailFields(expected, map)` dari `BasePage`. **Jangan** menulis XPath/locator nilai detail sendiri di Page menu atau spec, dan **jangan** memakai `following-sibling::*[1]` dari pembungkus label: itu bergantung pada satu layout saja.
- Jika ada layout detail baru, ubah **hanya** `detailValue()` di `BasePage` (satu tempat untuk semua menu), lalu uji dengan contoh HTML semua layout (A, B, C, ikon di samping label, hyperlink, nilai `-`, nilai yang sama dengan nama label lain) sebelum commit.
- Tidak memakai class Tailwind (`flex items-start gap-3`, `w-20`, dll.): class berubah tanpa pemberitahuan.
- Pengecekan memakai `toHaveText`: **sama persis** dan **case-sensitive**, setelah trim. Jangan pakai `toContainText`.
- **Field kosong tampil sebagai `-`.** Di spec tetap tulis `""`. `BasePage` menerjemahkannya lewat `DETAIL_EMPTY_DISPLAY`. Jangan tulis `"-"` langsung di spec.
  - Keterbatasan: input `-` dari user tidak bisa dibedakan dari field kosong. Untuk test yang butuh membedakan, cek lewat form Edit atau API.
- **Field title tidak punya baris label/nilai.** Field yang tampil sebagai H6 (contoh: Name) tidak muncul lagi sebagai baris `<p>`.
  - Di Page menu, definisikan `DETAIL_TITLE_FIELD` dan **keluarkan** field itu dari `DETAIL_LABELS`. Tipe `Exclude<keyof T, typeof DETAIL_TITLE_FIELD>` membuat TypeScript menolak jika field title dimasukkan lagi.
  - `expectDetailFields` otomatis mengecek field title lewat H6.
  - **Jangan** menganggap semua field di FSD 7.5.2 tampil sebagai baris. Cek UI/HTML detail view dulu.
- Field non-teks (contoh: Active checkbox) tidak dicek lewat helper ini; `expectDetailFields` akan melempar error jika diberi nilai non-string.
- Jika tim FE menambahkan test-id pada `<p>` nilai (usulan: `{prefix}-{field-name}-value`), ganti locator `detailValue()` di `BasePage` ke `getByTestId`.
 
Di Page menu (khusus menu):
 
```typescript
import { BasePage, type DetailFieldMap } from "@core/BasePage";
import type { AreaMaster } from "./area-master.data";
 
/** Field shown as the detail view H6 title — it has no label/value row. */
const DETAIL_TITLE_FIELD = "name" as const;
 
/** Label/value rows — FSD Section 7.5.2, minus the title field. */
const DETAIL_LABELS: Record<
  Exclude<keyof AreaMaster, typeof DETAIL_TITLE_FIELD>,
  string
> = {
  factory: "Factory",
  floor: "Floor",
  division: "Division",
  description: "Description",
  remark: "Remark",
};
 
const DETAIL_FIELDS: DetailFieldMap<AreaMaster> = {
  titleField: DETAIL_TITLE_FIELD,
  labels: DETAIL_LABELS,
};
 
// di dalam class
async expectDetail(expected: Partial<AreaMaster>) {
  await this.expectDetailFields(expected, DETAIL_FIELDS);
}
```
 
Pemakaian di spec:
 
```typescript
await areaPage.openDetail(name);                 // cek H6 title
await areaPage.expectDetail({ factory: "F1", division: "QA", remark: "" }); // remark kosong → UI "-"
await areaPage.expectDetail(data);               // boleh kirim seluruh data: name dicek lewat H6
```
 
### 9.3 Field Hyperlink
 
Field yang menunjuk ke record lain (contoh: Process Master, Storage Location, Area) tampil sebagai **hyperlink** di detail view. Klik link membuka record yang dituju.
 
DOM aktual Lumina (dikonfirmasi dari UI, field Process Master di Production Lines):
 
```html
<div class="flex flex-col break-all sm:flex-row sm:gap-3 items-start">
  <div class="flex items-center gap-1 sm:w-40 shrink-0 text-neutral-70">
    <p class="text-12px md:text-14px leading-5">Process Master</p>          <!-- label -->
  </div>
  <a id="ord-btn-material-no" class="text-primary-main hover:underline …"
     href="/master-data/plant-structures/production-lines/70/process-masters/46">
    <p class="text-12px md:text-14px leading-5">MALAS</p>                  <!-- teks nilai -->
    <span aria-label="link-external" role="img">…svg… <style>…</style></span>  <!-- ikon -->
  </a>
</div>
```
 
Aturan:
 
- **Tidak perlu tahu field mana yang hyperlink.** `expectDetailValue` dan `expectDetail` mengecek nilai dengan cara yang sama untuk teks (`<p>`) maupun hyperlink (`<a>`), karena locator nilai mengambil elemen pertama setelah label apa pun tag-nya (Section 9.2). Field yang hari ini teks lalu besok menjadi link (atau sebaliknya) tidak membuat test gagal.
  - Jangan membuat daftar field hyperlink di Page menu.
  - Field hyperlink yang **kosong** tampil sebagai `-` tanpa link. Di spec tetap tulis `""`.
- Pakai `expectDetailLink(label, text)` **hanya** jika test memang harus membuktikan bahwa nilai itu **adalah** link (contoh: FSD mewajibkan field bisa diklik). Fungsi ini gagal jika nilainya teks biasa.
- Untuk test yang membuka record tujuan, pakai `openDetailLink(label)` lalu assert H6 record tujuan dengan Page menu tujuan (`expectDetailOpened`).
- Link dicari dengan `getByRole("link")` di dalam blok field, bukan `locator("a")` atau `href`: href berisi id record yang berbeda di tiap environment.
- **Jangan** cari link lewat nama: `getByRole("link", { name: "MALAS" })` tidak menemukan apa-apa, karena nama aksesibel link ikut memuat ikon `link-external`.
- **Jangan** pakai `id` link. Contoh di Production Lines: `id="ord-btn-material-no"` adalah id salinan dari menu lain, jadi tidak unik dan tidak sesuai field. Laporkan ke tim FE.
 
---
 
## 10. Rule Expected Result: Pesan Error (Inline, Toast, Modal)
 
### 10.1 Pilih Assertion Sesuai Lokasi Pesan
 
| Lokasi pesan di UI | Contoh | Assertion |
|---|---|---|
| **Inline** di bawah field | `This field is required`, `The selected record is inactive. Select another one` | `expectFieldError(fieldId, message)` (via wrapper Page, contoh `expectFieldErrors`) |
| **Toast / notice** (muncul lalu hilang sendiri) | Kode duplikat, hapus record yang dipakai | `expectToast(message)` |
| **Toast dengan judul** | `Record Deleted` | `expectToastWithTitle(STD_TOASTS.deleted.title, STD_TOASTS.deleted.text)` |
| **Modal** dengan judul | `Data Outdated` | `expectDialogWithTitle(title, texts)` (judul dicari lewat `dialogByTitle`, Section 13.9) |
| Halaman **gagal load** (server error 5xx) | `We couldn't load the data due to a system issue.` / `Please try again.` | `expectLoadFailed()` (Section 10.3) |
| Belum diketahui | Pesan yang lokasinya tidak disebut FSD | `expectMessage(message)`, lalu konfirmasi lokasi di UI dan ganti ke assertion yang tepat |
 
- Lokasi pesan diambil dari **UI aktual**. Jika berbeda dengan FSD atau MOM-0029 (contoh: MOM-0029 menulis modal "Duplicate Record", UI memakai toast), ikuti UI dan **catat sebagai temuan** ke pemilik FSD.
- `expectMessage` adalah assertion paling lemah: tidak membuktikan lokasi pesan. Jangan dipakai jika lokasinya sudah diketahui.
- Pesan yang menyebut **user** (contoh Data Outdated `This record was changed by {User} on {Date Time} ...`): bagian tetapnya lewat `STD_DIALOGS`, nama user lewat `fullNameOf(user)` dari `@core/users` (`docs/AUTOMATION_RULES_TCMS.md` 13.10.3). Hanya bisa diuji jika "user lain" memang akun lain (`asUser`).
 
### 10.2 Toast
 
Pesan yang **dikonfirmasi tampil sebagai toast**:
 
| Kasus | Pesan | Di script (`@core/constants`) |
|---|---|---|
| Nilai unik duplikat, **1 field** | `Another record already has the same {Field}: {Value}. It may be inactive. Please use different values.` | `duplicateRecordMessage([["Code", value]])` |
| Nilai unik duplikat, **2 field atau lebih** | `Another record already has the same {Field 1}: {Value 1}, {Field 2}: {Value 2}. It may be inactive. Please use different values.` | `duplicateRecordMessage([["Factory", f], ["Name", n]])` |
| Hapus record yang **dipakai** record lain (halaman record) | `This record cannot be deleted because it is already used by other records. If it is no longer needed, set it to inactive instead.` | `STD_MESSAGES.deleteInUse` |
| Hapus dari **list**, satu atau lebih record dipakai | `One or more selected records cannot be deleted because they are already used by other records. If they are no longer needed, set them to inactive instead.` (lokasi toast belum dikonfirmasi) | `STD_MESSAGES.deleteInUseList` |
| **Save atau Delete** record yang sudah dihapus user lain (halaman record **dan** list) | Judul `Record Deleted` + `This record was deleted by another user after you opened it. Your changes have not been saved.` | `STD_TOASTS.deleted` lewat `expectToastWithTitle` |
 
```typescript
await plPage.trySave();
await plPage.expectToast(duplicateRecordMessage([["Code", [duplicate.code, existing.code]]]));
await attachScreenshot(page, testInfo, shot("TC-MOM99-013 Detail view setelah Create ditolak")); // langsung
```
 
Aturan:
 
- **Toast hilang sendiri** dalam beberapa detik. Panggil `expectToast` **langsung setelah aksi** (klik Save / konfirmasi Delete). Jangan ada `waitForTimeout`, screenshot, `open()` atau navigasi di antaranya.
- Ambil **screenshot evidence langsung setelah** `expectToast`, sebelum toast hilang. Pengecekan "nothing is saved" (buka list/detail) dilakukan **sesudah** screenshot itu.
- Pesan dicocokkan **persis**: `string` → teks persis; `RegExp` → pola yang di-anchor `^…$` (`duplicateRecordMessage` sudah begitu). Jangan pakai potongan teks atau `toContainText`, karena toast lain dengan teks mirip bisa ikut lolos.
- Urutan field di pesan duplikat mengikuti urutan field unik yang dikonfigurasi menu (FSD), dipisah `, `. Nama field = label field di UI (contoh `Code`).
- **Nilai di pesan duplikat:** jika belum dikonfirmasi apakah yang tampil nilai yang diketik (`pl-01`) atau nilai yang sudah ada (`PL-01`), berikan keduanya sebagai array: `["Code", [typed, existing]]`. Setelah dikonfirmasi di UI, sisakan satu.
- Pesan "hapus record yang dipakai" **tidak menyebut kode/nama record**. Untuk membuktikan record mana yang tidak terhapus, cek list setelah screenshot (`expectInList`).
- `toastScope()` saat ini mencari di seluruh halaman, karena DOM toast belum dikonfirmasi. Setelah HTML toast didapat (Inspect dari snapshot trace Playwright), ganti `toastScope()` di `BasePage` ke wadah toast (contoh `getByRole("alert")` atau id-nya) agar toast tidak tertukar dengan teks yang sama di tempat lain, dan tambahkan pengecekan jenis toast (error/sukses) jika DOM-nya membedakan.
- Toast yang menumpuk (contoh: toast sukses dari aksi sebelumnya masih tampil) tidak mengganggu, karena pencocokan teks persis.
- **Record Deleted** (dikonfirmasi 21 Des 2026): toast, bukan modal, sehingga **tidak ada button `Back to List`** dan halaman **tetap** di tempatnya. Pola di spec:
 
  ```typescript
  await xPage.trySave(); // atau confirmDialog("Delete")
  await xPage.expectToastWithTitle(STD_TOASTS.deleted.title, STD_TOASTS.deleted.text);
  await attachScreenshot(page, testInfo, shot("TC-xxx Step 3 Detail view after Update refused")); // langsung
  await xPage.expectFormStillOpen(); // Save: form tetap terbuka. Delete dari halaman record: expectDetailOpened(...)
  await xPage.open();                // list dibuka oleh script
  await xPage.expectNotInList(name);
  ```
 
  - Jangan panggil `confirmDialog("Back to List")` atau `expectTableLoaded()` sebagai pengganti `open()`: tidak ada modal, dan list tidak terbuka sendiri.
  - FSD (FR-xx, Section 8.3) masih menulis **modal** "Record Deleted" dan "setelah modal, list refresh": catat sebagai temuan; test list memberi annotation `partial` karena refresh otomatis tidak dicek.
 
### 10.3 Halaman Gagal Load (Server Error 5xx)
 
Jika **list** atau **halaman record (detail)** gagal memuat data karena server error (HTTP 500 dan 5xx lain), Lumina menampilkan **pesan standar yang sama di semua menu**, dalam 2 baris:
 
```
We couldn't load the data due to a system issue.
Please try again.
```
 
| Kasus | Assertion | Konstanta (`@core/constants`) |
|---|---|---|
| List gagal load (FR-10 di FSD menu) | `expectLoadFailed()` | `LOAD_FAILED_TEXT` / `LOAD_FAILED_MESSAGE` |
| Halaman record gagal load (FR-20 di FSD menu) | `expectLoadFailed()` | `LOAD_FAILED_TEXT` / `LOAD_FAILED_MESSAGE` |
 
```typescript
// List
await failApi(page, PL_API, ["GET"]);
await plPage.goto(plPage.path);
await plPage.expectLoadFailed();
 
// Halaman record: list dimuat dulu, lalu GET berikutnya digagalkan
await plPage.open();
await failApi(page, PL_API, ["GET"]);
await plPage.openDetailByColumn("Code", code);
await plPage.expectLoadFailed();
```
 
Aturan:
 
- Pesan ini **menggantikan** teks load gagal per menu di FSD (contoh MOM-99 `Production lines could not be loaded. Please refresh the page or contact IT support.`, MOM-98 `Areas could not be loaded. ...`). Jangan simpan teks load per menu di Page menu (`PLM_MESSAGES`, `AM_MESSAGES`). Ikuti standar ini dan **catat sebagai temuan** ke pemilik FSD.
- Selalu pakai `expectLoadFailed()`; jangan tulis teksnya di Page atau spec. Jika teks berubah, cukup ganti `LOAD_FAILED_TEXT`.
- Pencocokan memakai pola persis `LOAD_FAILED_MESSAGE` (`^…$`): kedua kalimat wajib ada, boleh dipisah baris baru, `<br>` atau dua elemen, dan apostrof `couldn't` boleh lurus (`'`) atau miring (`’`). Satu kalimat saja tidak lolos.
- Server error disimulasikan dengan `failApi(page, API, ["GET"])` (default status 500). `failApi` tidak menggagalkan page load HTML, hanya request API, jadi halaman tetap tampil dan bisa menampilkan pesannya.
- Lokasi pesan (isi halaman, toast, atau modal) **belum dikonfirmasi**, jadi `expectLoadFailed()` mencari di seluruh halaman. Setelah DOM-nya diketahui, persempit locator di `BasePage.expectLoadFailed()` saja.
- Ruang lingkup: hanya **load** (GET list / detail). Gagal **simpan / hapus** (database write gagal) tetap memakai pesan FSD `The change could not be saved. Please try again or contact IT support.` sampai ada keputusan lain.
- Halaman menu yang dibuka user **tanpa Read** menampilkan "Page Not Found", bukan pesan load gagal. Itu masalah izin akun, bukan server error.
 
---
 
## 11. Rule Evidence: Screenshot di Akhir Test
 
Setiap test **wajib diakhiri** `attachScreenshot()` sebagai evidence. Screenshot dilampirkan ke laporan Playwright (HTML report), dan untuk run TCMS ditulis reporter ke `test-results/tcms-evidence/`.
 
Utility (`src/utils/screenshot.ts`, import lewat alias `@utils/screenshot`):
 
```typescript
import { Page, TestInfo } from "@playwright/test";
 
/** Padanan WebUI.takeFullPageScreenshot(): dilampirkan ke laporan test. */
export async function attachScreenshot(
  page: Page,
  testInfo: TestInfo,
  name: string,
  fullPage = true,
) {
  await page.waitForTimeout(2000);
  await testInfo.attach(name, {
    body: await page.screenshot({ fullPage }),
    contentType: "image/png",
  });
}
```
 
Aturan:
 
- Panggil sebagai **baris terakhir** di dalam body `test(...)`, **setelah semua assertion**. Karena assertion yang gagal menghentikan test, screenshot ini hanya diambil **jika test pass**.
- Jangan taruh di `afterEach`: `afterEach` juga jalan saat test gagal dan dijalankan setelah cleanup data, jadi gambar tidak menunjukkan hasil test.
- Test harus menerima fixture `page` dan `testInfo`:
 
  ```typescript
  test("TC-MOM98-008 ...", async ({ page }, testInfo) => { ... });
  ```
 
- **Test dengan user lain:** screenshot diambil dari **page user yang diuji** (`attachScreenshot(readOnlyPage, testInfo, ...)`), bukan dari `page` user default. Video dan screenshot-on-failure di config hanya merekam `page`.
- Format nama screenshot:
 
  ```
  {Nama Menu} - {TC ID} [Step N] {Halaman} setelah {Action}
  ```
 
  - **Halaman**: `List view` atau `Detail view`, sesuai halaman yang tampil saat screenshot.
  - **Action**: Create / Update / Delete / Cancel Delete. Untuk test read-only cukup nama halamannya. Test otorisasi menyebut usernya: `List view (Read only)`.
  - Contoh: `Area Masters - TC-MOM98-020 Detail view setelah Update`, `Rack Masters - TC-xxx List view setelah Delete`.
- Jika Expected Result di FSD punya beberapa step di **halaman berbeda**, tambahkan screenshot di tiap checkpoint dan sertakan `Step N` di nama. Screenshot terakhir tetap di akhir test.
- Screenshot saat test **gagal** tidak diatur di sini. Gunakan `screenshot: "only-on-failure"` di `playwright.config.ts`.
- Login (setup project) **tidak** direkam trace / video / screenshot sukses; hanya screenshot `login-failed {user}` saat gagal, dengan kolom password tertutup.
 
---
 
## 12. Checklist Sebelum Commit
 
- [ ] Page Object di `src/menus/{menu}/{MenuName}Page.ts`, class `{MenuName}Page`, extend `BasePage`; tipe data `{menu}.data.ts` di folder yang sama
- [ ] Import lewat alias `@core` / `@tcms` / `@menus` / `@utils`; tidak ada `../../` lintas folder; huruf besar-kecil nama file di import sama persis dengan file-nya
- [ ] Satu menu = satu file spec `tests/{nama-menu}.spec.ts` berisi positive **dan** negative; tidak ada file atau folder spec terpisah per tipe test (Section 1.1)
- [ ] Test diurutkan per subsection FSD Section 9, lalu per TC ID; setiap test punya tag `@positive` atau `@negative`
- [ ] Komentar header spec mencantumkan TC yang diotomasi, partial, dan tidak diotomasi beserta alasan, dan user yang dipakai
- [ ] Tidak ada function di Page menu yang sudah tersedia di `BasePage` / `AccessPage`; function generik yang dipakai >1 menu sudah dipindah ke `BasePage`; teks standar ke `@core/constants`
- [ ] Tidak ada kredensial (username, password, key) di kode; tidak ada `.catch(() => {})` yang menelan error alur (Section 7)
- [ ] "User lain" lewat `asUser(...)`, bukan `context().newPage()`; test otorisasi lewat `AccessPage` dengan langkah kontrol dulu (`docs/AUTOMATION_RULES_TCMS.md` 13.10)
- [ ] Setiap aksi Playwright memakai `await`
- [ ] Button konfirmasi diklik lewat `confirmDialog()` / `clickSaveConfirmIfAsked()` (sudah menunggu proses selesai); tidak ada `waitForTimeout` tambahan setelah konfirmasi (Section 7.1)
- [ ] `path` sesuai FSD, kebab-case
- [ ] Field list & detail sesuai FSD Section 7.5.1 / 7.5.2
- [ ] Header kolom list dicek lewat `expectListColumns`, bukan `columnheader`
- [ ] Baris list dicek lewat `expectRowInList` / `expectRowNotInList` (via wrapper Page)
- [ ] List kosong dicek lewat `expectTableEmpty()` (belum ada data) atau `expectNoSearchResult()` (Search/Filter tanpa hasil); teks hanya lewat konstanta `TABLE_EMPTY_TEXT` / `TABLE_NO_RESULT_TEXT`
- [ ] List / halaman record gagal load (server error 5xx) dicek lewat `expectLoadFailed()`; tidak ada teks load gagal per menu di Page atau spec (Section 10.3)
- [ ] Semua locator input mengikuti `{prefix}-{field}-input`; field relasi ke menu lain **tanpa** akhiran `-id` (contoh `dtm-area-master-input`, Section 4)
- [ ] Create memakai `openCreatePage` → `clickSave` → `confirmDialog("Save")`
- [ ] Update memakai `openDetailByColumn` → `clickEdit` → `clickSave` → `confirmDialog("Save")`
- [ ] Delete dari list memakai `selectRowsByColumn` → `clickDelete` → `expectDialogText(deleteConfirmMessage(n))` → `confirmDialog("Delete")`
- [ ] Teks konfirmasi Delete dibuat lewat `deleteConfirmMessage()` ("Delete 1 Record?" / "Delete {qty} Records?"), tidak ditulis langsung dan tidak memakai teks FSD per menu (Section 7)
- [ ] Delete dari detail view memakai `clickDetailDelete()` (bukan `clickDelete()`)
- [ ] Elemen ber-id dicari dengan `getByTestId("...")`, bukan `locator("#...")`
- [ ] Setiap action perubahan data punya assertion
- [ ] Create/Update/Open detail di-assert lewat title H6 (`expectDetailOpened`)
- [ ] Nilai field di detail view di-assert lewat `expectDetail` → `expectDetailFields` (label dari FSD 7.5.2, `toHaveText`), bukan `toHaveValue`; tidak ada XPath/locator nilai detail sendiri di Page menu atau spec (Section 9.2)
- [ ] Field title (H6) **tidak** ada di `DETAIL_LABELS`; didefinisikan sebagai `DETAIL_TITLE_FIELD`
- [ ] Field kosong ditulis `""` di spec (bukan `"-"`)
- [ ] Kolom Yes/No di list ditulis `true`/`false` di spec dan dicek lewat `expectListBoolean` (ikon); kolom Active lewat `expectListActive` (badge), bukan teks `"Yes"`/`"No"` (Section 8.4)
- [ ] Kolom list yang dicek per sel (minimal kolom Yes/No dan Active) terdaftar di `listColumnKeys` dengan `data-col-key` dari UI (Section 8.4)
- [ ] Nilai detail dicek lewat `expectDetail` / `expectDetailValue` tanpa membedakan teks atau hyperlink; `expectDetailLink` hanya jika test harus membuktikan nilai itu link (Section 9.3)
- [ ] Deactivate / Activate memakai fungsi `BasePage` (konfirmasi `Deactivate` / `Activate`); test yang men-deactivate record menangani cleanup record tidak aktif (Section 6.7)
- [ ] Record tidak aktif ditampilkan lewat `showInactiveOnly()`; tidak ada id `cf-row-{angka}` lengkap di script (Section 8.5)
- [ ] Pesan error dicek sesuai lokasinya di UI: inline → `expectFieldError`, toast → `expectToast` (toast dengan judul, contoh Record Deleted → `expectToastWithTitle`), modal → `expectDialogWithTitle`, load gagal → `expectLoadFailed`; `expectMessage` hanya jika lokasi belum diketahui (Section 10)
- [ ] `expectToast` dipanggil langsung setelah aksi, dan screenshot evidence diambil langsung setelahnya (Section 10.2)
- [ ] Pesan duplikat dibuat lewat `duplicateRecordMessage`, pesan hapus record yang dipakai lewat `STD_MESSAGES.deleteInUse` / `deleteInUseList`
- [ ] Setiap test diakhiri `attachScreenshot(page, testInfo, "{Menu} - {TC ID} ...")` setelah semua assertion; test user lain memakai page user itu (Section 11)
- [ ] Spec TCMS: checklist tambahan di `docs/AUTOMATION_RULES_TCMS.md` 13.8
- [ ] Label, test-id dan alur UI sudah dicek di aplikasi (Inspect), bukan ditebak dari FSD atau dari menu lain (Section 13.1)
- [ ] Record yang dibuat oleh test (form, import, user lain) diserahkan ke cleanup **langsung** setelah tersimpan, sebelum assertion lain (Section 13.3)
- [ ] "Nothing is saved" untuk record yang seharusnya tidak dibuat memakai pola `expectNothingSaved` (record yang salah tersimpan diserahkan ke cleanup dulu), bukan `expectNotInList` saja (Section 5.2 Aturan import, 13.3)
- [ ] File import dibuat dari template Lumina lewat `fillImportTemplate`; TC download template mengecek header **dan** `countImportRows(template) === 0` (Section 5.2 Aturan import)
- [ ] `xlsx` dipasang dari CDN SheetJS dengan versi dikunci, bukan npm 0.18.5 (Section 5.2 Aturan import)
- [ ] Tidak ada kode yang menganggap id record di URL selalu angka (Section 13.4)
- [ ] Modal dicari lewat `expectDialogWithTitle` / `expectNoDialog` (`dialogByTitle`), tidak ada `getByRole("dialog", { name })` langsung di Page menu atau spec (Section 13.9)
- [ ] Setiap run lokal memakai run setup yang **baru dibuat** dari FSD terbaru (Section 13.5)
 
---
 
## 13. Kesalahan yang Pernah Terjadi (Pelajaran)
 
Daftar kesalahan nyata saat membuat automation, agar tidak terulang. Setiap butir: apa yang terjadi, penyebab, dan aturannya. Contoh pertama: Master Plants (MOM-0001), 16 Des 2026.
 
### 13.1 Jangan Menebak dari FSD: Cek UI Dulu
 
| Yang terjadi | Penyebab | Aturan |
|---|---|---|
| Test-id Import ditulis `button-import`, ternyata `im-btn-open-import`; input file, download template dan button dialog juga salah | Test-id ditebak dari pola menu lain | Test-id **selalu** dari Inspect UI atau dari tim FE. Yang belum dikonfirmasi ditandai `NOT confirmed` di komentar, satu tempat saja |
| Script mengisi toggle Active di form, padahal form tidak punya field Active | FSD 7.5.2 menulis Active sebagai checkbox di form | Field yang ada di FSD belum tentu ada di form. Cek form di UI. Active di Lumina diubah lewat proses umum More → Deactivate (Section 6.7), bukan lewat form |
| Label `Remarks` dan id `mp-remarks`, ternyata `Remark` / `mp-remark` | Label disalin dari FSD tanpa dicek | Label dan id field dicek di UI (form, detail, list, template import) |
| List memakai `Code` / `Name`, ternyata header list `Plant Code` / `Plant Name`, sedangkan form dan detail tetap `Code` / `Name` | Dianggap label list = label form | **Label list bisa berbeda dari label form/detail.** Header list dipakai untuk `openDetailByColumn`, `selectRowsByColumn`, `expectListColumns`, `expectRow`; label form/detail untuk input, `DETAIL_LABELS` dan data set (Section 9.1 FSD). Simpan header kolom kunci di satu konstanta Page (contoh `MP_CODE_COLUMN`) |
| Kolom template import `Remarks`, ternyata `Remark` | Nama kolom ditebak | Nama kolom template diambil dari file template yang di-download (TC download template mengecek header dengan `readImportHeaders`) |
 
### 13.2 Alur Import: Ada Modal Preview
 
| Yang terjadi | Penyebab | Aturan |
|---|---|---|
| Test menunggu dialog tertutup setelah klik Import, padahal muncul modal **"Preview Import"** dan data belum tersimpan | Alur MOM-0029 tidak dicek di UI | Alur import: Import → upload → Import → **Preview Import** → **Start Import** (Section 5.2 "Import"). Data baru tersimpan setelah Start Import |
| Cek "baris valid tidak muncul di modal error" salah | Dianggap modal hanya berisi baris gagal | Preview memuat **semua** baris dengan Import Status (`Insert` / `Update` / error). Cek status per baris (`expectImportRowStatus`, `expectImportRowErrors`) |
| Nomor baris tidak cocok | Penomoran baris belum diketahui | Row No preview = nomor baris spreadsheet (header = 1). Test memberi nomor baris **data**; `IMPORT_ROW_OFFSET = 1` |
| `Cannot read properties of undefined (reading 'sheets')` saat membaca template | `exceljs` tidak bisa membaca `.xlsx` buatan Lumina | Pakai `@utils/import-file` (SheetJS dari CDN, versi dikunci). Jangan kembali ke `exceljs` |
| Test baris gagal harus tahu apakah Start Import dinonaktifkan | Perilaku button belum dikonfirmasi | Sekarang dikonfirmasi: Start Import nonaktif (`expectStartImportDisabled`). Tetap tutup lewat `tryStartImportAndClose()` lalu buktikan di list dengan `expectNothingSaved` |
| (Ditemukan saat review, 17 Des 2026) Kolom yang sengaja dikosongkan bisa terisi nilai dari **baris contoh** template, sehingga test "kolom wajib kosong" lolos padahal salah | SheetJS menulis `""` sebagai "tidak ada sel"; sel lama di template tidak terhapus | `fillImportTemplate` menolak template yang berisi baris data; TC download template mengecek `countImportRows(template) === 0` (Section 5.2 Aturan import) |
| `npm audit` menandai `xlsx` | Versi npm 0.18.5 punya celah keamanan yang sudah diketahui | Pasang dari CDN SheetJS dengan versi dikunci (Section 5.2 Aturan import) |
 
### 13.3 Data Tertinggal di Lumina (Cleanup)
 
| Yang terjadi | Penyebab | Aturan |
|---|---|---|
| Plant hasil import tertinggal di Lumina setelah test gagal, lalu run berikutnya membaca "1 will be updated" bukan "1 will be created" | `data.created(ds)` dipanggil di akhir test, setelah beberapa assertion. Assertion gagal → record tidak pernah diserahkan ke cleanup | Record yang dibuat test (form, **import**, user lain) diserahkan ke cleanup **langsung** setelah tersimpan: `startImport()` / `save()` → buka record → `data.created(ds)` → baru assertion lain |
| (Ditemukan saat review, 17 Des 2026) Test "nothing is saved" gagal karena aplikasi **salah menyimpan** record (bug), dan record itu tertinggal di Lumina | `expectNotInList` gagal lebih dulu, jadi record bug tidak pernah diserahkan ke cleanup | Pakai pola `expectNothingSaved(data, [[ds, code], ...])`: cek dengan `countInList`, serahkan record yang ternyata ada ke cleanup, **baru** gagalkan test (Section 5.2 Aturan import) |
| Data sisa run lama membuat test berikutnya gagal dengan pesan yang membingungkan | Tidak dihapus manual setelah run gagal | Setelah run gagal, cek laporan cleanup TCMS; record yang tertinggal dihapus manual sebelum run ulang |
 
### 13.4 Id Record di URL
 
| Yang terjadi | Penyebab | Aturan |
|---|---|---|
| `No record number in the URL .../master-plants/01a27d76-...` | `RecordPage.recordNoFromUrl()` hanya menerima angka (`\d+`), pola dari Production Lines | Id record bisa **angka atau UUID**, berbeda per menu. `recordNoFromUrl()` mengambil seluruh segmen setelah path menu (kecuali `new` / `create` / `edit`). Jangan menulis kode yang menganggap id selalu angka |
 
### 13.5 Run Setup (TCMS)
 
| Yang terjadi | Penyebab | Aturan |
|---|---|---|
| `SetupError: field "Remarks" has no mapping` | Label di FSD sudah diganti (`Remark`), run setup masih file lama | Setelah label data set di FSD berubah: ubah adapter (`{menu}.tcms.ts`), lalu **buat ulang** run setup (`tools/generate-run-setup.mjs`). Jangan menambah alias label lama di adapter |
| Nilai `{uid:6}` sama di setiap run → bentrok dengan data run sebelumnya | Run setup tidak dibuat ulang | Buat run setup **baru untuk setiap run** lokal. Tidak ada peringatan otomatis untuk file lama (pengecekan `version` dihapus 22 Des 2026) |
| Data set Master Servers tanpa State dianggap salah | Menu tanpa status aktif/nonaktif | State boleh kosong untuk menu yang memang tidak punya status aktif/nonaktif (contoh Master Servers, dikonfirmasi 16 Des 2026). Tulis alasannya di catatan bawah tabel 9.1 FSD |
 
### 13.6 Header List Tanpa Button Sort
 
| Yang terjadi | Penyebab | Aturan |
|---|---|---|
| `locator('thead th').filter({ has: getByRole('button', { name: 'Remark' }) })` → 0 elemen | Header kolom yang tidak bisa di-sort (Remark) tidak punya `<button id="table-sort-btn">`, hanya teks | Header dicari lewat button sort **atau** teks persis (`headerLabel()`, Section 8.1). Satu kolom yang tidak bisa di-sort tidak boleh membuat cek kolom lain gagal |
 
### 13.7 Pesan Error Import Berbeda dari Pesan Form
 
| Yang terjadi | Penyebab | Aturan |
|---|---|---|
| TC-093 mencari `Another record already has the same Plant Code: …` (FR-480), padahal preview menampilkan `Duplicate 'Code' in file - same as row 2` | Pesan duplikat **di dalam file** dianggap sama dengan pesan duplikat form/database | Pesan baris import diambil dari UI preview, bukan dari pesan form. Duplikat di dalam file: `importDuplicateInFileMessage(field, sameAsDataRow)` di `@core/constants` (nama field = kolom preview `Code` / `Name`, bukan kolom template; nomor baris = Row No baris sebelumnya). Pesan duplikat terhadap data di database (TC-092, dikonfirmasi): teks **FR-30/FR-40 di FSD menu** (contoh `The name already exists. Please use a different name.`, `MasterPlantsPage.IMPORT_NAME_EXISTS`), **bukan** FR-480 MOM-0029 dan bukan toast form |
| TC-091 mencari `This field is required` untuk kolom kosong, padahal preview menampilkan `'Name' is required` | Pesan wajib isi di form (inline, `STD_MESSAGES.required`) dianggap sama dengan pesan import | Kolom wajib kosong di import: `importRequiredMessage(field)` di `@core/constants` (nama field = kolom preview, contoh `Name`). `STD_MESSAGES.required` **hanya** untuk error inline di form |
| TC-092 mencari FR-480 untuk Plant Name yang sudah dipakai plant lain | Pesan duplikat import terhadap database dianggap sama dengan pesan MOM-0029 | Untuk import, pesan error baris adalah pesan **bisnis menu** (FSD menu). Jangan menebak: lihat preview dulu, lalu taruh teksnya sebagai konstanta di Page menu |
 
### 13.8 Cara Menambah Pelajaran Baru
 
- Setiap kesalahan yang membuat test gagal padahal aplikasinya benar (atau sebaliknya) ditambahkan ke section ini: **yang terjadi**, **penyebab**, **aturan**, dan tanggal/menu pertama.
- Aturan yang berlaku umum juga dimasukkan ke section terkait (contoh Section 5.2 Import) dan ke checklist Section 12.
 
### 13.9 Modal Tanpa Nama Aksesibel
 
| Yang terjadi | Penyebab | Aturan |
|---|---|---|
| (Ditemukan saat review, 21 Des 2026) `expectDialogWithTitle("Data Outdated", ...)` tidak menemukan modal yang jelas tampil; `expectNoDialog(...)` selalu lolos | Modal Lumina `Data Outdated` adalah `<div role="dialog" aria-modal="true">` **tanpa** `aria-label` / `aria-labelledby`. Judulnya hanya teks `<div>`, jadi `getByRole("dialog", { name })` menemukan 0 elemen. Akibatnya cek "modal tampil" gagal, dan cek "modal tidak tampil" (`expectNoDialog("Duplicate Record")` di `save()`) **selalu lolos** walaupun modal itu muncul | Cari modal lewat `dialogByTitle(title)` di `BasePage`: nama aksesibel **atau** teks judul persis di dalam dialog. **Jangan** menulis `getByRole("dialog", { name })` langsung di Page menu atau spec. Usulan ke tim FE: tambahkan `aria-labelledby` yang menunjuk ke judul modal |
 
DOM `Data Outdated` (dikonfirmasi 21 Des 2026): judul `Data Outdated`, isi `This record was changed by {USER} on {YYYY-MM-DD HH:mm:ss} after you opened it. Your changes have not been saved. Reload to continue editing with the latest data, or Discard to cancel your changes.`, button `Discard` dan `Reload`. Nama user tampil **huruf kapital** (contoh `RATNAWATI`): `{ENV}_FULL_NAME` harus sama persis dengan yang tampil di sini.
 
### 13.10 Record Deleted: Toast, Bukan Modal
 
| Yang terjadi | Penyebab | Aturan |
|---|---|---|
| (21 Des 2026, semua menu) Test "Save / Delete record yang dihapus user lain" mencari modal `Record Deleted` lalu klik `Back to List`, padahal UI menampilkan **toast** dan halaman tetap di tempatnya | Lokasi pesan diambil dari FSD / MOM-0029 (modal), bukan dari UI | Pakai `expectToastWithTitle(STD_TOASTS.deleted...)`, lalu `expectFormStillOpen()` (Save) atau `expectDetailOpened()` (Delete dari halaman record), lalu `open()` + `expectNotInList`. Lihat Section 10.2. `STD_DIALOGS.deleted` sudah dihapus |