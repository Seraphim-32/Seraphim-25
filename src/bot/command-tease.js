'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { Readable } = require('node:stream');
const sharp = require('sharp');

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

  async function render(displayName) {
    if (!fs.existsSync(imagePath)) throw new Error('صورة Command Tease غير موجودة في assets/command-tease.jpg');
    if (!cachedBase) cachedBase = await fs.promises.readFile(imagePath);
    const name = cleanName(displayName);
    const length = Array.from(name).length;
    const fontSize = length <= 5 ? 74 : length <= 8 ? 62 : length <= 11 ? 50 : 40;
    const overlay = Buffer.from(`<svg width="1536" height="1134" xmlns="http://www.w3.org/2000/svg">
      <style>text { font-family: "Noto Naskh Arabic", "Noto Sans Arabic", Arial, sans-serif; font-weight: 700; }</style>
      <text x="1258" y="725" text-anchor="middle" direction="rtl" unicode-bidi="plaintext"
        font-size="${fontSize}" fill="#050505" stroke="#050505" stroke-width="0.8" paint-order="stroke">${escapeXml(name)}</text>
    </svg>`);
    const output = await sharp(cachedBase)
      .composite([{ input: overlay, top: 0, left: 0 }])
      .jpeg({ quality: 88, mozjpeg: true })
      .toBuffer();
    return Readable.from([output]);
  }

  return { render };
}

module.exports = { createCommandTease, cleanName, escapeXml };
