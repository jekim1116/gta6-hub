// Gemini video analysis of one public YouTube video. Returns structured JSON (no facts beyond what the video shows).
import {gemini} from './lib.mjs';
// Free tier: gemini-3.5-flash allows only 20 requests a day, so the default is flash-lite.
export const MODEL=process.env.GEMINI_MODEL||'gemini-3.5-flash-lite';
const schema={type:'OBJECT',properties:{
 is_gta6:{type:'BOOLEAN'},category:{type:'STRING',enum:['vehicle','weapon','secret','other']},
 items:{type:'ARRAY',items:{type:'STRING'},description:'exact in-game names of vehicles/weapons/items the video is about, as shown or spoken'},
 shows_map:{type:'BOOLEAN',description:'true if the in-game pause map or minimap is shown with the location marked/visible'},
 map_scene_s:{type:'INTEGER',nullable:true,description:'second where the map showing the location is clearest'},
 area:{type:'STRING',description:'district/area name shown on map or said (e.g. Vice City, Port Gellhorn, Starfish Island), empty if unknown'},
 landmarks:{type:'ARRAY',items:{type:'STRING'},description:'street names, buildings, businesses visible or said near the location'},
 location_desc:{type:'STRING',description:'one sentence, where exactly the item is, only from what the video shows/says'},
 map_position:{type:'STRING',description:'where the marked spot is on the full Leonida map, e.g. "east coast, middle", "south-west keys"; empty if no map'},
 how_to_get:{type:'STRING',description:'how to obtain it (conditions, codes, missions) only if shown/said'},
 location_ko:{type:'STRING',description:'location_desc translated to natural Korean; keep proper nouns (districts, streets, businesses) in English'},
 how_to_get_ko:{type:'STRING',description:'how_to_get translated to natural Korean, empty if how_to_get is empty'},
 evidence:{type:'STRING',description:'what in the video supports the location: on-screen text, map, narration, with timestamps'},
 confidence:{type:'NUMBER',description:'0-1 confidence that location_desc is correct'}},
 required:['is_gta6','category','items','shows_map','area','landmarks','location_desc','map_position','how_to_get','location_ko','how_to_get_ko','evidence','confidence']};
const PROMPT=`You are analysing a Grand Theft Auto VI (2026) guide video. Report ONLY what the video itself shows or says (frames, on-screen text, narration). Do not use outside knowledge to fill gaps; leave fields empty if the video does not show them. Identify which vehicle/weapon/item the video is about and where in the game world it is. If the pause map or minimap is shown, describe the marked location (district names, nearby roads/landmarks) and its position on the overall map, and give the second where it is clearest.`;
export async function analyze(videoId,{start,end}={}){
 const part={fileData:{fileUri:`https://www.youtube.com/watch?v=${videoId}`}};
 if(start!=null||end!=null)part.videoMetadata={...(start!=null&&{startOffset:start+'s'}),...(end!=null&&{endOffset:end+'s'})};
 const j=await gemini(MODEL,{contents:[{parts:[part,{text:PROMPT}]}],generationConfig:{responseMimeType:'application/json',responseSchema:schema,temperature:0.1}});
 const text=j.candidates?.[0]?.content?.parts?.map(p=>p.text||'').join('')||'';
 return {result:JSON.parse(text),usage:j.usageMetadata};
}
