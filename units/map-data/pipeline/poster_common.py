"""Shared constants for the poster pipeline.

Source: Rockstar's printable Leonida map (Leonida_Map_Poster_Printable.jpg, 5775x7900 px, CMYK with a
GRACoL2013 profile), from rockstargames.com/VI/media/artwork-wallpapers. The image is not committed: put it in
units/map-data/source/ (see README in this folder).

Coordinates: map unit = poster pixel / SCALE + OFFSET, on the 1024-unit square the app already uses
(map-renderer/src/coords.js turns units into virtual Web Mercator lng/lat). Pixel coordinates below are
print-file pixels.
"""
import io, math, pathlib
import numpy as np
from PIL import Image, ImageCms

Image.MAX_IMAGE_PIXELS = None
HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parent                      # units/map-data
SOURCE = ROOT / 'source' / 'Leonida_Map_Poster_Printable.jpg'
BUILD = ROOT / 'build'                  # intermediate rasters (git-ignored)
DATA = ROOT / 'data'                    # published GeoJSON

SCALE = 12.0                            # poster px per map unit
OFFSET = 160.0                          # map unit of poster pixel 0

# Inside of the map frame (the dark border and the white margin with grid letters are outside).
FRAME = (205, 205, 5575, 7700)          # x0, y0, x1, y1
# Grid lines drawn over the map, 600 px apart.
GRID_X = [787 + 600 * k for k in range(8)]
GRID_Y = [646 + 600 * k for k in range(12)]
# Poster furniture drawn on the sea: legend box, compass rose, state seal, title. Filled as sea.
FURNITURE = [
    (440, 400, 1340, 1500),     # legend
    (700, 5150, 1200, 5850),    # compass
    (4200, 5950, 5000, 6950),   # seal
    (3900, 6900, 5300, 7400),   # "THE GREAT STATE OF LEONIDA"
]

# Pixel classes.
WATER, LAND, GREEN, SAND, URBAN, BUILDING, ROAD, RAIL, UNKNOWN = range(9)
NAMES = ['water', 'land', 'green', 'sand', 'urban', 'building', 'road', 'rail', 'unknown']


def load_poster(path=SOURCE):
    """The poster in sRGB, through its own colour profile (a plain conversion turns the sea mint)."""
    im = Image.open(path)
    icc = im.info.get('icc_profile')
    if icc:
        im = ImageCms.profileToProfile(im, ImageCms.ImageCmsProfile(io.BytesIO(icc)),
                                       ImageCms.createProfile('sRGB'), outputMode='RGB')
    return np.asarray(im.convert('RGB'))


def px_to_unit(x, y):
    return x / SCALE + OFFSET, y / SCALE + OFFSET


def unit_to_ll(u, v):
    """Map unit -> virtual Web Mercator lng/lat (same formula as map-renderer/src/coords.js toLL)."""
    return [round(u / 1024 * 360 - 180, 5),
            round(math.degrees(math.atan(math.sinh(math.pi * (1 - 2 * v / 1024)))), 5)]


def px_to_ll(x, y):
    return unit_to_ll(*px_to_unit(x, y))
