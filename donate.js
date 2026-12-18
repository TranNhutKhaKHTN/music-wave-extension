// ===== CẤU HÌNH ỦNG HỘ: điền thông tin của bạn ở đây =====
// Mã QR: nếu có file assets/donate-qr.png thì dùng file đó.
// Nếu không có file mà đã điền bankCode + account → tự tạo QR VietQR (quét bằng app ngân hàng / MoMo).
// bankCode là mã viết tắt ngân hàng: VCB, TCB, MB, ACB, VPB, TPB, BIDV, ICB (VietinBank), VBA (Agribank)…
const DONATE = {
  message: "Music Wave Recorder miễn phí và sẽ luôn miễn phí. Nếu extension giúp bạn làm video nhanh hơn, có thể ủng hộ tuỳ tâm để mình có thêm động lực duy trì và cập nhật. Cảm ơn anh em! 🙏",
  bankCode: "ICB", // VietinBank
  bank: "VietinBank",
  account: "109883608362",
  owner: "TRAN NHUT KHA",
  note: "", // ảnh QR dùng chung với Upload Helper, không kèm nội dung
  link: "",        // tuỳ chọn, vd: "https://ko-fi.com/yourname"
};

(function renderDonate() {
  const box = document.getElementById("donateBox");
  const btn = document.getElementById("donateBtn");
  const img = box.querySelector("img");
  box.querySelector(".msg").textContent = DONATE.message;

  const info = box.querySelector(".bank");
  const rows = [["Ngân hàng", DONATE.bank || DONATE.bankCode], ["Số TK", DONATE.account], ["Chủ TK", DONATE.owner], ["Nội dung", DONATE.note]]
    .filter(([k, v]) => v && (k !== "Nội dung" || DONATE.account));
  rows.forEach(([k, v]) => {
    const row = document.createElement("div");
    row.innerHTML = "<span></span><b></b>";
    row.querySelector("span").textContent = k;
    row.querySelector("b").textContent = v;
    if (k === "Số TK") {
      const c = document.createElement("button");
      c.textContent = "Sao chép";
      c.onclick = async () => {
        await navigator.clipboard.writeText(v);
        c.textContent = "Đã chép ✓";
        setTimeout(() => (c.textContent = "Sao chép"), 1500);
      };
      row.appendChild(c);
    }
    info.appendChild(row);
  });

  const hint = document.createElement("p");
  hint.className = "hint";
  hint.textContent = "Mở app ngân hàng bất kỳ và quét mã VietQR (Napas 247).";
  info.after(hint);

  const a = box.querySelector("a.link");
  if (DONATE.link) { a.href = DONATE.link; a.hidden = false; }

  const vietqr = DONATE.bankCode && DONATE.account
    ? `https://img.vietqr.io/image/${encodeURIComponent(DONATE.bankCode)}-${encodeURIComponent(DONATE.account)}-compact2.png` +
      `?addInfo=${encodeURIComponent(DONATE.note || "")}&accountName=${encodeURIComponent(DONATE.owner || "")}`
    : "";
  img.onload = () => (img.hidden = false);
  img.onerror = () => {
    if (vietqr && img.src !== vietqr) img.src = vietqr; // không có file QR riêng → dùng VietQR
    else img.hidden = true;
  };
  img.src = "assets/donate-qr.png";

  // modal: bấm nút mở, đóng bằng ✕ / bấm nền / phím Esc
  const modal = document.getElementById("donateModal");
  const show = (on) => (modal.hidden = !on);
  btn.onclick = () => show(true);
  document.getElementById("donateClose").onclick = () => show(false);
  modal.onclick = (e) => { if (e.target === modal) show(false); };
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") show(false); });

  // Lần đầu tải video trong phiên → nhắc nhẹ 1 lần
  let nudged = false;
  document.getElementById("list").addEventListener("click", (e) => {
    if (nudged || !e.target.closest("a[download]")) return;
    nudged = true;
    setTimeout(() => btn.classList.add("pulse"), 800); // nút luôn hiện, chỉ nháy nhẹ
  });
})();
