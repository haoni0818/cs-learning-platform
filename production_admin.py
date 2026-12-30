"""Offline operator commands. Never print bearer credentials into server or CI logs."""
import argparse
import asyncio
import json
import os
from pathlib import Path
from uuid import UUID

from production_store import connect, db_url, import_questions, issue_token, migrate
from production_grading import run_workers

async def main(args):
    if args.cmd == 'worker':
        await run_workers(db_url(), concurrency=args.concurrency, once=args.once)
        return
    conn = await connect()
    try:
        if args.cmd == 'migrate':
            await migrate(conn)
            print("Schema ready")
        elif args.cmd in ('import-catalog','seed-synthetic'):
            if args.cmd == 'import-catalog':
                from question_bank import Catalog
                items = Catalog(args.snapshot).iter_practice_items()
            else:
                items = json.loads(Path(__file__).with_name('demo_questions.json').read_text(encoding='utf8'))
            print(json.dumps(await import_questions(conn, items)))
        elif args.cmd == 'issue-token':
            # Exclusive create before issuing the credential. Failure rolls the transaction back.
            with os.fdopen(os.open(args.output,os.O_WRONLY | os.O_CREAT | os.O_EXCL,0o600),'w',encoding='utf-8') as f:
                async with conn.transaction():
                    token = await issue_token(conn,args.tenant,args.subject,args.role,args.hours)
                    f.write(token)
                    f.flush()
        elif args.cmd == 'revoke':
            print(await conn.execute("DELETE FROM school_tokens WHERE tenant_id=$1 AND subject_id=$2",
                                     str(UUID(args.tenant)),str(UUID(args.subject))))
    finally:
        # A close failure must not mask an operation that already
        # committed (e.g. an issued token written to its file).
        try:
            await conn.close()
        except Exception:
            pass

def cli():
    parser=argparse.ArgumentParser()
    sub=parser.add_subparsers(dest='cmd', required=True)
    for name in ('migrate','seed-synthetic'):
        sub.add_parser(name)
    sub.add_parser('import-catalog').add_argument('snapshot')
    worker=sub.add_parser('worker')
    worker.add_argument('--once',action='store_true')
    worker.add_argument('--concurrency',type=int,default=4)
    for name in ('issue-token','revoke'):
        p=sub.add_parser(name)
        p.add_argument('--tenant',required=True)
        p.add_argument('--subject',required=True)
        if name=='issue-token':
            p.add_argument('--role',choices=['student','teacher'],required=True)
            p.add_argument('--hours',type=int,default=8)
            p.add_argument('--output',required=True)
    asyncio.run(main(parser.parse_args()))

if __name__=='__main__':
    cli()

