// Builds the Firebase copy: minified, renamed JavaScript in dist/index.html,
// plus firebase.json with strict security headers (CSP pinned to the script's hash).
// Run: npm i terser@5 && node tools/build.mjs
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { minify } from 'terser';

const html = readFileSync('index.html', 'utf8');
const a = html.lastIndexOf('<script>'), b = html.lastIndexOf('</script>');
if (a < 0 || b < a) throw new Error('inline script not found');
const src = html.slice(a + 8, b);

const out = await minify(src, {
  ecma: 2020,
  compress: { passes: 2, drop_debugger: true },
  mangle: { toplevel: true },
  format: { comments: false, ascii_only: false },
});
if (!out.code) throw new Error('minify failed');
const js = out.code;

const css = s => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s*\n\s*/g, '').replace(/\s*([{};:,>])\s*/g, '$1');
let page = html.slice(0, a) + '<script>' + js + '</script>' + html.slice(b + 9);
page = page.replace(/<style>([\s\S]*?)<\/style>/, (_, c) => '<style>' + css(c) + '</style>')
           .replace(/<!--[\s\S]*?-->/g, '')
           .replace(/>\s*\n\s*</g, '><');

const hash = createHash('sha256').update(js, 'utf8').digest('base64');
const csp = [
  "default-src 'none'",
  `script-src 'sha256-${hash}'`,
  "style-src 'unsafe-inline' https://fonts.googleapis.com",
  'font-src https://fonts.gstatic.com',
  "img-src 'self' data:",
  "connect-src 'self'",
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'none'",
  "object-src 'none'",
].join('; ');

mkdirSync('dist', { recursive: true });
writeFileSync('dist/index.html', page);

const sec = [
  { key: 'Content-Security-Policy', value: csp },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Referrer-Policy', value: 'no-referrer' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()' },
  { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
  { key: 'Cross-Origin-Resource-Policy', value: 'same-origin' },
  { key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' },
  { key: 'Cache-Control', value: 'no-cache' },
];
writeFileSync('firebase.json', JSON.stringify({
  hosting: {
    public: 'dist',
    cleanUrls: true,
    rewrites: [{ source: '**', destination: '/index.html' }],
    headers: [{ source: '**', headers: sec }],
  },
}, null, 2));
console.log(`built dist/index.html: ${html.length} -> ${page.length} bytes; script sha256-${hash}`);
