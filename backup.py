"""Offline whole-pilot snapshots. Run only with pilot server/worker stopped.
Snapshots contain confidential records and password hashes; no encryption here.
Restore into a NEW directory, never overwrite a running store.
"""
import hashlib,json,sqlite3,shutil,tempfile,os
from pathlib import Path
from contextlib import closing

def checksum(path):
    with path.open('rb') as f:return hashlib.file_digest(f,'sha256').hexdigest()
def check(conn):
    if conn.execute('PRAGMA integrity_check').fetchall()!=[('ok',)] or conn.execute('PRAGMA foreign_key_check').fetchone():raise ValueError('Database integrity verification failed')
def read_classes(path):
    from identity import slug
    with closing(sqlite3.connect(f'{path.resolve().as_uri()}?mode=ro',uri=True)) as c:
        check(c);return [slug(r[0]) for r in c.execute('SELECT id FROM classes ORDER BY id')]

def _publish(stage,dest):
    """Atomically claim dest, then rename the staged tree onto the claim.

    A plain check-then-rename races: a destination directory created in
    between (even empty) would be silently replaced by rename(2). mkdir is
    the atomic claim; only our own empty claim is ever replaced. On failure
    the claim is removed again so a retry is not blocked by our own stub.
    """
    try:dest.mkdir()
    except FileExistsError:raise ValueError('Destination appeared during backup; not overwriting') from None
    try:stage.rename(dest)
    except Exception:
        try:dest.rmdir()
        except OSError:pass
        raise

def copy_database(src,dest,identity=False):
    with closing(sqlite3.connect(f'{src.resolve().as_uri()}?mode=ro',uri=True)) as s,closing(sqlite3.connect(dest)) as d:
        s.backup(d)
        if identity:d.execute('DELETE FROM sessions');d.commit()
        check(d)
    os.chmod(dest,0o600)

def snapshot(root,destination):
    root=Path(root).resolve();dest=Path(destination).resolve()
    if dest.exists() or not (root/'identity.db').is_file() or (root/'identity.db').is_symlink():raise ValueError('Need a valid store and a new destination')
    if root in dest.parents or dest in root.parents:raise ValueError('Backup must be outside the source directory')
    dest.parent.mkdir(parents=True,exist_ok=True)
    stage=Path(tempfile.mkdtemp(prefix='.snapshot-',dir=dest.parent))
    try:
        classes=read_classes(root/'identity.db');names=['identity.db',*(x+'.class.db' for x in classes)]
        for name in names:
            if (root/name).is_symlink() or not (root/name).is_file():raise ValueError('Snapshot source must be a regular file inside the store')
            copy_database(root/name,stage/name,name=='identity.db')
        manifest={'schema':1,'files':{n:checksum(stage/n) for n in names}}
        (stage/'manifest.json').write_text(json.dumps(manifest,indent=2),encoding='utf-8');os.chmod(stage/'manifest.json',0o600)
        _publish(stage,dest)
        return manifest
    except Exception:shutil.rmtree(stage,ignore_errors=True);raise

def restore(source,destination):
    src=Path(source).resolve();dest=Path(destination).resolve()
    if dest.exists() or src in dest.parents or dest in src.parents:raise ValueError('Restore requires a new directory outside the backup')
    with (src/'manifest.json').open('rb') as f:raw=f.read(1024*1024+1)
    if len(raw)>1024*1024:raise ValueError('Invalid manifest')
    try:manifest=json.loads(raw.decode('utf-8'))
    except RecursionError:raise ValueError('Invalid manifest') from None
    if not isinstance(manifest,dict):raise ValueError('Invalid manifest')
    files=manifest.get('files')
    if type(manifest.get('schema')) is not int or manifest.get('schema')!=1 or not isinstance(files,dict) or 'identity.db' not in files:raise ValueError('Invalid manifest')
    # Validate names before opening any database or following paths.
    from identity import slug
    for n,h in files.items():
        if n!='identity.db':
            if not n.endswith('.class.db'):raise ValueError('Invalid snapshot filename')
            slug(n[:-9])
        if not (src/n).is_file() or (src/n).is_symlink() or checksum(src/n)!=h:raise ValueError('Snapshot checksum mismatch')
    classes=read_classes(src/'identity.db')
    if set(files)!={'identity.db',*(x+'.class.db' for x in classes)}:raise ValueError('Class roster and snapshot disagree')
    dest.parent.mkdir(parents=True,exist_ok=True);stage=Path(tempfile.mkdtemp(prefix='.restore-',dir=dest.parent))
    try:
        for n in files:copy_database(src/n,stage/n,n=='identity.db')
        _publish(stage,dest)
    except Exception:shutil.rmtree(stage,ignore_errors=True);raise
    return {'restored_classes':len(classes),'sessions_restored':False}
