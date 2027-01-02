'use strict';

// Class builds pass one finished public asset on stdin, before fingerprinting.
const {readFileSync} = require('node:fs');
const {TextDecoder} = require('node:util');
const version = '0.25.10';
const assets = new Set(['recall.js', 'study.js', 'study.css']);

function checkName(name) {
  if (!assets.has(name)) throw Error('Expected recall.js, study.js or study.css');
}

// Accept a transform for offline tests. Importing this file loads no build tools.
function compact(name, source, transformSync) {
  checkName(name);
  const input = typeof source === 'string' ? source :
    new TextDecoder('utf-8', {fatal: true}).decode(source);
  if (!input.trim()) throw Error('Empty asset input');
  // Keep classic script scope and load order. Do not bundle, wrap or rename
  // properties shared between separately compiled scripts.
  const {code} = transformSync(input, {
    sourcefile: name,
    loader: name === 'study.css' ? 'css' : 'js',
    target: 'es2022',
    minify: true,
    charset: 'utf8',
    legalComments: 'inline',
    logLevel: 'silent',
  });
  if (typeof code !== 'string' || !code.trim()) throw Error('Empty asset output');
  return Buffer.from(code, 'utf8');
}

module.exports = {compact};

if (require.main === module) {
  try {
    if (process.argv.length !== 3) throw Error('Expected one asset name');
    const name = process.argv[2];
    checkName(name);
    // Never resolve via PATH, parent node_modules or an alternate binary.
    delete process.env.ESBUILD_BINARY_PATH;
    const esbuild = require('./python-editor/node_modules/esbuild');
    if (esbuild.version !== version) throw Error('Expected local esbuild ' + version);
    process.stdout.write(compact(name, readFileSync(0), esbuild.transformSync));
  } catch (error) {
    const reason = error.code === 'MODULE_NOT_FOUND' ?
      'Missing local scripts/python-editor esbuild ' + version : error.message;
    process.stderr.write('Asset compression failed: ' + reason + '\n');
    process.exitCode = 1;
  }
}
