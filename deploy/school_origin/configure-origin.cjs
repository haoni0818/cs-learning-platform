'use strict';
// Run on an unpacked, stopped copy. The server never serves this directory.
const {readFileSync,writeFileSync}=require('node:fs');
const {join}=require('node:path');
const {createHash}=require('node:crypto');
const file=name=>join(__dirname,name);
const read=name=>readFileSync(file(name),'utf8');
const version=data=>'cloud.js?v='+createHash('sha256').update(data).digest('hex').slice(0,12);
const origin=process.argv[2];
if(process.argv.length!==3||!/^https:\/\/(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(origin))
  throw Error('Supply a dedicated lowercase HTTPS origin without a path or trailing slash.');
const config=JSON.parse(read('config.json'));
const before=read('public/cloud.js');
const find=JSON.stringify(config.origin);
if(before.split(find).length!==2)throw Error('Unexpected client configuration.');
const after=before.replace(find,JSON.stringify(origin));
const changes=['public/index.html','public/teacher.html'].map(path=>{
  const page=read(path);
  if(page.split(version(before)).length!==2)throw Error('Unexpected script version. Use a clean package.');
  return [path,page.replace(version(before),version(after))];
});
for(const [path,body] of [...changes,['public/cloud.js',after]])
  writeFileSync(file(path),body);
config.origin=origin;
writeFileSync(file('config.json'),JSON.stringify(config),{mode:0o600});
console.log('Configured for',origin);
