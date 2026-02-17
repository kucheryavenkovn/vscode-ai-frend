const fs = require('fs');
const path = require('path');

const outDir = path.join(__dirname, 'out', 'webview');
const srcFile = path.join(__dirname, 'src', 'webview', 'main.js');
const outFile = path.join(outDir, 'main.js');

if (!fs.existsSync(outDir)) {
    fs.mkdirSync(outDir, { recursive: true });
}

fs.copyFileSync(srcFile, outFile);

console.log('Copied webview script to out directory.');
