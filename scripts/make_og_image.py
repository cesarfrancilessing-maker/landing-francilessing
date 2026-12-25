#!/usr/bin/env python3
"""Genera site/assets/og-cover.png (1200x630) sin dependencias externas.

Fuente bitmap 5x7 propia, colores de la marca. Idempotente:
    python3 scripts/make_og_image.py
"""
import os
import struct
import zlib

W, H = 1200, 630
BG = (15, 21, 18)        # #0f1512
ACCENT = (69, 214, 169)  # #45d6a9
TEXT = (233, 241, 236)   # #e9f1ec
MUTED = (169, 185, 177)  # #a9b9b1

FONT = {
    "A": "01110 10001 10001 11111 10001 10001 10001",
    "C": "01111 10000 10000 10000 10000 10000 01111",
    "D": "11110 10001 10001 10001 10001 10001 11110",
    "E": "11111 10000 10000 11110 10000 10000 11111",
    "F": "11111 10000 10000 11110 10000 10000 10000",
    "G": "01111 10000 10000 10111 10001 10001 01111",
    "I": "11111 00100 00100 00100 00100 00100 11111",
    "L": "10000 10000 10000 10000 10000 10000 11111",
    "M": "10001 11011 10101 10101 10001 10001 10001",
    "N": "10001 11001 10101 10011 10001 10001 10001",
    "O": "01110 10001 10001 10001 10001 10001 01110",
    "P": "11110 10001 10001 11110 10000 10000 10000",
    "R": "11110 10001 10001 11110 10100 10010 10001",
    "S": "01111 10000 10000 01110 00001 00001 11110",
    "T": "11111 00100 00100 00100 00100 00100 00100",
    "U": "10001 10001 10001 10001 10001 10001 01110",
    "Z": "11111 00001 00010 00100 01000 10000 11111",
    " ": "00000 00000 00000 00000 00000 00000 00000",
}


def draw_text(px, text, x0, y0, scale, color):
    x = x0
    for ch in text:
        rows = FONT[ch].split()
        for ry, row in enumerate(rows):
            for rx, bit in enumerate(row):
                if bit == "1":
                    for dy in range(scale):
                        yy = y0 + ry * scale + dy
                        base = yy * W * 3
                        for dx in range(scale):
                            xx = x + rx * scale + dx
                            i = base + xx * 3
                            px[i:i + 3] = bytes(color)
        x += 6 * scale


def chunk(tag, data):
    return (struct.pack(">I", len(data)) + tag + data
            + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF))


def main():
    px = bytearray(BG * (W * H))
    # barra de acento superior
    for y in range(0, 14):
        base = y * W * 3
        for x in range(W):
            i = base + x * 3
            px[i:i + 3] = bytes(ACCENT)
    draw_text(px, "FRANCILESSING CORP", 65, 220, 10, TEXT)
    draw_text(px, "AUTOMATIZACION CON AGENTES DE IA", 65, 340, 4, ACCENT)
    draw_text(px, "ARGENTINA", 65, 420, 4, MUTED)
    # filete inferior
    for y in range(H - 60, H - 56):
        base = y * W * 3
        for x in range(65, 465):
            i = base + x * 3
            px[i:i + 3] = bytes(ACCENT)

    raw = b"".join(b"\x00" + bytes(px[y * W * 3:(y + 1) * W * 3]) for y in range(H))
    png = (b"\x89PNG\r\n\x1a\n"
           + chunk(b"IHDR", struct.pack(">IIBBBBB", W, H, 8, 2, 0, 0, 0))
           + chunk(b"IDAT", zlib.compress(raw, 9))
           + chunk(b"IEND", b""))
    out = os.path.join(os.path.dirname(__file__), "..", "site", "assets", "og-cover.png")
    with open(os.path.normpath(out), "wb") as f:
        f.write(png)
    print(f"OK {os.path.normpath(out)} ({len(png)} bytes)")


if __name__ == "__main__":
    main()