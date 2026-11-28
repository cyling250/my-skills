// academic-word · 共享 OOXML 构件库（样式驱动）
// 原则：格式全部由底版 docx 的样式承载，正文只挂 pStyle；直接格式仅限白名单
// （结构性微排版：公式三列表格内段落、Keywords/页脚缩进清零、表格列宽等，见 SKILL.md §1.1）。
// 样式由底版（templates/*.docx）冻结提供：Normal/Title/Subtitle/Heading1-3/Caption/Figure/TableContent + 表样式 Table3Line。

export const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
export const TNR = '<w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/>';

// run：无选项时不写 rPr（格式全部交给样式/docDefaults）
export const RT = (t, o = {}) => {
  const rPr = `${o.f || ''}${o.b ? '<w:b/>' : ''}`;
  return `<w:r>${rPr ? `<w:rPr>${rPr}</w:rPr>` : ''}<w:t xml:space="preserve">${esc(t)}</w:t></w:r>`;
};

let bmId = 100;
export const bmS = n => `<w:bookmarkStart w:id="${bmId++}" w:name="${n}"/>`;
export const bmE = () => `<w:bookmarkEnd w:id="${bmId - 1}"/>`;

// 域：一律 fldSimple + 缓存结果（打开即正确；settings updateFields 兜底刷新）
export const fld = (instr, cached, f = '') =>
  `<w:fldSimple w:instr="${esc(instr)}"><w:r>${f ? `<w:rPr>${f}</w:rPr>` : ''}<w:t xml:space="preserve">${esc(cached)}</w:t></w:r></w:fldSimple>`;
export const ref = (bm, cached, f = '') => fld(` REF ${bm} \\h `, cached, f);

// 段落：pPr 可省（省略即挂默认样式 Normal）
export const bodyP = (xml, pPr = '') => `<w:p>${pPr ? `<w:pPr>${pPr}</w:pPr>` : ''}${xml}</w:p>`;
export const para = t => bodyP(RT(t));

// ---------- OMML ----------
export const mr = t => `<m:r><w:rPr><w:rFonts w:ascii="Cambria Math" w:hAnsi="Cambria Math"/></w:rPr><m:t xml:space="preserve">${esc(t)}</m:t></m:r>`;
export const mup = t => `<m:r><m:rPr><m:sty m:val="p"/></m:rPr><w:rPr><w:rFonts w:ascii="Cambria Math" w:hAnsi="Cambria Math"/></w:rPr><m:t xml:space="preserve">${esc(t)}</m:t></m:r>`;
export const mfrac = (n, d) => `<m:f><m:num>${n}</m:num><m:den>${d}</m:den></m:f>`;
export const msub = (b, s) => `<m:sSub><m:e>${b}</m:e><m:sub>${s}</m:sub></m:sSub>`;

// 公式三列表格：版心宽 W、中列宽 mid（左右列固定 1750）。
// 结构性微排版白名单：本表格内段落直接写缩进/对齐/行距（§1.2，不入样式）。
const eqCellP = (inner, jc) => `<w:p><w:pPr><w:spacing w:after="0" w:line="300" w:lineRule="auto"/><w:ind w:firstLineChars="0" w:firstLine="0"/><w:jc w:val="${jc}"/></w:pPr>${inner}</w:p>`;
export const eqTable = (omath, numInner, W, mid) =>
  `<w:tbl><w:tblPr><w:tblW w:w="${W}" w:type="dxa"/><w:jc w:val="center"/><w:tblLayout w:val="fixed"/><w:tblCellMar><w:top w:w="20" w:type="dxa"/><w:left w:w="0" w:type="dxa"/><w:bottom w:w="20" w:type="dxa"/><w:right w:w="0" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid><w:gridCol w:w="1750"/><w:gridCol w:w="${mid}"/><w:gridCol w:w="1750"/></w:tblGrid><w:tr><w:trPr><w:cantSplit/></w:trPr>` +
  `<w:tc><w:tcPr><w:tcW w:w="1750" w:type="dxa"/><w:vAlign w:val="center"/></w:tcPr>${eqCellP('', 'left')}</w:tc>` +
  `<w:tc><w:tcPr><w:tcW w:w="${mid}" w:type="dxa"/><w:vAlign w:val="center"/></w:tcPr>${eqCellP(`<m:oMath>${omath}</m:oMath>`, 'center')}</w:tc>` +
  `<w:tc><w:tcPr><w:tcW w:w="1750" w:type="dxa"/><w:vAlign w:val="center"/></w:tcPr>${eqCellP(numInner, 'right')}</w:tc>` +
  `</w:tr></w:tbl>`;

// ---------- 三线表（表样式 Table3Line 承载边框与栏目线；tblLook firstRow=1 启用首行条件格式） ----------
const cell = (t, o = {}) =>
  `<w:tc><w:tcPr><w:tcW w:w="${o.w}" w:type="dxa"/><w:vAlign w:val="center"/></w:tcPr><w:p><w:pPr><w:pStyle w:val="TableContent"/></w:pPr>${RT(t)}</w:p></w:tc>`;
export const threeLine = (widths, header, rows) => {
  const sum = widths.reduce((a, b) => a + b, 0);
  const hdr = `<w:tr><w:trPr><w:cantSplit/><w:tblHeader/></w:trPr>${header.map((h, i) => cell(h, { w: widths[i] })).join('')}</w:tr>`;
  const body = rows.map(r => `<w:tr><w:trPr><w:cantSplit/></w:trPr>${r.map((c, i) => cell(c, { w: widths[i] })).join('')}</w:tr>`).join('');
  return `<w:tbl><w:tblPr><w:tblStyle w:val="Table3Line"/><w:tblW w:w="${sum}" w:type="dxa"/><w:jc w:val="center"/><w:tblLayout w:val="fixed"/><w:tblLook w:val="04A0" w:firstRow="1" w:lastRow="0" w:firstColumn="0" w:lastColumn="0" w:noHBand="0" w:noVBand="1"/></w:tblPr><w:tblGrid>${widths.map(w => `<w:gridCol w:w="${w}"/>`).join('')}</w:tblGrid>${hdr}${body}</w:tbl>`;
};

// 三线表表样式定义（两个底版 styles.xml 共用同一份，保证一致）
// 两个实测坑（2026-11-20）：① firstRow 条件格式的栏目线必须包在 <w:tcPr> 里（tblStylePr 的
// 直接子元素只能是 pPr/rPr/tblPr/trPr/tcPr，裸写 tcBorders 被 Word 静默忽略，栏目线不渲染）；
// ② 包对 tcPr 后，整表级显式 insideH=none 不再压掉它（单元格边框在同边界胜出）。
export const TABLE3LINE_STYLE_XML =
  `<w:style w:type="table" w:styleId="Table3Line"><w:name w:val="Three Line Table"/><w:basedOn w:val="TableNormal"/><w:qFormat/>` +
  `<w:tblPr><w:tblBorders><w:top w:val="single" w:sz="12" w:space="0" w:color="000000"/><w:left w:val="none" w:sz="0" w:space="0" w:color="auto"/><w:bottom w:val="single" w:sz="12" w:space="0" w:color="000000"/><w:right w:val="none" w:sz="0" w:space="0" w:color="auto"/><w:insideH w:val="none" w:sz="0" w:space="0" w:color="auto"/><w:insideV w:val="none" w:sz="0" w:space="0" w:color="auto"/></w:tblBorders>` +
  `<w:tblCellMar><w:top w:w="28" w:type="dxa"/><w:left w:w="85" w:type="dxa"/><w:bottom w:w="28" w:type="dxa"/><w:right w:w="85" w:type="dxa"/></w:tblCellMar></w:tblPr>` +
  `<w:tblStylePr w:type="firstRow"><w:tcPr><w:tcBorders><w:bottom w:val="single" w:sz="6" w:space="0" w:color="000000"/></w:tcBorders></w:tcPr></w:tblStylePr></w:style>`;

// ---------- 图片骨架（EMU = 像素 × 9525；relId 用 rIdImgN，由 build-from-template 按声明顺序分配） ----------
let docPrId = 10;
export const imageRun = (relId, cx, cy, name, descr) =>
  `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:effectExtent l="0" t="0" r="0" b="0"/>` +
  `<wp:docPr id="${docPrId++}" name="${esc(name)}" descr="${esc(descr)}"/>` +
  `<wp:cNvGraphicFramePr><a:graphicFrameLocks xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" noChangeAspect="1"/></wp:cNvGraphicFramePr>` +
  `<a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">` +
  `<pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${docPrId - 1}" name="${esc(name)}"/><pic:cNvPicPr/></pic:nvPicPr>` +
  `<pic:blipFill><a:blip r:embed="${relId}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>` +
  `<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic>` +
  `</a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`;

// ---------- 代码框（单格表格：仅上下框线 1.5pt；SKILL.md §1.8，2026-11-20 用户裁定） ----------
// 代码段：等线 9pt、缩进清零、左对齐紧凑行距
export const codePara = (t) =>
  bodyP(RT(t, { f: '<w:rFonts w:ascii="DengXian" w:hAnsi="DengXian" w:eastAsia="等线"/><w:sz w:val="18"/><w:szCs w:val="18"/>' }),
    '<w:ind w:firstLineChars="0" w:firstLine="0"/><w:spacing w:after="0" w:line="240" w:lineRule="auto"/><w:jc w:val="left"/>');

// 单格表格：parasXml 为已构建的 <w:p> 串；bodyW＝版心宽 dxa
export const codeBox = (parasXml, bodyW) =>
  `<w:tbl><w:tblPr><w:tblW w:w="${bodyW}" w:type="dxa"/><w:jc w:val="center"/><w:tblLayout w:val="fixed"/>` +
  `<w:tblBorders><w:top w:val="single" w:sz="12" w:space="0" w:color="000000"/><w:left w:val="none" w:sz="0" w:space="0" w:color="auto"/><w:bottom w:val="single" w:sz="12" w:space="0" w:color="000000"/><w:right w:val="none" w:sz="0" w:space="0" w:color="auto"/><w:insideH w:val="none" w:sz="0" w:space="0" w:color="auto"/><w:insideV w:val="none" w:sz="0" w:space="0" w:color="auto"/></w:tblBorders>` +
  `<w:tblCellMar><w:top w:w="60" w:type="dxa"/><w:left w:w="120" w:type="dxa"/><w:bottom w:w="60" w:type="dxa"/><w:right w:w="120" w:type="dxa"/></w:tblCellMar></w:tblPr>` +
  `<w:tblGrid><w:gridCol w:w="${bodyW}"/></w:tblGrid>` +
  `<w:tr><w:tc><w:tcPr><w:tcW w:w="${bodyW}" w:type="dxa"/></w:tcPr>${parasXml}</w:tc></w:tr></w:tbl>`;

// 代码题注：【Code N】＋两空格＋说明；书签只包【Code N】整体（SKILL.md §1.8）
export const codeCaption = (nCached, title, bm) => {
  const s = bm ? bmS(bm) : '', e = bm ? bmE() : '';
  return bodyP(
    s + RT('【Code ') + fld(' SEQ Code \* ARABIC ', nCached) + RT('】') + e + RT('  ' + title),
    '<w:pStyle w:val="Caption"/>');
};
