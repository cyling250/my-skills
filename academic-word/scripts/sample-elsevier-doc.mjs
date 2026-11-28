// academic-word · 爱斯维尔模板 · 示例正文（底版自带演示内容；真稿时新建内容模块照此结构替换）
// 内容模块契约：export const doc = { title, body, media }；body 为 <w:p>/<w:tbl> XML 串，不得含 w:sectPr。
// 标题编号手写（无尾点）；Section 交叉引用走 _Sec_ 书签；APA7 文中引用（无文献列表，Zotero 后补）。
import { RT, bodyP, ref, imageRun, mr, mup, mfrac, msub, threeLine } from './word-parts.mjs';
import { heading, caption, eqPara } from './elsevier-builders.mjs';
import { makeDemoChart } from './demo-chart.mjs';

const IMG = imageRun('rIdImg1', 5544820, 3326892, 'Fig. 1', 'Convergence trend of resolved and remaining issues');

const c = [];
// 前置：Title / Abstract / Keywords（无作者块，双盲友好）
c.push(bodyP(RT('Automation-Driven Manuscript Formatting for Elsevier Submissions: An OOXML Template with Field-Based Numbering', { b: true }), '<w:pStyle w:val="Title"/>'));
c.push(heading(1, 'Abstract'));
c.push(bodyP(RT('Manuscripts submitted to Elsevier journals must satisfy review-oriented conventions: continuous line numbering, double line spacing, unnumbered-style headings supplied by the author, three-line tables without vertical rules, editable equations numbered consecutively, and captions placed below figures and above tables. This demonstration manuscript is generated directly from Office Open XML (OOXML) markup and exercises every element of the template: title page elements, abstract, keywords, multilevel headings numbered manually, field-driven caption numbering with REF cross-references, a three-line table, and a display equation (Smith, 2020).')));
c.push(bodyP(RT('Keywords: ', { b: true }) + RT('OOXML; Elsevier; manuscript template; line numbering; cross-references'), '<w:ind w:firstLineChars="0" w:firstLine="0"/>'));

// 1. Introduction
c.push(heading(1, '1 Introduction'));
c.push(bodyP(RT('Elsevier applies a format-free policy to initial submissions, yet journals still expect the essential elements to be present and consistently styled (Smith, 2020). Reportedly, Smith and Jones (2003) showed that review efficiency improves when line numbers are continuous and figures carry complete captions. Multiple works point in the same direction (Jones, 2010; Thomas, 2003; Walker, 2015).')));
c.push(bodyP(RT('This template demonstrates the required conventions rather than describing them: every numbered element is driven by Word fields so that insertions and deletions renumber automatically, while section headings are numbered manually in plain text, as Elsevier review copies expect.')));

// 2. Verification framework
c.push(heading(1, '2 Verification framework'));
c.push(heading(2, '2.1 Pipeline overview'));
c.push(bodyP(RT('Generated packages pass a three-stage pipeline: structural well-formedness checks, text extraction and PDF layout inspection, and a Microsoft Word COM acceptance pass that opens the file without repair prompts, updates all fields, and reads back every field result. The full pipeline is described in Section ') + ref('_Sec_3_2', '3.2') + RT('.')));
c.push(heading(2, '2.2 Defect taxonomy'));
c.push(bodyP(RT('Defects observed in automatically formatted manuscripts are classified into four levels, from structural inconsistency to typographical slips, as summarized in ') + ref('_Ref_Tab1', 'Table 1') + RT('. Level L1 issues dominate and are the costliest to catch by hand.')));
c.push(caption('Table ', 'Table', '1', 'Four-level taxonomy of formatting defects', '_Ref_Tab1'));
c.push(threeLine([2200, 3800, 3746], ['Level', 'Definition', 'Typical example'], [
  ['L0', 'Structural defect', 'Inconsistent heading hierarchy'],
  ['L1', 'Factual inconsistency', 'Aggregate count mismatching itemized list'],
  ['L2', 'Grammatical error', 'Faulty collocation, tangled clause'],
  ['L3', 'Typographical slip', 'Duplicated character, wrong dash'],
]));

// 3. Results and discussion
c.push(heading(1, '3 Results and discussion'));
c.push(heading(2, '3.1 Convergence of the issue list'));
c.push(bodyP(RT('Across a full revision cycle, the number of resolved issues rises steadily while remaining issues decay, as shown in ') + ref('_Ref_Fig1', 'Fig. 1') + RT('. Both curves flatten after the fourth pass, indicating that the checklist has converged.')));
c.push(bodyP(IMG, '<w:pStyle w:val="Figure"/>'));
c.push(caption('Fig. ', 'Fig', '1', 'Resolved and remaining issues across revision passes (illustrative)', '_Ref_Fig1'));
c.push(heading(2, '3.2 Acceptance metric'));
c.push(bodyP(RT('Let n') + RT('t') + RT(' denote the total number of acceptance checks and n') + RT('p') + RT(' the number passed; the pass rate p is defined in Eq. ') + ref('_Ref_Eq1', '(1)') + RT('.')));
c.push(eqPara(mr('p') + mr('=') + mfrac(msub(mr('n'), mup('p')), msub(mr('n'), mup('t'))) + mr('×100%'), '1', '_Ref_Eq1'));
c.push(bodyP(RT('The demo package reaches p = 100%: all fields resolve after a full update, all three tables and equations parse, and the document opens without repair.')));

// 4. Conclusions
c.push(heading(1, '4 Conclusions'));
c.push(bodyP(RT('An Elsevier-oriented manuscript template has been specified and demonstrated end to end: continuous line numbers, double spacing, blue bold headings numbered manually, three-line tables, consecutively numbered display equations, and field-based caption cross-references. Citations follow APA 7 in-text form and intentionally ship without a reference list, which will be supplied by Zotero at revision time.')));

export const doc = {
  title: 'Elsevier Journal Submission Template (Base)',
  body: c.join('\n'),
  media: [{ name: 'media/image1.png', data: makeDemoChart() }],
};
