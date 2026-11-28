// 华中科技大学博士学位论文模板 · 底版生成器（academic-word 技能 §4.1；取代旧 hust-demo.mjs）
// ⚠️ templates/hust-base.docx 已由用户在 Word 中微调冻结（样式库组织/书目/编号绑定以其为准）——
//    冻结后勿再运行本生成器覆盖该文件；生成器仅供从头重推底版时使用（输出到别处）。
// 用法：node scripts/hust-base.mjs [输出.docx]，缺省输出 templates/hust-base.docx
// 底版 = 冻结的部件包（样式/多级编号/页面设置/docGrid/页脚/settings）+ 示例正文（演示全部样式，供用户在 Word 中微调后冻结）。
// 与旧 demo 的两处有意差异：① 标题编号后缀 suff=space（§4.1 规格；tab+远端制表位是已记录的坑）；
// ② 页脚段显式缩进清零（页脚挂 Normal 继承 2 字符首行缩进顶偏页码，§4.3 同类坑）。
// 真稿写作不用本脚本——用 build-from-template.mjs（底版 + 内容模块）。
import fs from 'fs';
import path from 'path';
import { execSync } from 'child_process';
import { fileURLToPath } from 'url';
import { NS, writeDotRels, writeDocProps, writeContentTypes, writeSettings, writeFontTable } from './package-parts.mjs';
import { TABLE3LINE_STYLE_XML } from './word-parts.mjs';
import { doc } from './sample-hust-doc.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUTDOCX = path.resolve(process.argv[2] || path.join(__dirname, '..', 'templates', 'hust-base.docx'));
const OUT = path.join(__dirname, '..', 'templates', '.build-hust');

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT + '/word/_rels', { recursive: true });
fs.mkdirSync(OUT + '/word/media', { recursive: true });
fs.mkdirSync(OUT + '/_rels', { recursive: true });

// ---------- 正文与媒体（来自示例内容模块） ----------
fs.writeFileSync(OUT + '/word/document.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
${NS}<w:body>
${doc.body}
<w:sectPr><w:footerReference w:type="default" r:id="rIdFtr1"/><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="2551" w:right="1587" w:bottom="1587" w:left="1587" w:header="851" w:footer="992" w:gutter="0"/><w:docGrid w:type="lines" w:linePitch="312"/></w:sectPr>
</w:body></w:document>`);
for (const m of doc.media) {
  fs.mkdirSync(path.join(OUT, 'word', path.dirname(m.name)), { recursive: true });
  fs.writeFileSync(path.join(OUT, 'word', m.name), m.data);
}

// ---------- 部件（冻结；样式按 §4.1 参数规格） ----------
fs.writeFileSync(OUT + '/word/styles.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:eastAsia="宋体" w:cs="Times New Roman"/><w:sz w:val="24"/><w:szCs w:val="24"/><w:lang w:val="en-US" w:eastAsia="zh-CN"/></w:rPr></w:rPrDefault><w:pPrDefault/></w:docDefaults>
<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:uiPriority w:val="0"/><w:qFormat/><w:pPr><w:widowControl w:val="0"/><w:spacing w:line="360" w:lineRule="auto"/><w:ind w:firstLineChars="200" w:firstLine="480"/><w:jc w:val="both"/></w:pPr></w:style>
<w:style w:type="paragraph" w:customStyle="1" w:styleId="NoSpacing"><w:name w:val="No Spacing"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:uiPriority w:val="1"/><w:qFormat/><w:pPr><w:spacing w:before="0" w:after="0" w:line="240" w:lineRule="auto"/><w:ind w:firstLineChars="0" w:firstLine="0"/></w:pPr></w:style>
<w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:uiPriority w:val="2"/><w:qFormat/><w:pPr><w:spacing w:beforeLines="50" w:before="156" w:afterLines="50" w:after="156"/><w:ind w:firstLineChars="0" w:firstLine="0"/><w:jc w:val="center"/></w:pPr><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:eastAsia="方正小标宋简体"/><w:sz w:val="36"/><w:szCs w:val="36"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Subtitle"><w:name w:val="Subtitle"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:uiPriority w:val="3"/><w:qFormat/><w:pPr><w:widowControl/><w:spacing w:before="200" w:after="140" w:line="360" w:lineRule="auto"/><w:ind w:firstLineChars="0" w:firstLine="0"/><w:jc w:val="left"/></w:pPr><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:eastAsia="黑体"/><w:sz w:val="28"/><w:szCs w:val="28"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:uiPriority w:val="4"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:keepLines/><w:widowControl w:val="0"/><w:spacing w:before="310" w:after="280" w:line="360" w:lineRule="auto"/><w:ind w:firstLineChars="0" w:firstLine="0"/><w:jc w:val="center"/><w:outlineLvl w:val="0"/></w:pPr><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:eastAsia="黑体"/><w:sz w:val="32"/><w:szCs w:val="32"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:uiPriority w:val="5"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:keepLines/><w:widowControl/><w:spacing w:before="200" w:after="140" w:line="360" w:lineRule="auto"/><w:ind w:firstLineChars="0" w:firstLine="0"/><w:jc w:val="left"/><w:outlineLvl w:val="1"/></w:pPr><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:eastAsia="黑体"/><w:sz w:val="28"/><w:szCs w:val="28"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Heading3"><w:name w:val="heading 3"/><w:uiPriority w:val="6"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:keepLines/><w:widowControl w:val="0"/><w:spacing w:before="140" w:after="80" w:line="360" w:lineRule="auto"/><w:ind w:firstLineChars="0" w:firstLine="0"/><w:jc w:val="both"/><w:outlineLvl w:val="2"/></w:pPr><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:eastAsia="黑体"/><w:sz w:val="24"/><w:szCs w:val="24"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Caption"><w:name w:val="caption"/><w:uiPriority w:val="7"/><w:basedOn w:val="Normal"/><w:qFormat/><w:pPr><w:spacing w:before="60" w:after="60" w:line="360" w:lineRule="auto"/><w:ind w:firstLineChars="0" w:firstLine="0"/><w:jc w:val="center"/></w:pPr><w:rPr><w:sz w:val="21"/><w:szCs w:val="21"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="TableContent"><w:name w:val="Table Content"/><w:uiPriority w:val="8"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:spacing w:line="240" w:lineRule="auto"/><w:ind w:firstLineChars="0" w:firstLine="0"/><w:jc w:val="center"/></w:pPr></w:style>
<w:style w:type="paragraph" w:styleId="Figure"><w:name w:val="Figure"/><w:uiPriority w:val="9"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:ind w:firstLineChars="0" w:firstLine="0"/><w:jc w:val="center"/></w:pPr></w:style>
${TABLE3LINE_STYLE_XML}
<w:style w:type="paragraph" w:styleId="Bibliography"><w:name w:val="bibliography"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:uiPriority w:val="10"/><w:qFormat/><w:pPr><w:ind w:hangingChars="200" w:hanging="480"/></w:pPr></w:style>
<w:latentStyles w:defLockedState="0" w:defUIPriority="99" w:defSemiHidden="1" w:defUnhideWhenUsed="0" w:defQFormat="0"/>
</w:styles>`);
// 多级编号：suff=space（编号后一个空格；缩进一律 0）
fs.writeFileSync(OUT + '/word/numbering.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:numbering xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
<w:abstractNum w:abstractNumId="0"><w:multiLevelType w:val="multilevel"/>
<w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="decimal"/><w:pStyle w:val="Heading1"/><w:suff w:val="space"/><w:lvlText w:val="%1"/><w:lvlJc w:val="left"/><w:ind w:left="0" w:firstLine="0"/></w:lvl>
<w:lvl w:ilvl="1"><w:start w:val="1"/><w:numFmt w:val="decimal"/><w:pStyle w:val="Heading2"/><w:suff w:val="space"/><w:lvlText w:val="%1.%2"/><w:lvlJc w:val="left"/><w:ind w:left="0" w:firstLine="0"/></w:lvl>
<w:lvl w:ilvl="2"><w:start w:val="1"/><w:numFmt w:val="decimal"/><w:pStyle w:val="Heading3"/><w:suff w:val="space"/><w:lvlText w:val="%1.%2.%3"/><w:lvlJc w:val="left"/><w:ind w:left="0" w:firstLine="0"/></w:lvl>
</w:abstractNum>
<w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num>
</w:numbering>`);
writeSettings(OUT);
writeFontTable(OUT, ['宋体', '黑体', '楷体', '方正小标宋简体', 'Times New Roman', 'Cambria Math']);
// 页脚：显式缩进清零（防 Normal 首行缩进顶偏页码）
fs.writeFileSync(OUT + '/word/footer1.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:ftr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:p><w:pPr><w:spacing w:after="0" w:line="240" w:lineRule="auto"/><w:ind w:left="0" w:right="0" w:firstLine="0" w:firstLineChars="0"/><w:jc w:val="center"/></w:pPr><w:fldSimple w:instr=" PAGE "><w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/><w:sz w:val="18"/></w:rPr><w:t>1</w:t></w:r></w:fldSimple></w:p></w:ftr>`);
fs.writeFileSync(OUT + '/word/_rels/document.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdStyles" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/><Relationship Id="rIdNum" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/numbering" Target="numbering.xml"/><Relationship Id="rIdSettings" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/settings" Target="settings.xml"/><Relationship Id="rIdFont" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/fontTable" Target="fontTable.xml"/><Relationship Id="rIdFtr1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/><Relationship Id="rIdImg1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/image1.png"/></Relationships>`);
writeDotRels(OUT);
writeDocProps(OUT, doc.title);
writeContentTypes(OUT, { numbering: true, footer: true, mediaExts: ['png'] });

// 打包：正斜杠条目名（SKILL.md §1.7），复用 scripts/zip-docx.ps1
execSync(`powershell.exe -NoProfile -ExecutionPolicy Bypass -File "${path.join(__dirname, 'zip-docx.ps1')}" "${OUT}" "${OUTDOCX}"`, { stdio: 'inherit' });
console.log('BUILD OK: ' + OUTDOCX);
