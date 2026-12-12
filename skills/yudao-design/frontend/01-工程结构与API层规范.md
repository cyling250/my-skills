# 01 工程结构与 API 层规范（yudao-ui-admin-vue3 复现级设计）

> 本章目标：复现 yudao 前端的 API 模块写法、views 页面组织规范，并给出一个完整 CRUD 列表页的代码骨架（真实源码摘录）。
> 证据约定：结论附仓库相对路径；代码摘自 `src/api/system/post/` 与 `src/views/system/post/`（岗位管理，最标准的最小 CRUD 范本）。

## 1. API 模块组织规范

### 1.1 目录与文件约定

- `src/api/` 按后端模块一级分目录：`system/`、`infra/`、`bpm/`、`pay/`、`mall/`、`member/`、`crm/`、`erp/`、`login/` 等（实测 `ls src/api`）。
- 每个业务一个子目录（如 `system/post/`），内含 `index.ts`（API 定义 + VO interface），复杂模块另拆 `types.ts`（如 `src/api/system/user/types.ts`、`src/api/login/types.ts`）。
- URL 前缀 `/admin-api` 由 axios 实例统一拼（见 [frontend/00](00-总览与技术栈.md) §4.3 与 [frontend/02](02-请求层与鉴权-401无感刷新.md) §3.2），API 文件里只写 `/system/post/page` 这类后段路径。

### 1.2 逐行讲解：src/api/system/post/index.ts（真实全文）

```ts
import request from '@/config/axios'          // 封装后的 request（get/post/put/delete/download），frontend/02 §3

export interface PostVO {                      // VO：直接用 interface 导出，字段可选性区分创建/返回
  id?: number                                  // 可选：新建时无 id
  name: string
  code: string
  sort: number
  status: number
  remark: string
  createTime?: Date
}

// 查询岗位列表（分页：PageParam 为全局类型 { pageNo, pageSize }，入参 params 走 query）
export const getPostPage = async (params: PageParam) => {
  return await request.get({ url: '/system/post/page', params })
}

// 获取岗位精简信息列表（下拉框用，不带分页）
export const getSimplePostList = async (): Promise<PostVO[]> => {
  return await request.get({ url: '/system/post/simple-list' })
}

// 查询岗位详情（id 拼在 query）
export const getPost = async (id: number) => {
  return await request.get({ url: '/system/post/get?id=' + id })
}

// 新增（POST + JSON body）
export const createPost = async (data: PostVO) => {
  return await request.post({ url: '/system/post/create', data })
}

// 修改（PUT + JSON body，data 带 id）
export const updatePost = async (data: PostVO) => {
  return await request.put({ url: '/system/post/update', data })
}

// 删除（DELETE，id 拼 query）
export const deletePost = async (id: number) => {
  return await request.delete({ url: '/system/post/delete?id=' + id })
}

// 批量删除（DELETE，ids 逗号拼接）
export const deletePostList = async (ids: number[]) => {
  return await request.delete({ url: '/system/post/delete-list', params: { ids: ids.join(',') } })
}

// 导出 Excel（download 方法 → blob，配 src/utils/download.ts 落盘）
export const exportPost = async (params) => {
  return await request.download({ url: '/system/post/export-excel', params })
}
```

### 1.3 写法规范提炼（复现必守）

1. **函数式导出**：每个接口一个具名 async 箭头函数，`export const`；页面以 `import * as PostApi from '@/api/system/post'` 整包引入、`PostApi.getPostPage(...)` 调用（见 §3.2 骨架）。
2. **返回值即 data**：`request.get/post/...` 内部已把 `CommonResult` 解包到 `data`（frontend/02 §3.3.2 第 11 步），API 函数直接返回业务数据，页面无需再判 code。
3. **REST 语义**：GET 详情/列表用 query；create/update 用 JSON body；delete 用 query；导出用 `request.download`。后端对应 controller 见 [frontend/06](06-前后端契约.md)。
4. **VO 约定**：普通模块 VO 直接写在 `index.ts` 顶部 export interface；字段命名与后端 RespVO/SaveReqVO 对齐；id 用 `?` 可选。`PageParam` 是全局类型（`types/` 下声明，分页参数 `{ pageNo, pageSize }`）。
5. **精简列表约定**：下拉/选择器场景后端提供 `simple-list` 接口，前端以 `getSimpleXxxList(): Promise<XxxVO[]>` 对应（如 `getSimplePostList`、`src/api/system/dept` 的精简部门列表）。

## 2. views 目录组织规范

### 2.1 目录结构

- `src/views/` 一级按模块：`system/`、`infra/`、`bpm/`、`mall/`、`Login/`（登录，大写开头）等。
- 一个业务页面一个子目录，标准构成（以 `src/views/system/post/` 实测）：

```
src/views/system/post/
├── index.vue        # 列表页（路由 component 指向它；搜索表单+表格+分页+入口按钮）
├── PostForm.vue     # 新增/修改弹窗（帕斯卡命名 XxxForm.vue）
└── components/      # 页面私有子组件目录（复杂页面才有，如 system/user/components/）
```

- `defineOptions({ name: 'SystemPost' })`：组件 name 与后端菜单的 `componentName` 对齐，供 keepAlive 复用（frontend/03 的动态路由按此匹配）。
- 弹窗组件约定：不写 `v-model` 控制显隐，而是 **`defineExpose({ open })` 供父组件调用 `formRef.value.open(type, id)`**，成功后 `emit('success')` 让列表刷新（§3.2/§3.3）。

## 3. 完整 CRUD 页面骨架（真实源码）

### 3.1 列表页 src/views/system/post/index.vue（template 摘录，232 行全文可读源码）

```vue
<template>
  <ContentWrap>
    <!-- 搜索工作栏 -->
    <el-form class="-mb-15px" :model="queryParams" ref="queryFormRef" :inline="true" label-width="68px">
      <el-form-item label="岗位名称" prop="name">
        <el-input v-model="queryParams.name" placeholder="请输入岗位名称" clearable
          class="!w-240px" @keyup.enter="handleQuery" />
      </el-form-item>
      <el-form-item label="状态" prop="status">
        <el-select v-model="queryParams.status" placeholder="请选择状态" clearable class="!w-240px">
          <el-option v-for="dict in getIntDictOptions(DICT_TYPE.COMMON_STATUS)"
            :key="dict.value" :label="dict.label" :value="dict.value" />
        </el-select>
      </el-form-item>
      <el-form-item>
        <el-button @click="handleQuery"><Icon icon="ep:search" class="mr-5px" /> 搜索</el-button>
        <el-button @click="resetQuery"><Icon icon="ep:refresh" class="mr-5px" /> 重置</el-button>
        <el-button type="primary" plain @click="openForm('create')"
          v-hasPermi="['system:post:create']">
          <Icon icon="ep:plus" class="mr-5px" /> 新增
        </el-button>
        <el-button type="success" plain @click="handleExport" :loading="exportLoading"
          v-hasPermi="['system:post:export']">
          <Icon icon="ep:download" class="mr-5px" /> 导出
        </el-button>
        <el-button type="danger" plain :disabled="checkedIds.length === 0" @click="handleDeleteBatch"
          v-hasPermi="['system:post:delete']">
          <Icon icon="ep:delete" class="mr-5px" /> 批量删除
        </el-button>
      </el-form-item>
    </el-form>
  </ContentWrap>

  <!-- 列表 -->
  <ContentWrap>
    <el-table v-loading="loading" :data="list" @selection-change="handleRowCheckboxChange">
      <el-table-column type="selection" width="55" />
      <el-table-column label="岗位编号" align="center" prop="id" />
      <!-- …普通列同构… -->
      <el-table-column label="状态" align="center" prop="status">
        <template #default="scope">
          <dict-tag :type="DICT_TYPE.COMMON_STATUS" :value="scope.row.status" />
        </template>
      </el-table-column>
      <el-table-column label="创建时间" align="center" prop="createTime" width="180"
        :formatter="dateFormatter" />
      <el-table-column label="操作" align="center">
        <template #default="scope">
          <el-button link type="primary" @click="openForm('update', scope.row.id)"
            v-hasPermi="['system:post:update']"> 编辑 </el-button>
          <el-button link type="danger" @click="handleDelete(scope.row.id)"
            v-hasPermi="['system:post:delete']"> 删除 </el-button>
        </template>
      </el-table-column>
    </el-table>
    <!-- 分页 -->
    <Pagination :total="total" v-model:page="queryParams.pageNo"
      v-model:limit="queryParams.pageSize" @pagination="getList" />
  </ContentWrap>

  <!-- 表单弹窗：添加/修改 -->
  <PostForm ref="formRef" @success="getList" />
</template>
```

### 3.2 列表页 script（真实全文）

```ts
<script lang="ts" setup>
import { DICT_TYPE, getIntDictOptions } from '@/utils/dict'
import { dateFormatter } from '@/utils/formatTime'
import download from '@/utils/download'
import * as PostApi from '@/api/system/post'
import PostForm from './PostForm.vue'

defineOptions({ name: 'SystemPost' })

const message = useMessage() // 消息弹窗（auto-import，见 frontend/00 §5.2）
const { t } = useI18n()      // 国际化

const loading = ref(true)    // 列表的加载中
const total = ref(0)         // 列表的总页数
const list = ref([])         // 列表的数据
const queryParams = reactive({
  pageNo: 1,
  pageSize: 10,
  code: '',
  name: '',
  status: undefined
})
const queryFormRef = ref()   // 搜索的表单
const exportLoading = ref(false) // 导出的加载中

/** 查询岗位列表 */
const getList = async () => {
  loading.value = true
  try {
    const data = await PostApi.getPostPage(queryParams)
    list.value = data.list     // 后端 PageResult { list, total }
    total.value = data.total
  } finally {
    loading.value = false
  }
}

/** 搜索按钮操作 */
const handleQuery = () => {
  queryParams.pageNo = 1       // 任何搜索都回第一页
  getList()
}

/** 重置按钮操作 */
const resetQuery = () => {
  queryFormRef.value.resetFields()
  handleQuery()
}

/** 添加/修改操作：转发给弹窗组件的 open */
const formRef = ref()
const openForm = (type: string, id?: number) => {
  formRef.value.open(type, id)
}

/** 删除按钮操作 */
const handleDelete = async (id: number) => {
  try {
    await message.delConfirm()             // 二次确认（useMessage 封装）
    await PostApi.deletePost(id)
    message.success(t('common.delSuccess'))
    await getList()
  } catch {}                               // 用户取消 confirm 会 reject，吞掉即可
}

/** 批量删除：勾选行 id 收集 */
const checkedIds = ref<number[]>([])
const handleRowCheckboxChange = (rows: PostApi.PostVO[]) => {
  checkedIds.value = rows.map((row) => row.id!)
}
const handleDeleteBatch = async () => { /* 同 handleDelete，调 deletePostList(checkedIds.value) */ }

/** 导出按钮操作 */
const handleExport = async () => {
  try {
    await message.exportConfirm()          // "是否确认导出" 二次确认
    exportLoading.value = true
    const data = await PostApi.exportPost(queryParams)
    download.excel(data, '岗位列表.xls')    // blob 落盘，src/utils/download.ts
  } catch {
  } finally {
    exportLoading.value = false
  }
}

/** 初始化 **/
onMounted(() => {
  getList()
})
</script>
```

### 3.3 表单弹窗 src/views/system/post/PostForm.vue（全文 125 行；下为摘录，省略 DICT_TYPE/getIntDictOptions 的 import 与 useI18n/useMessage 初始化两行）

```vue
<template>
  <Dialog v-model="dialogVisible" :title="dialogTitle" width="800">
    <el-form ref="formRef" v-loading="formLoading" :model="formData"
      :rules="formRules" label-width="80px">
      <el-form-item label="岗位标题" prop="name">
        <el-input v-model="formData.name" placeholder="请输入岗位标题" />
      </el-form-item>
      <!-- …code/sort/status/remark 同构；status 用 getIntDictOptions 渲染下拉… -->
    </el-form>
    <template #footer>
      <el-button :disabled="formLoading" type="primary" @click="submitForm">确 定</el-button>
      <el-button @click="dialogVisible = false">取 消</el-button>
    </template>
  </Dialog>
</template>
<script lang="ts" setup>
import { CommonStatusEnum } from '@/utils/constants'
import * as PostApi from '@/api/system/post'

defineOptions({ name: 'SystemPostForm' })

const dialogVisible = ref(false)   // 弹窗的是否展示
const dialogTitle = ref('')        // 弹窗的标题
const formLoading = ref(false)     // 表单的加载中：1）修改时的数据加载；2）提交的按钮禁用
const formType = ref('')           // 表单的类型：create - 新增；update - 修改
const formData = ref({
  id: undefined, name: '', code: '', sort: 0,
  status: CommonStatusEnum.ENABLE, remark: ''
})
const formRules = reactive({
  name: [{ required: true, message: '岗位标题不能为空', trigger: 'blur' }],
  code: [{ required: true, message: '岗位编码不能为空', trigger: 'change' }],
  status: [{ required: true, message: '岗位状态不能为空', trigger: 'change' }]
})
const formRef = ref() // 表单 Ref

/** 打开弹窗（父组件调用 formRef.value.open(type, id)） */
const open = async (type: string, id?: number) => {
  dialogVisible.value = true
  dialogTitle.value = t('action.' + type)   // action.create='新增' / action.update='修改'
  formType.value = type
  resetForm()
  if (id) {                                  // 修改时回填：调 get 接口
    formLoading.value = true
    try {
      formData.value = await PostApi.getPost(id)
    } finally {
      formLoading.value = false
    }
  }
}
defineExpose({ open })

/** 提交表单 */
const emit = defineEmits(['success'])
const submitForm = async () => {
  if (!formRef) return
  const valid = await formRef.value.validate()
  if (!valid) return
  formLoading.value = true
  try {
    const data = formData.value as unknown as PostApi.PostVO
    if (formType.value === 'create') {
      await PostApi.createPost(data)
      message.success(t('common.createSuccess'))
    } else {
      await PostApi.updatePost(data)
      message.success(t('common.updateSuccess'))
    }
    dialogVisible.value = false
    emit('success')                          // 通知列表刷新
  } finally {
    formLoading.value = false
  }
}

/** 重置表单 */
const resetForm = () => {
  formData.value = { id: undefined, name: '', code: '', sort: undefined,
    status: CommonStatusEnum.ENABLE, remark: '' } as any
  formRef.value?.resetFields()
}
</script>
```

### 3.4 骨架复刻清单（拿任何业务套用）

1. template 三段：搜索 ContentWrap（el-form inline + 按钮，带 v-hasPermi）→ 列表 ContentWrap（el-table + dict-tag 列 + Pagination）→ `<XxxForm ref @success="getList" />`。
2. script 固定成员：`loading/total/list/queryParams/queryFormRef` + `getList/handleQuery/resetQuery/openForm/handleDelete(/Batch)/handleExport` + `onMounted(getList)`。
3. form 弹窗固定成员：`dialogVisible/dialogTitle/formLoading/formType/formData/formRules` + `open/submitForm/resetForm` + `defineExpose({open})` + `emit('success')`。
4. 按钮/操作权限标识 `system:post:create|update|delete|export` 的来源与校验机制见 frontend/03 §权限指令；v-hasPermi 在 CRUD 页的落地细节另见 [frontend/04](04-CRUD页面模式与代码生成对接.md) §3。

## 4. 字典在页面中的用法（src/utils/dict.ts）

### 4.1 核心 API（实测函数签名）

| 函数 | 签名 | 用途 |
|---|---|---|
| `getDictOptions(dictType)` | → `DictDataType[]` | 取字典数组（从 dict store 读缓存，store 启动时拉 `/system/dict-data/simple-list` 入 `CACHE_KEY.DICT`） |
| `getIntDictOptions(dictType)` | → `NumberDictDataType[]` | value 转 number——**整型字典（状态、类型等）必用这个**，否则 el-select 比较失败 |
| `getStrDictOptions(dictType)` | → `StringDictDataType[]` | value 转 string |
| `getDictLabel(dictType, value)` | → `string` | 取字典文本（纯文字展示，不带 tag） |
| `getDictObj(dictType, value)` | → `DictDataType \| undefined` | 取整条字典项（含 colorType/cssClass） |
| `DICT_TYPE` | enum 常量 | 全部字典 type 名集中枚举（`COMMON_STATUS='common_status'`、`SYSTEM_USER_SEX='system_user_sex'`、`INFRA_JOB_STATUS` 等，源码 `src/utils/dict.ts` 后半部） |

`DictDataType` 结构（dict.ts 顶部）：`{ dictType, label, value: string|number|boolean, colorType: ElementPlusInfoType|'', cssClass }`。

### 4.2 页面三处落点（对照 §3 骨架）

1. **搜索表单下拉**：`v-for="dict in getIntDictOptions(DICT_TYPE.COMMON_STATUS)"` 渲染 el-option。
2. **表格列**：`<dict-tag :type="DICT_TYPE.COMMON_STATUS" :value="scope.row.status" />`（DictTag 组件按 colorType 渲染彩色 el-tag，frontend/05 §2）。
3. **编辑表单下拉**：同 1，在 XxxForm.vue 中。

`getIntDictOptions` 源码注释原文说明动机："避免 IDEA 在 v-for 时 el-option 的 key 会告警"，实现为 `dictOption.push({ ...dict, value: parseInt(dict.value + '') })`。

---
