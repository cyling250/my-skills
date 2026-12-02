// 创建时间：2026-12-02 23:30；更新：2026-12-02 23:55（v2：加 clearSelection、下载 saveAs 直存、剪贴板劫持免弹框路线）
// 用途：知网（CNKI）高级检索→批量选择→自定义导出 的浏览器爬虫步骤库（2026-12-02 实地验证）。
//       由 browser-use 的 mcp__node_repl__js 调用：先按 control-browser 技能 bootstrap，
//       `const C = await import(pathToFileURL('C:/Users/35160/.zcode/skills/academic-search/scripts/cnki-crawler.mjs').href)`，
//       传入已绑定 tab 调用各步骤。所有步骤内置 800–2500ms 随机延迟模拟人操作；验证码一律交用户。
// 纪律：只做页面可见操作；不做高频批量抓取；翻页/检索间隔保持自然。

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const rnd = (a, b) => a + Math.floor(Math.random() * (b - a));
export const humanPause = async () => sleep(rnd(800, 2500));

// 通用按钮点击：知网大量按钮是无 href 锚点（role=link 匹配后常不可点击），
// 一律按可见文本取实时坐标后 cua 点击。
export async function clickByText(tab, text) {
  const pos = await tab.playwright.evaluate((t) => {
    const vis = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
    const el = [...document.querySelectorAll('a, button, span, div, li, input')]
      .find((el) => (el.innerText || el.value || '').trim() === t && vis(el));
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) };
  }, text);
  if (!pos) throw new Error('按钮不可见: ' + text);
  await tab.cua.click({ x: pos.x, y: pos.y });
  return pos;
}

const ADV_URL = 'https://kns.cnki.net/kns8s/AdvSearch?classid=WD0FTY92&language=CHS';

// 验证码可见性检测：知网把验证组件常驻藏在屏幕外（rect.y≈-1000000）且祖先 opacity=0——
// 纯文本或纯尺寸匹配必误报。只有"落在视口内＋祖先链无隐藏"才算真弹出。
export async function captchaVisible(tab) {
  return tab.playwright.evaluate(() => {
    const vw = window.innerWidth, vh = window.innerHeight;
    const chainHidden = (el) => {
      let p = el;
      for (let i = 0; i < 8 && p; i++) {
        const s = getComputedStyle(p);
        if (s.display === 'none' || s.visibility === 'hidden' || parseFloat(s.opacity) < 0.05) return true;
        p = p.parentElement;
      }
      return false;
    };
    for (const el of document.querySelectorAll('div, span, p, h1, h2, h3')) {
      const t = el.innerText || '';
      if (!t.includes('拖动下方拼图') && !t.includes('安全验证')) continue;
      if (el.children.length > 3) continue;
      const r = el.getBoundingClientRect();
      if (r.width > 60 && r.height > 18 && r.y >= 0 && r.y < vh && r.x >= 0 && r.x < vw && !chainHidden(el)) {
        return { visible: true, text: t.replace(/\s+/g, ' ').slice(0, 30) };
      }
    }
    return { visible: false };
  });
}

// 0) 打开高级检索（新标签）。若验证可见则抛出交用户。
export async function openAdvanced(browser) {
  const tab = await browser.tabs.new();
  await tab.goto(ADV_URL);
  await tab.playwright.waitForLoadState({ state: 'domcontentloaded' });
  await humanPause();
  const cap = await captchaVisible(tab);
  if (cap.visible) {
    throw new Error('CAPTCHA: 请用户在可见浏览器窗口完成滑块验证后重试');
  }
  return tab;
}

// 0b) 清空已选（结果页 a"清除"；已选为 0 时该链接隐藏——跳过而非报错）
export async function clearSelection(tab) {
  const link = tab.playwright.locator('a').filter({ hasText: '清除' }).filter({ visible: true }).first();
  if ((await link.count()) !== 1) return { cleared: false, reason: 'no visible 清除 (无已选)' };
  await link.click();
  await humanPause();
  return { cleared: true };
}

// 1) 主题检索：逐字输入（130–380ms/字）→ 点 input.btn-search（被浮层遮挡时回退框内回车）。
//    SPA 换视图 URL 不变，以"共找到"文本判断成功。
export async function searchBySubject(tab, term) {
  const box = tab.playwright.locator('input[type="text"]:not(.publishdate)').filter({ visible: true }).first();
  if ((await box.count()) !== 1) throw new Error('主题框定位失败');
  await box.click();
  await sleep(rnd(600, 1400));
  for (const ch of term) { await box.press(ch); await sleep(rnd(130, 380)); }
  await humanPause();
  let via = 'button';
  try {
    await tab.playwright.locator('input.btn-search').click({ timeoutMs: 2500 });
  } catch (e) {
    await box.press('Enter');
    via = 'enter';
  }
  await tab.playwright.waitForTimeout(5000);
  const ok = await tab.playwright.evaluate(() => /共找到/.test(document.body.innerText));
  if (!ok) throw new Error('检索未生效（未见"共找到"）');
  return { via };
}

// 2) 每页条数改 50：点 #perPageDiv .sort-default → 选项 a 文本精确匹配。
export async function setPerPage(tab, n = '50') {
  await tab.playwright.locator('#perPageDiv .sort-default').click();
  await humanPause();
  const opts = tab.playwright.locator('#perPageDiv a');
  const texts = await opts.allTextContents();
  for (let i = 0; i < texts.length; i++) {
    if (texts[i].trim() === String(n)) { await opts.nth(i).click(); await tab.playwright.waitForTimeout(3000); return true; }
  }
  throw new Error('每页条数选项未找到: ' + n);
}

// 3) 全选当前页。⚠️ 全选框翻页后保持勾选态：先读 checked，已勾则跳过，否则会"取消选择"。
export async function selectAllCurrentPage(tab) {
  const checked = await tab.playwright.evaluate(() => document.querySelector('#selectCheckAll1')?.checked ?? null);
  if (checked === true) return { skipped: true };
  await tab.playwright.locator('#selectCheckAll1').click();
  await humanPause();
  const counter = await tab.playwright.evaluate(() => {
    const el = document.querySelector('.checkcount');
    return el ? el.innerText.replace(/\s+/g, ' ').trim() : null;
  });
  return { skipped: false, counter };
}

// 4) 下一页（一次），等待列表刷新。
export async function nextPage(tab) {
  await tab.playwright.locator('a').filter({ hasText: '下一页' }).first().click();
  await tab.playwright.waitForTimeout(4000);
  return true;
}

// 5) 导出与分析 → 导出文献 → 自定义（菜单易缩回：坐标悬停后立即点子项）。
//    ⚠️ "自定义"必须精确文本匹配——子串匹配会误中"查新（自定义引文格式）"。
//    点完 自定义 后会弹出新页（文献管理中心，用户页）——调用方负责 combined 观察 + user.claimTab。
export async function exportCustom(tab) {
  const pos = await tab.playwright.evaluate(() => {
    const el = [...document.querySelectorAll('a, li')].find((el) => (el.innerText || '').trim() === '导出与分析' && el.getBoundingClientRect().width > 0);
    const r = el.getBoundingClientRect();
    return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) };
  });
  await tab.cua.move({ x: pos.x, y: pos.y });
  await sleep(rnd(1000, 2000));
  // 悬停"导出文献"并等二级菜单的"自定义"可见；菜单易缩回，最多重试 3 轮
  for (let round = 0; round < 3; round++) {
    const sub = await tab.playwright.evaluate(() => {
      const el = [...document.querySelectorAll('a, li')].find((el) => (el.innerText || '').trim() === '导出文献' && el.getBoundingClientRect().width > 0);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) };
    });
    if (!sub) { await tab.cua.move({ x: pos.x, y: pos.y }); await sleep(rnd(1200, 2200)); continue; }
    await tab.cua.move({ x: sub.x, y: sub.y });
    await sleep(rnd(700, 1400));
    const custom = await tab.playwright.evaluate(() => {
      const els = [...document.querySelectorAll('a, li')].filter((el) => (el.innerText || '').trim() === '自定义' && el.getBoundingClientRect().width > 0);
      if (!els.length) return null;
      const r = els[els.length - 1].getBoundingClientRect();
      return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) };
    });
    if (custom) { await tab.cua.click({ x: custom.x, y: custom.y }); await tab.playwright.waitForTimeout(3000); return true; }
    await tab.cua.move({ x: pos.x, y: pos.y });
    await sleep(rnd(1200, 2200));
  }
  throw new Error('导出菜单链未走通（二级菜单"自定义"未出现）');
}

// 6) 文献管理中心：左栏精确"自定义" → 字段全选（17 字段）。
//    ⚠️ 必须精确匹配"自定义"——子串匹配会误中"查新（自定义引文格式）"（另一套 8 字段）。
//    ⚠️ 已在自定义模式时跳过点击（重复点击可触发节点重排导致 actionability 超时）。
export async function manageCenterSetup(tab) {
  const headFn = () => {
    const vis = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
    return [...document.querySelectorAll('h1, h2, h3')].filter(vis).map((el) => (el.innerText || '').trim().slice(0, 20));
  };
  const heading0 = await tab.playwright.evaluate(headFn);
  if (!heading0.some((h) => h.startsWith('自定义'))) {
    const link = tab.playwright.getByRole('link', { name: '自定义', exact: true });
    if ((await link.count()) !== 1) throw new Error('侧栏"自定义"定位失败');
    await link.click();
    await tab.playwright.waitForTimeout(4000);
  }
  const heading = await tab.playwright.evaluate(headFn);
  if (!heading.some((h) => h.startsWith('自定义'))) throw new Error('未进入自定义字段模式（当前: ' + heading.join('/') + '）');
  // 全选钮用实时坐标＋cua 点击（role 匹配在部分渲染下不可点击）
  await clickByText(tab, '全选');
  await humanPause();
  return true;
}

// 7) 读预览题录：取含最多条记录的可见容器文本；预览每批约 20 条。
export async function readPreviewRecords(tab) {
  const text = await tab.playwright.evaluate(() => {
    const vis = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
    let best = '', bestCount = 0;
    for (const el of document.querySelectorAll('div, ul, ol, textarea, pre')) {
      if (!vis(el)) continue;
      const t = el.innerText || '';
      if (!/SrcDatabase-来源库\s*[：:]/.test(t)) continue;
      const c = (t.match(/SrcDatabase-来源库/g) || []).length;
      if (c > bestCount) { bestCount = c; best = t; }
    }
    return best;
  });
  return parseCustomExport(text);
}

// 7b) 免弹框取题录：劫持 navigator.clipboard.writeText 与 copy 事件 → 点"复制到剪贴板" → 从内存读文本。
export async function captureClipboardExport(tab) {
  await tab.playwright.evaluate(() => {
    window.__zkClipboard = null;
    if (!window.__zkCopyHook) {
      window.__zkCopyHook = true;
      document.addEventListener('copy', (e) => {
        try { window.__zkClipboard = e.clipboardData ? e.clipboardData.getData('text') : null; } catch (err) {}
      }, true);
    }
    if (navigator.clipboard && !navigator.clipboard.__zkPatched) {
      const orig = navigator.clipboard.writeText ? navigator.clipboard.writeText.bind(navigator.clipboard) : null;
      if (orig) navigator.clipboard.writeText = async (t) => { window.__zkClipboard = t; return orig(t); };
      navigator.clipboard.__zkPatched = true;
    }
  });
  await clickByText(tab, '复制到剪贴板');
  await tab.playwright.waitForTimeout(3000);
  const text = await tab.playwright.evaluate(() => window.__zkClipboard || '');
  return parseCustomExport(text || '');
}

// 8) 导出主路线（免对话框）：劫持 window.open 拦截 blob: 地址 → 页面内 fetch 全文 → 解析。
//    CNKI"导出"＝打开 blob: 临时页＋触发系统另存为对话框；拦在 open 这一步就既没有新标签也没有对话框。
//    返回全部已选条录（不限预览的 20 条）。
export async function exportViaBlob(tab) {
  const before = await tab.playwright.evaluate(() => {
    if (!URL.__zkPatched) {
      const orig = URL.createObjectURL.bind(URL);
      URL.createObjectURL = function (obj) {
        const u = orig(obj);
        window.__zkBlobUrls = window.__zkBlobUrls || [];
        window.__zkBlobUrls.push(u);
        try {
          window.__zkLastBlobObj = obj;
          if (obj && typeof obj.text === 'function') {
            obj.text().then((t) => { window.__zkBlobText = t; }).catch(() => {});
          }
        } catch (e) {}
        return u;
      };
      URL.__zkPatched = true;
    }
    if (window.open && !window.__zkOpenHook) {
      window.__zkOpenHook = true;
      window.__zkOpenedUrl = null;
      const orig = window.open.bind(window);
      window.open = function (u, t, f) {
        window.__zkOpenedUrl = u ? String(u) : null;
        return orig('', '_blank', 'noopener');
      };
    }
    window.__zkBlobText = null;
    return (window.__zkBlobUrls || []).length;
  });
  await clickByText(tab, '导出');
  // 轮询等 blob 文本落地（创建瞬间已就地读取），最多 8s
  let text = '';
  for (let i = 0; i < 16; i++) {
    await tab.playwright.waitForTimeout(500);
    text = await tab.playwright.evaluate(() => window.__zkBlobText || '');
    if (text) break;
  }
  // 读到即 revoke，让 CNKI 后续的下载流程拿到死地址自动取消（不弹另存为框）
  await tab.playwright.evaluate(() => {
    (window.__zkBlobUrls || []).slice(-3).forEach((u) => { try { URL.revokeObjectURL(u); } catch (e) {} });
  });
  if (!text || !/SrcDatabase-来源库/.test(text)) {
    throw new Error('blob 文本未捕获（textLen=' + text.length + '）——导出可能被验证门控或机制变更，回退 exportDownload 并请用户点保存');
  }
  return { text, records: parseCustomExport(text) };
}

// 8b) 导出下载（备选）：点"导出"等下载事件——会弹系统另存为对话框，需用户点保存。仅作兜底。
export async function exportDownload(tab, savePath) {
  const dlPromise = tab.playwright.waitForEvent('download', { timeoutMs: 30000 });
  await clickByText(tab, '导出');
  const dl = await dlPromise;
  const methods = Object.getOwnPropertyNames(Object.getPrototypeOf(dl) || {});
  if (savePath && typeof dl.saveAs === 'function') {
    await dl.saveAs(savePath);
    return { fired: true, saved: savePath, methods };
  }
  return { fired: true, saved: null, methods, note: '该后端下载会弹系统另存为对话框，优先使用 exportViaBlob' };
}

// 文本 → 题录数组（字段行 "Key: value"，"SrcDatabase-来源库" 起新条）
export function parseCustomExport(text) {
  const records = [];
  let cur = null;
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    const m = line.match(/^(SrcDatabase-来源库)\s*[：:]\s*(.*)$/);
    if (m) {
      if (cur && Object.keys(cur).length > 1) records.push(cur);
      cur = {};
    }
    if (cur) {
      const kv = line.match(/^([A-Za-z]+-[^\s:：]*)\s*[：:]\s*(.*)$/);
      if (kv) cur[kv[1]] = kv[2];
    }
  }
  if (cur && Object.keys(cur).length > 1) records.push(cur);
  return records;
}
