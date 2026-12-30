"""Authenticated loopback-only synthetic pilot; maintenance commands are offline."""
import argparse,getpass,json,time
from pathlib import Path
from http.server import ThreadingHTTPServer
from identity import Identity
from migration import upgrade
from import_data import import_bundle
from backup import snapshot,restore
from server import handler
from platform_core import process_one

def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('--root',default='pilot_store');sp=p.add_subparsers(dest='cmd',required=True)
    c=sp.add_parser('create-class');c.add_argument('class_id');c.add_argument('--questions');c.add_argument('--taxonomy')
    a=sp.add_parser('add-account');a.add_argument('username');a.add_argument('class_id');a.add_argument('kind',choices=['teacher','student'])
    a=sp.add_parser('disable-account');a.add_argument('username')
    a=sp.add_parser('import');a.add_argument('class_id');a.add_argument('bundle');a.add_argument('--commit',action='store_true')
    a=sp.add_parser('serve');a.add_argument('--port',type=int,default=8000)
    a=sp.add_parser('worker');a.add_argument('--once',action='store_true')
    a=sp.add_parser('backup');a.add_argument('destination')
    a=sp.add_parser('restore');a.add_argument('source')
    args=p.parse_args()
    if args.cmd=='restore':print(json.dumps(restore(args.source,args.root)));return
    if args.cmd=='backup':print(json.dumps(snapshot(args.root,args.destination)));return
    identity=Identity(args.root)
    if args.cmd=='create-class':identity.create_class(args.class_id,args.questions,args.taxonomy)
    elif args.cmd=='add-account':
        password=getpass.getpass('Password (12+ characters): ')
        if password!=getpass.getpass('Confirm password: '):p.error('Passwords do not match')
        identity.add_account(args.username,args.class_id,args.kind,password)
    elif args.cmd=='disable-account':identity.disable(args.username)
    elif args.cmd=='import':
        # Bounded read: stat-then-read can be bypassed by a growing file
        # or a FIFO whose st_size is 0.
        with open(args.bundle,'rb') as f:raw=f.read(50_000_001)
        if len(raw)>50_000_000:p.error('Bundle too large; split into batches')
        try:bundle=json.loads(raw.decode('utf-8'))
        except (ValueError,RecursionError,UnicodeDecodeError):p.error('Bundle is not valid JSON')
        print(json.dumps(import_bundle(identity,args.class_id,bundle,commit=args.commit),indent=2))
    elif args.cmd=='serve':
        for cl in identity.classes():upgrade(identity.class_path(cl))
        print(f'Authenticated synthetic pilot on http://127.0.0.1:{args.port}; not for public deployment or real student data',flush=True)
        ThreadingHTTPServer(('127.0.0.1',args.port),handler(None,args.port,identity=identity)).serve_forever()
    elif args.cmd=='worker':
        for cl in identity.classes():upgrade(identity.class_path(cl))
        while True:
            worked=False
            for cl in identity.classes():worked=process_one(identity.class_path(cl)) or worked
            if not worked:
                if args.once:break
                time.sleep(1)
if __name__=='__main__':main()
