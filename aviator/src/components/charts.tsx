'use client';
import {type CurvePoint} from '@/lib/domain/engine';
export function SurvivalChart({curve}:{curve:CurvePoint[]}){
 const w=720,h=230,left=40,right=22,top=18,bottom=30;
 const x=(v:number)=>left+Math.log(v)/Math.log(100)*(w-left-right);
 const y=(v:number)=>top+(1-v)*(h-top-bottom);
 const points=curve.map(p=>`${x(p.target)},${y(p.probability)}`).join(' ');
 return <svg viewBox={`0 0 ${w} ${h}`} role="img" aria-label="Full survival curve. Theoretical probability decreases as cashout target increases." className="survival-chart"><defs><linearGradient id="curve-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#b5e978" stopOpacity=".17"/><stop offset="1" stopColor="#b5e978" stopOpacity="0"/></linearGradient></defs>{[0,.25,.5,.75,1].map(p=><g key={p}><line x1={left} x2={w-right} y1={y(p)} y2={y(p)} stroke="#242a2d" strokeDasharray="3 5"/><text x={left-10} y={y(p)+4} textAnchor="end" fill="#7f8a8e" fontSize="10">{p*100}%</text></g>)}{[1,2,5,10,25,100].map(v=><g key={v}><line x1={x(v)} x2={x(v)} y1={top} y2={h-bottom} stroke="#1b2225"/><text x={x(v)} y={h-8} textAnchor="middle" fill="#7f8a8e" fontSize="10">{v}x</text></g>)}<polygon points={`${x(curve[0].target)},${h-bottom} ${points} ${x(100)},${h-bottom}`} fill="url(#curve-fill)"/><polyline points={points} stroke="#b5e978" strokeWidth="2" fill="none"/>{curve.map(p=><circle key={p.target} cx={x(p.target)} cy={y(p.probability)} r="3" fill="#12191b" stroke="#b5e978" strokeWidth="1.5"><title>{p.target}x · {(p.probability*100).toFixed(2)}%</title></circle>)}</svg>;
}
export function EquityChart({values}:{values:number[]}){
 if(values.length<2)return <div className="empty-chart">Equity curve appears after a completed backtest</div>;
 const lo=Math.min(...values),hi=Math.max(...values),d=hi-lo||1;
 return <svg viewBox="0 0 700 180" role="img" aria-label="Backtest bankroll equity"><polyline fill="none" stroke="#b5e978" strokeWidth="2" points={values.map((v,i)=>`${i/(values.length-1)*700},${170-(v-lo)/d*160}`).join(' ')}/></svg>;
}
