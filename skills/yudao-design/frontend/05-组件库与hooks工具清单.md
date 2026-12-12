# 05 组件库、hooks/工具清单与布局系统（yudao-ui-admin-vue3 复现级设计）

> 本章目标：盘点 `src/components`（全局组件）、`src/hooks`、`src/utils`、全局样式与主题机制、`src/layout` 布局结构，为复现者提供"该用哪个现成件"的索引。
> 证据约定：每条附源码路径；条目描述基于对源码文件的直接阅读，未逐行读完的组件如实标注。

## 1. 组件注册机制（为什么模板里不用 import）

- 全局组件入口 `src/components/index.ts`：`setupGlobCom(app)` 把少量核心组件 `app.component` 全局注册（frontend/00 §5.2 引用的 `main.ts:12`）。
- 其余靠 `unplugin-vue-components` 自动按需注册（`build/vite/index.ts` 的 `Components({...})`），dts 生成 `src/types/auto-components.d.ts`。模板写 `<ContentWrap>`、`<dict-tag>`、`<Pagination>` 均免 import。

## 2. src/components 重点组件清单

以下路径均在 `src/components/` 下。props 只列关键项；标注（实测）的表示直接读过源码。

### 2.1 布局容器类

- **ContentWrap**（`ContentWrap/src/ContentWrap.vue`，实测）：列表页外层白色卡片容器。props：`title`、`message`、`bodyStyle`（默认 `{ padding:'10px', overflow:'hidden' }`）。每个 CRUD 页面用两个（搜索栏一个、表格一个），见 frontend/01 §3.1。
- **Dialog**（`Dialog/src/Dialog.vue`，实测）：对 ElDialog 的封装，CRUD 表单弹窗标准外壳。props：`modelValue`、`title`、`fullscreen`（默认 true，显示全屏切换按钮）、`defaultFullscreen`、`width`（不传走 EP 默认 50%）、`scroll`+`maxHeight`（内容区限高滚动）、`loading`、`closeOnClickModal`（默认 **false**，防误触关闭）；默认垂直居中（自动补 `align-center`）。另有 `ResizeDialog.vue`（可拖拽调宽）。
- **IFrame**（`IFrame/`）：内嵌第三方页面容器（动态路由 component 为链接地址时使用，frontend/03）。

### 2.2 数据展示类

- **DictTag**（`DictTag/src/DictTag.vue`，实测）：字典值渲染为彩色 el-tag。props：`type`（字典 type 字符串）、`value`（String/Number/Boolean/Array）、`separator`（字符串分隔拆分，默认 `,`）、`gutter`。内部 `getDictOptions(type)` 取项、`isHexColor` 判断自定义色。用法 `<dict-tag :type="DICT_TYPE.COMMON_STATUS" :value="row.status" />`。
- **Table**（`Table/src/Table.vue` + `types.ts` + `helper.ts`）：声明式封装 el-table（columns 数组驱动，支持自定义 slot/渲染函数）；配套 `TableSelectForm.vue`（表格形态选择器）。CRUD 页多数直接用原生 el-table，Table 组件用于列动态场景。**各 prop 细节未核实**（未逐行读）。
- **Descriptions**（`Descriptions/src/`）：基于 el-descriptions 的详情描述封装，常与 detail 弹窗配合。**props 未核实**。
- **Echart**（`Echart/src/Echart.vue`，实测）：echarts 6 封装。props（withDefaults 类型声明）：`options: EChartsOption`、`width`（默认 '100%'）、`height`（默认 300）、`notMerge`（默认 true）；自动跟随暗色模式注入 `darkMode`（浅拷贝 options 不改入参）；自带 resize 监听。
- **Highlight**（`Highlight/`）：关键词高亮文本组件。**props 未核实**。

### 2.3 表单输入类

- **UploadFile**（`UploadFile/src/UploadFile.vue`，实测关键项）：文件上传。props 含 `modelValue`（v-model 值）、`limit`（>1 时 multiple）、`fileSize`、`fileType`、`disabled`；提示"大小不超过 XMB / 格式为…"；配套 `UploadImg.vue`（单图）、`UploadImgs.vue`（多图）、`useUpload.ts`（上传地址/头封装，`VITE_UPLOAD_TYPE=server|client` 分流，frontend/00 §4.3）。
- **Editor**（`Editor/src/`）：wangEditor-next 富文本封装（v-model 值）。**props 细节未核实**。
- **InputPassword**（`InputPassword/`）：带强度提示的密码输入（依赖 @zxcvbn-ts/core）。**props 未核实**。
- **Crontab**（`Crontab/src/Crontab.vue`）：cron 表达式可视化生成器（infra 定时任务页用），配 `src/utils/cron.ts` 解析。**props 未核实**。
- **FormCreate**（`FormCreate/src/`）：@form-create/element-ui 动态表单运行器 + @form-create/designer 设计器封装（infra 表单管理、BPM 表单用）；初始化在 `src/plugins/formCreate`，工具在 `src/utils/formCreate.ts`。**props 未核实**。
- **Verifition**（`Verifition/src/Verify.vue` + `Verify/VerifySlide.vue`）：aj-captcha 滑动验证码弹窗（登录页用，frontend/02 §3.6.4 的透传机制配合）。
- **DeptSelectForm**（`DeptSelectForm/index.vue`，实测关键项）：部门选择弹窗，props 含 `multiple`（单选时限制至多一个，index.vue:92）；用于表单里选部门。
- **UserSelectForm**（`UserSelectForm/index.vue`）：用户选择弹窗（同构设计）。**props 细节未核实**。
- **ColorInput / InputWithColor / OpiumSlider 类**：`ColorInput`、`InputWithColor` 为颜色选择输入（主题设置用）。**props 未核实**。

### 2.4 功能辅助类

- **Icon**（`Icon/src/Icon.vue`，实测）：图标统一入口。props：`icon`（iconify 名如 `ep:plus`，`svg-icon:` 前缀走本地 svg，`vi-` 前缀会被剥掉一次）、`color`、`size`（默认 16，数字按 px）、`svgClass`、`hoverColor`。内部基于 @iconify/vue；离线图标集经 `src/plugins/svgIcon` + `build/vite/offlineIcons.ts` 校验可用性。
- **Pagination**（`Pagination/index.vue`）：分页组件，`v-model:page`/`v-model:limit` 双向绑 pageNo/pageSize，`@pagination` 回调刷新（frontend/01 §3.1 用法）。**其余 props 未核实**。
- **Permission**（`Permission/src/`）：组件式权限包裹（`<Permission hasPermi=[...]>`），与指令/函数同源（frontend/04 §3）。**props 未核实**。
- **ExcelImportForm**（`ExcelImportForm/index.vue`）：见 frontend/04 §4.2（props 全列表）。
- **ConfigGlobal**（`ConfigGlobal/src/ConfigGlobal.vue`，实测）：全局配置 provide（尺寸、语言、主题初始化）。`onMounted` 调 `appStore.setCssVarTheme()` 把主题色写入 CSS 变量；监听窗口宽度 <768 切移动端并收起菜单。App 根部挂载。
- **DocAlert**（`DocAlert/`）：文档提示条（`VITE_APP_DOCALERT_ENABLE` 开关，frontend/00 §4.2）。
- **其余**（用途按目录名与依赖可判断，均**未逐行核实**）：AppLinkInput、Backtop、Card、CountTo、Cropper（cropperjs 裁剪）、DiyEditor（商城装修）、Draggable、Error、FilePreview、ImageViewer、JsonEditor、MagicCubeEditor、Map（百度地图，VITE_BAIDU_MAP_KEY）、MarkdownEditor/MarkdownView、OperateLogV2（操作日志对比展示）、Qrcode、RouterSearch（路由搜索快捷面板）、ShortcutDateRangePicker、SimpleProcessDesignerV2（BPM 简单流程设计器）、Sticky、SummaryCard、TableColumnSetting（表格列设置）、Tooltip、Tree（树组件）、VerticalButtonGroup、VideoPlayer（video.js/xgplayer）、bpmnProcessDesigner（BPMN 设计器）。

## 3. src/hooks 清单（`src/hooks/web/`，除注明外均在 web/ 下）

| hook | 用途（实测/摘要） |
|---|---|
| `useCache.ts` | web-storage-cache 封装 + CACHE_KEY 常量，frontend/02 §3.1.1 |
| `useMessage.ts` | ElMessage/ElMessageBox/ElNotification 统一封装：`success/error/info/warning/alert/alertError/confirm/delConfirm/exportConfirm/notify*` 等；`confirm` 返回 Promise（reject 即取消）。**已逐行读前 60 行** |
| `useI18n.ts` | vue-i18n 包装（AutoImport 登记） |
| `useTable.ts` | 表格页状态封装（AutoImport 登记）；CRUD 手写页多数不用它而用 frontend/01 骨架模式，**内部实现未核实** |
| `useCrud.ts` | CRUD 辅助（存根性质的可能性大），**未核实** |
| `useDesign.ts` | BEM 前缀 `getPrefixCls('xxx')` → `v-xxx`（命名空间 `$namespace: v`，src/styles/variables.scss） |
| `useValidator.ts` | 表单校验辅助，**未核实**（frontend/04 §5 已声明） |
| `useWatermark.ts` | 水印 |
| `useTagsView.ts` | 标签页栏辅助 |
| `useLocale.ts` / `useTitle.ts` / `useNow.ts` / `useTimeAgo.ts` / `useNProgress.ts` / `usePageLoading.ts` / `useClipboard.ts` / `useConfigGlobal.ts` / `useEmitt.ts` / `useIcon.ts` | 命名即用途；细节未逐一核实 |

`@vueuse/core` 14.4.0 直接按官方用法使用，如 ConfigGlobal 里的 `useWindowSize()`（实测）、布局里的响应式断点。项目约定：优先自写 `src/hooks/web/*`，通用场景直接 import @vueuse。

## 4. src/utils 常用工具清单（一行一条）

| 文件 | 职责 |
|---|---|
| `dict.ts` | 字典 API + DICT_TYPE 枚举，frontend/01 §4（实测） |
| `auth.ts` | token/租户缓存存取，frontend/02 §3.1.3 |
| `download.ts` | Blob 下载（excel/word/zip/pdf/image…），frontend/04 §4.1（实测） |
| `formatTime.ts` | `dateFormatter` 等表格时间格式化（frontend/01 §3.1 用到） |
| `tree.ts` | `handleTree`（:226）/`handleTree2`（:284）列表转树（菜单/部门/代码预览文件树） |
| `constants.ts` | 枚举常量（如 `CommonStatusEnum.ENABLE`、`SystemUserSexEnum`，:70 实测） |
| `permission.ts` | `checkPermi/checkRole` 函数式权限（frontend/04 §3） |
| `formRules.ts` | 全局 `required` 规则，frontend/04 §5（实测全文） |
| `color.ts` | `isHexColor` 等（DictTag 用到） |
| `is.ts` | isNumber/isString/isArray 等类型判断 |
| `routerHelper.ts` | 后端菜单→路由转换，frontend/03 |
| `encrypt.ts` / `jsencrypt.ts` | API 整包加解密 / RSA（jsencrypt 为遗留死代码，frontend/02 §3.0） |
| `cron.ts` | cron 解析（Crontab 组件配用） |
| `layout.ts` | 布局模式工具：`getLayoutRenderMode/normalizeLayout`（ConfigGlobal、Layout.vue 实测引用） |
| `dateUtil.ts` / `id.ts` / `url.ts` / `file.ts` / `filt.ts` / `formatter.ts` / `index.ts`（含 `setCssVar`）/ `Logger.ts` / `page.ts` / `routeParams.ts` / `routeTitle.ts` / `social.ts` / `propTypes.ts` / `tsxHelper.ts` / `formCreate.ts` | 命名即用途；**未逐一核实** |

## 5. 全局样式与主题

### 5.1 样式文件（`src/styles/`，实测清单）

- `variables.scss`：SCSS 变量总入口——`$namespace: v`、`$elNamespace: el`（Element Plus 类名前缀）等；vite.config.ts 对全部源文件自动 `@use ... as *` 注入（frontend/00 §5.1），**任何 scss/vue 里可直接用变量**。
- `var.css`：CSS 自定义属性（`--top-header-hover-color`、`--transition-time-02` 等布局/主题变量，uno.config.ts 与组件引用它们）。
- `index.scss`：全局基础样式；`global.module.scss`：CSS Modules 专用。
- 命名空间后果：项目自产类名是 `v-content-wrap`、`v-layout` 这类前缀（useDesign 的 prefixCls）。

### 5.2 UnoCSS（`uno.config.ts`，实测头部）

- `presetUno` + `transformerVariantGroup`（支持 `hover:(bg-gray-4 text-white)` 分组写法）。
- `rules` 里自定义了 `header-action` 等项目专用规则（顶栏操作项悬停样式，内部引用 CSS 变量与 dark 选择器）。
- 页面大量使用原子类：frontend/01 骨架里的 `-mb-15px`、`!w-240px`、`mr-5px` 即 UnoCSS 语法（`!` 重要前缀、负值、任意值）。

### 5.3 主题机制（实测链路）

`ConfigGlobal.vue` onMounted → `appStore.setCssVarTheme()`（`src/store/modules/app.ts`）→ 按 `theme.elColorPrimary` 等调用 `setCssVar('--el-color-primary', ...)`（`src/utils/index.ts`）→ 覆盖 Element Plus CSS 变量。主题对象 `ThemeTypes`（`src/types/theme`）持久化在 wsCache 的 `CACHE_KEY.THEME`（app.ts:179、446 实测），布局设置抽屉（`src/layout/components/Setting/`）负责改它。暗色模式由 Echart/uno `dark` 选择器分段适配。

## 6. 布局系统 src/layout

### 6.1 结构（实测）

```
src/layout/
├── Layout.vue                  # 布局壳（tsx defineComponent）
└── components/
    ├── useRenderLayout.tsx     # 四种布局的渲染函数（renderClassic/renderTopLeft/renderTop/renderCutMenu）
    ├── ToolHeader.vue          # 顶栏
    ├── Menu/ TabMenu/ Breadcrumb/ Logo/ Collapse/
    ├── TagsView/               # 标签页栏（配 store/modules/tagsView.ts）
    ├── Message/ UserInfo/ Screenfull/ SizeDropdown/ LocaleDropdown/ ThemeSwitch/
    ├── Setting/                # 全局设置抽屉（主题色/布局模式，§5.3）
    ├── TenantVisit/            # 访问租户切换（frontend/02 §3.2 第4步的 visit-tenant-id）
    ├── ContextMenu/ Footer/ AppView.vue/ LayoutSwitcher/
```

### 6.2 布局模式机制（Layout.vue 实测摘录）

```tsx
const { renderClassic, renderTopLeft, renderTop, renderCutMenu } = useRenderLayout()
switch (getLayoutRenderMode(unref(layout))) {   // layout 来自 appStore.getLayout
  case 'classic':  return renderClassic()   // 左侧菜单（默认）
  case 'topLeft':  return renderTopLeft()   // 顶部+左侧双菜单
  case 'top':      return renderTop()       // 纯顶部菜单
  case 'cutMenu':  return renderCutMenu()   // 切割菜单
}
```

- 模式存 appStore（持久化），运行时可切换（Setting 抽屉 / LayoutSwitcher）；`normalizeLayout`（`src/utils/layout.ts`）做合法值归一。
- 移动端：ConfigGlobal 监听宽度 <768 置 `appStore.mobile`，Layout.vue 渲染遮罩按钮（aria-label，点击收起菜单）。
- **如实声明**：任务提示中的 "ClassicLookAndFeel" 在当前克隆的 `src/` 全树检索**无命中**——该命名未核实存在于本仓库；实际机制即上述四种 render 模式。若指其他版本的实现，需另行核对。

### 6.3 与动态路由的关系

Layout 是静态路由的父组件（frontend/03 §3.7）；后端菜单只决定"Layout 内部渲染哪个 view"，布局本身不随菜单变化。菜单渲染组件为 `layout/components/Menu/`，数据源 permissionStore（frontend/03）。

---
