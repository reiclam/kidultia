#!/usr/bin/env python3
"""KIDULTIA v2 — PWAアイコン生成（icon.webp から PNG 各サイズを作る）
使い方: python3 tools/make-icons.py
出力: assets/icons/icon-192.png, icon-512.png, maskable-512.png, apple-touch-icon.png
"""
from PIL import Image
import os

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
SRC = os.path.join(ROOT, "icon.webp")
OUT = os.path.join(ROOT, "assets", "icons")
BG = (251, 247, 241, 255)  # サイト背景色 #FBF7F1
os.makedirs(OUT, exist_ok=True)

src = Image.open(SRC).convert("RGBA")

def flat(img):
    bg = Image.new("RGBA", img.size, BG)
    bg.alpha_composite(img)
    return bg.convert("RGB")

# 通常アイコン 192 / 512
for size in (192, 512):
    flat(src.resize((size, size), Image.LANCZOS)).save(
        os.path.join(OUT, f"icon-{size}.png"))

# apple-touch-icon 180
flat(src.resize((180, 180), Image.LANCZOS)).save(
    os.path.join(OUT, "apple-touch-icon.png"))

# maskable 512（安全領域を確保するため 78% に縮小して背景色で余白）
canvas = Image.new("RGBA", (512, 512), BG)
inner = src.resize((400, 400), Image.LANCZOS)
canvas.alpha_composite(inner, (56, 56))
canvas.convert("RGB").save(os.path.join(OUT, "maskable-512.png"))

print("icons written to", OUT)
