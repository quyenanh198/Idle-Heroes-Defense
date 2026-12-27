"""Generate fairy-tale WebP art assets for Phase 3 (8 boon icons + 9 foes/bosses)."""
from pathlib import Path
import math
from PIL import Image, ImageDraw

OUT = Path(__file__).resolve().parent.parent / "art"
OUT.mkdir(parents=True, exist_ok=True)

INK = (43, 36, 32, 255)
PAPER = (251, 241, 220, 255)
SUN = (242, 179, 61, 255)
GOLD = (224, 154, 28, 255)
TOMATO = (217, 81, 44, 255)
LEAF = (79, 122, 74, 255)
TEAL = (47, 109, 104, 255)
WOOD = (169, 105, 60, 255)
STEEL = (141, 155, 160, 255)
PALE = (195, 204, 206, 255)
WHITE = (255, 250, 240, 255)


def make_canvas(w, h, rgba=False, bg=(18, 70, 60, 255)):
    scale = 2
    mode = "RGBA" if rgba else "RGB"
    fill = (0, 0, 0, 0) if rgba else bg[:3]
    im = Image.new(mode, (w * scale, h * scale), fill)
    return im, ImageDraw.Draw(im), scale


def save_webp(im, w, h, name, quality=80):
    out = im.resize((w, h), Image.Resampling.LANCZOS)
    path = OUT / f"{name}.webp"
    out.save(path, "WEBP", quality=quality, method=6)
    return path.stat().st_size


def star_pts(cx, cy, r_out, r_in, n=5, rot=-math.pi / 2):
    pts = []
    for i in range(n * 2):
        ang = rot + i * math.pi / n
        r = r_out if i % 2 == 0 else r_in
        pts.append((cx + math.cos(ang) * r, cy + math.sin(ang) * r))
    return pts


def draw_grad_bg(im, top, bot):
    w, h = im.size
    d = ImageDraw.Draw(im)
    for y in range(h):
        k = y / max(1, h - 1)
        c = tuple(int(top[i] * (1 - k) + bot[i] * k) for i in range(3))
        d.line([(0, y), (w, y)], fill=c)


def gen_boons():
    W, H = 226, 112

    # phep-sac: Đá mài thần
    im, d, s = make_canvas(W, H)
    draw_grad_bg(im, (30, 74, 88), (12, 42, 46))
    d.ellipse([110, 12, 340, 212], fill=(60, 120, 130))
    d.polygon([(140, 175), (275, 42), (315, 78), (175, 200)], fill=PALE, outline=INK, width=5)
    d.polygon([(145, 170), (275, 42), (295, 60), (165, 185)], fill=WHITE)
    d.polygon(star_pts(292, 58, 36, 12, 4), fill=SUN, outline=INK, width=3)
    d.polygon(star_pts(198, 92, 18, 6, 4), fill=WHITE)
    save_webp(im, W, H, "phep-sac")

    # phep-gio: Gió sau lưng
    im, d, s = make_canvas(W, H)
    draw_grad_bg(im, (38, 98, 92), (16, 56, 54))
    for y, off, col in [(62, 0, PALE), (112, 30, WHITE), (162, -10, (190, 240, 226))]:
        d.line([(60 + off, y), (310 + off, y)], fill=col, width=14)
        d.arc([285 + off, y - 42, 360 + off, y + 6], 270, 90, fill=col, width=12)
    d.polygon([(350, 92), (390, 112), (350, 132)], fill=SUN)
    save_webp(im, W, H, "phep-gio")

    # phep-tui: Túi ba gang
    im, d, s = make_canvas(W, H)
    draw_grad_bg(im, (96, 66, 26), (48, 30, 14))
    d.ellipse([130, 56, 320, 210], fill=(190, 130, 52), outline=INK, width=6)
    d.ellipse([155, 76, 295, 195], fill=(224, 168, 72))
    d.rectangle([185, 38, 265, 72], fill=TOMATO, outline=INK, width=5)
    d.polygon([(175, 42), (225, 12), (275, 42)], fill=(210, 150, 62), outline=INK, width=5)
    for cx, cy in [(136, 178), (326, 182), (308, 134)]:
        d.ellipse([cx - 22, cy - 22, cx + 22, cy + 22], fill=SUN, outline=INK, width=4)
        d.ellipse([cx - 12, cy - 12, cx + 8, cy + 8], fill=WHITE)
    save_webp(im, W, H, "phep-tui")

    # phep-gach: Gạch đỏ
    im, d, s = make_canvas(W, H)
    draw_grad_bg(im, (96, 48, 36), (46, 22, 18))
    for row, y in enumerate([44, 96, 148]):
        shift = 42 if row % 2 else 0
        for col in range(3):
            x = 80 + col * 92 + shift - (42 if row % 2 else 0)
            d.rounded_rectangle([x, y, x + 84, y + 46], radius=8, fill=TOMATO if (row + col) % 2 == 0 else (186, 62, 34), outline=INK, width=5)
            d.line([(x + 12, y + 12), (x + 70, y + 12)], fill=(248, 150, 118), width=4)
    save_webp(im, W, H, "phep-gach")

    # phep-phep: Đũa mượn tạm
    im, d, s = make_canvas(W, H)
    draw_grad_bg(im, (62, 42, 98), (28, 18, 52))
    d.line([(96, 182), (296, 56)], fill=WOOD, width=22)
    d.line([(96, 182), (296, 56)], fill=(224, 154, 86), width=10)
    d.polygon(star_pts(304, 52, 42, 16, 5), fill=SUN, outline=INK, width=4)
    d.polygon(star_pts(204, 62, 18, 7, 4), fill=WHITE)
    d.polygon(star_pts(354, 118, 16, 6, 4), fill=(210, 190, 255))
    save_webp(im, W, H, "phep-phep")

    # phep-doi: Bóng sinh đôi
    im, d, s = make_canvas(W, H)
    draw_grad_bg(im, (32, 68, 76), (14, 34, 42))
    for ox, col in [(-54, (130, 196, 190)), (54, SUN)]:
        cx = 226 + ox
        d.ellipse([cx - 32, 36, cx + 32, 100], fill=col, outline=INK, width=5)
        d.pieslice([cx - 56, 98, cx + 56, 232], 180, 360, fill=col, outline=INK, width=5)
    d.polygon(star_pts(226, 58, 22, 8, 4), fill=WHITE)
    save_webp(im, W, H, "phep-doi")

    # phep-bun: Đường lầy
    im, d, s = make_canvas(W, H)
    draw_grad_bg(im, (68, 60, 42), (34, 28, 20))
    d.ellipse([70, 96, 380, 202], fill=(92, 66, 38), outline=INK, width=6)
    d.ellipse([104, 112, 346, 184], fill=(128, 92, 52))
    for bx, by, r in [(155, 134, 16), (255, 126, 22), (305, 152, 12), (200, 160, 14)]:
        d.ellipse([bx - r, by - r, bx + r, by + r], fill=(166, 128, 80), outline=INK, width=3)
    save_webp(im, W, H, "phep-bun")

    # phep-set: Chuông gọi sét
    im, d, s = make_canvas(W, H)
    draw_grad_bg(im, (42, 46, 92), (18, 20, 48))
    d.pieslice([138, 34, 294, 194], 180, 360, fill=SUN, outline=INK, width=6)
    d.rounded_rectangle([126, 152, 306, 184], radius=12, fill=GOLD, outline=INK, width=6)
    d.ellipse([200, 180, 232, 210], fill=(130, 82, 20), outline=INK, width=5)
    d.polygon([(318, 20), (280, 98), (324, 98), (272, 188), (364, 82), (320, 82)], fill=(255, 240, 120), outline=INK, width=4)
    save_webp(im, W, H, "phep-set")


def draw_eyes(d, lx, rx, y, r=12, angry=False):
    d.ellipse([lx - r, y - r, lx + r, y + r], fill=INK)
    d.ellipse([rx - r, y - r, rx + r, y + r], fill=INK)
    d.ellipse([lx - r // 2, y - r // 2, lx, y], fill=WHITE)
    d.ellipse([rx - r // 2, y - r // 2, rx, y], fill=WHITE)
    if angry:
        d.line([(lx - r, y - r - 6), (lx + r, y - r + 4)], fill=INK, width=6)
        d.line([(rx + r, y - r - 6), (rx - r, y - r + 4)], fill=INK, width=6)


def gen_foes():
    # --- Region 6: Hồ Sương Bạc ---
    # bang: Khối Băng (hard)
    im, d, _ = make_canvas(320, 320, rgba=True)
    d.polygon([(190, 560), (140, 320), (250, 120), (430, 150), (500, 340), (440, 560)], fill=(140, 208, 238, 255), outline=INK, width=10)
    d.polygon([(250, 120), (350, 280), (220, 480), (140, 320)], fill=(198, 238, 255, 255))
    d.polygon([(360, 140), (430, 150), (470, 300), (350, 280)], fill=(104, 178, 214, 255))
    d.polygon([(270, 120), (320, 52), (375, 138)], fill=(224, 248, 255, 255), outline=INK, width=8)
    draw_eyes(d, 310, 385, 310, 14, angry=True)
    d.line([(320, 365), (375, 365)], fill=INK, width=8)
    save_webp(im, 320, 320, "bang")

    # suong: Ma Sương (ghost, fly)
    im, d, _ = make_canvas(320, 320, rgba=True)
    d.ellipse([160, 130, 480, 470], fill=(204, 234, 242, 235), outline=(72, 118, 138, 255), width=10)
    d.ellipse([210, 170, 440, 400], fill=(236, 250, 255, 220))
    for cx in [210, 290, 370, 430]:
        d.ellipse([cx - 48, 410, cx + 48, 520], fill=(190, 224, 236, 220))
    draw_eyes(d, 280, 375, 280, 14)
    d.ellipse([315, 330, 345, 360], fill=(72, 118, 138, 255))
    save_webp(im, 320, 320, "suong")

    # thuytinh: Bà Thủy Tinh (boss)
    im, d, _ = make_canvas(380, 380, rgba=True)
    d.polygon([(180, 700), (260, 290), (500, 290), (580, 700)], fill=(96, 174, 212, 255), outline=INK, width=12)
    d.polygon([(260, 290), (380, 310), (420, 690), (230, 690)], fill=(154, 218, 244, 255))
    d.ellipse([275, 165, 485, 365], fill=(224, 246, 255, 255), outline=INK, width=10)
    # Crown
    d.polygon([(285, 195), (275, 95), (340, 155), (380, 68), (420, 155), (485, 95), (475, 195)], fill=(182, 236, 255, 255), outline=INK, width=10)
    draw_eyes(d, 345, 425, 265, 16, angry=True)
    # Frost orb
    d.line([(520, 680), (555, 210)], fill=(130, 196, 224, 255), width=16)
    d.ellipse([515, 155, 600, 240], fill=(210, 248, 255, 255), outline=INK, width=8)
    save_webp(im, 380, 380, "thuytinh")

    # --- Region 7: Chợ Đêm Kẹo Ngọt ---
    # keo: Kẹo Mút (splits)
    im, d, _ = make_canvas(320, 320, rgba=True)
    d.line([(320, 350), (320, 560)], fill=WHITE, width=28)
    d.line([(320, 350), (320, 560)], fill=INK, width=6)
    d.ellipse([180, 110, 460, 390], fill=(238, 102, 138, 255), outline=INK, width=10)
    d.arc([215, 145, 425, 355], 0, 270, fill=WHITE, width=22)
    d.arc([255, 185, 385, 315], 90, 360, fill=SUN, width=18)
    draw_eyes(d, 285, 365, 245, 14, angry=True)
    save_webp(im, 320, 320, "keo")

    # banhquy: Bánh Quy Giáp (hard)
    im, d, _ = make_canvas(320, 320, rgba=True)
    d.rounded_rectangle([140, 170, 500, 500], radius=120, fill=(214, 152, 82, 255), outline=INK, width=12)
    d.rounded_rectangle([165, 195, 475, 440], radius=100, fill=(234, 182, 114, 255))
    for cx, cy in [(225, 255), (410, 245), (230, 405), (420, 410), (320, 445)]:
        d.ellipse([cx - 22, cy - 22, cx + 22, cy + 22], fill=(92, 52, 32, 255))
    draw_eyes(d, 280, 375, 315, 15, angry=True)
    d.line([(290, 375), (365, 365)], fill=INK, width=9)
    save_webp(im, 320, 320, "banhquy")

    # keocung: Vua Kẹo Cứng (boss)
    im, d, _ = make_canvas(380, 380, rgba=True)
    d.rounded_rectangle([190, 210, 570, 680], radius=110, fill=(214, 62, 102, 255), outline=INK, width=14)
    for y in range(250, 640, 72):
        d.rectangle([205, y, 555, y + 32], fill=(255, 224, 232, 255))
    d.polygon([(250, 220), (240, 95), (330, 165), (380, 72), (430, 165), (520, 95), (510, 220)], fill=SUN, outline=INK, width=12)
    d.ellipse([356, 146, 404, 194], fill=TOMATO, outline=INK, width=6)
    draw_eyes(d, 330, 450, 345, 20, angry=True)
    d.arc([335, 395, 445, 455], 0, 180, fill=INK, width=10)
    save_webp(im, 380, 380, "keocung")

    # --- Region 8: Đỉnh Sao Rơi ---
    # sao: Tinh Linh Sao (ghost, fly)
    im, d, _ = make_canvas(320, 320, rgba=True)
    d.polygon(star_pts(320, 300, 195, 86, 5), fill=(255, 214, 82, 255), outline=INK, width=12)
    d.polygon(star_pts(320, 300, 130, 58, 5), fill=(255, 244, 178, 255))
    draw_eyes(d, 285, 365, 290, 14)
    d.arc([305, 325, 345, 355], 0, 180, fill=INK, width=7)
    save_webp(im, 320, 320, "sao")

    # co: Cú Đêm (fly)
    im, d, _ = make_canvas(320, 320, rgba=True)
    d.ellipse([130, 250, 510, 450], fill=(78, 86, 138, 255), outline=INK, width=10)
    d.ellipse([210, 160, 430, 500], fill=(112, 122, 176, 255), outline=INK, width=10)
    d.ellipse([255, 285, 395, 465], fill=(224, 226, 242, 255))
    d.polygon([(220, 210), (205, 115), (275, 180)], fill=(78, 86, 138, 255), outline=INK, width=8)
    d.polygon([(420, 210), (435, 115), (365, 180)], fill=(78, 86, 138, 255), outline=INK, width=8)
    d.ellipse([255, 215, 325, 285], fill=SUN, outline=INK, width=6)
    d.ellipse([330, 215, 400, 285], fill=SUN, outline=INK, width=6)
    draw_eyes(d, 290, 365, 250, 13)
    d.polygon([(315, 280), (345, 280), (330, 315)], fill=TOMATO, outline=INK, width=5)
    save_webp(im, 320, 320, "co")

    # dongho: Thần Đồng Hồ (boss)
    im, d, _ = make_canvas(380, 380, rgba=True)
    d.ellipse([155, 145, 605, 595], fill=GOLD, outline=INK, width=14)
    d.ellipse([195, 185, 565, 555], fill=PAPER, outline=INK, width=10)
    for i in range(12):
        ang = i * math.pi / 6
        x1 = 380 + math.cos(ang) * 145
        y1 = 370 + math.sin(ang) * 145
        d.ellipse([x1 - 9, y1 - 9, x1 + 9, y1 + 9], fill=INK)
    d.line([(380, 370), (380, 255)], fill=INK, width=16)
    d.line([(380, 370), (465, 415)], fill=TOMATO, width=12)
    d.ellipse([358, 348, 402, 392], fill=INK)
    d.polygon([(295, 155), (380, 62), (465, 155)], fill=SUN, outline=INK, width=12)
    d.rectangle([265, 590, 335, 695], fill=STEEL, outline=INK, width=10)
    d.rectangle([425, 590, 495, 695], fill=STEEL, outline=INK, width=10)
    save_webp(im, 380, 380, "dongho")


if __name__ == "__main__":
    gen_boons()
    gen_foes()
    total = sum(f.stat().st_size for f in OUT.glob("*.webp"))
    print(f"Generated art assets. Total art/: {total / 1024:.0f} KB")
