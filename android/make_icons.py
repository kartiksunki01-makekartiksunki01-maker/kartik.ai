"""Draws the app icon: two rising gold chevrons and a blue spark. Needs cairocffi."""
import cairocffi as cairo

def mark(c, s):
    g = cairo.LinearGradient(0, .72 * s, 0, .26 * s)
    g.add_color_stop_rgb(0, .66, .50, .18)
    g.add_color_stop_rgb(1, .97, .86, .55)
    c.set_source(g)
    c.set_line_width(.085 * s)
    c.set_line_cap(cairo.LINE_CAP_ROUND)
    c.set_line_join(cairo.LINE_JOIN_ROUND)
    for y in (.50, .69):
        c.move_to(.30 * s, y * s); c.line_to(.50 * s, (y - .18) * s); c.line_to(.70 * s, y * s); c.stroke()
    c.set_source_rgb(.18, .42, 1)
    c.arc(.50 * s, .185 * s, .036 * s, 0, 6.2832); c.fill()

def save(path, size, background, scale):
    surf = cairo.ImageSurface(cairo.FORMAT_ARGB32, size, size)
    c = cairo.Context(surf)
    if background:
        r = .22 * size
        for cx, cy, a in ((size - r, r, -1.5708), (size - r, size - r, 0), (r, size - r, 1.5708), (r, r, 3.1416)):
            c.arc(cx, cy, r, a, a + 1.5708)
        c.close_path(); c.set_source_rgb(6 / 255, 10 / 255, 21 / 255); c.fill()
    c.translate(size * (1 - scale) / 2, size * (1 - scale) / 2)
    mark(c, size * scale)
    surf.write_to_png(path)

for d, n in dict(mdpi=48, hdpi=72, xhdpi=96, xxhdpi=144, xxxhdpi=192).items():
    save(f"res/mipmap-{d}/ic_launcher.png", n, True, 1.0)
save("res/drawable/ic_fg.png", 432, False, .72)
save("/tmp/icon_preview.png", 512, True, 1.0)
