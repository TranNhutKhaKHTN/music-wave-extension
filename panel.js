// Music Wave Recorder: thu âm tab/micro → sóng nhạc vẽ trực tiếp trên canvas → MediaRecorder ghi canvas + tiếng → tải video.
// Hàm vẽ (drawBg, drawCircle, drawBars, drawLine, drawWave, drawText, getBands…) nằm trong draw.js.
const $ = (id) => document.getElementById(id);
const cv = $("cv"), ctx = cv.getContext("2d");
let W = 1920, H = 1080;
const opt = {};
const FONT = 'system-ui,-apple-system,"Segoe UI",Roboto,sans-serif';
let img = null;
const bgBlur = document.createElement("canvas");
const lyricsActive = () => false;

// ---------- tuỳ chọn ----------
function readOpts() {
  Object.assign(opt, {
    style: $("style").value, color: $("color").value, rainbow: $("rainbow").checked,
    count: +$("count").value, sens: +$("sens").value, glow: $("glow").checked,
    particles: $("particles").checked, rotate: $("rotate").checked, progress: false,
    bgMode: $("bgMode").value, dark: +$("dark").value,
    title: $("title").value.trim() || autoTitle, artist: $("artist").value.trim(),
    pos: $("pos").value, scale: +$("scale").value,
  });
}
function applyPreset() {
  if (opt.pos === "custom") return; // giữ vị trí đã kéo
  const { hh } = extent();
  const m = Math.min(W, H) * 0.05;
  let py = 0.5;
  if (opt.pos === "top") py = Math.min(0.5, (hh + m) / H);
  else if (opt.pos === "bottom") py = Math.max(0.5, 1 - (hh + m) / H);
  else if (opt.style === "circle") py = H > W ? 0.42 : 0.44; // chừa chỗ cho chữ bên dưới
  opt.px = 0.5; opt.py = py;
}
document.querySelectorAll("section input, section select").forEach((el) =>
  el.addEventListener("input", () => { readOpts(); applyPreset(); saveSettings(); }));

// ---------- kéo thả vị trí sóng trên canvas ----------
const clampPos = (v) => Math.min(1, Math.max(0, v));
let drag = null;
cv.style.cursor = "grab"; cv.style.touchAction = "none";
cv.addEventListener("pointerdown", (e) => {
  // canvas dùng object-fit: contain → tính theo vùng hình thật, không theo cả khung
  const r = cv.getBoundingClientRect(), k = Math.min(r.width / W, r.height / H);
  drag = { x: e.clientX, y: e.clientY, px: opt.px, py: opt.py, w: W * k, h: H * k };
  cv.setPointerCapture(e.pointerId); cv.style.cursor = "grabbing";
});
cv.addEventListener("pointermove", (e) => {
  if (!drag) return;
  $("pos").value = "custom"; opt.pos = "custom";
  opt.px = clampPos(drag.px + (e.clientX - drag.x) / drag.w);
  opt.py = clampPos(drag.py + (e.clientY - drag.y) / drag.h);
});
const endDrag = () => { if (drag) saveSettings(); drag = null; cv.style.cursor = "grab"; };
cv.addEventListener("pointerup", endDrag); cv.addEventListener("pointercancel", endDrag);

// ---------- nhớ tuỳ chọn ----------
const SAVE_IDS = ["aspect", "style", "pos", "scale", "color", "rainbow", "count", "sens", "glow", "particles", "rotate", "bgMode", "dark", "artist", "fps", "bitrate"];
function saveSettings() {
  const d = { px: opt.px, py: opt.py };
  for (const id of SAVE_IDS) d[id] = $(id).type === "checkbox" ? $(id).checked : $(id).value;
  try { localStorage.setItem("mwr-settings", JSON.stringify(d)); } catch (_) {}
}
function loadSettings() {
  let d; try { d = JSON.parse(localStorage.getItem("mwr-settings") || "null"); } catch (_) {}
  if (!d) return null;
  for (const id of SAVE_IDS) if (id in d) { if ($(id).type === "checkbox") $(id).checked = d[id]; else $(id).value = d[id]; }
  return d;
}

function setAspect() {
  const v = $("aspect").value;
  [W, H] = v === "1:1" ? [1080, 1080] : v === "9:16" ? [1080, 1920] : [1920, 1080];
  cv.width = W; cv.height = H;
  buildBg(); initParticles(); readOpts(); applyPreset();
}
$("aspect").addEventListener("change", setAspect);

$("imgFile").addEventListener("change", (e) => {
  const f = e.target.files[0]; if (!f) return;
  const im = new Image();
  im.onload = () => { img = im; buildBg(); $("imgName").textContent = "🖼️ " + f.name; $("imgBox").classList.add("ok"); };
  im.src = URL.createObjectURL(f);
});

// ---------- âm thanh ----------
// nguồn → analyser ─┬─ monitor → loa (chỉ bật với tab qua tabCapture, vì Chrome tắt tiếng tab gốc)
//                   └─ recDest → ghi vào video
let actx, analyser, monitor, recDest;
function ensureCtx() {
  if (actx) return;
  actx = new AudioContext();
  analyser = actx.createAnalyser();
  analyser.fftSize = 2048;
  analyser.smoothingTimeConstant = 0.75;
  monitor = actx.createGain();
  recDest = actx.createMediaStreamDestination();
  analyser.connect(monitor); monitor.connect(actx.destination);
  analyser.connect(recDest);
}

let tabStream = null, tabTitle = "", tabId = null, tabNode = null;
let ownedStream = null, ownedNode = null;
let autoTitle = "";
const seenStreamIds = new Set();
const stopTracks = (s) => s?.getTracks().forEach((t) => t.stop());

const HINTS = {
  tab: () => `Đã kết nối âm thanh tab “${tabTitle}”. Bạn vẫn nghe bình thường, sóng chạy thử ngay. Bấm ● Thu để bắt đầu ghi video.`,
  display: () => "Bấm ● Thu → Chrome hỏi chia sẻ: chọn “Tab Chrome” → chọn tab đang phát nhạc → bật “Chia sẻ cả âm thanh của thẻ”. Mẹo: nhanh hơn là mở tab nhạc rồi bấm icon extension, tab đó tự được kết nối.",
  mic: () => "Thu từ micro (hát, nói). Lưu ý: đeo tai nghe thì micro không thu được nhạc đang phát, hãy dùng nguồn tab.",
};

function renderSource(prefer) {
  const current = prefer || $("source").value || "display";
  const opts = [];
  if (tabStream) opts.push(["tab", `🎵 Tab: ${tabTitle.slice(0, 32)}`]);
  opts.push(["display", "🗂️ Chọn tab để thu…"], ["mic", "🎙️ Micro"]);
  $("source").innerHTML = "";
  for (const [v, t] of opts) { const o = document.createElement("option"); o.value = v; o.textContent = t; $("source").appendChild(o); }
  $("source").value = opts.some(([v]) => v === current) ? current : opts[0][0];
  onSourceChange();
}
function onSourceChange() {
  const src = $("source").value;
  $("hint").textContent = HINTS[src]();
  autoTitle = src === "tab" ? cleanTitle(tabTitle) : "";
  readOpts(); applyPreset();
}
$("source").addEventListener("change", onSourceChange);

// "Tên bài | Suno" → "Tên bài"
function cleanTitle(t) {
  return (t || "").replace(/\s*[|\-–—]\s*(Suno|YouTube|Spotify|SoundCloud).*$/i, "").replace(/^\(\d+\)\s*/, "").trim();
}

function handleBackgroundMessage(msg) {
  if (!msg) return;
  if (msg.type === "tab-stream") {
    if (seenStreamIds.has(msg.streamId)) return;
    seenStreamIds.add(msg.streamId);
    receiveTabStream(msg.streamId, msg.title, msg.tabId);
  } else if (msg.type === "tab-stream-error") {
    if (tabStream && msg.tabId === tabId) return; // bấm icon lại trên tab đang kết nối
    setStatus("Không kết nối được âm thanh tab: " + msg.message);
  }
}

async function receiveTabStream(streamId, title, newTabId) {
  if (isRecording()) { setStatus("Đang thu, hãy dừng bản hiện tại trước khi đổi tab."); return; }
  releaseTab();
  try {
    tabStream = await navigator.mediaDevices.getUserMedia({
      audio: { mandatory: { chromeMediaSource: "tab", chromeMediaSourceId: streamId } }, video: false,
    });
  } catch (err) { setStatus("Không lấy được âm thanh tab: " + err.message); return; }
  tabTitle = title; tabId = newTabId;
  ensureCtx();
  tabNode = actx.createMediaStreamSource(tabStream);
  tabNode.connect(analyser);
  monitor.gain.value = 1;
  actx.resume().catch(() => {});
  tabStream.getAudioTracks()[0].onended = () => {
    if (isRecording() && recSource === "tab") stop();
    releaseTab(); renderSource();
    setStatus("Tab đã đóng hoặc ngắt kết nối.");
  };
  renderSource("tab");
  setStatus(actx.state === "running" ? "" : "🔈 Bấm vào bất kỳ đâu trong khung này để nghe lại âm thanh tab.");
}

function releaseTab() {
  tabNode?.disconnect(); tabNode = null;
  stopTracks(tabStream); tabStream = null; tabId = null;
}

document.addEventListener("pointerdown", () => {
  if (actx?.state === "suspended") actx.resume().then(() => {
    if ($("status").textContent.includes("Bấm vào bất kỳ")) setStatus("");
  });
});

async function openOwnedStream(src) {
  if (src === "mic") {
    return navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
  }
  const s = await navigator.mediaDevices.getDisplayMedia({
    video: true, audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
    selfBrowserSurface: "exclude", systemAudio: "include",
  });
  if (!s.getAudioTracks().length) {
    stopTracks(s);
    throw new Error("Không có âm thanh. Khi chọn tab, nhớ bật “Chia sẻ cả âm thanh của thẻ”.");
  }
  autoTitle = cleanTitle(s.getVideoTracks()[0]?.label || "");
  return s;
}

// ---------- ghi video ----------
let recorder = null, chunks = [], recSource = "tab", recName = "";
let elapsedMs = 0, lastTick = 0, paused = false;
const isRecording = () => recorder && recorder.state !== "inactive";

function pickMime() {
  const c = ['video/mp4;codecs="avc1.640028,mp4a.40.2"', "video/mp4;codecs=avc1,mp4a", "video/mp4",
    "video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"];
  return c.find((m) => MediaRecorder.isTypeSupported(m)) || "";
}

function slugify(text) {
  return text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[đĐ]/g, "d")
    .replace(/[^a-zA-Z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 50).toLowerCase();
}

async function start() {
  ensureCtx(); await actx.resume().catch(() => {});
  recSource = $("source").value;
  if (recSource !== "tab") {
    try {
      ownedStream = await openOwnedStream(recSource);
    } catch (err) {
      setStatus(err.name === "NotAllowedError" ? "Đã huỷ hoặc chưa cho phép." : "Không bắt đầu được: " + err.message);
      return;
    }
    ownedNode = actx.createMediaStreamSource(new MediaStream(ownedStream.getAudioTracks()));
    ownedNode.connect(analyser);
    tabNode?.disconnect(); // chỉ ghi nguồn đã chọn
    monitor.gain.value = 0; // tab chia sẻ vẫn tự phát tiếng; micro thì tránh hú
    ownedStream.getTracks().forEach((t) => (t.onended = () => isRecording() && stop()));
    readOpts(); applyPreset();
  } else if (!tabStream) {
    setStatus("Chưa có tab nào được kết nối. Mở tab nhạc rồi bấm icon extension.");
    return;
  }

  const mime = pickMime();
  const vstream = new MediaStream([...cv.captureStream(+$("fps").value).getVideoTracks(), ...recDest.stream.getAudioTracks()]);
  chunks = [];
  recorder = new MediaRecorder(vstream, { mimeType: mime || undefined, videoBitsPerSecond: +$("bitrate").value * 1e6, audioBitsPerSecond: 192000 });
  recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  recorder.onstop = () => onRecorderStop(vstream);
  recName = slugify(opt.title || "") || "music-wave";
  recorder.start(1000);

  elapsedMs = 0; lastTick = performance.now(); paused = false;
  setUI("recording");
}

function togglePause() {
  if (!isRecording()) return;
  if (recorder.state === "recording") { recorder.pause(); paused = true; setUI("paused"); }
  else { recorder.resume(); paused = false; lastTick = performance.now(); setUI("recording"); }
}

function stop() {
  if (!isRecording()) return;
  recorder.stop();
  setUI("saving");
}

function onRecorderStop(vstream) {
  vstream.getVideoTracks().forEach((t) => t.stop());
  ownedNode?.disconnect(); ownedNode = null;
  stopTracks(ownedStream); ownedStream = null;
  if (tabNode) { tabNode.connect(analyser); monitor.gain.value = 1; }
  if (recSource !== "tab") onSourceChange(); // trả tên bài về theo nguồn đang chọn

  if (!chunks.length) { setStatus("Không có dữ liệu video."); setUI("idle"); return; }
  const type = (recorder.mimeType || "video/webm").split(";")[0];
  const ext = type === "video/mp4" ? "mp4" : "webm";
  const blob = new Blob(chunks, { type });
  const now = new Date(), pad = (n) => String(n).padStart(2, "0");
  const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}`;
  addResult(blob, `${recName}-${stamp}.${ext}`, elapsedMs);
  setStatus("✅ Xong! Bấm “⬇ Tải video” để lưu." + (ext === "webm" ? " (File WebM, cần MP4 thì convert bằng HandBrake.)" : ""));
  setUI("idle");
}

function addResult(blob, filename, ms) {
  $("results").hidden = false;
  const url = URL.createObjectURL(blob);
  const li = document.createElement("li");
  li.innerHTML = `<video controls playsinline></video>
    <div class="row"><div class="name"><span></span><small></small></div>
    <a class="dl">⬇ Tải video</a><button title="Xoá">✕</button></div>`;
  li.querySelector("video").src = url;
  li.querySelector(".name span").textContent = filename;
  li.querySelector(".name small").textContent = `${fmtMs(ms)} · ${(blob.size / 1024 / 1024).toFixed(1)} MB`;
  const a = li.querySelector("a"); a.href = url; a.download = filename;
  li.querySelector("button").onclick = () => {
    URL.revokeObjectURL(url); li.remove();
    if (!$("list").children.length) $("results").hidden = true;
  };
  $("list").prepend(li);
}

// ---------- UI ----------
const fmtMs = (ms) => {
  const s = Math.floor(ms / 1000), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
  const mmss = `${String(m).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
  return h ? `${h}:${mmss}` : mmss;
};
function setStatus(t) { $("status").textContent = t; }
function setUI(state) {
  const busy = state !== "idle";
  $("btnStart").disabled = busy;
  $("btnPause").disabled = !(state === "recording" || state === "paused");
  $("btnStop").disabled = !(state === "recording" || state === "paused");
  $("btnPause").textContent = state === "paused" ? "▶" : "❚❚";
  ["source", "aspect", "fps", "bitrate"].forEach((id) => ($(id).disabled = busy));
  document.body.classList.toggle("recording", state === "recording");
  if (state === "recording") setStatus("🔴 Đang thu… giữ khung này mở, đừng thu nhỏ cửa sổ Chrome.");
  if (state === "paused") setStatus("Đã tạm dừng.");
  if (state === "saving") setStatus("Đang lưu video…");
}
$("btnStart").onclick = start;
$("btnPause").onclick = togglePause;
$("btnStop").onclick = stop;
window.addEventListener("beforeunload", (e) => { if (isRecording()) e.preventDefault(); });

// ---------- vòng vẽ ----------
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  const active = analyser && (tabNode || ownedNode);
  if (active) { analyser.getByteFrequencyData(freq); analyser.getByteTimeDomainData(wave); }
  else { for (let i = 0; i < freq.length; i++) freq[i] = Math.max(0, freq[i] - 8); wave.fill(128); }

  const bass = (freq[1] + freq[2] + freq[3] + freq[4] + freq[5]) / 5 / 255;
  const pulse = Math.min(1.2, Math.pow(bass, 4) * opt.sens);
  pulseS += (pulse - pulseS) * 0.4;
  hue = (hue + dt * 20) % 360;
  if (opt.rotate && active) rot += dt * 0.25;

  drawBg(pulseS);
  drawParticles(dt, pulseS);
  if (opt.style === "wave") drawWave();
  else {
    const half = opt.style === "circle" || opt.style === "line";
    const b = smoothBands(getBands(half ? Math.max(16, opt.count / 2 | 0) : opt.count), dt);
    if (opt.style === "circle") drawCircle(b, pulseS);
    else if (opt.style === "line") drawLine(b);
    else drawBars(b, opt.style === "mirror");
  }
  drawText();

  if (isRecording() && !paused) { elapsedMs += now - lastTick; }
  lastTick = now;
  $("timer").textContent = fmtMs(isRecording() ? elapsedMs : 0);
  requestAnimationFrame(frame);
}

// ---------- khởi tạo ----------
chrome.runtime.onMessage.addListener(handleBackgroundMessage);
const saved = loadSettings();
setAspect();
if (saved && saved.pos === "custom" && saved.px != null) { opt.px = saved.px; opt.py = saved.py; }
setUI("idle");
renderSource();
requestAnimationFrame(frame);
chrome.runtime.sendMessage({ type: "panel-ready" }).then(handleBackgroundMessage).catch(() => {});
