'use client';
export default function ErrorPage({reset}:{error:Error;reset:()=>void}){return <section className="panel empty"><h1>Terminal interrupted</h1><p>The view failed to render. Your ledger is unchanged.</p><button className="button button-primary" onClick={reset}>Reload view</button></section>}
