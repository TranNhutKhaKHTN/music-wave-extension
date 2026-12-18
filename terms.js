// Bắt buộc đồng ý điều khoản trước khi dùng. Đổi TERMS_VERSION khi sửa TERMS.md → người dùng phải đồng ý lại.
const TERMS_VERSION = "1.0";
(function termsGate() {
  const KEY = "mwr-terms-accepted";
  const modal = document.getElementById("termsModal");
  const check = document.getElementById("termsCheck");
  const accept = document.getElementById("termsAccept");
  const startBtn = document.getElementById("btnStart");
  const accepted = () => { try { return localStorage.getItem(KEY) === TERMS_VERSION; } catch (_) { return false; } };

  check.onchange = () => (accept.disabled = !check.checked);
  accept.onclick = () => {
    try { localStorage.setItem(KEY, TERMS_VERSION); localStorage.setItem(KEY + "-at", new Date().toISOString()); } catch (_) {}
    modal.hidden = true;
  };
  // Chưa đồng ý → bấm Thu chỉ mở lại điều khoản (chạy trước handler thu âm)
  startBtn.addEventListener("click", (e) => {
    if (accepted()) return;
    e.stopImmediatePropagation(); e.preventDefault();
    modal.hidden = false;
  }, true);
  if (!accepted()) modal.hidden = false;
})();
