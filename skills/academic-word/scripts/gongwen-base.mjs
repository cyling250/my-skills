// 公文通用底版 · 生成器（academic-word 技能 §3.4）
// 版式来源：用户《word格式参考.docx》（2026-12-15 提供）——仅主体，无红头/版记/页眉页脚。
// 页面：A4；上下 2.54cm（1440 缇），左右 3.17cm（1800 缇）；docGrid lines linePitch=312；
// 全文行距固定值 28 磅（w:line=560 exact）；正文及各级标题四号（28 半点）、首行缩进 2 字符、两端对齐；
// 主标题 Title：方正小标宋简体小二号（36）居中无缩进；副标题 Subtitle：楷体_GB2312 四号居中无缩进；
// Heading1 黑体四号不加粗；Heading2 楷体_GB2312 四号加粗；Heading3 仿宋_GB2312 四号加粗；
// Heading4 仿宋_GB2312 四号不加粗；Caption 居中无缩进；Figure/TableContent 行距单倍（避免固定行距裁图/移字）。
// 用法：node scripts/gongwen-base.mjs [输出.docx]，缺省输出 templates/gongwen-base.docx
// 真稿写作不用本脚本——用 build-from-template.mjs（底版 + 内容模块，参考 sample-gongwen-doc.mjs）。
import fs from 'fs';
import path from 'path';
import { execSync } from 'child_process';
import { fileURLToPath } from 'url';
import { NS, writeDotRels, writeDocProps, writeContentTypes, writeSettings, writeFontTable } from './package-parts.mjs';
import { doc } from './sample-gongwen-doc.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUTDOCX = path.resolve(process.argv[2] || path.join(__dirname, '..', 'templates', 'gongwen-base.docx'));
const OUT = path.join(__dirname, '..', 'templates', '.build-gongwen');

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT + '/word/_rels', { recursive: true });
fs.mkdirSync(OUT + '/_rels', { recursive: true });

// ---------- 正文（空骨架示例，来自内容模块） ----------
fs.writeFileSync(OUT + '/word/document.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
${NS}<w:body>
${doc.body}
<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1800" w:bottom="1440" w:left="1800" w:header="851" w:footer="992" w:gutter="0"/><w:cols w:space="425" w:num="1"/><w:docGrid w:type="lines" w:linePitch="312" w:charSpace="0"/></w:sectPr>
</w:body></w:document>`);

// ---------- 样式（冻结；格式以《word格式参考》为准） ----------
const rFonts = (f) => `<w:rFonts w:ascii="${f}" w:hAnsi="${f}" w:eastAsia="${f}" w:cs="${f}"/>`;
const pBase = `<w:widowControl w:val="0"/><w:spacing w:before="0" w:after="0" w:line="560" w:lineRule="exact"/><w:ind w:firstLineChars="200" w:firstLine="560"/><w:jc w:val="both"/>`;
const gwHeading = (id, name, pri, font, bold, lvl) =>
  `<w:style w:type="paragraph" w:styleId="${id}"><w:name w:val="${name}"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:uiPriority w:val="${pri}"/><w:qFormat/>` +
  `<w:pPr><w:keepNext/><w:keepLines/>${pBase}<w:outlineLvl w:val="${lvl}"/></w:pPr>` +
  `<w:rPr>${rFonts(font)}${bold ? '<w:b/><w:bCs/>' : ''}<w:sz w:val="28"/><w:szCs w:val="28"/></w:rPr></w:style>`;

fs.writeFileSync(OUT + '/word/styles.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
<w:docDefaults><w:rPrDefault><w:rPr>${rFonts('仿宋_GB2312')}<w:sz w:val="28"/><w:szCs w:val="28"/><w:lang w:val="en-US" w:eastAsia="zh-CN"/></w:rPr></w:rPrDefault><w:pPrDefault/></w:docDefaults>
<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:uiPriority w:val="0"/><w:qFormat/><w:pPr>${pBase}</w:pPr><w:rPr>${rFonts('仿宋_GB2312')}<w:sz w:val="28"/><w:szCs w:val="28"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:uiPriority w:val="2"/><w:qFormat/><w:pPr><w:widowControl w:val="0"/><w:spacing w:before="0" w:after="0" w:line="560" w:lineRule="exact"/><w:ind w:firstLineChars="0" w:firstLine="0"/><w:jc w:val="center"/></w:pPr><w:rPr>${rFonts('方正小标宋简体')}<w:sz w:val="36"/><w:szCs w:val="36"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Subtitle"><w:name w:val="Subtitle"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:uiPriority w:val="3"/><w:qFormat/><w:pPr><w:widowControl w:val="0"/><w:spacing w:before="0" w:after="0" w:line="560" w:lineRule="exact"/><w:ind w:firstLineChars="0" w:firstLine="0"/><w:jc w:val="center"/></w:pPr><w:rPr>${rFonts('楷体_GB2312')}<w:sz w:val="28"/><w:szCs w:val="28"/></w:rPr></w:style>
${gwHeading('Heading1', 'heading 1', 4, '黑体', false, 0)}
${gwHeading('Heading2', 'heading 2', 5, '楷体_GB2312', true, 1)}
${gwHeading('Heading3', 'heading 3', 6, '仿宋_GB2312', true, 2)}
${gwHeading('Heading4', 'heading 4', 7, '仿宋_GB2312', false, 3)}
<w:style w:type="paragraph" w:styleId="Caption"><w:name w:val="caption"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:uiPriority w:val="8"/><w:qFormat/><w:pPr><w:widowControl w:val="0"/><w:spacing w:before="0" w:after="0" w:line="560" w:lineRule="exact"/><w:ind w:firstLineChars="0" w:firstLine="0"/><w:jc w:val="center"/></w:pPr></w:style>
<w:style w:type="paragraph" w:styleId="TableContent"><w:name w:val="Table Content"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:uiPriority w:val="9"/><w:qFormat/><w:pPr><w:widowControl w:val="0"/><w:spacing w:before="0" w:after="0" w:line="240" w:lineRule="auto"/><w:ind w:firstLineChars="0" w:firstLine="0"/><w:jc w:val="center"/></w:pPr></w:style>
<w:style w:type="paragraph" w:styleId="Figure"><w:name w:val="Figure"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:uiPriority w:val="10"/><w:qFormat/><w:pPr><w:keepNext/><w:widowControl w:val="0"/><w:spacing w:before="0" w:after="0" w:line="240" w:lineRule="auto"/><w:ind w:firstLineChars="0" w:firstLine="0"/><w:jc w:val="center"/></w:pPr></w:style>
<w:style w:type="paragraph" w:styleId="Bibliography"><w:name w:val="bibliography"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:uiPriority w:val="11"/><w:qFormat/><w:pPr><w:widowControl w:val="0"/><w:spacing w:before="0" w:after="0" w:line="560" w:lineRule="exact"/><w:ind w:hangingChars="200" w:hanging="560"/><w:jc w:val="both"/></w:pPr></w:style>
<w:style w:type="table" w:default="1" w:styleId="TableNormal"><w:name w:val="Normal Table"/><w:uiPriority w:val="99"/><w:semiHidden/><w:unhideWhenUsed/><w:tblPr><w:tblInd w:w="0" w:type="dxa"/><w:tblCellMar><w:top w:w="0" w:type="dxa"/><w:left w:w="108" w:type="dxa"/><w:bottom w:w="0" w:type="dxa"/><w:right w:w="108" w:type="dxa"/></w:tblCellMar></w:tblPr></w:style>
<w:style w:type="table" w:styleId="TableGrid"><w:name w:val="Table Grid"/><w:basedOn w:val="TableNormal"/><w:uiPriority w:val="39"/><w:qFormat/><w:tblPr><w:tblBorders><w:top w:val="single" w:sz="4" w:space="0" w:color="auto"/><w:left w:val="single" w:sz="4" w:space="0" w:color="auto"/><w:bottom w:val="single" w:sz="4" w:space="0" w:color="auto"/><w:right w:val="single" w:sz="4" w:space="0" w:color="auto"/><w:insideH w:val="single" w:sz="4" w:space="0" w:color="auto"/><w:insideV w:val="single" w:sz="4" w:space="0" w:color="auto"/></w:tblBorders><w:tblCellMar><w:top w:w="0" w:type="dxa"/><w:left w:w="108" w:type="dxa"/><w:bottom w:w="0" w:type="dxa"/><w:right w:w="108" w:type="dxa"/></w:tblCellMar></w:tblPr></w:style>
<w:latentStyles w:defLockedState="0" w:defUIPriority="99" w:defSemiHidden="1" w:defUnhideWhenUsed="0" w:defQFormat="0"/>
</w:styles>`);

writeSettings(OUT);
writeFontTable(OUT, ['仿宋_GB2312', '楷体_GB2312', '黑体', '方正小标宋简体', '宋体', 'Times New Roman']);
fs.writeFileSync(OUT + '/word/_rels/document.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdStyles" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/><Relationship Id="rIdSettings" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/settings" Target="settings.xml"/><Relationship Id="rIdFont" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/fontTable" Target="fontTable.xml"/></Relationships>`);
writeDotRels(OUT);
writeDocProps(OUT, doc.title);
writeContentTypes(OUT);

execSync(`powershell.exe -NoProfile -ExecutionPolicy Bypass -File "${path.join(__dirname, 'zip-docx.ps1')}" "${OUT}" "${OUTDOCX}"`, { stdio: 'inherit' });
fs.rmSync(OUT, { recursive: true, force: true });
console.log('BUILD OK: ' + OUTDOCX);
