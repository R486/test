// app.js
let controller = null;
let reader = null;
let lastUID = "";

const $ = (id) => document.getElementById(id);
const statusEl = $("status");
const uidEl = $("uid");
const ndefEl = $("ndef");
const btnStart = $("btnStart");
const btnStop = $("btnStop");
const btnCopy = $("btnCopy");

// Format: "04A224B1C2" -> "04:A2:24:B1:C2"
function formatUID(hexString) {
  if (!hexString) return "";
  const clean = hexString.replace(/[^0-9a-fA-F]/g, "").toUpperCase();
  return clean.match(/.{1,2}/g)?.join(":") ?? clean;
}

function setStatus(msg) {
  statusEl.textContent = msg;
  console.log("[STATUS]", msg);
}

function logNdef(records) {
  if (!records || records.length === 0) {
    ndefEl.textContent = "—";
    return;
  }
  const lines = [];
  for (const r of records) {
    const tnf = r.recordType; // "text", "url", "mime", "absolute-url", "unknown", ...
    let payloadView = "";
    try {
      if (r.recordType === "text") {
        // Text record (first byte = lang code length)
        const textDecoder = new TextDecoder();
        const bytes = new Uint8Array(r.data);
        const langLen = bytes[0] & 0x3F;
        payloadView = textDecoder.decode(bytes.slice(1 + langLen));
      } else if (r.recordType === "url") {
        const textDecoder = new TextDecoder();
        payloadView = textDecoder.decode(r.data);
      } else {
        // generic hex dump
        const bytes = new Uint8Array(r.data);
        payloadView = Array.from(bytes).map(b => b.toString(16).padStart(2,"0")).join(" ").toUpperCase();
      }
    } catch (e) {
      payloadView = "(errore parsing payload)";
    }
    lines.push(`- type=${tnf} payload=${payloadView}`);
  }
  ndefEl.textContent = lines.join("\n");
}

async function startScan() {
  if (!("NDEFReader" in window)) {
    setStatus("Web NFC non supportato su questo browser/dispositivo.");
    alert("Web NFC non è supportato. Usa Chrome per Android e HTTPS.");
    return;
  }

  try {
    controller = new AbortController();
    reader = new NDEFReader();

    // Richiesta permesso e avvio scansione (serve gesto utente)
    await reader.scan({ signal: controller.signal });
    setStatus("Scansione avviata. Avvicina un TAG al telefono…");

    reader.onreadingerror = () => {
      setStatus("Errore di lettura NFC. Riprova avvicinando meglio il TAG.");
    };

    reader.onreading = (event) => {
      // UID/serialNumber
      lastUID = formatUID(event.serialNumber || "");
      uidEl.textContent = lastUID || "—";

      // NDEF Records (se presenti)
      try {
        const message = event.message;
        if (message && message.records) {
          logNdef(message.records);
        } else {
          ndefEl.textContent = "—";
        }
      } catch {
        ndefEl.textContent = "—";
      }

      // Feedback aptico/sonoro (best effort)
      if (navigator.vibrate) navigator.vibrate(30);
      setStatus("TAG letto. Pronto a leggere di nuovo…");
    };

    btnStart.disabled = true;
    btnStop.disabled = false;
  } catch (err) {
    console.error(err);
    setStatus("Impossibile avviare la scansione. Verifica permessi/HTTPS/NFC.");
  }
}

function stopScan() {
  try { controller?.abort(); } catch {}
  controller = null;
  reader = null;
  setStatus("Scansione fermata.");
  btnStart.disabled = false;
  btnStop.disabled = true;
}

async function copyUID() {
  const value = lastUID || uidEl.textContent || "";
  if (!value || value === "—") {
    alert("Nessun UID da copiare.");
    return;
  }
  try {
    await navigator.clipboard.writeText(value);
    setStatus("UID copiato negli appunti.");
  } catch {
    setStatus("Copia non riuscita (permessi clipboard).");
  }
}

// UI handlers
btnStart.addEventListener("click", startScan);
btnStop.addEventListener("click", stopScan);
btnCopy.addEventListener("click", copyUID);

// PWA: registra service worker
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("sw.js").catch(console.error);
  });
}
