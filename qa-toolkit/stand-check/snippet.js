#!/usr/bin/env node
// Друкує готовий до javascript_tool сніпет Jenkins:  node snippet.js <стенд> <репо>...
'use strict';
const fs = require('fs');
const [stand, ...repos] = process.argv.slice(2);
if (!stand || !repos.length) { console.error('Використання: snippet.js <стенд> <репо> [<репо>...]'); process.exit(2); }
const src = fs.readFileSync(require('path').join(__dirname, 'jenkins-snippet.js'), 'utf8')
  .split('\n').filter(l => !/^\s*\/\//.test(l)).join('\n')
  .replace('__STAND__', stand).replace('__REPOS__', JSON.stringify(repos));
console.log('await ' + src.trim());
