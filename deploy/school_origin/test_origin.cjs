'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {Readable} = require('node:stream');
const {handler} = require('./server.cjs');

const host = 'cs.school.example';
const origin = 'https://' + host;
const project = 'cs9618-feedback-7i6ef1';
const docs = 'projects/' + project + '/databases/(default)/documents';
const doc = docs + '/progress/mock';
function token(aud) {
  return 'mock.' + Buffer.from(JSON.stringify({aud,iss:'https://securetoken.google.com/'+aud})).toString('base64url') + '.mock';
}
const bearer = 'Bearer ' + token(project);
const common = {'sec-fetch-site':'same-origin',host,origin,cookie:'do-not-forward'};
const db = {authorization:bearer};
const password = {email:'cs-00000000@class.invalid',password:'synthetic',returnSecureToken:true};
async function run(url, input, headers={}, status=200) {
  const req = Readable.from(input === undefined ? [] : [Buffer.from(typeof input === 'string' ? input : JSON.stringify(input))]);
  req.method = input === undefined ? 'GET':'POST';
  req.headers = {...common,'content-type':'application/json', ...headers};
  req.url = url;
  const res = {headers:{}, setHeader(k,v){this.headers[k]=v;},end(value){this.body=value;}};
  const calls = [];
  const dispatch = handler({webKey:'fixture',assets:['index.html'],origin}, async request=>{
    calls.push(request);
    const reply = Readable.from([Buffer.from('{"ok":true}')]);
    reply.statusCode=status;
    reply.headers={'content-type':'application/json; charset=UTF-8',location:'https://invalid.example','set-cookie':'private'};
    return reply;
  });
  await dispatch(req,res);
  assert.equal(res.headers['Cache-Control'],'private, no-store');
  assert.equal(res.headers['set-cookie'],undefined);
  assert.equal(res.headers.location,undefined);
  return {calls,code:res.statusCode};
}
test('password sign-in, first password change, anonymous rating and refresh',async()=>{
  for (const [op,body] of [['signInWithPassword',password],['signUp',{returnSecureToken:true}],
    ['update',{idToken:token(project),password:'new-password',returnSecureToken:true}]]) {
    const {calls,code}=await run('/_school/auth/'+op,body);
    assert.equal(code,200);
    assert.equal(calls[0].hostname,'identitytoolkit.googleapis.com');
    assert.equal(calls[0].path,'/v1/accounts:'+op+'?key=fixture');
    assert.equal(calls[0].headers.cookie,undefined);
    assert.deepEqual(JSON.parse(calls[0].body),body);
  }
  const text='grant_type=refresh_token&refresh_token=mock%2B%2F';
  const {calls,code}=await run('/_school/token',text,{'content-type':'application/x-www-form-urlencoded'});
  assert.equal(code,200);
  assert.equal(calls[0].hostname,'securetoken.googleapis.com');
  assert.equal(calls[0].body.toString(),text);
});
test('document reads, query, batch and conditional writes stay user-scoped',async()=>{
  const get='/members/mock?mask.fieldPaths=role&mask.fieldPaths=code';
  const bodies = [[get,undefined],[':commit',{writes:[{update:{name:doc,fields:{}},currentDocument:{exists:false}},
    {verify:doc,currentDocument:{exists:false}}]}],[':batchGet',{documents:[doc]}],
    [':runQuery',{structuredQuery:{from:[{collectionId:'studioSubmissions'}]}}],
    ['/classWeeks/g12:runQuery',{structuredQuery:{from:[{collectionId:'retests'}]}}]];
  for(const [path,body] of bodies){
    const {calls,code}=await run('/_school/db'+path,body,db,403);
    assert.equal(calls.length,1);
    assert.equal(calls[0].hostname,'firestore.googleapis.com');
    assert.equal(calls[0].path,'/v1/'+docs+path);
    assert.equal(calls[0].headers.authorization,bearer);
    assert.equal(code,403);
  }
});
test('deny cross-origin, redirect, path tricks and off-project names before forwarding',async()=>{
  const path='/_school/db/members/mock';
  const wrong='projects/wrong/databases/(default)/documents/members/mock';
  for(const [url,body,h] of [
    [path,undefined,{...db,origin:'https://other.example'}],
    [path,undefined,{...db,host:'other.example'}],
    [path,undefined,{...db,'sec-fetch-site':'cross-site'}],
    [path,undefined,{authorization:'Bearer '+token('wrong')}],
    [path,undefined,{}],['/config.json'],['/../config.json'],
    ['/_school/db:batchGet',{documents:[wrong]},db],
    ['/_school/db:commit',{writes:[{delete:wrong}]},db],
    ['/_school/db:commit',{writes:[{verify:wrong}]},db],
    ['/_school/db:commit',{writes:[{update:{name:wrong}}]},db],
    ['/_school/auth/signUp',password],['/_school/auth/signInWithPassword',password,{origin:undefined}],
    ['/_school/auth/update',{...password,idToken:token(project)}],
    ['/_school/token?key=external',{}],
    ...['//example.com','https://example.com','/_school/db/%2e%2e/a',
      '/_school/db/a/../b','/_school/db/a%2fb',path+'?alt=media',path+'?key=external',
      '/_school/db//other.example','/_school/db/user\\etc'].map(u=>[u,undefined,db])]) {
    const {code,calls}=await run(url,body,h);
    assert.equal(calls.length,0,url);
    assert.ok(code>=400 && code<500,url);
  }
  const redirect=await run(path,undefined,db,302);
  assert.equal(redirect.code,502);
  assert.equal(redirect.calls.length,1);
});
