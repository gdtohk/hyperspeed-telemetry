#!/usr/bin/env node
const fs = require('fs');
const path = require('path');

const pubDir = path.join(__dirname, '..', 'public');
const html = fs.readFileSync(path.join(pubDir, 'index.src.html'), 'utf8');
const css = fs.readFileSync(path.join(pubDir, 'styles.css'), 'utf8');
const js = fs.readFileSync(path.join(pubDir, 'app.js'), 'utf8');

const bundled = html
  .replace('<link rel="stylesheet" href="/styles.css" />', `<style>\n${css}\n</style>`)
  .replace('<script src="/app.js"></script>', `<script>\n${js}\n</script>`);

fs.writeFileSync(path.join(pubDir, 'index.html'), bundled, 'utf8');
console.log(`Built public/index.html (${bundled.length} bytes)`);
