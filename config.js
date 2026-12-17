// GANTI dengan URL web app Apps Script Anda (berakhiran /exec)
const SCRIPT_URL = "https://script.google.com/macros/s/AKfycbwF4J7kOUBdbUWafuUGd66IvR1OggcR1B9O-N3XnCPNi782DnE0QjzrUkCrHKOMT8dswQ/exec";

async function panggilApi(data) {
  let json;
  try {
    // Tanpa cookie Google, sehingga login banyak akun tidak berpengaruh
    const res = await fetch(SCRIPT_URL, { method:"POST", body:JSON.stringify(data), credentials:"omit" });
    json = await res.json();
  } catch (e) {
    throw new Error("Server tidak bisa dihubungi. Cek internet dan URL di config.js.");
  }
  if (json.status !== "success") throw new Error(json.message);
  return json;
}
