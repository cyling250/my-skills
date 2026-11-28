// 爱斯维尔期刊投稿模板 · 底版生成器（academic-word 技能 §4.3）
// ⚠️ templates/elsevier-base.docx 已冻结（样式库组织/书目悬挂以其为准）——冻结后勿再运行本生成器覆盖该文件；
//    生成器仅供从头重推底版时使用（输出到别处）。
// 用法：node scripts/elsevier-template.mjs [输出.docx]，缺省输出 templates/elsevier-base.docx
// 底版 = 冻结的部件包（样式/页面设置/行号/页脚/settings）+ 示例正文（演示全部样式，供用户在 Word 中微调后冻结）。
// 样式表是唯一权威：正文只挂 pStyle，直接格式仅限白名单（公式表内段落、Keywords 缩进清零）。
// 真稿写作不用本脚本——用 build-from-template.mjs（底版 + 内容模块）。
import fs from 'fs';
import path from 'path';
import { execSync } from 'child_process';
import { fileURLToPath } from 'url';
import { NS, writeDotRels, writeDocProps, writeContentTypes, writeSettings, writeFontTable } from './package-parts.mjs';
import { TABLE3LINE_STYLE_XML } from './word-parts.mjs';
import { doc } from './sample-elsevier-doc.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUTDOCX = path.resolve(process.argv[2] || path.join(__dirname, '..', 'templates', 'elsevier-base.docx'));
const OUT = path.join(__dirname, '..', 'templates', '.build-elsevier');

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT + '/word/_rels', { recursive: true });
fs.mkdirSync(OUT + '/word/media', { recursive: true });
fs.mkdirSync(OUT + '/_rels', { recursive: true });

// ---------- 正文与媒体（来自示例内容模块） ----------
fs.writeFileSync(OUT + '/word/document.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
${NS}<w:body>
${doc.body}
<w:sectPr><w:footerReference w:type="default" r:id="rIdFtr1"/><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1080" w:bottom="1440" w:left="1080" w:header="851" w:footer="992" w:gutter="0"/><w:lnNumType w:countBy="1" w:restart="continuous" w:distance="240"/><w:cols w:space="425"/></w:sectPr>
</w:body></w:document>`);
for (const m of doc.media) {
  fs.mkdirSync(path.join(OUT, 'word', path.dirname(m.name)), { recursive: true });
  fs.writeFileSync(path.join(OUT, 'word', m.name), m.data);
}

// ---------- 部件（冻结；样式忠实移植用户 Normal.dotm 口径：蓝标题/题注、TableContent、Figure，双倍行距） ----------
fs.writeFileSync(OUT + '/word/styles.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:eastAsia="宋体" w:cs="Times New Roman"/><w:sz w:val="24"/><w:szCs w:val="24"/><w:lang w:val="en-US" w:eastAsia="zh-CN"/></w:rPr></w:rPrDefault><w:pPrDefault/></w:docDefaults>
<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/><w:pPr><w:widowControl w:val="0"/><w:spacing w:line="480" w:lineRule="auto"/><w:ind w:firstLineChars="200" w:firstLine="480"/><w:jc w:val="both"/></w:pPr></w:style>
<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:keepLines/><w:spacing w:before="240" w:after="120" w:line="480" w:lineRule="auto"/><w:ind w:firstLineChars="0" w:firstLine="0"/><w:jc w:val="left"/><w:outlineLvl w:val="0"/></w:pPr><w:rPr><w:b/><w:color w:val="0000FF"/><w:sz w:val="32"/><w:szCs w:val="48"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:keepLines/><w:spacing w:before="120" w:after="120" w:line="480" w:lineRule="auto"/><w:ind w:firstLineChars="0" w:firstLine="0"/><w:jc w:val="left"/><w:outlineLvl w:val="1"/></w:pPr><w:rPr><w:b/><w:color w:val="0000FF"/><w:sz w:val="28"/><w:szCs w:val="40"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Heading3"><w:name w:val="heading 3"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:keepLines/><w:spacing w:before="120" w:after="60" w:line="480" w:lineRule="auto"/><w:ind w:firstLineChars="0" w:firstLine="0"/><w:jc w:val="left"/><w:outlineLvl w:val="2"/></w:pPr><w:rPr><w:b/><w:color w:val="0000FF"/><w:sz w:val="24"/><w:szCs w:val="32"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:spacing w:before="240" w:after="120" w:line="480" w:lineRule="auto"/><w:ind w:firstLineChars="0" w:firstLine="0"/><w:contextualSpacing/><w:jc w:val="center"/></w:pPr><w:rPr><w:b/><w:color w:val="0000FF"/><w:sz w:val="32"/><w:szCs w:val="56"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Subtitle"><w:name w:val="Subtitle"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:uiPriority w:val="11"/><w:qFormat/><w:pPr><w:spacing w:before="0" w:after="120" w:line="480" w:lineRule="auto"/><w:ind w:firstLineChars="0" w:firstLine="0"/><w:jc w:val="center"/></w:pPr><w:rPr><w:b/><w:color w:val="0000FF"/><w:spacing w:val="15"/><w:sz w:val="28"/><w:szCs w:val="28"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Caption"><w:name w:val="caption"/><w:basedOn w:val="Normal"/><w:qFormat/><w:pPr><w:spacing w:line="360" w:lineRule="auto"/><w:ind w:firstLineChars="0" w:firstLine="0"/><w:jc w:val="center"/></w:pPr><w:rPr><w:color w:val="0000FF"/><w:szCs w:val="20"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Figure"><w:name w:val="Figure"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:line="360" w:lineRule="auto"/><w:ind w:firstLineChars="0" w:firstLine="0"/><w:jc w:val="center"/></w:pPr></w:style>
<w:style w:type="paragraph" w:styleId="TableContent"><w:name w:val="Table Content"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:adjustRightInd w:val="0"/><w:snapToGrid w:val="0"/><w:spacing w:after="0" w:line="240" w:lineRule="auto"/><w:ind w:firstLineChars="0" w:firstLine="0"/><w:jc w:val="center"/></w:pPr><w:rPr><w:sz w:val="21"/></w:rPr></w:style>
${TABLE3LINE_STYLE_XML}
</w:styles>`);
writeSettings(OUT);
writeFontTable(OUT, ['宋体', '华文中宋', 'Times New Roman', 'Cambria Math']);
// 页脚：显式缩进清零（页脚段挂 Normal 会继承 2 字符首行缩进顶偏页码——§4.3 实测坑）
fs.writeFileSync(OUT + '/word/footer1.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:ftr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:p><w:pPr><w:spacing w:after="0" w:line="240" w:lineRule="auto"/><w:ind w:left="0" w:right="0" w:firstLine="0" w:firstLineChars="0"/><w:jc w:val="center"/></w:pPr><w:fldSimple w:instr=" PAGE "><w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/><w:sz w:val="18"/></w:rPr><w:t>1</w:t></w:r></w:fldSimple></w:p></w:ftr>`);
fs.writeFileSync(OUT + '/word/_rels/document.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdStyles" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/><Relationship Id="rIdSettings" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/settings" Target="settings.xml"/><Relationship Id="rIdFont" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/fontTable" Target="fontTable.xml"/><Relationship Id="rIdFtr1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/><Relationship Id="rIdImg1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/image1.png"/></Relationships>`);
writeDotRels(OUT);
writeDocProps(OUT, doc.title);
writeContentTypes(OUT, { footer: true, mediaExts: ['png'] });

// 打包：正斜杠条目名（SKILL.md §1.7），复用 scripts/zip-docx.ps1
execSync(`powershell.exe -NoProfile -ExecutionPolicy Bypass -File "${path.join(__dirname, 'zip-docx.ps1')}" "${OUT}" "${OUTDOCX}"`, { stdio: 'inherit' });
console.log('BUILD OK: ' + OUTDOCX);
