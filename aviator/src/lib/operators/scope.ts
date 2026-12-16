/** Never aggregate demo, markets or distinct connections into a live operator. */
export function operatorRounds<T extends {operator_id:string}>(rows:readonly T[],operator:string|undefined):T[]{return operator?rows.filter(row=>row.operator_id===operator):[]}
export function operatorRuns<T extends {config:unknown}>(rows:readonly T[],operator:string|undefined):T[]{
 if(!operator)return[];return rows.filter(row=>{const config=row.config;return !!config&&typeof config==='object'&&!Array.isArray(config)&&'operator_id' in config&&config.operator_id===operator});
}
