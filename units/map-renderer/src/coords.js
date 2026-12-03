// Virtual Web Mercator <-> 1024-unit map coordinates (poster px / 12 + 160). Not real-world lat/lng.
export function toLL(x,y){return[x/1024*360-180,Math.atan(Math.sinh(Math.PI*(1-2*y/1024)))*180/Math.PI]}
export function toXY(p){return{x:(p.lng+180)/360*1024,y:(1-Math.asinh(Math.tan(p.lat*Math.PI/180))/Math.PI)/2*1024}}
