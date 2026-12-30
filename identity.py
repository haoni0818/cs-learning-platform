"""Local authenticated pilot identities. One account belongs to one isolated class.
No external identity provider; no public deployment or real student data yet.
"""
import hashlib, hmac, math, re, secrets, time, threading, os
from pathlib import Path
from platform_core import db, init

SLUG=re.compile(r'[a-z][a-z0-9_-]{0,47}\Z')
SCHEMA='''
CREATE TABLE IF NOT EXISTS classes(id TEXT PRIMARY KEY);
CREATE TABLE IF NOT EXISTS accounts(username TEXT PRIMARY KEY, class_id TEXT NOT NULL REFERENCES classes(id), kind TEXT NOT NULL CHECK(kind IN ('student','teacher')), salt TEXT NOT NULL, digest TEXT NOT NULL, enabled INTEGER NOT NULL DEFAULT 1);
CREATE TABLE IF NOT EXISTS sessions(token_hash TEXT PRIMARY KEY, username TEXT NOT NULL REFERENCES accounts(username), expires REAL NOT NULL);
'''
def slug(x):
    if not isinstance(x,str) or not SLUG.fullmatch(x):raise ValueError('Use a lowercase ID (letters, numbers, hyphens, underscores; max 48)')
    return x

def digest(password,salt):
    return hashlib.scrypt(password.encode(),salt=bytes.fromhex(salt),n=2**14,r=8,p=1,dklen=32).hex()
def token_hash(token):return hashlib.sha256(token.encode()).hexdigest()
def _encodable(x):
    try:x.encode('utf-8')
    except UnicodeEncodeError:return False
    return True
class Identity:
    def __init__(self,root):
        self.root=Path(root).resolve();self.root.mkdir(mode=0o700,parents=True,exist_ok=True)
        self.path=self.root/'identity.db';self.guard=threading.Lock();self.failures=[]
        with db(self.path) as c:c.executescript(SCHEMA)
        os.chmod(self.path,0o600)
    def class_path(self,class_id):return self.root/(slug(class_id)+'.class.db')
    def classes(self):
        with db(self.path) as c:return [r[0] for r in c.execute('SELECT id FROM classes ORDER BY id')]
    def create_class(self,class_id,questions=None,taxonomy=None):
        class_id=slug(class_id);path=self.class_path(class_id)
        with db(self.path) as c:
            c.execute('BEGIN IMMEDIATE')
            if c.execute('SELECT 1 FROM classes WHERE id=?',(class_id,)).fetchone() or path.exists():raise ValueError('Class already exists or database needs inspection')
            try:
                init(path,questions,taxonomy)
                from migration import upgrade
                upgrade(path);os.chmod(path,0o600);c.execute('INSERT INTO classes VALUES(?)',(class_id,))
            except Exception:
                try:path.unlink(missing_ok=True)
                except OSError:pass
                raise
    def add_account(self,username,class_id,kind,password):
        username=slug(username);class_id=slug(class_id)
        if username=='teacher' or kind not in ('student','teacher') or not isinstance(password,str) or not 12<=len(password)<=256 or not _encodable(password):raise ValueError('Invalid account; password must be 12–256 characters')
        salt=secrets.token_hex(16);hashed=digest(password,salt)
        with db(self.path) as c:
            c.execute('BEGIN IMMEDIATE')
            if not c.execute('SELECT 1 FROM classes WHERE id=?',(class_id,)).fetchone():raise ValueError('Unknown class')
            if c.execute('SELECT 1 FROM accounts WHERE username=?',(username,)).fetchone():raise ValueError('Account already exists')
            c.execute('INSERT INTO accounts(username,class_id,kind,salt,digest) VALUES(?,?,?,?,?)',(username,class_id,kind,salt,hashed))
    def roster(self,class_id):
        with db(self.path) as c:return tuple(r[0] for r in c.execute("SELECT username FROM accounts WHERE class_id=? AND kind='student' ORDER BY username",(class_id,)))
    def active_roster(self,class_id):
        with db(self.path) as c:return tuple(r[0] for r in c.execute("SELECT username FROM accounts WHERE class_id=? AND kind='student' AND enabled=1 ORDER BY username",(class_id,)))
    def login(self,username,password,now=None):
        now=time.time() if now is None else now
        # A non-finite clock must not clear the failure throttle (NaN) or
        # mint a session that never expires (inf).
        if type(now) not in (int,float) or not math.isfinite(now):return None
        if not isinstance(username,str) or not isinstance(password,str) or len(username)>48 or len(password)>256 or not _encodable(username) or not _encodable(password):return None
        # Local prototype only; bounded scrypt and global failed-login throttle.
        with self.guard:
            self.failures=[t for t in self.failures if t>now-60]
            if len(self.failures)>=10:return None
            with db(self.path) as c:
                row=c.execute('SELECT * FROM accounts WHERE username=?',(username,)).fetchone()
                # Corrupt stored salt/digest must fail exactly like a wrong
                # password (dummy work, counted failure), never throw or
                # reveal that the account exists with damaged data.
                valid=row and isinstance(row['salt'],str) and re.fullmatch(r'[0-9a-f]{32}',row['salt']) and isinstance(row['digest'],str) and re.fullmatch(r'[0-9a-f]{64}',row['digest'])
                actual=digest(password,row['salt'] if valid else '0'*32)
                if not valid or not hmac.compare_digest(actual,row['digest']) or row['enabled']!=1:
                    self.failures.append(now);return None
                token=secrets.token_urlsafe(32)
                c.execute('DELETE FROM sessions WHERE expires<=?',(now,))
                c.execute('INSERT INTO sessions VALUES(?,?,?)',(token_hash(token),username,now+8*3600))
                return token
    def session(self,token,now=None):
        if not isinstance(token,str) or len(token)>128 or not _encodable(token):return None
        now=time.time() if now is None else now
        if type(now) not in (int,float) or not math.isfinite(now):return None
        with db(self.path) as c:
            row=c.execute('SELECT a.username,a.class_id,a.kind FROM sessions s JOIN accounts a ON a.username=s.username WHERE s.token_hash=? AND s.expires>? AND a.enabled=1',(token_hash(token),now)).fetchone()
        return dict(row) if row else None
    def logout(self,token):
        if isinstance(token,str) and len(token)<=128 and _encodable(token):
            with db(self.path) as c:c.execute('DELETE FROM sessions WHERE token_hash=?',(token_hash(token),))
    def disable(self,username):
        with db(self.path) as c:
            c.execute('UPDATE accounts SET enabled=0 WHERE username=?',(slug(username),))
            c.execute('DELETE FROM sessions WHERE username=?',(username,))
