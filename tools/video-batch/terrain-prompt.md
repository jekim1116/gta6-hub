# Terrain pass agent (one fresh agent per poor map reading)

Fill `{id}`, `{t}`, `{marker}`, `{kind}`, `{item}`, `{area}`, `{map_position}` from the poor reading and send the text
below the line. Needs the review tool serving our map: `python3 tools/video-review/server.py` (http://127.0.0.1:8095).

---

You improve one poor pause-map reading of a GTA 6 guide short by matching the in-game map's terrain to our map.
Work only from local stills and our own map; no network, no Gemini.

Video `{id}`. Recorded still: t={t}, marker box `{marker}` (ymin,xmin,ymax,xmax 0-1000 of the frame), kind {kind}.
Item: {item}. The first analysis said: area "{area}"; "{map_position}".
Repo: /Users/jeongeun/leonida-gta6-hub (run commands from there). Stills: ~/Movies/gta6-guides/_keyframes/{id}/
Analysis: tools/video-batch/.cache/analysis/claude/{id}.json (read it).

The reading is poor because the still shows too few map labels to fit the map (usually a zoomed-in map).
`record-locate.py` also takes terrain control points: features you can see both on the still and on our map
(a coastline corner, an island tip, a bridge end, a road junction, a canal mouth, a lake). Each one is
`{"name": "...", "screen": [y, x], "map": [x, y]}`: screen in 0-1000 of the whole frame, map in our map units.

1. Look at `t{t3}.jpg` (3-digit second) (Read tool) and the other stills; `ocr.json` has the OCR lines. Find the marker.
   If the video may hold a less-zoomed map of the same spot (look at `keyframes.json`, the analysis evidence and the
   seconds around the map scene), extract up to 6 more stills:
   `nice -n 15 ~/.venvs/ytdl/bin/python tools/video-batch/keyframes.py --frame {id} <second>` (prints its OCR and
   poster anchors). A still of the SAME marker with more labels is better than terrain points: use it as the still.
2. Find roughly where it is on our map. Poster label positions (name, x, y, ...) are in
   `units/map-data/data/labels.json` (map units, world 0-1024). Start from the area name or a label on the still.
3. Render crops of our map: `OUT=tools/video-batch/.cache/terrain/crops node tools/video-batch/experiments/render-crop.cjs '[["{id}-a",x,y,h]]'`
   gives a 1000x1000 north-up PNG centred on map x,y with half-size h map units (h 20-40 for a district,
   6-15 for a zoomed map). Each call launches a browser: put several jobs in one call. If a launch times out,
   wait a minute and retry once; if it still fails, say so in your reply instead of guessing. View it with Read. A crop pixel (px, py) is map
   `(x + (px-500)*h/500, y + (py-500)*h/500)`. Move and zoom until the crop shows the same shapes as the still.
   Our map is drawn from the Rockstar poster: coastlines, islands and main roads match the game, small streets may not.
   On the in-game map, flat dark navy blobs can be unexplored fog, not water: match only edges you can trust.
   A tilted (3D) map view does not fit a flat map: use a flat still of the same spot or give up on it.
4. Pick at least 3 well-spread features you are sure of on both (shapes, not place-name text: the OCR'd labels
   already count, and a name's printed spot differs between the game and our map) (more is better; 4-6 is ideal). Read each one's
   screen [y, x] on the still and its crop pixel, convert to map [x, y]. Then run with the SAME still and marker
   (or the better still from step 1 with its own marker box):
   `python3 tools/video-batch/record-locate.py {id} <t> --marker {marker} --kind {kind} --ctrl '<json list>'`
   It prints quality, point, rms and the anchors used. A feature left unused or a high rms means a wrong match:
   check it, fix or drop it, and run again. Never invent a feature to raise the grade; if no part of the still can be
   matched with confidence, leave the reading as it is (re-run once without --ctrl so the file is unchanged).
5. Check: render a crop centred on the printed point (h about 10) and confirm the marker's surroundings on the still
   are there. If the point moved to a different place than the analysis said, update `map_position`, `area` and
   `location_desc`/`location_ko` in the analysis file and the location fields of
   `tools/video-batch/.cache/details/claude/{id}.json`, only with what the video and our map show.

Rules: ADR-003, only what the video shows. Write only the locate record (via record-locate.py), crops, and
the two files above when the location changed. Reply with one line:
`{id} | old poor -> new quality | point x,y | features used (or "no confident match: <why>")`
