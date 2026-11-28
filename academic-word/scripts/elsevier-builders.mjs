// academic-word · 爱斯维尔模板正文构件（§4.3，样式驱动）
// 标题无自动编号：编号由正文文字手写（"1 Introduction"式，编号后无尾点、单空格），编号外套 _Sec_ 书签；
// 题注/公式编号全文连续（SEQ 无 \s）；公式编号 (1) 半角括号。
import { RT, bmS, bmE, fld, ref, bodyP, eqTable, TNR } from './word-parts.mjs';
export { ref, bodyP, para } from './word-parts.mjs';

// 标题：正则含编号（1 / 2.1）时拆出编号套 _Sec_ 书签；格式全部由 HeadingN 样式承载（run 不写加粗/字体）
export const heading = (lv, text) => {
  const m = text.match(/^((?:\d+)(?:\.\d+)*)\s+(.+)$/);
  if (!m) return bodyP(RT(text), `<w:pStyle w:val="Heading${lv}"/>`);
  const bm = '_Sec_' + m[1].replace(/\./g, '_');
  return bodyP(`${bmS(bm)}${RT(m[1])}${bmE()}${RT(' ' + m[2])}`, `<w:pStyle w:val="Heading${lv}"/>`);
};

// 题注：书签含标签+SEQ 编号；SEQ 全文计数；格式由 Caption 样式承载
export const caption = (label, seqName, seqCached, title, bm) =>
  bodyP(`${bmS(bm)}${RT(label)}${fld(` SEQ ${seqName} \\* ARABIC `, seqCached)}${bmE()}${RT('  ' + title)}`,
    '<w:pStyle w:val="Caption"/>');

// 公式：三列表格；编号 (n) 半角括号全文连续，书签只套编号整体
export const eqPara = (omath, seqCached, bm) => {
  const numInner = `${bmS(bm)}${RT('(')}${fld(` SEQ Eq \\* ARABIC `, seqCached, TNR)}${RT(')')}${bmE()}`;
  return eqTable(omath, numInner, 9746, 6246);
};
