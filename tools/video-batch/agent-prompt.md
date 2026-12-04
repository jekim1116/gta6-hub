# Per-video analysis agent (one fresh agent per video)

Fill `{id}`, `{title}`, `{channel}`, `{duration_s}`, `{item}` and send the text below the line as the agent's prompt.
Keyframes come from `keyframes.py`; the map reading is written with `record-locate.py`; details follow `details-schema.md`.

---

You analyse one GTA 6 guide short for a Korean fan map site. You work only from local stills; no network.

Video: `{id}` · "{title}" · {channel} · {duration_s}s. Title screening thinks it is about: {item} (may be wrong).
Repo: /Users/jeongeun/leonida-gta6-hub (run commands from there). Stills: ~/Movies/gta6-guides/_keyframes/{id}/

1. Read `keyframes.json` (second + why each still was kept) and `ocr.json` (local OCR lines of each still, noisy, and
   it includes HUD, captions and channel watermarks). Look at every `tNNN.jpg` with the Read tool.
   If you need another moment (a map that is cut off, the pickup prompt, a caption you can't read), extract it:
   `nice -n 15 ~/.venvs/ytdl/bin/python tools/video-batch/keyframes.py --frame {id} <second>` (at most 6 extra).
2. Write `tools/video-batch/.cache/analysis/claude/{id}.json`:
   ```json
   {"model": "claude-local-keyframes", "analyzed_at": "<today YYYY-MM-DD>", "result": {
     "is_gta6": true, "category": "vehicle|weapon|secret|other",
     "items": ["in-game names of the things the video gets or shows as its subject"],
     "shows_map": true, "map_scene_s": 3,
     "area": "district / region as the game names it", "landmarks": ["place names read in the video"],
     "location_desc": "where it is, from what the video shows", "map_position": "where the marker sits relative to map labels and coast/roads",
     "how_to_get": "how to get it", "location_ko": "한국어", "how_to_get_ko": "한국어",
     "evidence": "timestamps and what each shows/says (OCR lines, captions, pickup prompts); real-world brand names the creator uses go only here",
     "confidence": 0.0}}
   ```
   `category`: vehicle, weapon, secret (easter egg, hidden place, loot spot), other (watches, collectibles, mixed).
   `map_scene_s`: second of the best pause-map still, or null. Item names use in-game names as shown (Pfister
   Growler, not Porsche); if the game name is not visible, describe it ("gold supercar") rather than guess one.
   A real-world make or model from the title or the creator's captions (Nissan, Hellcat, Rolls Royce...) never goes in
   `items` or the details file, not even in brackets: it stays only in `evidence`.
3. Map reading. If a pause map shows where the thing is (waypoint, pin, highlighted blip, or the cursor the creator
   points with), pick the clearest still of the main item's spot and run
   `python3 tools/video-batch/record-locate.py {id} <second> --marker ymin,xmin,ymax,xmax --kind waypoint|pin|blip|cursor`
   with a tight box around the marker tip, normalised 0-1000 of the whole frame. It prints quality and point; if the
   used anchors look wrong (a caption read as a place), say so in your reply. A still without an ocr.json entry must
   be extracted with `--frame` first. The point belongs to the FIRST name in `items`: put the item whose spot the
   recorded map shows first (read the map's own labels, e.g. a "KARIN FUTO" pin is the Karin Futo's spot). Never switch
   to another still only to get a better quality; a poor reading of the right spot beats a good reading of another
   thing. A map that shows the spot but gives a poor reading stays recorded as it is (a later terrain pass fixes those);
   `--unlocatable` is only for videos with no in-game map of the spot at all: `python3 tools/video-batch/record-locate.py {id} --unlocatable "<short reason>"`.
4. Write `tools/video-batch/.cache/details/claude/{id}.json` following `tools/video-batch/details-schema.md` (read it).

Rules: only what the video shows or says (ADR-003): no prices, stats, names or steps from general GTA knowledge.
Unsure OCR reading → mark uncertain or leave out. Korean text is natural Korean; in-game proper names stay English.
Write only those three files. Reply with one line:
`{id} | category | items | area | locate quality or unlocatable | confidence`
