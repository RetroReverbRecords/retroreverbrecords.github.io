import cairocffi as cairo, math, numpy as np
from PIL import Image, ImageDraw

W, H = 1080, 1920
PINK = (1, 72/255, 168/255)
NAVY = (10/255, 9/255, 30/255)
L = "/home/claude/tbh/logos/"

ep = "135"
artists = ["Albema", "Benoit Fael", "Slang Dome", "VHS PANTY RIOT",
           "Cyber Monday feat. Lonely Sista", "BluBoy", "Blu!", "Alex SM", "Sandy Malo"]
interviews = "Benoit Fael (live) · Jason Parker (recorded)"

# ---------- box (cairo) ----------
X0, Y0, X1, Y1 = 80, 150, 1000, 1080
s = cairo.ImageSurface(cairo.FORMAT_ARGB32, W, H)
c = cairo.Context(s)

def rrect(x0, y0, x1, y1, r):
    c.new_sub_path()
    c.arc(x1 - r, y0 + r, r, -math.pi/2, 0)
    c.arc(x1 - r, y1 - r, r, 0, math.pi/2)
    c.arc(x0 + r, y1 - r, r, math.pi/2, math.pi)
    c.arc(x0 + r, y0 + r, r, math.pi, 3*math.pi/2)
    c.close_path()

def text(t, y, family, size, rgb, weight=cairo.FONT_WEIGHT_BOLD):
    c.select_font_face(family, cairo.FONT_SLANT_NORMAL, weight)
    c.set_font_size(size)
    while True:
        adv = c.text_extents(t)[4]
        if adv <= (X1 - X0 - 80) or size < 20: break
        size -= 2; c.set_font_size(size)
    c.move_to((W - adv)/2, y)
    c.set_source_rgb(*rgb); c.show_text(t)

rrect(X0, Y0, X1, Y1, 26); c.set_source_rgb(*PINK); c.fill()
rrect(X0+7, Y0+7, X1-7, Y1-7, 20); c.set_source_rgba(*NAVY, 0.94); c.fill()

text("LIVE TODAY", Y0 + 132, "Poppins", 104, PINK)
text(f"SUNDAY 16:00 CET  ·  EP {ep}", Y0 + 194, "DejaVu Sans Mono", 34, (1, 1, 1))
text("ON THE PLAYLIST", Y0 + 242, "DejaVu Sans Mono", 28, (1, 196/255, 40/255))
y = Y0 + 300
for a in artists:
    text(a, y, "Poppins", 37, (1, 1, 1)); y += 46
y += 4
text("INTERVIEWS", y, "DejaVu Sans Mono", 28, (90/255, 200/255, 1)); y += 50
text(interviews, y, "Poppins", 34, (1, 1, 1))
bx0, by0, bx1, by1 = 120, Y1 - 124, 960, Y1 - 22
rrect(bx0, by0, bx1, by1, 22); c.set_source_rgb(*PINK); c.fill()
text("2 HOURS OF NEW SYNTH + DAD JOKES", by0 + 46, "Poppins", 36, (1, 1, 1))
text("retroreverbrecords.com/live", by0 + 84, "DejaVu Sans Mono", 26, (1, 1, 1), cairo.FONT_WEIGHT_NORMAL)
s.write_to_png("box.png")
out = Image.open("box.png").convert("RGBA")

def crop(im):
    im = im.convert("RGBA")
    a = im.getchannel("A")
    px = im.convert("RGB").point(lambda v: 255 if v < 245 else 0).convert("L")
    m = Image.composite(px, Image.new("L", im.size, 0), a.point(lambda v: 255 if v > 20 else 0))
    return im.crop(m.getbbox())

# ---------- Spectrum On Air badge, top right ----------
spec = Image.open("spectrum-on-air-logo.png").convert("RGBA").resize((150, 150), Image.LANCZOS)
out.alpha_composite(spec, (905, 20))

# ---------- Eden Future neon (keyed from last week's template frame) ----------
fr = np.asarray(Image.open("full8.png").convert("RGB").crop((170, 1104, 910, 1198))).astype(int)
g = fr[:, :, 1] - np.maximum(fr[:, :, 0], fr[:, :, 2])
alpha = np.clip((g - 15) * 5, 0, 255).astype("uint8")
eden = Image.fromarray(np.dstack([fr.astype("uint8"), alpha]), "RGBA")
from PIL import ImageFilter
pad = 60
sh = Image.new("L", (eden.width + 2*pad, eden.height + 2*pad), 0)
sh.paste(eden.getchannel("A").filter(ImageFilter.MaxFilter(15)), (pad, pad))
sh = sh.filter(ImageFilter.GaussianBlur(18)).point(lambda v: min(255, int(v * 2.2)))
shadow = Image.new("RGBA", sh.size, (5, 5, 18, 255)); shadow.putalpha(sh)
out.alpha_composite(shadow, (170 - pad, 1175 - pad))
glow = Image.new("RGBA", eden.size, (40, 255, 120, 0)); glow.putalpha(eden.getchannel("A").filter(ImageFilter.GaussianBlur(6)))
out.alpha_composite(glow, (170, 1175))
out.alpha_composite(eden, (170, 1175))

# ---------- Cybertronix logo ----------
logo = crop(Image.open(L + "415eded0-image.png"))
lw = 980
logo = logo.resize((lw, round(logo.height * lw / logo.width)), Image.LANCZOS)
out.alpha_composite(logo, ((W - lw) // 2, 1450 - logo.height // 2))

# ---------- platform icons ----------
p = Image.new("RGBA", (W, H), (0, 0, 0, 0))
d = ImageDraw.Draw(p)
PX0, PY0, PX1, PY1 = 66, 1700, 1014, 1875
d.rounded_rectangle((PX0, PY0, PX1, PY1), 26, fill=(255, 72, 168, 255))
d.rounded_rectangle((PX0 + 7, PY0 + 7, PX1 - 7, PY1 - 7), 20, fill=(10, 9, 30, 240))
icons = [crop(Image.open(L + f)) for f in
         ["ff6a12c1-image.png", "743d96ed-image.png", "cedefb7c-image.png", "85d06bb5-image.png"]]
tile_h, gap = 124, 34
widths = [tile_h, tile_h, tile_h, 360]
x = (W - (sum(widths) + gap * 3)) // 2
ty = (PY0 + PY1) // 2 - tile_h // 2
for im, tw in zip(icons, widths):
    d.rounded_rectangle((x, ty, x + tw, ty + tile_h), 22, fill=(255, 255, 255, 255))
    pad = 14 if tw == tile_h else 34
    sc = min((tw - 2 * pad) / im.width, (tile_h - 2 * pad) / im.height)
    r = im.resize((max(1, round(im.width * sc)), max(1, round(im.height * sc))), Image.LANCZOS)
    p.alpha_composite(r, (x + (tw - r.width) // 2, ty + (tile_h - r.height) // 2))
    x += tw + gap
out = Image.alpha_composite(out, p)
out.save("overlay_clean.png")
