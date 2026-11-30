"""Build Gym B route highlights (Gym A style) from config.json.

Input: the untouched phone photos in originals/<IMG_n>.HEIC (kept in Git), each
EXIF-rotated and resized to 1086x1448 (needs pillow-heif). Output: out/<IMG_n>_<colour>.jpg;
copy those to public/media/gym-b/ and run make_catalog.py. The dense spray wall
(IMG_7771) is published unprocessed as IMG_7771_spray-wall.jpg.

Each route keeps its colour's holds in colour; the rest of the photo turns soft grey.
Masks come from HSV colour ranges, cleaned by size, with per-photo boxes that
exclude wall features of the same colour (stripes, panels, volumes, people) and
boxes that add holds the colour match misses.
"""
import json
import sys
from pathlib import Path

import cv2
import numpy as np

ROOT = Path(__file__).parent
W, H = 1086, 1448

COLORS = {
    'yellow': [((18, 110, 120), (30, 255, 255))],
    'orange': [((5, 150, 120), (17, 255, 255))],
    'red':    [((0, 90, 40), (5, 255, 255)), ((172, 90, 40), (179, 255, 255))],
    'pink':   [((145, 70, 120), (171, 255, 255))],
    'purple': [((126, 60, 40), (144, 255, 255))],
    'blue':   [((98, 110, 60), (125, 255, 255))],
    'green':  [((31, 70, 50), (85, 255, 255))],
    'black':  [((0, 0, 0), (179, 255, 60))],
    'white':  [((0, 0, 200), (179, 45, 255))],
}


def in_boxes(x, y, boxes):
    return any(x0 <= x <= x1 and y0 <= y <= y1 for x0, y0, x1, y1 in boxes)


def mask_for(image, color, cfg):
    hsv = cv2.cvtColor(cv2.GaussianBlur(image, (5, 5), 0), cv2.COLOR_BGR2HSV)
    raw = np.zeros(hsv.shape[:2], np.uint8)
    for lo, hi in cfg.get('ranges', COLORS[color]):
        raw |= cv2.inRange(hsv, np.array(lo), np.array(hi))
    # Large same-colour regions (stripes, panels, mats) found before any manual
    # exclusion, so leftover edge slivers next to them are dropped too.
    pre = cv2.morphologyEx(raw, cv2.MORPH_CLOSE, np.ones((7, 7), np.uint8))
    pcount, plabels, pstats, _ = cv2.connectedComponentsWithStats(pre, 8)
    max_area = cfg.get('max_area', 25000)
    big_pre = np.isin(plabels, [i for i in range(1, pcount) if pstats[i][4] > max_area]).astype(np.uint8) * 255
    for poly in cfg.get('exclude_poly', []):   # wall stripes and panels of the same colour
        cv2.fillPoly(raw, [np.array(poly, np.int32)], 0)
    if not cfg.get('auto', True):              # hand-marked holds only
        raw[:] = 0
    raw = cv2.morphologyEx(raw, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
    raw = cv2.morphologyEx(raw, cv2.MORPH_CLOSE, np.ones((7, 7), np.uint8))
    min_area, max_area = cfg.get('min_area', 30), cfg.get('max_area', 25000)
    count, labels, stats, cents = cv2.connectedComponentsWithStats(raw, 8)
    big = np.isin(labels, [i for i in range(1, count) if stats[i][4] > max_area]).astype(np.uint8) * 255
    k = cfg.get('near_big_px', 15)
    near_big = cv2.dilate(big | big_pre, np.ones((k, k), np.uint8)) > 0
    exclude, only = cfg.get('exclude', []), cfg.get('only', [])
    keep = np.zeros_like(raw)
    for i in range(1, count):
        area = stats[i][4]
        cx, cy = cents[i]
        if area < min_area or area > max_area or in_boxes(cx, cy, exclude):
            continue
        if only and not in_boxes(cx, cy, only):
            continue
        part = labels == i
        if cfg.get('drop_near_big', True) and near_big[part].mean() > 0.3:
            continue
        keep[part] = 255
    # Holds the colour match misses (same colour as the wall behind them):
    # GrabCut inside a tight box drawn around each hold.
    added = np.zeros_like(keep)
    for box in cfg.get('add', []):
        added |= grabcut(image, box)
    for x0, y0, x1, y1 in cfg.get('add_colour', []):   # tiny holds: colour pixels inside the box
        added[y0:y1, x0:x1] = 255
    if cfg.get('add_filter'):   # keep only hold-coloured pixels of the GrabCut result
        allowed = np.zeros_like(keep)
        for lo, hi in cfg['add_filter']:
            allowed |= cv2.inRange(hsv, np.array(lo), np.array(hi))
        added &= allowed
        added = cv2.morphologyEx(added, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
    keep |= added
    # Shadowed and chalky parts of a hold are the same hue but darker or paler:
    # add them with a looser threshold, only right next to the detected hold.
    if cfg.get('grow', True) and color not in ('black', 'white'):
        weak = np.zeros_like(keep)
        for lo, hi in cfg.get('ranges', COLORS[color]):
            lo = (lo[0], int(lo[1] * 0.7), int(lo[2] * 0.6))
            weak |= cv2.inRange(hsv, np.array(lo), np.array(hi))
        # grow step by step so the hold only extends through connected same-hue pixels, at most ~8 px
        grown = keep.copy()
        for _ in range(4):
            grown = cv2.dilate(grown, np.ones((5, 5), np.uint8)) & (weak | keep)
        keep = cv2.morphologyEx(grown, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (7, 7)))
    if not cfg.get('fill_holes', True):   # hold shapes that wrap around bare wall: fill only small gaps
        keep = cv2.morphologyEx(keep, cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8))
        count, labels, stats, _ = cv2.connectedComponentsWithStats(255 - keep, 4)
        for i in range(1, count):
            if stats[i][4] < cfg.get('max_gap', 2500):
                keep[labels == i] = 255
        return cv2.dilate(keep, np.ones((3, 3), np.uint8))
    contours, _ = cv2.findContours(keep, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    solid = np.zeros_like(keep)
    cv2.drawContours(solid, contours, -1, 255, cv2.FILLED)
    return solid


def grabcut(image, box):
    x0, y0, x1, y1 = box
    mask = np.zeros(image.shape[:2], np.uint8)
    bg, fg = np.zeros((1, 65), np.float64), np.zeros((1, 65), np.float64)
    cv2.grabCut(image, mask, (x0, y0, x1 - x0, y1 - y0), bg, fg, 5, cv2.GC_INIT_WITH_RECT)
    return np.where((mask == cv2.GC_FGD) | (mask == cv2.GC_PR_FGD), 255, 0).astype(np.uint8)


def fill_colour(image, mask):
    """Give shadowed or chalked parts of each hold the hold's own colour (Gym A holds read as solid colour)."""
    hsv = cv2.cvtColor(image, cv2.COLOR_BGR2HSV).astype(np.float32)
    count, labels = cv2.connectedComponents(mask, 8)
    for i in range(1, count):
        part = labels == i
        h, sat, val = hsv[..., 0][part], hsv[..., 1][part], hsv[..., 2][part]
        strong = sat >= np.percentile(sat, 60)
        angle = h[strong] / 180 * 2 * np.pi          # hue is circular (red wraps at 0/180)
        hue = (np.arctan2(np.sin(angle).mean(), np.cos(angle).mean()) % (2 * np.pi)) / (2 * np.pi) * 180
        target = float(np.median(sat[strong]))
        weak = sat < target * 0.75
        idx = np.where(part)
        sel = (idx[0][weak], idx[1][weak])
        hsv[..., 0][sel] = hue
        hsv[..., 1][sel] = target * 0.85
        hsv[..., 2][sel] = np.clip(val[weak] * 0.92, 0, 255)
    return cv2.cvtColor(hsv.astype(np.uint8), cv2.COLOR_HSV2BGR)


def lab_filter(image, mask, rule):
    """Keep only hold components whose colour (70th percentile in Lab) meets the rule,
    e.g. to split bright red holds from maroon holds of a second red route."""
    lab = cv2.cvtColor(image, cv2.COLOR_BGR2LAB)
    count, labels = cv2.connectedComponents(mask, 8)
    out = np.zeros_like(mask)
    for i in range(1, count):
        part = labels == i
        L, a = (float(np.percentile(lab[..., k][part], 70)) for k in (0, 1))
        if rule.get('min_L', 0) <= L <= rule.get('max_L', 255) and rule.get('min_a', 0) <= a <= rule.get('max_a', 255):
            out[part] = 255
    return out


def compose(image, mask, color):
    if color not in ('black', 'white'):
        image = fill_colour(image, mask)
    grey = cv2.cvtColor(cv2.cvtColor(image, cv2.COLOR_BGR2GRAY), cv2.COLOR_GRAY2BGR)
    if color == 'white':   # Gym A white routes: everything else darker grey
        grey = cv2.addWeighted(grey, 0.75, np.zeros_like(grey), 0.25, 0)
    elif color == 'black':  # Gym A black routes: everything else washed out light grey
        grey = cv2.addWeighted(grey, 0.5, np.full_like(grey, 255), 0.5, 0)
    else:                  # soft, light grey like Gym A
        grey = cv2.addWeighted(grey, 0.85, np.full_like(grey, 255), 0.15, 0)
    alpha = cv2.GaussianBlur(mask, (5, 5), 0).astype(np.float32)[..., None] / 255
    return (image * alpha + grey * (1 - alpha)).astype(np.uint8)


def load_original(photo):
    from PIL import Image, ImageOps
    from pillow_heif import register_heif_opener
    register_heif_opener()
    picture = ImageOps.exif_transpose(Image.open(ROOT / 'originals' / f'{photo}.HEIC')).convert('RGB')
    return cv2.resize(cv2.cvtColor(np.array(picture), cv2.COLOR_RGB2BGR), (W, H), interpolation=cv2.INTER_AREA)


def main(only_photo=None):
    config = json.loads((ROOT / 'config.json').read_text())
    out = ROOT / 'out'
    out.mkdir(exist_ok=True)
    for photo, spec in config.items():
        if photo.startswith('_') or (only_photo and photo != only_photo):
            continue
        image = load_original(photo)
        shared = spec.get('*', {})
        for color, cfg in spec.items():
            if color == '*' or cfg.get('skip'):
                continue
            merged = {**shared, **cfg, 'exclude': shared.get('exclude', []) + cfg.get('exclude', []),
                      'exclude_poly': shared.get('exclude_poly', []) + cfg.get('exclude_poly', [])}
            base = cfg.get('base', color.split('-')[0])
            mask = mask_for(image, base, merged)
            if cfg.get('lab'):
                mask = lab_filter(image, mask, cfg['lab'])
            cv2.imwrite(str(out / f'{photo}_{color}.jpg'), compose(image, mask, base),
                        [cv2.IMWRITE_JPEG_QUALITY, 88])


if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else None)
