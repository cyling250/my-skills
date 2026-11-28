// academic-word · 华科博士论文模板 · 示例正文（底版自带演示内容；真稿时新建内容模块照此结构替换）
// 内容模块契约：export const doc = { title, body, media }；body 为 <w:p>/<w:tbl> XML 串，不得含 w:sectPr；
// media 每项 { name: 'media/xxx.png', data: Buffer }，正文用 rIdImgN 引用（N 为声明顺序）。
import { RT, bodyP, ref, fld, imageRun, mr, mup, mfrac, msub, threeLine } from './word-parts.mjs';
import { heading, caption, eqPara } from './hust-builders.mjs';
import { makeDemoChart } from './demo-chart.mjs';

const IMG = imageRun('rIdImg1', 5544820, 3326892, '图 2.1', '审校任务问题收敛趋势示意');

const c = [];
// 第1章
c.push(heading(1, '绪论'));
c.push(heading(2, '研究背景'));
c.push(bodyP(RT('学位论文与期刊投稿对 Word 文档的排版有严格要求：多级标题需要自动编号并联动，公式需要居中并在右侧编号，表格需要制成三线表，图、表、公式的编号还要能够随内容增删自动更新。依靠人工逐处维护这些编号既低效又容易出错，自动化生成成为自然的选择。')));
c.push(bodyP(RT('既有自动化方案存在三类典型问题：')));
c.push(bodyP(RT('（1）文本替换式修改无法触及样式层，标题编号、题注格式只能靠人工刷格式；（2）图片与题注缺少绑定机制，增删图后编号容易错位；（3）公式多依赖截图或文本近似，既不满足可编辑要求，也无法参与交叉引用。')));
c.push(bodyP(RT('各类问题的分级归纳见') + ref('_Ref_Tab11', '表1.1') + RT('，其中 L1 类的信息一致性问题是人工审校中最耗时、也最容易遗漏的部分。')));
c.push(caption('表', '1', '表', '1', '文档问题的四级分级体系', '_Ref_Tab11'));
c.push(threeLine([1500, 2600, 4606], ['级别', '含义', '典型示例'], [
  ['L0', '段落结构错误', '标题体例不统一、结论与问题错位'],
  ['L1', '信息错误或前后不一致', '汇总数量与分项清单不符'],
  ['L2', '语病', '搭配不当、句式杂糅'],
  ['L3', '错别字与格式', '叠字、半角标点混入中文'],
]));
c.push(heading(2, '研究目标'));
c.push(bodyP(RT('本文的目标是构建一套以 Office Open XML 底层标记为核心的文档生成与核验方法，使标题、图、表、公式的编号全部由域驱动，并给出可复用的验收标准。核验方法的核心设计见第 ') + fld(' REF _Ref_Sec21 \\r \\h ', '2.1') + RT(' 节。')));

// 第2章
c.push(heading(1, '核验方法与效果度量'));
c.push(heading(2, '核查管线与问题分级', '_Ref_Sec21'));
c.push(heading(3, '双视角审查'));
c.push(bodyP(RT('审校阶段由两组相互独立的视角并行出具问题清单：一组负责段落结构与信息一致性，另一组负责语病与错别字格式。两组结论交叉比对后统一去重定级，避免单一视角的漏报与误报。')));
c.push(heading(3, '问题收敛趋势'));
c.push(bodyP(RT('在最近一次结题报告审校任务中，已修复问题数随轮次持续上升、遗留问题数同步下降，收敛过程如') + ref('_Ref_Fig21', '图2.1') + RT(' 所示。两条曲线在第 4 轮后趋于平稳，表明清单已基本收敛。')));
c.push(bodyP(IMG, '<w:pStyle w:val="Figure"/>'));
c.push(caption('图', '2', '图', '1', '一次审校任务中已修复与遗留问题的变化趋势（示意）', '_Ref_Fig21'));
c.push(heading(2, '效果度量'));
c.push(bodyP(RT('修订质量以核验通过率度量。设核验项总数为 n') + RT('t') + RT('、其中通过数为 n') + RT('p') + RT('，则通过率 p 的定义如') + ref('_Ref_Eq21', '式（2.1）') + RT(' 所示。')));
c.push(eqPara(mr('p') + mr('=') + mfrac(msub(mr('n'), mr('t')), msub(mr('n'), mr('p'))) + mr('×100%'), '2', '1', '_Ref_Eq21'));
c.push(bodyP(RT('交付效率以人工耗时与智能体耗时之比衡量，如') + ref('_Ref_Eq22', '式（2.2）') + RT(' 所示，比值大于 1 时视为正收益。')));
c.push(eqPara(mr('η') + mr('=') + mfrac(msub(mr('T'), mup('manual')), msub(mr('T'), mup('agent'))), '2', '2', '_Ref_Eq22'));

// 第3章
c.push(heading(1, '实测结果与讨论'));
c.push(heading(2, '回归控制'));
c.push(bodyP(RT('修订可能引入回归。设被修改条目数为 n') + RT('mod') + RT('、其中引入回归 n') + RT('reg') + RT('，回归率 r 定义如') + ref('_Ref_Eq31', '式（3.1）') + RT(' 所示。本次任务共落地 205 处修订，经逐域核验全部可正常显示与接受，回归率收敛于零。')));
c.push(eqPara(mr('r') + mr('=') + mr('(1−') + mfrac(msub(mr('n'), mup('reg')), msub(mr('n'), mup('mod'))) + mr(')×100%'), '3', '1', '_Ref_Eq31'));
c.push(heading(2, '可用性指标'));
c.push(bodyP(RT('除文本质量外，交付包本身的可用性同样量化考核，各项指标的目标值与实测值见') + ref('_Ref_Tab21', '表3.1') + RT('。')));
c.push(caption('表', '2', '表', '1', '可用性指标的目标值与实测效果', '_Ref_Tab21'));
c.push(threeLine([3400, 2500, 2500], ['指标', '目标值', '实测值'], [
  ['修订可正常显示与接受', '100%', '100%'],
  ['交叉引用域解析正确率', '100%', '100%'],
  ['打开无需修复', '是', '是'],
]));

// 第4章
c.push(heading(1, '总结'));
c.push(bodyP(RT('本文以自我介绍为素材验证了学术排版要素的自动化落地：多级标题编号联动、三线表、居中编号公式与全量交叉引用均由底层标记直接驱动，配合逐域核验的验收管线，实现了"生成即可交付"。后续将把该方法扩展到期刊双栏模板与长文档的分节页码场景。')));

export const doc = {
  title: '学术排版要素示例（华中科技大学博士学位论文模板底版）',
  body: c.join('\n'),
  media: [{ name: 'media/image1.png', data: makeDemoChart() }],
};
