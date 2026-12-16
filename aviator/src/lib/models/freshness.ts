/** Reject missing, invalid, stale and excessively future-dated evidence. */
export function isFreshTimestamp(value:string|number|null|undefined,maxAge:number,now=Date.now(),futureTolerance=60000){
 const timestamp=typeof value==='number'?value:typeof value==='string'?Date.parse(value):NaN;
 return Number.isFinite(timestamp)&&Number.isFinite(now)&&timestamp<=now+futureTolerance&&now-timestamp<=maxAge;
}
