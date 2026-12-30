'use strict';
// Loopback only. TLS terminates at the school's dedicated, trusted reverse proxy.
const http = require('node:http');
const https = require('node:https');
const {readFile} = require('node:fs/promises');
const {extname, join} = require('node:path');
const {createHash} = require('node:crypto');
const {promisify} = require('node:util');
const zlib = require('node:zlib');
const {selectEncoding} = require('./encoding.cjs');
const brotli = promisify(zlib.brotliCompress);
const gzip = promisify(zlib.gzip);

const project = 'cs9618-feedback-7i6ef1';
const docs = 'projects/' + project + '/databases/(default)/documents';
const json = 'application/json';
const form = 'application/x-www-form-urlencoded';
const mime = {'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8',
  '.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.webp':'image/webp',
  '.bin':'application/octet-stream','.txt':'text/plain; charset=utf-8','.json':json};
const fail = code => { throw code; };
function check(ok, code = 400) { if (!ok) fail(code); }
function keys(obj, valid) {
  check(obj && typeof obj === 'object' && !Array.isArray(obj));
  check(Object.keys(obj).every(k => valid.includes(k)));
}
async function read(stream, limit, code) {
  const parts = [];
  let size = 0;
  for await (const chunk of stream) {
    size += chunk.length;
    check(size <= limit, code);
    parts.push(chunk);
  }
  return Buffer.concat(parts);
}
function decode(bytes) {
  try { return JSON.parse(bytes.toString('utf8')); } catch { fail(400); }
}
function checkedToken(value) {
  check(typeof value === 'string' && /^[\w-]+\.[\w-]+\.[\w-]+$/.test(value),401);
  // Only forward ID tokens for this project. Firebase verifies signature and access.
  const claims = decode(Buffer.from(value.split('.')[1], 'base64url'));
  check(claims?.aud === project && claims?.iss === 'https://securetoken.google.com/' + project,401);
}
function validPath(s) {
  return /^([/][A-Za-z0-9_-]{1,512}){1,20}$/.test(s);
}
function docName(s) {
  check(typeof s === 'string' && s.startsWith(docs + '/') && validPath(s.slice(docs.length)));
}
function firestoreBody(action, data) {
  if (action === ':commit') {
    keys(data,['writes']);
    check(Array.isArray(data.writes) && data.writes.length && data.writes.length <= 500);
    for (const w of data.writes) {
      keys(w,['update','delete','verify','currentDocument','updateMask','updateTransforms']);
      const ops = ['update','delete','verify'].filter(k => Object.hasOwn(w,k));
      check(ops.length === 1);
      if (ops[0] === 'update') {
        keys(w.update,['name','fields']);
        docName(w.update.name);
      } else docName(w[ops[0]]);
    }
  } else if (action === ':batchGet') {
    keys(data,['documents','mask']);
    check(Array.isArray(data.documents) && data.documents.length && data.documents.length <= 1000);
    data.documents.forEach(docName);
  } else {
    keys(data,['structuredQuery']);
    const from = data.structuredQuery?.from;
    check(Array.isArray(from) && from.length === 1);
    keys(from[0],['collectionId']);
    check(from[0].collectionId === (action === ':runQuery' ? 'studioSubmissions' : 'retests'));
  }
}
function queryString(query) {
  if (!query) return '';
  const fields = new URLSearchParams(query);
  for (const [key,value] of fields) {
    if (key === 'mask.fieldPaths') check(/^[a-zA-Z0-9_.\x60-]{1,512}$/.test(value));
    else if (key === 'pageSize') check(value === '250');
    else if (key === 'pageToken') check(/^[A-Za-z0-9_+\/=-]{1,4096}$/.test(value));
    else fail(400);
  }
  return '?' + fields.toString();
}

async function route(req, config) {
  const h = req.headers;
  const method = req.method;
  check(h.host === new URL(config.origin).host,403);
  check(h.origin === undefined || h.origin === config.origin,403);
  check(!h['content-encoding'] && !h['x-http-method-override']);
  check(req.url.length <= 8192 && !/[\\#\s]/.test(req.url));
  const [path, query, ...extra] = req.url.split('?');
  check(!extra.length && !path.includes('%'));
  if (!path.startsWith('/_school/')) {
    check(method === 'GET' || method === 'HEAD',405);
    const name = path === '/' ? 'index.html' : path.slice(1);
    check(path.startsWith('/') && /^[\w-]+\.[a-z]+$/.test(name) && config.assets.includes(name),404);
    return {asset:name,query};
  }
  check(!h['sec-fetch-site'] || h['sec-fetch-site'] === 'same-origin',403);
  check(method === 'GET' || method === 'POST',405);
  const headers = {accept:json};
  let body, data;
  if (method === 'POST') {
    check(h.origin === config.origin,403);
    check(query === undefined);
    headers['content-type'] = path === '/_school/token' ? form : json;
    check(h['content-type'] === headers['content-type'],415);
    body = await read(req,path === '/_school/db:commit' ? 4*1024*1024 : 256*1024,413);
    if (headers['content-type'] === json) {
      data = decode(body);
      body = Buffer.from(JSON.stringify(data));
    }
  } else check(!h['transfer-encoding'] && !Number(h['content-length']));
  if (path.startsWith('/_school/db')) {
    const action = path.slice('/_school/db'.length);
    if (method === 'POST') {
      check(/^:(commit|batchGet|runQuery)$/.test(action) ||
        /^\/classWeeks\/(g11|g12):runQuery$/.test(action),404);
      firestoreBody(action,data);
    } else check(validPath(action),404);
    check(h.authorization?.startsWith('Bearer '),401);
    checkedToken(h.authorization.slice(7));
    headers.authorization = h.authorization;
    return {hostname:'firestore.googleapis.com',method,headers,body,
      path:'/v1/' + docs + action + queryString(query)};
  }
  check(method === 'POST' && !h.authorization,405);
  const key = '?key=' + encodeURIComponent(config.webKey);
  if (path === '/_school/token') {
    const p = new URLSearchParams(body.toString('utf8'));
    check(p.size === 2 && p.get('grant_type') === 'refresh_token' && p.get('refresh_token'));
    return {hostname:'securetoken.googleapis.com',method,headers,
      path:'/v1/token'+key,body:Buffer.from(p.toString())};
  }
  check(/^\/_school\/auth\/(signInWithPassword|signUp|update)$/.test(path),404);
  const op = path.split('/').pop();
  check(data?.returnSecureToken === true);
  if (op === 'signUp') keys(data,['returnSecureToken']); // anonymous rating only
  else {
    check(typeof data.password === 'string' && data.password.length > 0);
    if (op === 'update') {
      keys(data,['idToken','password','returnSecureToken']);
      checkedToken(data.idToken);
    } else {
      keys(data,['email','password','returnSecureToken']);
      check(typeof data.email === 'string' && /^cs-[a-f0-9]{8}@class\.invalid$/.test(data.email));
    }
  }
  return {hostname:'identitytoolkit.googleapis.com',method,headers,body,path:'/v1/accounts:'+op+key};
}

function upstream({hostname,method,headers,body,path}) {
  return new Promise((resolve,reject) => {
    // Native HTTPS never follows a redirect. Do not copy client cookies or forwarding headers.
    const request = https.request({hostname,method,path,headers,port:443,rejectUnauthorized:true,
      signal:AbortSignal.timeout(16000)}, resolve);
    request.on('error',reject);
    request.end(body);
  });
}
// Prepare shared bytes once per public file. Do not key the map on a URL,
// cookie, user or request header. The gateway never stores an API response.
function publicFiles(load=name=>readFile(join(__dirname,'public',name))) {
  const pending = new Map();
  async function prepare(name) {
    const body = await load(name);
    const version = createHash('sha256').update(body).digest('hex').slice(0,12);
    const formats = new Map();
    if (body.length >= 1024 && /\.(html|js|css|json|svg|txt)$/.test(name)) {
      const [br,gz] = await Promise.all([
        brotli(body,{params:{[zlib.constants.BROTLI_PARAM_QUALITY]:5}}), gzip(body,{level:6})
      ]);
      if (br.length < body.length) formats.set('br',br);
      if (gz.length < body.length) formats.set('gzip',gz);
    }
    formats.set('identity',body);
    return {version,formats};
  }
  return name=>{
    if (!pending.has(name)) {
      pending.set(name,prepare(name).catch(err=>{pending.delete(name);throw err;}));
    }
    return pending.get(name);
  };
}
function handler(config,send=upstream,files=publicFiles()) {
  return async (req,res) => {
    res.setHeader('Cache-Control','private, no-store');
    res.setHeader('Content-Type',json);
    res.setHeader('Referrer-Policy','no-referrer');
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Content-Security-Policy',"connect-src 'self' blob:; frame-ancestors 'self'");
    try {
      const r = await route(req,config);
      if (r.asset) {
        const {version,formats} = await files(r.asset);
        const pinned = r.query === 'v='+version;
        // Teacher topic and skill links use v=99 to open the uncached home page.
        const teacherLink = r.asset === 'index.html' && r.query === 'v=99';
        // An old page must not silently use a different release's answer keys.
        if (r.query?.startsWith('v=')) check(pinned || teacherLink,409);
        res.setHeader('Vary','Accept-Encoding');
        const encoding = selectEncoding(req.headers['accept-encoding'],formats.keys());
        check(encoding,406);
        const body = formats.get(encoding);
        if (pinned && !r.asset.endsWith('.html'))
          res.setHeader('Cache-Control','private, max-age=3600, immutable');
        res.setHeader('Content-Type',mime[extname(r.asset)]);
        if (encoding !== 'identity') res.setHeader('Content-Encoding',encoding);
        res.setHeader('Content-Length',body.length);
        res.end(req.method === 'HEAD' ? undefined : body);
        return;
      }
      const reply = await send(r);
      if ((reply.statusCode >= 300 && reply.statusCode < 400) ||
          !/^application\/json(?:;|$)/i.test(reply.headers['content-type'])) {
        reply.destroy();
        fail(502);
      }
      const result = await read(reply,32*1024*1024,502);
      res.statusCode = reply.statusCode;
      res.end(result);
    } catch (error) {
      res.statusCode = Number.isInteger(error) ? error : 502;
      res.end('{"error":{"status":"GATEWAY_REJECTED"}}');
    }
  };
}
if (require.main === module) {
  const config = require('./config.json');
  const files = publicFiles();
  const server = http.createServer({requestTimeout:20000,headersTimeout:10000},handler(config,upstream,files));
  server.on('clientError',(_,socket)=>socket.destroy());
  const first = ['index.html','study.css','study.js','recall.js','course.js','cloud.js','bank.json'];
  Promise.all(first.filter(name=>config.assets.includes(name)).map(files)).then(()=>{
    server.listen(Number(process.env.PORT || 8080),'127.0.0.1');
  }).catch(()=>{
    console.error('Unable to prepare the classroom assets. Check the installed release.');
    process.exitCode=1;
  });
}
module.exports = {handler,publicFiles};
