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
from advanced import evaluate_advanced


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--operator', required=True, type=uuid.UUID)
    parser.add_argument('--tenant', required=True, type=uuid.UUID)
    parser.add_argument('--run-id', type=uuid.UUID)
    parser.add_argument('--lease-owner', type=uuid.UUID)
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
    git_sha=os.environ.get('AVIATOR_GIT_SHA') or subprocess.check_output(['git','rev-parse','HEAD'],text=True).strip()
    if len(git_sha)!=40 or any(c not in '0123456789abcdef' for c in git_sha):
        raise ValueError('Missing valid Git revision')
    run_id=str(args.run_id or uuid.uuid4())
    config={'operator_id':str(args.operator),'cutoff':datetime.now(timezone.utc).isoformat(),'variant':variant,'min_train':25000,'min_oos':5000}
    lease_owner=str(args.lease_owner or uuid.uuid4())
    lease_filter='&lease_owner=eq.'+lease_owner+'&status=eq.running'
    if args.run_id:
        if not args.lease_owner:
            raise ValueError('A queued job requires its lease owner')
        lease_filter = '&lease_owner=eq.'+str(args.lease_owner)+'&status=eq.running'
        jobs=api('/rest/v1/backtests?'+urlencode({'id':'eq.'+run_id,'tenant_id':'eq.'+str(args.tenant),'lease_owner':'eq.'+str(args.lease_owner),'status':'eq.running','select':'id,config'}))
        if len(jobs)!=1 or jobs[0]['config']['operator_id']!=str(args.operator):
            raise ValueError('Job lease/operator mismatch')
        config={**config,**jobs[0]['config']}
        api('/rest/v1/backtests?id=eq.'+run_id+lease_filter,'PATCH',{'git_sha':git_sha,'config':config})
    else:
        api('/rest/v1/backtests','POST',{'id':run_id,'tenant_id':str(args.tenant),'config':config,'status':'running','git_sha':git_sha,'lease_owner':lease_owner,'lease_until':datetime.fromtimestamp(datetime.now(timezone.utc).timestamp()+1800,timezone.utc).isoformat()})
    try:
        records=[]
        for offset in range(0,1_000_000,1000):
            query={'select':'rounds!inner(id,operator_id,round_no,crash_claimed,hash_sha256_commitment,round_ts,gap_ms),server_seed,client_seeds','tenant_id':f'eq.{args.tenant}','rounds.operator_id':f'eq.{args.operator}','rounds.round_ts':f'lte.{config["cutoff"]}','rounds.ingest_ts':f'lte.{config["cutoff"]}','order':'id.asc','limit':'1000','offset':str(offset)}
            page=api('/rest/v1/round_seeds?'+urlencode(query))
            for row in page:
                records.append({**row['rounds'],'server_seed':row['server_seed'],'client_seeds':row['client_seeds'],'variant':variant})
            if len(page)<1000: break
        else:
            raise ValueError('Dataset exceeds bounded export size')
        model_metadata=None
        with tempfile.TemporaryDirectory() as directory:
            source,output=Path(directory)/'rounds.json',Path(directory)/'report.json'
            source.write_text(json.dumps(records))
            verified,coverage=load_verified(source)
            if any(datetime.fromisoformat(verified[i].timestamp.replace('Z','+00:00')) >= datetime.fromisoformat(verified[i+1].timestamp.replace('Z','+00:00')) for i in range(len(verified)-1)):
                raise ValueError('Ambiguous timestamp ordering; strict chronology required')
            config['coverage']=coverage
            subprocess.run([sys.executable,str(Path(__file__).with_name('backtest.py')),str(source),'--output',str(output),'--variant',variant,'--targets',str(config.get('target',2)),'--fractions',str(config.get('fraction',.01))],check=True)
            report=json.loads(output.read_text())
            advanced,model_artifact=evaluate_advanced(verified,.97 if variant=='spribe' else .96)
            report['advanced']=advanced
            if args.run_id:
                still_owned=api('/rest/v1/backtests?id=eq.'+run_id+lease_filter+'&select=id')
                if len(still_owned)!=1: raise ValueError('Job lease lost')
            if model_artifact:
                model_artifact.update({'git_sha':git_sha,'operator_id':str(args.operator),'tenant_id':str(args.tenant),'variant':variant})
                model_path=f'{args.tenant}/models/{run_id}.json'
                api('/storage/v1/object/model-artifacts/'+model_path,'POST',model_artifact,{'x-upsert':'false'})
                model_metadata={'name':advanced['selected'],'artifact_path':model_path,'evaluation':advanced}
        artifact=f'{args.tenant}/backtests/{run_id}.json'
        api('/storage/v1/object/model-artifacts/'+artifact,'POST',report,{'x-upsert':'false'})
        config['artifact_path']=artifact
        config['model_evaluation']=report['model']
        config['advanced_evaluation']=report['advanced']
        api('/rest/v1/rpc/finish_backtest','POST',{'job':run_id,'worker':lease_owner,'revision':git_sha,'configuration':config,'report':report,'model_metadata':model_metadata})
        print(json.dumps({'event':'backtest_completed','run_id':run_id,'git_sha':git_sha,'verified':len(records)}))
    except Exception as error:
        api('/rest/v1/backtests?id=eq.'+run_id+lease_filter,'PATCH',{'lease_until':None,'lease_owner':None,'error_code':type(error).__name__,'status':'failed','config':config,'results':{'error':type(error).__name__}})
        raise RuntimeError(f'Backtest {run_id} failed; inspect retained coverage and config') from None

if __name__=='__main__': main()
