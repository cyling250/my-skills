// academic-word · 华中科技大学博士学位论文正文构件（§4.1，样式驱动）
// 标题编号由多级列表自动生成（numbering 冻结在底版，suff=space 后缀一个空格）；
// 题注/公式编号按章计数（STYLEREF 章号 + SEQ \s 1）；公式编号（1.1）全角括号。
import { RT, bmS, bmE, fld, ref, bodyP, eqTable, TNR } from './word-parts.mjs';
export { ref, bodyP, para } from './word-parts.mjs';

// 标题：挂 HeadingN 样式 + numPr（编号来自底版 numbering.xml）；run 不写字体（黑体由样式承载）
// bm 给出时套在题名文字上，交叉引用走 ` REF bm \r \h ` 取段落编号
export const heading = (lv, text, bm) => {
  const s = bm ? bmS(bm) : '', e = bm ? bmE() : '';
  const numPr = `<w:numPr><w:ilvl w:val="${lv - 1}"/><w:numId w:val="1"/></w:numPr>`;
  return bodyP(`${s}${RT(text)}${e}`, `<w:pStyle w:val="Heading${lv}"/>${numPr}`);
};

// 题注：图/表编号 = STYLEREF(章号).SEQ(序号，每章重计)；书签含标签+编号整体；格式由 Caption 样式承载
const capField = (chNum, seqName, seqCached, f) =>
  fld(' STYLEREF 1 \\s ', chNum, f) + RT('.', { f }) + fld(` SEQ ${seqName} \\* ARABIC \\s 1 `, seqCached, f);
export const caption = (label, chNum, seqName, seqCached, title, bm) =>
  bodyP(`${bmS(bm)}${RT(label)}${capField(chNum, seqName, seqCached)}${bmE()}${RT('  ' + title)}`,
    '<w:pStyle w:val="Caption"/>');

// 公式：三列表格；编号（章.序）全角括号（"式"字在域外、书签内）
export const eqPara = (omath, chNum, seqCached, bm) => {
  const numInner = `${bmS(bm)}${RT('（', { f: TNR })}${capField(chNum, '式', seqCached, TNR)}${RT('）', { f: TNR })}${bmE()}`;
  return eqTable(omath, numInner, 8732, 5232);
};
