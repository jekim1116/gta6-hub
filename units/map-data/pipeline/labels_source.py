"""Place names read off the poster by eye: (name, x, y in the poster's 1155 px wide preview, main?, minzoom).
Writes data/labels.json rows [NAME, x, y, main, minzoom] in map units. Usage: python labels_source.py"""
import json
from poster_common import DATA, px_to_unit
PREVIEW = 5775 / 1155   # preview px -> print px
L = [
 ('LUMMOX COUNTY', 575, 318, 1, 0), ('KELLY COUNTY', 490, 625, 1, 0), ('LEONARD COUNTY', 808, 568, 1, 0),
 ('VICE-DALE COUNTY', 835, 906, 1, 0), ('MARIANA COUNTY', 476, 1152, 1, 0), ('VICE CITY', 773, 821, 1, 0),
 ('VICE BEACH', 983, 772, 0, 2.5), ('PORT GELLHORN', 350, 565, 0, 2.5), ('HAMLET', 647, 1082, 0, 2.5),
 ('AMBROSIA', 641, 563, 0, 2.5), ('CAPRI', 332, 832, 0, 2.5), ('DRAPER ISLAND', 285, 473, 0, 2.5),
 ('WATSON BAY', 499, 1110, 0, 2.5), ('KEY LENTO', 656, 1314, 0, 2.5), ('WANING SANDS', 854, 510, 0, 2.5),
 ('MILLPORT', 760, 363, 0, 2.5), ('GRAYSON', 440, 344, 0, 2.5), ('BONANZA', 556, 224, 0, 2.5),
 ('BELVILLE', 760, 625, 0, 2.5), ('GRASSRIVERS', 520, 1047, 0, 2.5), ('SOUTHWIND', 379, 1348, 0, 2.5),
 ('MILE ZERO AIR STATION', 319, 1373, 0, 3), ('VCIA', 653, 900, 0, 2.5), ('GLORIANA KEY', 905, 987, 0, 3),
 ('TEQUESTA', 777, 940, 0, 3.5), ('DOWNTOWN', 811, 844, 0, 3.5), ('LITTLE CUBA', 762, 842, 0, 3.5),
 ('ROCKRIDGE', 753, 785, 0, 3.5), ('SALTON', 717, 854, 0, 3.5), ('STOCKYARD', 835, 710, 0, 3.5),
 ('LA PERLE', 785, 733, 0, 3.5), ('BAYSIDE', 829, 745, 0, 3.5), ('CROSSTOWN', 805, 784, 0, 3.5),
 ('BALSERO', 676, 788, 0, 3.5), ('PEACOCK BAY', 767, 1009, 0, 3.5), ('SOUTHSIDE', 720, 1025, 0, 3.5),
 ('BLUEGRASS', 647, 998, 0, 3.5), ('BIG PINE', 453, 983, 0, 3.5), ('EMERALD SPRINGS', 531, 664, 0, 3.5),
 ('BUCKSKIN SWAMP', 554, 746, 0, 3.5), ('FROGSWATER', 512, 542, 0, 3.5), ('GELLHORN', 407, 706, 0, 3.5),
 ('PELICAN VALLEY', 602, 1155, 0, 3.5), ('SHOELESS KEYS', 699, 1196, 0, 3.5), ('CORSAIR KEY', 780, 1165, 0, 3.5),
 ('CATALAN KEY', 840, 1013, 0, 3.5), ('DALTON ISLAND', 970, 939, 0, 3.5), ('PORT VICE CITY', 930, 877, 0, 3.5),
 ('OCEAN BEACH', 995, 825, 0, 3.5), ('WASHINGTON BEACH', 995, 702, 0, 3.5), ('DECOR DISTRICT', 838, 684, 0, 3.5),
 ('TEQUESTA RETREAT', 842, 935, 0, 3.5), ('BOBCAT KEY', 380, 1013, 0, 3.5), ('BELPOINT', 204, 866, 0, 3),
 ('SANDBARS', 165, 638, 0, 3), ('CRUDE ISLANDS', 218, 690, 0, 3), ('ZEPHYR ISLANDS', 288, 402, 0, 3),
 ('FEATHERSTONE ISLANDS', 425, 247, 0, 3), ('HYDE ISLAND', 664, 182, 0, 3), ('FRAMPTON ISLANDS', 743, 231, 0, 3),
 ('LITTLE HARDIN ISLAND', 895, 392, 0, 3), ('MANIFEST CANYON', 450, 465, 0, 3.5), ('MOREAU', 594, 262, 0, 3.5),
 ('LEAF LINKS', 893, 659, 0, 3.5), ('MOUNT KALAGA', 575, 357, 0, 3), ('ABISMO KEY', 520, 1408, 0, 3.5),
 ('MAROON KEY', 520, 1360, 0, 3.5), ('RIQUEZAS KEYS', 253, 1309, 0, 3.5), ('PERMIT KEYS', 421, 1332, 0, 3.5),
 ('GOOSE KEY', 322, 1336, 0, 4), ('WAXMAN ISLAND', 889, 841, 0, 3.5), ('STARFISH ISLAND', 907, 812, 0, 3.5),
 ('BREAKWATER QUARRY', 515, 920, 0, 3.5), ('WILD HOG POINT', 285, 614, 0, 3.5),
]
rows = []
for name, x, y, main, mz in L:
    u, v = px_to_unit(x * PREVIEW, y * PREVIEW)
    rows.append([name, round(u, 1), round(v, 1), bool(main)] + ([mz] if mz else []))
(DATA / 'labels.json').write_text(json.dumps(rows, ensure_ascii=False, separators=(',', ':')))
print(len(rows), 'labels')
