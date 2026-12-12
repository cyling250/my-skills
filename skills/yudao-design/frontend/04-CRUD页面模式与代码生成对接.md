# 04 CRUD 页面模式与代码生成器对接（yudao-ui-admin-vue3 复现级设计）

> 前置：frontend/01 已给出 CRUD 页面骨架（index.vue/XxxForm.vue 逐行），本章写"模式层"——代码生成器生成的前端代码长什么样、如何挂菜单/路由、按钮权限在 CRUD 页的落地、Excel 导入导出交互、表单校验规范。
> 证据：前端路径相对 `yudao-ui-admin-vue3/`；后端模板相对 `yudao-boot-mini/yudao-module-infra/src/main/resources/codegen/`（下称 `<模板>`）。

## 1. 代码生成器（infra codegen）总体机制

- 管理入口页面：`src/views/infra/codegen/index.vue`（代码生成列表）+ `EditTable.vue`（编辑生成配置：字段/表单/查询列勾选）、`ImportTable.vue`（从数据源导入选表）、`components/BasicInfoForm.vue`、`ColumInfoForm.vue`、`GenerateInfoForm.vue`（生成信息：模板类型/前端类型/上级菜单等）；`PreviewCode.vue`（预览）与 index.vue/EditTable.vue 同级，位于 codegen 根目录。
- 前端 API：`src/api/infra/codegen/index.ts`，关键接口（实测摘录）：

```ts
// 预览生成代码
export const previewCodegen = (id: number) => {
  return request.get({ url: '/infra/codegen/preview?tableId=' + id })
}
// 下载生成代码
export const downloadCodegen = (id: number) => {
  return request.download({ url: '/infra/codegen/download?tableId=' + id })
}
// 基于数据库的表结构，创建代码生成器的表定义
export const createCodegenList = (data) => {
  return request.post({ url: '/infra/codegen/create-list', data })
}
// 同步表定义：export const syncCodegenFromDB = (id) => request.put({ url: '/infra/codegen/sync-from-db?tableId=' + id })
```

- 预览交互（`PreviewCode.vue`）：调 `previewCodegen(id)` 返回 `{ code: 文件路径, content: 文件内容 }[]`，前端用 `handleTree2(file, 'id', 'parentId', 'children', '/')`（`src/utils/tree.ts:284`）把路径数组拼成文件树展示在左侧 el-tree，右侧 el-tabs + 代码高亮逐文件预览。

## 2. 生成的前端代码长什么样、放在哪

### 2.1 后端模板目录（`<模板>/vue3/`，即"前端类型=Vue3 Element Plus 标准模板"时）

```
<模板>/vue3/
├── api/api.ts.vm                      # 生成 src/api/<模块>/<业务>/index.ts
└── views/
    ├── index.vue.vm                   # 生成 src/views/<模块>/<业务>/index.vue（列表页）
    ├── form.vue.vm                    # 生成 src/views/<模块>/<业务>/<业务>Form.vue（弹窗表单）
    ├── import.vue.vm                  # 生成 <业务>ImportForm.vue（Excel 导入弹窗，模板类型含导入时）
    └── components/
        ├── form_sub_normal.vue.vm     # 主子表（普通）：子表表单
        ├── form_sub_inner.vue.vm      # 主子表（内嵌）
        ├── form_sub_erp.vue.vm        # 主子表（ERP 风格）
        ├── list_sub_*.vue.vm          # 子表列表模板仅两种：list_sub_erp / list_sub_inner（普通主子表 normal 无对应 list 模板）
```

另有 `vue/`（Vue2 element-ui 旧模板）、`java/`（controller/vo/dal/service/test）、`sql/sql.vm`（菜单 SQL，见 §2.3）。模板类型由 `GenerateInfoForm.vue` 里选择的 `templateType` 决定（字典 `INFRA_CODEGEN_TEMPLATE_TYPE`，`src/utils/dict.ts` DICT_TYPE 枚举可见）。

### 2.2 生成代码的形态（api.ts.vm 实测摘录）

生成的 `index.ts` 顶部 `import request from '@/config/axios'`，`baseURL = "/${table.moduleName}/${simpleClassName_strikeCase}"`（如 `/system/post`）；VO interface 按列元数据生成（long→`number`、date→`string | Dayjs`、集合字段→`codegenHelper.getCollectionTsType`）。**注意：生成代码用的是 `XxxApi` 对象字面量风格，与手写 `system/post` 的具名函数风格（frontend/01 §1）不同**（模板实测摘录）：

```velocity
// ${table.classComment} API
export const ${simpleClassName}Api = {
  // 查询${table.classComment}分页（templateType=2 树表时换 get...List + /list）
  get${simpleClassName}Page: async (params: any) => {
    return await request.get({ url: `${baseURL}/page`, params })
  },
  get${simpleClassName}: async (id: number) => {
    return await request.get({ url: `${baseURL}/get?id=` + id })
  },
  create${simpleClassName}: async (data: ${simpleClassName}) => {
    return await request.post({ url: `${baseURL}/create`, data })
  },
  update${simpleClassName}: async (data: ${simpleClassName}) => { /* PUT /update */ },
  delete${simpleClassName}: async (id: number) => { /* DELETE /delete?id= */ },
  delete${simpleClassName}List: async (ids: number[]) => { /* $deleteBatchEnable 时生成 /delete-list */ },
  export${simpleClassName}: async (params) => { /* request.download /export-excel */ },
#if ($importEnable)
  import${simpleClassName}Template: async () => { /* download /get-import-template */ },
  import${simpleClassName}: async (data: FormData) => {
    return await request.upload({ url: `${baseURL}/import`, data })
  },
#end
}
```

（`request.upload` 是 `src/config/axios/index.ts` 提供的 FormData 上传方法；主子表时模板在对象尾部追加"子表 API"段。）生成的 `index.vue.vm` 页面结构与 frontend/01 §3 骨架同构（搜索+表格+分页+Dialog+导出），但调用写法是 `${simpleClassName}Api.get${simpleClassName}Page(...)`。

**复现结论：页面结构 = 复现 codegen vue3 模板输出；API 组织风格需二选一并保持自洽（存量手写代码是函数风格，新模板是对象风格）。**

### 2.3 路由/菜单如何挂

生成产物**不含前端路由文件改动**——本项目是动态路由（frontend/03），新页面靠**后端菜单数据**挂载：

1. `sql/sql.vm` 生成 `system_menu` INSERT（实测模板字段：`name, permission, type, sort, parent_id, path, icon, component, status[, component_name]`）：一条菜单（type=2，`component` 填 `模块/业务/index`、`component_name` 填组件 name，经 `@parentId` 变量挂上级）+ 按钮批量 INSERT（type=3，`${permissionPrefix}:${functionOps}`，即 query/create/update/delete/export 按生成配置勾选）。执行 SQL 或在"菜单管理"页手工录入。
2. 用户重新登录后，`get-permission-info` 返回含新菜单（契约见 frontend/06 §4.12.2），`routerHelper.ts` 把 `component` 字符串映射到 `src/views/...` 的动态 import，路由生效（机制见 frontend/03）。
3. 生成代码的 `defineOptions({ name })` 与菜单 `componentName` 一致，keepAlive 才能命中。

## 3. 按钮权限 v-hasPermi 在 CRUD 页的落地

- 指令实现：`src/directives/permission/hasPermi.ts`（机制详解见 frontend/03 §权限指令）。判定数据源是登录时返回的 `permissions` 数组（frontend/06 §4.12.2），含 `*:*:*` 通配（super_admin）。
- CRUD 页固定落点（frontend/01 §3 骨架已体现，此处归纳权限标识模式）：

| 位置 | 指令 | 标识模式 |
|---|---|---|
| 列表页"新增"按钮 | `v-hasPermi` | `<模块>:<业务>:create` |
| "修改"（行内 link 按钮） | `v-hasPermi` | `...:update` |
| "删除"（行内 + 批量删除） | `v-hasPermi` | `...:delete` |
| "导出" | `v-hasPermi` | `...:export` |
| 查询接口（页面本身可见性） | 不用指令 | 由菜单挂载控制；`...:query` 仅作菜单权限标识 |

- 函数式判断（在 js 逻辑里控制）用 `checkPermi(['system:post:create'])`（`src/utils/permission.ts`）；组件式包裹用 `src/components/Permission/`（frontend/05 §2）。三种形态覆盖同一份 permissions 数据。

## 4. Excel 导入导出交互

### 4.1 导出（手写页标准三步）

frontend/01 §3.2 已给全文：`message.exportConfirm()` 二次确认 → `PostApi.exportPost(queryParams)`（`request.download` 拿 blob）→ `download.excel(data, '岗位列表.xls')` 落盘。`download` 对象（`src/utils/download.ts`）提供 `file/excel/word/zip/html/markdown/json/pptx/pdf/image` 方法，内部统一走 Blob + `URL.createObjectURL` + `<a download>`。

### 4.2 导入：通用组件 ExcelImportForm（`src/components/ExcelImportForm/index.vue`）

单文件通用弹窗（无 src 子目录），关键设计（实测摘录）：

- props：`action`（接口前缀，如 `/erp/product/product`）、`title`、`businessName`、`templateFileName`、`showUpdateSupport`、`mode: 'names' | 'rows'`（基础资料导入 / 单据明细解析回填两用）。
- 上传目标：`uploadAction = VITE_BASE_URL + VITE_API_URL + action + '/import' + '?updateSupport=' + updateSupport`——**el-upload 直传后端**（不走 request 封装），所以提交前手工注入请求头：

```ts
uploadHeaders.value = {
  Authorization: 'Bearer ' + getAccessToken(),
  'tenant-id': getTenantId()
}
```

- `:auto-upload="false"` + `:limit="1"` + `accept=".xlsx, .xls"` + drag；"确定"按钮先校验 fileList 非空再 `uploadRef.value.submit()`。
- 成功回调 `submitFormSuccess` 按 mode 分支：
  - `names`（基础资料）：后端返回 `{ createNames, updateNames, failureNames }`，拼成"上传成功数量：N;< 每个名字 >…"文本 `message.alert`；
  - `rows`（单据明细）：返回 `{ rows, failureNames }`，提示解析结果并 `emits('success', rows)` 把明细行回填给父组件表单。
- 模板下载：点击"下载模板"→ `request.download({ url: action + '/get-import-template' })` + `download.excel(res, templateFileName)`。
- 使用方式：页面里放 `<ExcelImportForm ref="importRef" :action="'/xxx/yyy'" @success="getList" />`，按钮 `importRef.value.open()`。旧式页面（如 `src/views/system/user/UserImportForm.vue`）是各自独立实现的同构弹窗，可作对照。

## 5. 表单校验规范（src/utils/formRules.ts）

- 该文件极简（全文实测仅 5 行）：

```ts
// 必填项：提示文案在校验时按当前语言取值，不刷新页面切换语言后同样生效
export const required = {
  required: true,
  message: () => useI18n().t('common.required')
}
```

- 已通过 vite AutoImport 登记（frontend/00 §5.2：`'@/utils/formRules': ['required']`），页面里**免 import** 直接用：

```ts
const formRules = reactive({
  name: [required],
  sort: [required]
})
```

- 但注意双轨并存：手写页面更多用内联中文文案（frontend/01 §3.3 的 `formRules`：`[{ required: true, message: '岗位标题不能为空', trigger: 'blur' }]`）；`required` 主要用于希望文案随 i18n 切换的页面。复现建议：核心表单给内联文案（可读性好），公共组件/多语言页面用 `required`。
- 提交前校验统一走 `await formRef.value.validate()`（frontend/01 §3.3 submitForm）。
- 其他校验工具：`src/hooks/web/useValidator.ts`（返回带校验器组合的辅助）——**具体导出内容未核实**，使用前读源码。

## 6. 复现核对清单

1. 后端三件套（表→codegen 配置→生成）不在本章展开，前端只消费 `preview/download` 两个接口。
2. 生成代码落位：`src/api/<模块>/<业务>/index.ts` + `src/views/<模块>/<业务>/{index.vue, <业务>Form.vue}`；不放行就检查菜单 SQL 是否执行、用户是否重新登录。
3. 每个写按钮挂 v-hasPermi，标识与菜单按钮 permission 严格一致。
4. 导出=download+download.excel；导入=ExcelImportForm 直传 + get-import-template。
5. 校验=内联 rules 或全局 `required`，提交前 validate。
