// File ini HANYA untuk Apps Script. JANGAN diunggah ke GitHub (berisi PIN).
const SHEET_LOG = "Log_Gagal_Kemas";
const HEADER = ["ID", "Waktu Input", "Jenis Produk", "Shift", "Regu",
                "Tanggal Produksi", "Nomor Mesin", "Berat (kg)", "Keterangan"];

// GANTI keduanya
const KODE_OPERATOR = "7788"; // diisi sekali di HP operator
const ADMIN_PIN = "102938";                  // minimal 6 angka

function doGet() {
  return ContentService.createTextOutput("API Gagal Kemas aktif.");
}

// Semua permintaan dari halaman GitHub masuk ke sini
function doPost(e) {
  try {
    const req = JSON.parse(e.postData.contents);
    if (req.aksi === "simpan") {
      if (String(req.kode) !== KODE_OPERATOR) throw new Error("Kode operator salah.");
      return json_(Object.assign({ status: "success" }, simpanLog_(req.items)));
    }
    if (req.aksi === "rekap") {
      cekPin_(req.pin);
      return json_(Object.assign({ status: "success" }, getRekap_(req.periode, req.tanggal)));
    }
    throw new Error("Permintaan tidak dikenal.");
  } catch (err) {
    return json_({ status: "error", message: err.message });
  }
}

function json_(data) {
  return ContentService.createTextOutput(JSON.stringify(data))
    .setMimeType(ContentService.MimeType.JSON);
}

// PIN dicek di server. 5 kali salah: dikunci 10 menit.
function cekPin_(pin) {
  const cache = CacheService.getScriptCache();
  const salah = Number(cache.get("pin_salah") || 0);
  if (salah >= 5) throw new Error("Terlalu banyak PIN salah. Coba lagi 10 menit lagi.");
  if (String(pin) !== ADMIN_PIN) {
    cache.put("pin_salah", String(salah + 1), 600);
    throw new Error("PIN salah.");
  }
  cache.remove("pin_salah");
}

// periode: "minggu" (Senin-Minggu) atau "bulan"; tanggal: "yyyy-mm-dd"
function getRekap_(periode, tanggal) {

  const p = tanggal.split("-").map(Number);
  let awal, akhir;
  if (periode === "bulan") {
    awal = new Date(Date.UTC(p[0], p[1] - 1, 1));
    akhir = new Date(Date.UTC(p[0], p[1], 0));
  } else {
    const d = new Date(Date.UTC(p[0], p[1] - 1, p[2]));
    awal = new Date(d.getTime() - ((d.getUTCDay() + 6) % 7) * 86400000);
    akhir = new Date(awal.getTime() + 6 * 86400000);
  }
  const iso = x => x.toISOString().slice(0, 10);
  const dari = iso(awal), sampai = iso(akhir);

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(SHEET_LOG);
  const lastRow = sheet ? sheet.getLastRow() : 0;
  const data = lastRow > 1 ? sheet.getRange(2, 1, lastRow - 1, HEADER.length).getValues() : [];
  const zona = ss.getSpreadsheetTimeZone();

  const rows = [];
  data.forEach(r => {
    if (!(r[1] instanceof Date)) return;
    const hari = Utilities.formatDate(r[1], zona, "yyyy-MM-dd");
    if (hari < dari || hari > sampai) return;
    rows.push({
      produk: String(r[2]),
      mesin: String(r[6]).replace(/^'/, "").padStart(3, "0"),
      berat: Number(r[7]) || 0
    });
  });

  return { dari: dari, sampai: sampai, rows: rows };
}

// Jalankan sekali dari editor untuk membuat sheet dan memberi izin akses
function setup() {
  getSheet_();
}

function getSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) throw new Error("Script harus dibuat dari menu Ekstensi > Apps Script di Google Sheet.");
  let sheet = ss.getSheetByName(SHEET_LOG);
  if (!sheet) sheet = ss.insertSheet(SHEET_LOG);
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(HEADER);
    sheet.setFrozenRows(1);
  }
  return sheet;
}

// Mencegah teks dari QR / keterangan dibaca sebagai rumus
function aman_(v) {
  const s = String(v == null ? "" : v);
  return /^[=+\-@]./.test(s) ? "'" + s : s;
}

function simpanLog_(items) {
  if (!Array.isArray(items) || items.length > 100) throw new Error("Data tidak valid.");
  items.forEach(i => {
    if (!i || !i.id || !(Number(i.berat) > 0) || isNaN(new Date(i.waktuMs).getTime())) {
      throw new Error("Data tidak valid.");
    }
  });
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);

  try {
    const sheet = getSheet_();
    const lastRow = sheet.getLastRow();
    const existingIds = new Set();
    if (lastRow > 1) {
      sheet.getRange(2, 1, lastRow - 1, 1).getValues()
        .forEach(row => existingIds.add(String(row[0])));
    }

    const rows = [];
    const savedIds = [];
    items.forEach(item => {
      const id = String(item.id);
      savedIds.push(id); // ID yang sudah ada juga dianggap tersimpan
      if (existingIds.has(id)) return;
      existingIds.add(id);
      rows.push([
        aman_(id),
        new Date(item.waktuMs),
        aman_(item.jenisProduk),
        aman_(item.shift),
        aman_(item.regu),
        aman_(item.tanggalProduksi),
        "'" + item.nomorMesin,
        Number(item.berat),
        aman_(item.keterangan || "-")
      ]);
    });

    if (rows.length > 0) {
      const start = sheet.getLastRow() + 1;
      sheet.getRange(start, 1, rows.length, HEADER.length).setValues(rows);
      sheet.getRange(start, 2, rows.length, 1).setNumberFormat("dd/MM/yyyy HH:mm:ss");
      SpreadsheetApp.flush();
    }

    return { savedIds: savedIds };
  } finally {
    lock.releaseLock();
  }
}
