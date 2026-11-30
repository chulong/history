/**
 * 把分层内容渲染成「学生模式 / 通识模式」两种样张。
 * 目的：让人直接看到同一课在两种读法下长什么样，而不是看字段名。
 */
const fs = require('node:fs');
const path = require('node:path');
const { LAYERS, MODES } = require('./layers');

const data = require('./layered-content.json');
const outDir = path.join(__dirname, 'samples');
fs.mkdirSync(outDir, { recursive: true });

const order = { exam: 0, textbook: 1, context: 2, method: 3, infer: 4 };

function charsOf(blocks) {
  return blocks.reduce((n, b) => n + (b.body || '').length + (b.title || '').length, 0);
}

function render(lesson, modeId) {
  const mode = MODES[modeId];
  const lines = [];
  const badge = (b) => {
    const t = (b.tags || []).map((k) => `\`${k}\``).join(' ');
    return t ? ` ${t}` : '';
  };

  lines.push(`# ${lesson.title}`);
  lines.push('');
  lines.push(`> ${mode.name}模式 · ${mode.desc}`);
  lines.push('>');
  lines.push(`> \`${lesson.id}\` · ${lesson.page ? `课本 P${lesson.page.printStart}${lesson.page.printEnd !== lesson.page.printStart ? `—P${lesson.page.printEnd}` : ''}` : ''} · ${lesson.unit || ''}`);
  lines.push('');

  // 先放可见层，按模式顺序
  for (const layerId of mode.order) {
    if (mode.hidden.includes(layerId)) continue;
    const blocks = lesson.blocks.filter((b) => b.layer === layerId);
    if (!blocks.length) continue;
    const collapsed = mode.collapsed.includes(layerId);
    const L = LAYERS[layerId];
    lines.push(`${collapsed ? '## 拓展：' : '## '}${L.name}${collapsed ? '（默认收起）' : ''}`);
    lines.push('');
    lines.push(`*${L.desc}*`);
    const anchor = blocks.find((b) => b.anchor)?.anchor;
    if (anchor) lines.push(`*出处：${anchor}*`);
    lines.push('');

    if (layerId === 'exam') {
      // 考点按 role 渲染成段落 / 列表 / 自测题，而不是一节一节的标题
      for (const b of blocks) {
        if (b.title === '知识点') lines.push(`- ${b.body}`);
        else if (b.title === '自测') { lines.push(''); lines.push(`> 自测：${b.body}`); }
        else { lines.push(b.body); }
      }
      lines.push('');
      continue;
    }

    for (const b of blocks) {
      if (b.title) lines.push(`**${b.title}**${badge(b)}`);
      if (b.body) { lines.push(''); lines.push(b.body); }
      lines.push('');
    }
  }

  if (lesson.restored.length) {
    lines.push('## 补回（原本被编译脚本丢弃）');
    lines.push('');
    for (const b of lesson.restored) lines.push(`**${b.title}** \`${LAYERS[b.layer].name}\`\n\n${b.body}\n`);
  }

  if (lesson.holes.length) {
    lines.push('## 缺稿（源文件里是空的）');
    lines.push('');
    for (const h of lesson.holes) lines.push(`- \`${h.from}\` 第 ${h.index} 位为空，本课少一节`);
  }

  if (lesson.illustrations.length) {
    lines.push('');
    lines.push('## 课本插图清单（有名字，暂无图）');
    lines.push('');
    for (const il of lesson.illustrations) lines.push(`- ${il}`);
  }

  return lines.join('\n');
}

const targets = process.argv.slice(2);
const pick = targets.length ? targets : ['book-01-l09', 'book-03-l19'];

for (const id of pick) {
  const lesson = data.lessons.find((l) => l.id === id);
  if (!lesson) { console.log('未找到', id); continue; }
  for (const mode of ['student', 'general']) {
    const md = render(lesson, mode);
    const file = path.join(outDir, `${id}.${mode}.md`);
    fs.writeFileSync(file, md);
    const n = lesson.blocks.filter((b) => MODES[mode].visible.includes(b.layer) || MODES[mode].collapsed.includes(b.layer));
    console.log(`${file}  ${charsOf(n)} 字 / 约 ${Math.round(charsOf(n) / 280)} 分钟阅读`);
  }
}
