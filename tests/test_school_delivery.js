'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {createHash} = require('node:crypto');
const {Readable} = require('node:stream');
const {brotliDecompressSync, gunzipSync} = require('node:zlib');
const {handler, publicFiles} = require('../deploy/school_origin/server.cjs');

const host = 'classroom.example';
const origin = 'https://' + host;
const course = Buffer.from('/* Practice questions · level 1 */\n'.repeat(200));
const assets = {
  'course.js': course,
  'index.html': Buffer.from('<h1>Classroom</h1>'.repeat(100)),
  'teacher.html': Buffer.from('<h1>Teacher</h1>'),
  'python-runner.html': Buffer.from('<h1>Python</h1>'),
  'bank.json': Buffer.from('[]'),
};
const config = {origin, webKey:'synthetic', assets:Object.keys(assets)};
function pinned(name) {
  const version = createHash('sha256').update(assets[name]).digest('hex').slice(0,12);
  return '/' + name + '?v=' + version;
}
const url = pinned('course.js');

function classroom({load = name => Promise.resolve(assets[name]), send} = {}) {
  const reads = [];
  const calls = [];
  const files = publicFiles(name => {
    reads.push(name);
    return load(name);
  });
  const dispatch = handler(config, request => {
    calls.push(request);
    return send(request);
  }, files);
  async function request(path, encoding, method = 'GET', data) {
    const req = Readable.from(data ? [Buffer.from(JSON.stringify(data))] : []);
    req.url = path;
    req.method = method;
    req.headers = {host, origin, 'content-type':'application/json'};
    if (encoding !== undefined) req.headers['accept-encoding'] = encoding;
    const res = {
      statusCode:200, headers:{},
      setHeader(name,value) { this.headers[name.toLowerCase()] = String(value); },
      end(value) { this.body = value; },
    };
    await dispatch(req,res);
    return res;
  }
  return {request,reads,calls};
}

function rejection(response, status) {
  assert.equal(response.statusCode,status);
  assert.equal(response.headers['cache-control'],'private, no-store');
  assert.equal(response.headers['content-encoding'],undefined);
  assert.equal(response.headers['content-length'],undefined);
  assert.equal(response.headers['content-type'],'application/json');
  assert.equal(JSON.parse(response.body).error.status,'GATEWAY_REJECTED');
}

test('simultaneous requests share one read and every representation decodes to the pinned bytes', async () => {
  const {request,reads,calls} = classroom();
  const cases = [
    ['gzip, br', 'br', brotliDecompressSync],
    ['BR;q=0, gzip', 'gzip', gunzipSync],
    ['gzip;q=0, br;q=0', undefined, body => body],
    [undefined, undefined, body => body],
  ];
  await Promise.all(cases.map(async ([accept,encoding,decode]) => {
    const res = await request(url,accept);
    assert.equal(res.statusCode,200);
    assert.equal(res.headers.vary,'Accept-Encoding');
    assert.equal(res.headers['content-encoding'],encoding);
    assert.equal(res.headers['content-length'],String(res.body.length));
    assert.equal(res.headers['cache-control'],'private, max-age=3600, immutable');
    assert.match(res.headers['content-type'],/^text\/javascript/);
    if (encoding) assert.ok(res.body.length < course.length);
    assert.deepEqual(decode(res.body),course);
  }));
  assert.deepEqual(reads,['course.js']);
  assert.deepEqual(calls,[]);
});

test('HEAD advertises the selected GET length and sends no body', async () => {
  const {request,reads} = classroom();
  for (const encoding of ['br','gzip','identity']) {
    const head = await request(url,encoding,'HEAD');
    const get = await request(url,encoding);
    assert.equal(head.statusCode,200);
    assert.equal(head.body,undefined);
    assert.deepEqual(head.headers,get.headers);
    assert.equal(head.headers['content-length'],String(get.body.length));
  }
  assert.deepEqual(reads,['course.js']);
});

test('stale or refused representations return uncached JSON without asset headers', async () => {
  const {request,reads} = classroom();
  const stale = url.slice(0,-1) + (url.endsWith('0') ? '1' : '0');
  rejection(await request(stale,'br'),409);
  rejection(await request(url,'gzip;q=0, br;q=0, identity;q=0'),406);
  rejection(await request(pinned('bank.json'),'br, identity;q=0'),406);
  const valid = await request(url,'br');
  assert.deepEqual(brotliDecompressSync(valid.body),course);
  assert.deepEqual(reads,['course.js','bank.json']);
});

test('unversioned files and HTML always require fresh responses even when compressed', async () => {
  const {request,reads} = classroom();
  for (const path of ['/course.js','/','/index.html',pinned('index.html')]) {
    const res = await request(path,'gzip');
    assert.equal(res.statusCode,200);
    assert.equal(res.headers['cache-control'],'private, no-store');
    assert.equal(res.headers['content-encoding'],'gzip');
    assert.deepEqual(gunzipSync(res.body),path === '/course.js' ? course : assets['index.html']);
  }
  assert.deepEqual(reads,['course.js','index.html']);
});

test('teacher projection links open the uncached home page without relaxing other version pins', async () => {
  const {request,calls} = classroom();
  const teacher = new URL('/teacher.html',origin);
  const entry = await request(teacher.pathname,'br');
  assert.deepEqual(entry.body,assets['teacher.html']);
  assert.equal(entry.headers['cache-control'],'private, no-store');
  for (const link of ['./?v=99#topic','./?v=99#topic/queue','./?v=99#skill/1','./?v=99#skill/86']) {
    const target = new URL(link,teacher);
    // The browser keeps the fragment for the app and sends just the path and query.
    const res = await request(target.pathname + target.search,'br');
    assert.equal(res.statusCode,200,link);
    assert.equal(res.headers['cache-control'],'private, no-store');
    assert.deepEqual(brotliDecompressSync(res.body),assets['index.html']);
  }
  for (const name of ['course.js','bank.json','teacher.html','python-runner.html']) {
    rejection(await request('/'+name+'?v=99','br'),409);
  }
  rejection(await request('/?v=000000000000','br'),409);
  rejection(await request('/?v=99&v=000000000000','br'),409);
  assert.deepEqual(calls,[]);
});

test('account responses stay separate from public files and blocked requests reach neither source', async () => {
  const {request,reads,calls} = classroom({send:() => {
    const reply = Readable.from([Buffer.from(JSON.stringify({message:'sample'.repeat(300)}))]);
    reply.statusCode = 200;
    reply.headers = {'content-type':'application/json','cache-control':'public'};
    return reply;
  }});
  for (let i=0;i<2;i++) {
    const res = await request('/_school/auth/signUp','br','POST',{returnSecureToken:true});
    assert.equal(res.statusCode,200);
    assert.equal(res.headers['cache-control'],'private, no-store');
    assert.equal(res.headers['content-encoding'],undefined);
    assert.equal(JSON.parse(res.body).message,'sample'.repeat(300));
  }
  assert.equal(calls.length,2);
  rejection(await request('/unlisted.js','br'),404);
  rejection(await request('/_school/db/members/sample','gzip'),401);
  rejection(await request(url,'br','POST'),405);
  assert.deepEqual(reads,[]);
  assert.equal(calls.length,2);
});

test('a failed read can retry without caching an error or inheriting a compression header', async () => {
  let first = true;
  const {request,reads} = classroom({load:async name => {
    if (first) {
      first = false;
      throw new Error('synthetic read failure');
    }
    return assets[name];
  }});
  rejection(await request(url,'br'),502);
  const recovered = await request(url,'br');
  assert.equal(recovered.statusCode,200);
  assert.deepEqual(brotliDecompressSync(recovered.body),course);
  assert.deepEqual(reads,['course.js','course.js']);
});
