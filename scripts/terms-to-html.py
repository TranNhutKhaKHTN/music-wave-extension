#!/usr/bin/env python3
"""Sinh terms.html (mở trong extension) từ TERMS.md. Sửa TERMS.md rồi chạy: python3 scripts/terms-to-html.py"""
import html, os, re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
src = open(os.path.join(ROOT, "TERMS.md"), encoding="utf-8").read()

def inline(t):
    t = html.escape(t, quote=False)
    t = re.sub(r"\*\*(.+?)\*\*", r"<b>\1</b>", t)
    return t

out, lst = [], None
def close():
    global lst
    if lst: out.append(f"</{lst}>"); lst = None

for line in src.splitlines():
    s = line.strip()
    m_ul, m_ol = re.match(r"^\s*-\s+(.*)", line), re.match(r"^\s*\d+\.\s+(.*)", line)
    if not s: close(); continue
    if s.startswith("# "): close(); out.append(f"<h1>{inline(s[2:])}</h1>")
    elif s.startswith("## "): close(); out.append(f"<h2>{inline(s[3:])}</h2>")
    elif m_ul or m_ol:
        kind = "ul" if m_ul else "ol"
        if line.startswith("   ") and lst:  # mục con: gộp vào danh sách hiện tại
            out.append(f"<li class='sub'>{inline((m_ul or m_ol).group(1))}</li>"); continue
        if lst != kind: close(); out.append(f"<{kind}>"); lst = kind
        out.append(f"<li>{inline((m_ul or m_ol).group(1))}</li>")
    else: close(); out.append(f"<p>{inline(s)}</p>")
close()

page = f"""<!doctype html>
<html lang="vi"><head><meta charset="utf-8"><title>Điều khoản sử dụng – Music Wave Recorder</title>
<!-- File sinh tự động từ TERMS.md bằng scripts/terms-to-html.py – đừng sửa tay -->
<style>
body{{margin:0;background:#0f1115;color:#e7e9ee;font:15px/1.65 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}}
main{{max-width:760px;margin:0 auto;padding:28px 20px 60px}}
h1{{font-size:24px;margin:0 0 8px}} h2{{font-size:18px;margin:28px 0 8px;color:#fff}}
p,li{{color:#cfd3dc}} b{{color:#fff}} li{{margin:4px 0}} li.sub{{margin-left:22px;list-style:circle}}
</style></head><body><main>
{chr(10).join(out)}
</main></body></html>
"""
open(os.path.join(ROOT, "terms.html"), "w", encoding="utf-8").write(page)
print("đã tạo terms.html")
