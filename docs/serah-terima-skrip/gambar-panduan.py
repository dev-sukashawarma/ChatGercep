"""PNG dari gambar-panduan.mjs -> public/panduan (webp halaman /panduan), public/panduan/wa (jpg untuk WhatsApp), og.jpg.
Pakai (akar proyek): python docs/serah-terima-skrip/gambar-panduan.py <folder PNG>
Mencetak ukuran gambar web: samakan tinggi di src/lib/panduan-def.ts (D/H) bila berubah."""
import glob
import os
import sys

from PIL import Image, ImageDraw

KE = "public/panduan"
total = {"webp": 0, "900": 0, "jpg": 0}
for f in sorted(glob.glob(os.path.join(sys.argv[1], "*.png"))):
    nama = os.path.basename(f)[:-4]
    asal = Image.open(f).convert("RGB")
    hp = nama.startswith("hp-")

    def ukur(lebar: int) -> Image.Image:
        return asal.resize((lebar, round(asal.height * lebar / asal.width)), Image.LANCZOS)

    web = ukur(720 if hp else 1600)
    web.save(f"{KE}/{nama}.webp", quality=82, method=6)
    total["webp"] += os.path.getsize(f"{KE}/{nama}.webp")
    if not hp:
        ukur(900).save(f"{KE}/{nama}-900.webp", quality=80, method=6)
        total["900"] += os.path.getsize(f"{KE}/{nama}-900.webp")
    ukur(900 if hp else 1600).save(f"{KE}/wa/{nama}.jpg", quality=84, optimize=True, progressive=True)
    total["jpg"] += os.path.getsize(f"{KE}/wa/{nama}.jpg")
    print(nama, web.size)
# Gambar pratinjau tautan (WhatsApp, Facebook): hanya cuplikan dashboard di kanan yang diganti.
cuplikan = os.path.join(sys.argv[1], "22-dashboard-siap.png")
if os.path.exists(cuplikan):
    og = Image.open(f"{KE}/og.jpg").convert("RGB")
    x, y, b = 643, 153, 512
    foto = Image.open(cuplikan).convert("RGB")
    foto = foto.resize((860, round(foto.height * 860 / foto.width)), Image.LANCZOS).crop((0, 0, 1200 - x, b - y))
    topeng = Image.new("L", foto.size, 0)
    ImageDraw.Draw(topeng).rounded_rectangle((0, 0, foto.width + 40, foto.height - 1), 16, fill=255)
    og.paste(foto, (x, y), topeng)
    og.save(f"{KE}/og.jpg", quality=88, optimize=True)
print({k: f"{v // 1024} KB" for k, v in total.items()})
