// Browser-local persistence for saved places, found marks, notes and report drafts.
// Keys: leonida.saved / leonida.found / leonida.notes / leonida.reports
export function readStorage(k,fallback){try{return JSON.parse(localStorage.getItem(k))??fallback}catch{return fallback}}
export function persist(k,v,onError){try{localStorage.setItem('leonida.'+k,JSON.stringify(v));return true}catch{if(onError)onError();return false}}
