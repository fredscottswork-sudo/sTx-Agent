"""Authenticated GitHub Actions entry point. Never prints credentials or raw seeds."""
from __future__ import annotations
import argparse
import json
import os
import subprocess
import sys
import tempfile
import uuid
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlencode, urlparse
from urllib.request import Request, urlopen
from backtest import load_verified


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--operator', required=True, type=uuid.UUID)
    parser.add_argument('--tenant', required=True, type=uuid.UUID)
    args = parser.parse_args()
    url, key = os.environ['SUPABASE_URL'].rstrip('/'), os.environ['SUPABASE_SERVICE_ROLE_KEY']
    parsed = urlparse(url)
    if parsed.scheme != 'https' or not parsed.hostname or not parsed.hostname.endswith('.supabase.co') or parsed.username or parsed.password:
        raise ValueError('Invalid Supabase origin')
    def api(path, method='GET', payload=None, extra=None):
        headers={'apikey':key,'Authorization':f'Bearer {key}', 'Content-Type':'application/json'}
        headers.update(extra or {})
        data = json.dumps(payload).encode() if payload is not None else None
        with urlopen(Request(url+path, data=data, headers=headers, method=method),timeout=60) as response:
            raw=response.read()
            return json.loads(raw) if raw else None
    operators=api('/rest/v1/operators?'+urlencode({'id':f'eq.{args.operator}','tenant_id':f'eq.{args.tenant}','select':'id,variant'}))
    if len(operators)!=1 or operators[0]['variant'] not in ('spribe','studio'):
        raise ValueError('Operator/tenant mismatch or unresolved variant')
    variant=operators[0]['variant']
    git_sha=subprocess.check_output(['git','rev-parse','HEAD'],text=True).strip()
    run_id=str(uuid.uuid4())
    config={'operator_id':str(args.operator),'cutoff':datetime.now(timezone.utc).isoformat(),'variant':variant,'min_train':25000,'min_oos':5000}
    api('/rest/v1/backtests','POST',{'id':run_id,'tenant_id':str(args.tenant),'config':config,'status':'running','git_sha':git_sha})
    try:
        records=[]
        for offset in range(0,1_000_000,1000):
            query={'select':'rounds!inner(id,operator_id,round_no,crash_claimed,hash_sha256_commitment,round_ts,gap_ms),server_seed,client_seeds','tenant_id':f'eq.{args.tenant}','rounds.operator_id':f'eq.{args.operator}','rounds.verified':'eq.true','rounds.round_ts':f'lte.{config["cutoff"]}','order':'id.asc','limit':'1000','offset':str(offset)}
            page=api('/rest/v1/round_seeds?'+urlencode(query))
            for row in page:
                records.append({**row['rounds'],'server_seed':row['server_seed'],'client_seeds':row['client_seeds'],'variant':variant})
            if len(page)<1000: break
        else:
            raise ValueError('Dataset exceeds bounded export size')
        with tempfile.TemporaryDirectory() as directory:
            source,output=Path(directory)/'rounds.json',Path(directory)/'report.json'
            source.write_text(json.dumps(records))
            _,coverage=load_verified(source)
            config['coverage']=coverage
            subprocess.run([sys.executable,str(Path(__file__).with_name('backtest.py')),str(source),'--output',str(output),'--variant',variant],check=True)
            report=json.loads(output.read_text())
        artifact=f'{args.tenant}/backtests/{run_id}.json'
        api('/storage/v1/object/model-artifacts/'+artifact,'POST',report,{'x-upsert':'false'})
        config['artifact_path']=artifact
        config['model_evaluation']=report['model']
        api('/rest/v1/backtests?id=eq.'+run_id,'PATCH',{'status':'completed','config':config,'results':report['results']})
        print(json.dumps({'event':'backtest_completed','run_id':run_id,'git_sha':git_sha,'verified':len(records)}))
    except Exception as error:
        api('/rest/v1/backtests?id=eq.'+run_id,'PATCH',{'status':'failed','config':config,'results':{'error':type(error).__name__}})
        raise RuntimeError(f'Backtest {run_id} failed; inspect retained coverage and config') from None

if __name__=='__main__': main()
