// academic-word · 底版套用管线：解包底版 docx → 只替换正文与媒体 → 重新打包（SKILL.md §0 工作流第 3 步）
// 用法：node scripts/build-from-template.mjs <底版.docx> <内容模块.mjs> <输出.docx>
// 底版提供：样式、多级编号、页面设置（sectPr）、页脚、settings、部件清单——写作时一律不重写这些。
// 内容模块契约（参考实现 scripts/sample-*-doc.mjs）：
//   export const doc = { title?, body, media? };
//   body 为 <w:p>/<w:tbl> XML 串，【不得含 w:sectPr】；样式全部经 pStyle 引用底版样式；
//   media 每项 { name: 'media/xxx.png', data: Buffer }，正文以 rIdImgN 引用（N = 声明顺序，从 1 起）。
// 限制：路径含单引号时本脚本的 PowerShell 调用会失败，请避免此类路径。
import fs from 'fs';
import path from 'path';
import { execSync } from 'child_process';
import { fileURLToPath, pathToFileURL } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const [, , baseArg, contentArg, outArg] = process.argv;
if (!baseArg || !contentArg || !outArg) {
  console.error('用法：node build-from-template.mjs <底版.docx> <内容模块.mjs> <输出.docx>');
  process.exit(1);
}
const BASE = path.resolve(baseArg);
const CONTENT = path.resolve(contentArg);
const OUT = path.resolve(outArg);
const BUILD = path.join(path.dirname(OUT), '.build-' + path.basename(OUT, '.docx'));
const PKG = path.join(BUILD, 'pkg');

// 1) 解包底版（Expand-Archive 要求 .zip 扩展名，先复制改名）
fs.rmSync(BUILD, { recursive: true, force: true });
fs.mkdirSync(BUILD, { recursive: true });
const ps = cmd => execSync(`powershell.exe -NoProfile -ExecutionPolicy Bypass -Command "${cmd}"`, { stdio: 'pipe' }).toString();
ps(`Copy-Item -LiteralPath '${BASE}' -Destination '${BUILD}\\base.zip' -Force`);
ps(`Expand-Archive -LiteralPath '${BUILD}\\base.zip' -DestinationPath '${PKG}' -Force`);

// 2) 内容模块
const { doc } = await import(pathToFileURL(CONTENT).href);
if (!doc || typeof doc.body !== 'string' || !doc.body.trim()) {
  console.error('内容模块缺少 export const doc.body（字符串）');
  process.exit(1);
}
if (/<w:sectPr[\s>]/.test(doc.body)) {
  console.error('内容模块 body 不得包含 w:sectPr（页面设置由底版提供）');
  process.exit(1);
}

// 3) 取底版 document.xml 的根标签与 sectPr——版式全由此继承
const baseDocXml = fs.readFileSync(path.join(PKG, 'word', 'document.xml'), 'utf8');
const rootTag = baseDocXml.match(/<w:document[^>]*>/)?.[0];
const sectPr = baseDocXml.match(/<w:sectPr[\s\S]*?<\/w:sectPr>/)?.[0];
if (!rootTag || !sectPr) {
  console.error('底版 document.xml 缺少 w:document 根标签或 w:sectPr——不是有效的底版包');
  process.exit(1);
}

// 3.5) 规范样式解析：内容模块一律写规范 styleId（Heading1/Caption/Table3Line 等），
// 底版实际 styleId 以【样式名】为键解析（Word 保存底版会把 styleId 改名，如 Heading1→1、Caption→a3）。
const CANON_NAMES = {
  Heading1: 'heading 1', Heading2: 'heading 2', Heading3: 'heading 3', Heading4: 'heading 4',
  Caption: 'caption', Title: 'Title', Subtitle: 'Subtitle', Figure: 'Figure', TableContent: 'Table Content',
  Table3Line: 'Three Line Table', TableGrid: 'Table Grid', Normal: 'Normal', Bibliography: 'bibliography',
};
const escAttr = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const baseStylesXml = fs.readFileSync(path.join(PKG, 'word', 'styles.xml'), 'utf8');
const nameToId = {};
for (const m of baseStylesXml.matchAll(/<w:style w:type="[^"]+"[^>]*w:styleId="([^"]+)"[^>]*>([\s\S]*?)<\/w:style>/g)) {
  const nm = (m[2].match(/<w:name w:val="([^"]+)"/) || [])[1];
  if (nm && !(nm in nameToId)) nameToId[nm] = m[1];
}
let body = doc.body;
const missing = [];
for (const [canon, nm] of Object.entries(CANON_NAMES)) {
  const id = nameToId[nm];
  const pTag = `<w:pStyle w:val="${canon}"/>`;
  const tTag = `<w:tblStyle w:val="${canon}"/>`;
  if (!body.includes(pTag) && !body.includes(tTag)) continue;
  if (!id) { missing.push(`${canon}（样式名 ${nm}）`); continue; }
  body = body.split(pTag).join(`<w:pStyle w:val="${escAttr(id)}"/>`).split(tTag).join(`<w:tblStyle w:val="${escAttr(id)}"/>`);
}
if (missing.length) {
  console.error('底版缺少内容模块引用的样式：' + missing.join(', ') + '——底版样式库不完整');
  process.exit(1);
}
// 多级编号 numId 同法解析：找 abstractNum 中绑定 heading 1 的那个 num
if (body.includes('<w:numId w:val="1"/>')) {
  const numPath = path.join(PKG, 'word', 'numbering.xml');
  if (!fs.existsSync(numPath)) { console.error('内容模块含 numPr，但底版没有 numbering.xml'); process.exit(1); }
  const nx = fs.readFileSync(numPath, 'utf8');
  const h1Id = nameToId['heading 1'];
  let actualNumId = null;
  for (const am of nx.matchAll(/<w:abstractNum w:abstractNumId="([^"]+)"[^>]*>([\s\S]*?)<\/w:abstractNum>/g)) {
    if (h1Id && new RegExp(`<w:pStyle w:val="${escAttr(h1Id)}"/>`).test(am[2])) {
      const numM = nx.match(new RegExp(`<w:num w:numId="([^"]+)"[^>]*>\\s*<w:abstractNumId w:val="${am[1]}"/>`));
      if (numM) { actualNumId = numM[1]; break; }
    }
  }
  if (!actualNumId) {
    // 兜底：numbering 无样式绑定时，文件里恰有一个 num 就用它
    const nums = [...nx.matchAll(/<w:num w:numId="([^"]+)"[^>]*>\s*<w:abstractNumId/)].map(m => m[1]);
    if (nums.length === 1) actualNumId = nums[0];
  }
  if (!actualNumId) { console.error('底版 numbering.xml 中找不到绑定 heading 1 的多级编号'); process.exit(1); }
  body = body.split('<w:numId w:val="1"/>').join(`<w:numId w:val="${escAttr(actualNumId)}"/>`);
}

// 4) 媒体与关系：清旧图 rels 与 media，按声明顺序重挂 rIdImgN
const media = doc.media || [];
const relsPath = path.join(PKG, 'word', '_rels', 'document.xml.rels');
let rels = fs.readFileSync(relsPath, 'utf8');
rels = rels.replace(/<Relationship\b[^>]*Type="http:\/\/schemas\.openxmlformats\.org\/officeDocument\/2006\/relationships\/image"[^>]*\/>/g, '');
fs.rmSync(path.join(PKG, 'word', 'media'), { recursive: true, force: true });
const relTags = media.map((m, i) =>
  `<Relationship Id="rIdImg${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="${esc(m.name)}"/>`).join('');
fs.writeFileSync(relsPath, rels.replace('</Relationships>', relTags + '</Relationships>'));
for (const m of media) {
  const p = path.join(PKG, 'word', ...m.name.split('/'));
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, m.data);
}
// [Content_Types] 缺媒体扩展名时补 Default
const CT_MAP = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', tif: 'image/tiff', tiff: 'image/tiff', bmp: 'image/bmp', emf: 'image/x-emf', wmf: 'image/x-wmf' };
const ctPath = path.join(PKG, '[Content_Types].xml');
let ct = fs.readFileSync(ctPath, 'utf8');
for (const m of media) {
  const ext = m.name.split('.').pop().toLowerCase();
  const mime = CT_MAP[ext];
  if (!mime) { console.error(`未知媒体扩展名：${ext}（如需支持请加进 CT_MAP）`); process.exit(1); }
  if (!new RegExp(`<Default Extension="${ext}"`, 'i').test(ct)) {
    ct = ct.replace('</Types>', `<Default Extension="${ext}" ContentType="${mime}"/></Types>`);
  }
}
fs.writeFileSync(ctPath, ct);

// 5) 正文替换（用解析后的 body）+ 标题元数据
fs.writeFileSync(path.join(PKG, 'word', 'document.xml'),
  `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n${rootTag}<w:body>\n${body}\n${sectPr}\n</w:body></w:document>`);
if (doc.title) {
  const corePath = path.join(PKG, 'docProps', 'core.xml');
  if (fs.existsSync(corePath) && /<dc:title>[\s\S]*?<\/dc:title>/.test(fs.readFileSync(corePath, 'utf8'))) {
    const core = fs.readFileSync(corePath, 'utf8');
    fs.writeFileSync(corePath, core.replace(/<dc:title>[\s\S]*?<\/dc:title>/, `<dc:title>${esc(doc.title)}</dc:title>`));
  }
}

// 6) 结构验收：包内全部 XML 良构（SKILL.md §1.8 第 1 重）
const check = ps(`[Console]::OutputEncoding=[System.Text.Encoding]::UTF8; $bad=@(); Get-ChildItem -LiteralPath '${PKG}' -Recurse -Filter '*.xml' | ForEach-Object { $x=New-Object System.Xml.XmlDocument; try { $x.Load($_.FullName) } catch { $bad += $_.FullName } }; if ($bad.Count -gt 0) { 'BAD: ' + ($bad -join '; ') } else { 'XML WELLFORMED' }`).trim();
if (check !== 'XML WELLFORMED') {
  console.error('XML 良构性检查未通过：' + check);
  process.exit(1);
}

// 7) 打包（正斜杠条目名，SKILL.md §1.7）
execSync(`powershell.exe -NoProfile -ExecutionPolicy Bypass -File "${path.join(__dirname, 'zip-docx.ps1')}" "${PKG}" "${OUT}"`, { stdio: 'inherit' });
console.log(`BUILD OK: ${OUT}（正文 ${body.length} 字符 / 媒体 ${media.length} 个 / 样式·编号·页面设置继承自 ${path.basename(BASE)}）`);

function esc(s) { return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
