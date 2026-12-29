#!/usr/bin/env node
// Sinh rss.xml từ frontmatter của posts/*.md
// Chạy: node scripts/build-rss.cjs
const fs = require('fs');
const path = require('path');
    
const SITE = 'https://hyggshi-os-website.pages.dev';
const ROOT = path.resolve(__dirname, '..');
const POSTS = path.join(ROOT, 'posts');
const OUT = path.join(ROOT, 'rss.xml');
const MIME = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif' };

const esc = (s) => String(s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function frontmatter(text) {
  const m = text.replace(/^\uFEFF/, '').match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!m) return null;
  const data = {};
  for (const line of m[1].split(/\r?\n/)) {
    const kv = line.match(/^([\w-]+):\s*(.*)$/);
    if (!kv) continue;
    let v = kv[2].trim();
    if (v.length > 1 && v.startsWith('"') && v.endsWith('"')) v = v.slice(1, -1).replace(/\\(["\\])/g, '$1');
    else if (v.length > 1 && v.startsWith("'") && v.endsWith("'")) v = v.slice(1, -1).replace(/''/g, "'");
    data[kv[1]] = v;
  }
  return data;
}

function imageTags(cover) {
  if (!cover) return [];
  const remote = /^https?:\/\//.test(cover);
  const rel = cover.replace(/^\//, '');
  const url = esc(remote ? encodeURI(cover) : `${SITE}/${encodeURI(rel)}`);
  const type = MIME[path.extname(cover).toLowerCase()] || 'image/jpeg';
  let length = 0;
  if (!remote) {
    const file = path.join(ROOT, rel);
    if (fs.existsSync(file)) length = fs.statSync(file).size;
    else console.warn(`  ! Không tìm thấy ảnh: ${cover}`);
  }
  return [
    `      <enclosure url="${url}" length="${length}" type="${type}" />`,
    `      <media:content url="${url}" medium="image" type="${type}" />`,
  ];
}

const posts = [];
for (const file of fs.readdirSync(POSTS).filter((f) => f.endsWith('.md'))) {
  const data = frontmatter(fs.readFileSync(path.join(POSTS, file), 'utf8'));
  const date = data && new Date(`${data.date}T00:00:00Z`);
  if (!data || !data.title || Number.isNaN(date.getTime())) {
    console.warn(`  ! Bỏ qua ${file}: thiếu title hoặc date (YYYY-MM-DD)`);
    continue;
  }
  if (data.draft === 'true') continue;
  posts.push({ ...data, slug: file.slice(0, -3), when: date });
}
posts.sort((a, b) => b.when - a.when || b.slug.localeCompare(a.slug));

const items = posts.map((p) => {
  const link = esc(`${SITE}/post.html?slug=${encodeURIComponent(p.slug)}`);
  return [
    '    <item>',
    `      <title>${esc(p.title)}</title>`,
    `      <link>${link}</link>`,
    `      <guid isPermaLink="false">${esc(p.slug)}</guid>`,
    `      <pubDate>${p.when.toUTCString()}</pubDate>`,
    `      <description>${esc(p.excerpt || '')}</description>`,
    ...imageTags(p.cover),
    '    </item>',
  ].join('\n');
});

fs.writeFileSync(OUT, `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:media="http://search.yahoo.com/mrss/">
  <channel>
    <title>Hyggshi OS News</title>
    <link>${SITE}/news.html</link>
    <description>Hyggshi OS latest updates</description>
${items.join('\n')}
  </channel>
</rss>
`);
console.log(`Đã ghi rss.xml với ${posts.length} bài.`);