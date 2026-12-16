// academic-word · 公文通用底版 · 空骨架示例（内容模块参考）
// 格式口径：用户《word格式参考》（2026-12-15）——主标题方正小标宋简体小二号居中（无缩进），
// 副标题楷体_GB2312 四号居中（无缩进）；一至四级标题与正文均四号、首行缩进 2 字符、两端对齐、
// 固定行距 28 磅；一级黑体不加粗，二级楷体_GB2312 加粗，三级仿宋_GB2312 加粗，四级仿宋_GB2312 不加粗；
// 正文仿宋_GB2312 不加粗。除主副标题与下方文本之间空一行外，各级标题与正文间不空行。
// 内容模块契约：export const doc = { title, body, media? }；body 为 <w:p>/<w:tbl> XML 串，不得含 w:sectPr；
// 样式只挂 pStyle（Title/Subtitle/Heading1-4/Normal/Caption/Figure/TableContent/TableGrid）。
import { RT, bodyP } from './word-parts.mjs';

const P = (style, t) => bodyP(RT(t), `<w:pStyle w:val="${style}"/>`);
const cell = (w, t) => `<w:tc><w:tcPr><w:tcW w:w="${w}" w:type="dxa"/><w:vAlign w:val="center"/></w:tcPr>${P('TableContent', t)}</w:tc>`;
// 网格表（TableGrid 样式；单元格挂 TableContent，单倍行距避免固定行距致文字下移）
const gridTable = (widths, rows) =>
  `<w:tbl><w:tblPr><w:tblStyle w:val="TableGrid"/><w:tblW w:w="${widths.reduce((a, b) => a + b, 0)}" w:type="dxa"/><w:jc w:val="center"/><w:tblLayout w:val="fixed"/>` +
  `<w:tblLook w:val="04A0" w:firstRow="1" w:lastRow="0" w:firstColumn="0" w:lastColumn="0" w:noHBand="0" w:noVBand="1"/></w:tblPr>` +
  `<w:tblGrid>${widths.map(w => `<w:gridCol w:w="${w}"/>`).join('')}</w:tblGrid>` +
  rows.map((r, ri) => `<w:tr><w:trPr>${ri === 0 ? '<w:tblHeader/>' : ''}<w:cantSplit/></w:trPr>${r.map((t, i) => cell(widths[i], t)).join('')}</w:tr>`).join('') +
  `</w:tbl>`;

const c = [];
c.push(P('Title', '关于××××工作的通知'));
c.push(P('Subtitle', '（××××年××月××日）'));
c.push('<w:p/>'); // 主副标题与下方文本之间空一行
c.push(P('Heading1', '一、总体要求'));
c.push(P('Normal', '请在此填写正文。正文使用仿宋_GB2312 四号字，首行缩进 2 字符，两端对齐，行距固定值 28 磅。'));
c.push(P('Heading2', '（一）工作目标'));
c.push(P('Normal', '请在此填写正文。'));
c.push(P('Heading3', '1.具体安排'));
c.push(P('Normal', '请在此填写正文。'));
c.push(P('Heading4', '（1）时间节点'));
c.push(P('Normal', '请在此填写正文。'));
c.push(gridTable([2000, 3000], [['项目', '内容'], ['××', '××××']]));

export const doc = {
  title: '公文通用底版示例',
  body: c.join('\n'),
};
