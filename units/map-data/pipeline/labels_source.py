"""Place names and route shields read off the poster by eye, at print resolution (5775x7900 px).

Every name printed on the map is here, in the poster's own spelling, with the centre of its text in print pixels.
They were read from 1000 px crops of the print file with a 100 px coordinate grid drawn over them.
Kinds follow the poster's lettering: county (big white capitals), city (white sentence case), area (cream capitals:
districts, sub-county regions, parks), island, water (grey italics on the sea or on lakes and rivers), poi (small
lavender names of single sites such as an airport, a prison or a farm).

Writes:
  data/labels.json   rows [NAME, x, y, main, minzoom, kind] in map units (NAME in capitals, as the site expects)
  data/shields.json  rows [type, number, x, y] in map units; type is interstate, us, state, county or toll
Usage: python labels_source.py
"""
import json
from poster_common import DATA, px_to_unit

LABELS = {
    'county': [
     ('Lummox County', 2872, 1585), ('Leonard County', 4037, 2835), ('Kelly County', 2440, 3115),
     ('Vice City', 3868, 4105), ('Vice-Dale County', 4168, 4535), ('Mariana County', 2380, 5765),
    ],
    'city': [
     ('Bonanza', 2780, 1120), ('Grayson', 2195, 1725), ('Millport', 3795, 1817), ('Draper Island', 1425, 2367),
     ('Waning Sands', 4270, 2555), ('Ambrosia', 3200, 2820), ('Port Gellhorn', 1765, 2825), ('Belville', 3797, 3128),
     ('Vice Beach', 4918, 3860), ('Capri', 1660, 4165), ('VCIA', 3265, 4505), ('Grassrivers', 2600, 5235),
     ('Hamlet', 3240, 5413), ('Watson Bay', 2490, 5555), ('Key Lento', 3280, 6570), ('Southwind', 1890, 6745),
     ('Mile Zero Air Station', 1600, 6870),
    ],
    'area': [
     ('Moreau', 2975, 1310), ('East Lummox County', 3680, 1400), ('Mount Kalaga National Park', 2870, 1790),
     ('South West Lummox County', 2220, 1895), ('North Leonard County', 3455, 1995),
     ('Richard Barebone State Park', 4130, 2095), ('North Kelly County', 2835, 2215), ('Manifest Canyon', 2250, 2330),
     ('Vinewood Beach', 4560, 2645), ('Frogswater', 2560, 2710), ('Wild Hog Point', 1423, 3075),
     ('Leaf Links', 4470, 3300), ('Emerald Springs', 2655, 3323), ('South Leonard County', 3505, 3423),
     ('Decor District', 4190, 3425), ('Washington Beach', 4995, 3515), ('Gellhorn', 2025, 3530),
     ('Stockyard', 4175, 3555), ('La Perle', 3925, 3670), ('Bayside', 4150, 3730), ('Buckskin Swamp', 2760, 3735),
     ('Crosstown', 4030, 3920), ('Rockridge', 3770, 3930), ('Balsero', 3385, 3950), ('South Kelly County', 2275, 3995),
     ('Ocean Beach', 4975, 4125), ('Little Cuba', 3810, 4210), ('Downtown', 4050, 4220),
     ('West Vice-Dale County', 2630, 4235), ('Salton', 3590, 4270), ('Port Vice City', 4650, 4395),
     ('Breakwater Quarry', 2500, 4605), ('Tequesta Retreat', 4205, 4680), ('Tequesta', 3890, 4700),
     ('Big Pine', 2270, 4920), ('Bluegrass', 3240, 4995), ('Peacock Bay', 3835, 5050), ('Southside', 3600, 5130),
     ('South Vice-Dale', 3570, 5350), ('Pelican Valley', 3010, 5780),
    ],
    'island': [
     ('Hyde Island', 3320, 913), ('Saint Attaway Islands', 3050, 1040), ('Frampton Islands', 3715, 1155),
     ('Featherstone Islands', 2205, 1240), ('Little Hardin Island', 4470, 1960), ('Zephyr Islands', 1445, 2015),
     ('Sandbars', 825, 3198), ('Washington Island', 4790, 3420), ('Crude Islands', 1085, 3453),
     ('Penmarch Isle', 4610, 3500), ('Oldby Island', 4825, 3615), ('Rialto Islands', 4425, 3695),
     ('Casanova Island', 4595, 3740), ('Catalan Island', 4315, 3805), ('Vespucci Island', 4470, 3840),
     ('Starfish Island', 4535, 4060), ('Waxman Island', 4450, 4210), ('Belpoint', 1015, 4235),
     ('Dalton Island', 4995, 4695), ('Gloriana Key', 4600, 4940), ('Bobcat Key', 1895, 5060),
     ('Catalan Key', 4205, 5070), ('Corsair Key', 3895, 5830), ('Shoeless Keys', 3495, 5985),
     ('Riquezas Keys', 1260, 6550), ('Permit Keys', 2105, 6660), ('Goose Key', 1610, 6685), ('Maroon Key', 2595, 6785),
     ('Abismo Key', 2595, 7050),
    ],
    'water': [
     ('Partridge Bay', 3645, 923), ('Okchiloha Bay', 2520, 1025), ('Moreau River', 3240, 1150),
     ('Lake Tallaloko', 3645, 1617), ('San Malo Bay', 1915, 1695), ('Millport Basin', 4275, 1795),
     ('Lake Leonida', 3495, 2480), ('Atlantic Ocean', 5046, 2513), ('Draper Bay', 1465, 2720),
     ('Borrachero Sound', 1305, 3238), ('Emerald River', 2590, 3485), ('Burial Creek', 2068, 3730),
     ('Capri Sound', 1255, 4000), ('Tortoise Lake', 1790, 4110), ('Nehrling River', 2195, 4375),
     ('Three Toe Lake', 2770, 4390), ('Catalan Bay', 4805, 4555), ('Bobcat Bight', 1600, 4675), ('Tola Bay', 1990, 4975),
     ('Gulf Of Leonida', 752, 5043), ('Pelican River', 2705, 5505), ('Gullet Marsh', 2880, 5630),
     ('Peregrine Bay', 3705, 5815), ('Wetman Bay', 2620, 5935), ('Leonida Bay', 2170, 6005),
     ('Cottonmouth Lake', 2905, 6050), ('Gambit Bay', 3240, 6215), ('Leonida Straits', 1720, 7405),
    ],
    'poi': [
     ('MacAlister Gold Mine', 2715, 1338), ('Tallaloko Lakeside Resort', 3485, 1453),
     ('Mount Hailes Country Club', 3835, 2155), ("Father Scrumpy's Red Apple Orchard", 2020, 2290),
     ('Ambrosia Raceway Park', 3120, 2420), ('Thrillbilly Mud Club', 2770, 2480), ('Sabal Palms', 4065, 2550),
     ('Ambrosia Rodeo Association', 3050, 2610), ('Evergreen Mall of Waning Sands', 4155, 2725),
     ('Allied Crystal', 3170, 2945), ('Wild Hog Airfield', 1535, 2975), ('Howe Dairy', 2520, 2975),
     ('Chateau Cellerica', 3655, 3010), ("Tucker's Citrus Farms", 2735, 3022), ('Cellerica', 3765, 3218),
     ('Gellhorn Raceway', 1735, 3437), ('Leonida State Prison', 2325, 3637), ('Fleeca Field', 3670, 3850),
     ('Salton Memorial Island', 4520, 3930), ('Tisha-Wocka Flea Market', 3195, 3960), ('FLAM', 4150, 3985),
     ('Sahara Arena', 4165, 4075), ('Vice City International Airport', 3265, 4565), ('Vice City Oceanarium', 4260, 4845),
     ('Sahara Network Data Center', 2655, 4900), ('Courtland Park', 4130, 4960), ('Henry J Edwards Airport', 2105, 5195),
     ('Peacock Estates', 3805, 5210), ('Hamlet Correctional Institution', 3180, 5310), ('Paradise RV Park', 2720, 5365),
     ('Boone Speedway', 3165, 5515), ('T.H. Power Station', 3635, 5620),
    ],
}

# Route shields as printed (one row per shield, not per road). 628 uses the U.S. Route shield in the legend's shape.
SHIELDS = [
 ('county', '62', 3395, 3205), ('county', '62', 2045, 3260), ('interstate', '297', 3280, 2110),
 ('interstate', '297', 2415, 2150), ('interstate', '97', 4160, 2295), ('interstate', '404', 1890, 2980),
 ('interstate', '97', 4315, 2990), ('interstate', '97', 3915, 3810), ('interstate', '404', 1895, 3870),
 ('interstate', '404', 2890, 4120), ('interstate', '397', 4045, 4405), ('interstate', '97', 3735, 4730),
 ('us', '628', 3385, 1337), ('us', '628', 2400, 1767), ('state', '1A', 4000, 5450),
 ('state', '1A', 2850, 6855), ('state', '1A', 2185, 6870), ('toll', '1A', 3595, 6145), ('us', '35', 3215, 2325),
 ('us', '35', 3175, 3115), ('us', '183', 2435, 3545), ('us', '35', 3170, 4050), ('us', '183', 1825, 4225),
 ('us', '82', 2320, 4805), ('us', '35', 3555, 5225),
]

# Zoom from which a name shows. Counties always; towns from the first zoom-in; districts, islands and water later;
# single sites last. The open-sea names sit where nothing else is drawn, so they show early.
MINZOOM = {'county': 0, 'city': 2.5, 'area': 3.5, 'island': 3.5, 'water': 3.5, 'poi': 4.5}
EARLY = {'MILE ZERO AIR STATION': 3, 'GLORIANA KEY': 3, 'TEQUESTA': 3.5,
         # whole regions and outer islands read like towns at overview zoom
         'EAST LUMMOX COUNTY': 3, 'SOUTH WEST LUMMOX COUNTY': 3, 'NORTH LEONARD COUNTY': 3, 'NORTH KELLY COUNTY': 3,
         'SOUTH KELLY COUNTY': 3, 'SOUTH LEONARD COUNTY': 3, 'WEST VICE-DALE COUNTY': 3, 'SOUTH VICE-DALE': 3,
         'MOUNT KALAGA NATIONAL PARK': 3, 'RICHARD BAREBONE STATE PARK': 3, 'MANIFEST CANYON': 3,
         'HYDE ISLAND': 3, 'SAINT ATTAWAY ISLANDS': 3, 'FRAMPTON ISLANDS': 3, 'FEATHERSTONE ISLANDS': 3,
         'LITTLE HARDIN ISLAND': 3, 'ZEPHYR ISLANDS': 3, 'SANDBARS': 3, 'CRUDE ISLANDS': 3, 'BELPOINT': 3,
         'BOBCAT KEY': 3, 'RIQUEZAS KEYS': 3, 'PERMIT KEYS': 3, 'MAROON KEY': 3, 'ABISMO KEY': 3, 'CORSAIR KEY': 3,
         'SHOELESS KEYS': 3, 'CATALAN KEY': 3,
         'ATLANTIC OCEAN': 1.5, 'GULF OF LEONIDA': 1.5, 'LEONIDA STRAITS': 1.5, 'LAKE LEONIDA': 2.5,
         'OKCHILOHA BAY': 3, 'PARTRIDGE BAY': 3, 'SAN MALO BAY': 3, 'MILLPORT BASIN': 3, 'DRAPER BAY': 3,
         'BORRACHERO SOUND': 3, 'CAPRI SOUND': 3, 'BOBCAT BIGHT': 3, 'LEONIDA BAY': 3, 'CATALAN BAY': 3,
         'PEREGRINE BAY': 3, 'GAMBIT BAY': 3}


def unit(x, y):
    return [round(v, 1) for v in px_to_unit(x, y)]


def main():
    rows = []
    for kind, items in LABELS.items():
        for name, x, y in items:
            n = name.upper()
            rows.append([n, *unit(x, y), kind == 'county', EARLY.get(n, MINZOOM[kind]), kind])
    names = [r[0] for r in rows]
    assert len(set(names)) == len(names), 'duplicate label'
    (DATA / 'labels.json').write_text(json.dumps(rows, ensure_ascii=False, separators=(',', ':')))
    shields = [[t, n, *unit(x, y)] for t, n, x, y in SHIELDS]
    (DATA / 'shields.json').write_text(json.dumps(shields, separators=(',', ':')))
    print(len(rows), 'labels,', len(shields), 'shields')


if __name__ == '__main__':
    main()
