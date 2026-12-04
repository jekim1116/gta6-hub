"""Step 1: sort every poster pixel into a class (water, land, green, sand, urban, building, road, rail).

Removes what is drawn on top of the map: grid lines, the legend, seal, title and compass, place names
and route shields. Pixels under them get the class of the nearest map pixel (roads are bridged later,
in poster_vectorize.py).

Writes build/classes.npy (uint8, frame-sized), build/labels_mask.npy and build/classes_preview.png.
Usage: python poster_classify.py
"""
import numpy as np, cv2
from scipy import ndimage
from PIL import Image
from poster_common import *


def remove_grid(a):
    """Grid lines are 1-2 px wide: replace them with the average of the pixels 3 px either side."""
    a = a.copy()
    for x in GRID_X:
        left, right = a[:, x - 3].astype(np.int16), a[:, x + 3].astype(np.int16)
        for dx in range(-2, 3):
            t = (dx + 3) / 6
            a[:, x + dx] = (left * (1 - t) + right * t).astype(np.uint8)
    for y in GRID_Y:
        top, bottom = a[y - 3].astype(np.int16), a[y + 4].astype(np.int16)
        for dy in range(-2, 4):
            t = (dy + 3) / 7
            a[y + dy] = (top * (1 - t) + bottom * t).astype(np.uint8)
    return a


def classify(a):
    r, g, b = (a[..., i].astype(np.int16) for i in range(3))
    mx, mn = np.maximum(np.maximum(r, g), b), np.minimum(np.minimum(r, g), b)
    mean = (r + g + b) // 3
    c = np.full(r.shape, UNKNOWN, np.uint8)
    water = (g - r > 55) & (b >= g - 8)
    green = ~water & (g - r > 15) & (g > b + 3)
    sand = (r > g) & (g > b) & (r - b > 30) & (r > 150) & (r < 225)
    light = (mn >= 188) & (mx - mn <= 32)
    building = ~water & (b - r >= 28) & (g - r >= 5) & (g - r <= 50) & (mn < 188) & (b - g < 40)
    urban = (mx - mn <= 35) & (mean >= 110) & (mean < 188) & ~building
    rail = (r - g > 22) & (r - b > 8) & (r > 70) & (r < 170)
    dark = (mx < 100) & ~rail
    # Text colours. Letter fills (yellow, lavender) are tested as letters in label_mask; shield and small-text
    # colours (blue, pink, navy) and sea names (dark grey-blue on the water) are simply not map.
    letter_fill = ((mn >= 170) & (r - b > 15) & (g - b > 15)) | ((b > r + 15) & (b > g + 15) & (mn >= 150))
    other_text = (b - g > 40) | ((r > 180) & (b > 140) & (g < 140)) | \
                 ((b - r > 40) & (g - r > 20) & (g - r <= 55) & (mx < 150))
    # Thin roads over green ground are drawn 2-3 px wide and blend with the green, so they fail the 'light' test
    # in places and break into dashes. They are still redder than the ground around them: a red-channel ridge
    # (pixel minus a 9 px opening, the local ground) on green ground, neutral enough not to be a letter.
    bg = cv2.morphologyEx(a, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (9, 9))).astype(np.int16)
    bg_green = (bg[..., 1] - bg[..., 0] > 15) & (bg[..., 1] > bg[..., 2] + 3)
    thin = (r - bg[..., 0] >= 30) & (mn >= 150) & (mx - mn <= 45) & bg_green & ~water
    for cls, m in [(LAND, ~dark), (URBAN, urban), (GREEN, green), (SAND, sand), (BUILDING, building),
                   (WATER, water), (ROAD, light | thin), (RAIL, rail)]:
        c[m] = cls
    c[dark | letter_fill | other_text] = UNKNOWN
    ink = dark | ((mx - mn > 90) & ~water & ~green)
    return c, dark, light | letter_fill, ink & ~light


def shield_mask(light, ink):
    """Route shields: wide light blobs (a road is never this wide unless it is a runway or a plaza) with
    digits or coloured shield parts around them."""
    blob = cv2.morphologyEx(light.astype(np.uint8), cv2.MORPH_OPEN, np.ones((23, 23), np.uint8))
    n, lab, st, _ = cv2.connectedComponentsWithStats(blob, connectivity=8)
    grown = ndimage.grey_dilation(lab, size=(31, 31))
    inside = grown > 0
    tot = np.bincount(grown[inside], minlength=n)
    ink_n = np.bincount(grown[inside & ink], minlength=n)
    shield = (ink_n > 0.08 * np.maximum(tot, 1)) & (st[:, cv2.CC_STAT_AREA] < 40000)
    shield[0] = False
    return shield[grown]


def label_mask(c, dark, texty_or_light, ink):
    """Place names: letters are light shapes with a dark outline all round. Find light components whose
    surrounding ring is mostly dark, plus the dark outlines themselves (dark clusters, not thin lines)."""
    n, lab, st, _ = cv2.connectedComponentsWithStats(texty_or_light.astype(np.uint8), connectivity=8)
    ring = cv2.dilate(texty_or_light.astype(np.uint8), np.ones((5, 5), np.uint8)).astype(bool) & ~texty_or_light
    near = ndimage.grey_dilation(lab, size=(5, 5))
    rl = near[ring]
    tot = np.bincount(rl, minlength=n)
    drk = np.bincount(rl[(dark | ink)[ring]], minlength=n)
    size = np.bincount(lab.ravel(), minlength=n)
    letter = (drk > 0.45 * np.maximum(tot, 1)) & (size < 60000)
    # A white route has dark edge lines of its own, so a piece of it cut off by a name and a shield has a dark
    # ring too (U.S. 35 beside SOUTHSIDE: 5900 px, 74% dark). A letter fills its box; a road piece is long and
    # sparse in its box.
    w, h = st[:, cv2.CC_STAT_WIDTH], st[:, cv2.CC_STAT_HEIGHT]
    letter &= ~((np.maximum(w, h) > 150) & (size < 0.15 * w * h))
    letter[0] = False
    m = letter[lab]
    # Dark outline clusters: dark pixels that are dense in a 9 px window (thin coast or contour lines are not).
    dens = cv2.blur(dark.astype(np.float32), (9, 9))
    outline = dark & (dens > 0.18)
    m |= outline
    # Letter insides: whatever the outline encloses (holes up to the size of the largest letters).
    closed = cv2.morphologyEx(outline.astype(np.uint8), cv2.MORPH_CLOSE, np.ones((3, 3), np.uint8)).astype(bool)
    holes = ndimage.binary_fill_holes(closed) & ~closed
    hn, hl = cv2.connectedComponents(holes.astype(np.uint8), connectivity=4)
    hs = np.bincount(hl.ravel(), minlength=hn)
    small = hs < 60000
    small[0] = False
    m |= small[hl]
    # Big letters cast a drop shadow below-right: grow large label pieces further.
    n2, l2, st, _ = cv2.connectedComponentsWithStats(m.astype(np.uint8), connectivity=8)
    big = (st[:, cv2.CC_STAT_WIDTH] > 60) & (st[:, cv2.CC_STAT_HEIGHT] > 60)
    big[0] = False
    grow = cv2.dilate(big[l2].astype(np.uint8), np.ones((15, 15), np.uint8)).astype(bool)
    full = cv2.dilate(m.astype(np.uint8), np.ones((5, 5), np.uint8)).astype(bool) | grow
    # The letters themselves (fills and outlines, with a 2 px rim). The rest of the mask is enclosed ground and
    # shadow room: a road drawn there is real. A name's outline and the dark edge lines of a route beside it can
    # close a loop between them, and the hole fill then covered the route for the name's whole length.
    core = cv2.dilate((letter[lab] | outline).astype(np.uint8), np.ones((5, 5), np.uint8)).astype(bool)
    return full, core


def fill_unknown(c, unknown):
    """Each unknown pixel takes the most common class around it (roads and rails do not count), looking
    further out where a big label leaves no known pixel nearby."""
    known = ~unknown & (c != ROAD) & (c != RAIL)
    out = c.copy()
    todo = unknown.copy()
    for k in (31, 101, 301):
        score = np.stack([cv2.blur(((c == cls) & known).astype(np.float32), (k, k))
                          for cls in (WATER, LAND, GREEN, SAND, URBAN, BUILDING)])
        best = np.array([WATER, LAND, GREEN, SAND, URBAN, BUILDING], np.uint8)[score.argmax(0)]
        ok = todo & (score.max(0) > 0)
        out[ok] = best[ok]
        todo &= ~ok
    out[todo] = WATER
    return out


PREVIEW = np.array([[120, 190, 235], [245, 245, 243], [150, 205, 130], [235, 215, 160], [200, 200, 200],
                    [150, 160, 185], [255, 255, 255], [200, 40, 40], [255, 0, 255]], np.uint8)


def main():
    BUILD.mkdir(exist_ok=True)
    a = load_poster()
    a = remove_grid(a)
    x0, y0, x1, y1 = FRAME
    a = a[y0:y1, x0:x1]
    c, dark, texty, ink = classify(a)
    labels, core = label_mask(c, dark, texty, ink)
    labels |= shield_mask(c == ROAD, ink)
    for fx0, fy0, fx1, fy1 in FURNITURE:
        c[fy0 - y0:fy1 - y0, fx0 - x0:fx1 - x0] = WATER
        labels[fy0 - y0:fy1 - y0, fx0 - x0:fx1 - x0] = False
    # Under a label everything is unknown ground, except a road that runs through the label's box past the
    # letters (the box, not the letters, is what the vectorizer joins lines across).
    unknown = (c == UNKNOWN) | (labels & ~((c == ROAD) & ~core))
    # Rails: drop pieces that run along water (the coast is drawn with a dark maroon shadow line).
    rail = c == RAIL
    nearwater = cv2.dilate((c == WATER).astype(np.uint8), np.ones((7, 7), np.uint8)).astype(bool)
    n, lab = cv2.connectedComponents(rail.astype(np.uint8), connectivity=8)
    wet = np.bincount(lab[rail & nearwater], minlength=n) > 0.3 * np.bincount(lab.ravel(), minlength=n)
    wet[0] = False
    unknown |= wet[lab]
    c = fill_unknown(c, unknown)
    np.save(BUILD / 'classes.npy', c)
    np.save(BUILD / 'labels_mask.npy', labels)
    Image.fromarray(PREVIEW[c][::4, ::4]).save(BUILD / 'classes_preview.png')
    counts = np.bincount(c.ravel(), minlength=9) / c.size * 100
    print(' '.join(f'{NAMES[i]} {counts[i]:.2f}%' for i in range(9)))


if __name__ == '__main__':
    main()
