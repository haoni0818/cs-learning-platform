"""Run alongside the HTTP service. Local demo assessor only."""
import argparse,time
from platform_core import init,process_one
p=argparse.ArgumentParser();p.add_argument('--db',default='learning.db');p.add_argument('--once',action='store_true')
if __name__=='__main__':
    a=p.parse_args();init(a.db)
    if a.once:
        while process_one(a.db):pass
    else:
        print('Demo assessment worker started',flush=True)
        try:
            while True:
                if not process_one(a.db):time.sleep(1)
        except KeyboardInterrupt:pass
