'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { Readable } = require('node:stream');

function escapeXml(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;',
  })[char]);
}

function cleanName(value) {
  return Array.from(String(value || 'غير المطور').replace(/[\r\n\t]/g, ' ').trim()).slice(0, 16).join('') || 'غير المطور';
}

function createCommandTease(root) {
  const imagePath = path.join(root, 'assets', 'command-tease.jpg');
  let cachedBase = null;
  let sharp;

  async function render(displayName) {
    // Load Sharp only when the feature is used so a missing optional native
    // dependency cannot prevent the whole bot from starting.
    if (!sharp) {
      try {
        sharp = require('sharp');
      } catch {
        throw new Error('Sharp is not installed. Run: npm install sharp@0.33.5');
      }
    }
    if (!fs.existsSync(imagePath)) throw new Error('صورة Command Tease غير موجودة في assets/command-tease.jpg');
    if (!cachedBase) cachedBase = await fs.promises.readFile(imagePath);
    const name = cleanName(displayName);
    const length = Array.from(name).length;
    const fontSize = length <= 5 ? 19 : length <= 8 ? 16 : length <= 11 ? 13 : 10;
    const overlay = Buffer.from(`<svg width="384" height="284" xmlns="http://www.w3.org/2000/svg">
      <style>text { font-family: "Noto Naskh Arabic", "Noto Sans Arabic", Arial, sans-serif; font-weight: 700; }</style>
      <text x="314" y="181" text-anchor="middle" direction="rtl" unicode-bidi="plaintext"
        font-size="${fontSize}" fill="#050505" stroke="#050505" stroke-width="0.25" paint-order="stroke">${escapeXml(name)}</text>
    </svg>`);
    const output = await sharp(cachedBase)
      .composite([{ input: overlay, top: 0, left: 0 }])
      .resize(768, 568)
      .jpeg({ quality: 88, mozjpeg: true })
      .toBuffer();
    return Readable.from([output]);
  }

  return { render };
}

module.exports = { createCommandTease, cleanName, escapeXml };
