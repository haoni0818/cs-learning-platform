const esbuild = require('esbuild');
const fs = require('node:fs');
const path = require('node:path');

const { outputFiles } = esbuild.buildSync({
  absWorkingDir: __dirname,
  entryPoints: ['world.js'],
  bundle: true,
  minify: true,
  legalComments: 'inline',
  target: 'es2021',
  format: 'iife',
  write: false,
});
const code = outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const read = file => fs.readFileSync(path.join(__dirname, file), 'utf8').replace(/\r\n/g, '\n');
const license = read('node_modules/three/LICENSE');
const template = read('index.html');
if (template.split('__JS__').length !== 2) throw new Error('Expected a single __JS__ placeholder.');
const html = template.replace('__JS__', () => '/* ' + license + ' */\n' + code);
fs.writeFileSync(path.join(__dirname, '../neon-city.html'), html.replace(/[ \t]+$/gm,'').trimEnd()+'\n');
