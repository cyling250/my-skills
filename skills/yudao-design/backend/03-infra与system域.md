# 第 2 章 infra 全部 与 system 其余域（原文 §2.1–2.17）
# 第 2 章 infra 模块全部 与 system 模块其余域

> 本章是"复现级"设计文档：读者（AI 或人）只看本章、不看源码，即可完整复现对应域的表结构、API 端点、核心流程与缓存/异步机制。
> 源码基线：`yudao-boot-mini`（多模块单应用版，Spring Boot + MyBatis Plus + Quartz）。下文所有相对路径均以 `yudao-boot-mini/` 为根。
> 模块根目录约定：`infra = yudao-module-infra/src/main/java/cn/iocoder/yudao/module/infra`，`system = yudao-module-system/src/main/java/cn/iocoder/yudao/module/system`。
> 通用约定（全章适用，证据：`yudao-framework/yudao-spring-boot-starter-mybatis/.../dataobject/BaseDO.java`、各 DDL）：
> 1. 所有业务表继承 `BaseDO` 五字段：`creator varchar(64)`、`create_time datetime DEFAULT CURRENT_TIMESTAMP`、`updater varchar(64)`、`update_time datetime ON UPDATE CURRENT_TIMESTAMP`、`deleted bit(1)`（逻辑删除，0 未删 / 1 已删，配置见 `yudao-server/src/main/resources/application.yaml` mybatis-plus.global-config）。
> 2. 多租户表额外带 `tenant_id bigint NOT NULL DEFAULT 0`；明确标注"无 tenant_id"的表为平台全局共享表。
> 3. 统一返回 `CommonResult<T>{code,msg,data}`；分页返回 `PageResult<T>{list,total}`；分页入参继承 `PageParam{pageNo,pageSize}`。
> 4. 权限注解 `@PreAuthorize("@ss.hasPermission('模块:业务:动作')")`；下列端点清单中 perm 为空表示无需权限（多为 simple-list 精简接口或用户本人数据接口）。
> 5. DDL 权威来源：`sql/mysql/ruoyi-vue-pro.sql`（Quartz 原生表在 `sql/mysql/quartz.sql`；其余 pg/oracle 等方言在 `sql/` 各子目录）。
> 6. Redis 缓存 key 的两种写法（复现时按 01 章 §1.4 的区分规则处理）：Spring Cache `@Cacheable` 的 cacheNames 直接用 `RedisKeyConstants` 常量（如 `notify_template`、`mail_account`、`mail_template`、`sms_template`、`oauth_client`，**无 `:%s` 占位**，实际 Redis key 由 SpEL key 表达式生成）；手写 RedisDAO 的 key 用 `xxx:%s` 格式化（如 `oauth2_access_token:%s`，证据 `system/dal/redis/RedisKeyConstants.java`）。

## 2.1 infra 代码生成器 codegen

### 2.1.1 原理总览

读数据库元数据 → 构建表/字段定义存库 → 用户调整配置 → Velocity 模板引擎渲染出全套代码。三个核心类（均在 `infra/service/codegen/`）：

| 类 | 职责 | 证据 |
|---|---|---|
| `CodegenServiceImpl` | 导入/同步/删除表定义、查询、触发生成 | `infra/service/codegen/CodegenServiceImpl.java` |
| `CodegenBuilder`（inner 包） | 把 MyBatis-Plus 的 `TableInfo/TableField` 构建成 `CodegenTableDO/CodegenColumnDO`，并按规则填默认值 | `infra/service/codegen/inner/CodegenBuilder.java` |
| `CodegenEngine`（inner 包） | 组装模板上下文 bindingMap，逐模板渲染，返回 `Map<生成路径, 代码文本>` | `infra/service/codegen/inner/CodegenEngine.java` |

元数据读取（`infra/service/db/DatabaseTableServiceImpl.java` 的 `getTableList0`）：
1. 从 `infra_data_source_config` 取数据源连接信息（支持多数据源，codegen 可对任意配置库生成）。
2. 用 **MyBatis-Plus Generator 的 `ConfigBuilder`** 解析表结构（不连主库，独立走 JDBC）：`DataSourceConfig.Builder(url, username, password)` + `StrategyConfig.Builder().enableSkipView()`（忽略视图）。
3. 特殊处理：SQLServer 走 `SQLQuery` 查询类（mybatis-plus issue #5419）；OSCAR 库挂自定义 `typeConvertHandler`。
4. 列表模式排除系统表：正则排除 `ACT_*|QRTZ_*|FLW_*`（工作流/Quartz）、`IMPDP_*|ALL_*|HS_*`（Oracle 系统表）、含 `$` 的表。
5. 全局配置 `DateType.TIME_PACK`（一律 LocalDateTime）；结果按表名排序。

### 2.1.2 两张元数据表

`infra_codegen_table`（DDL：ruoyi-vue-pro.sql 行 145；DO：`infra/dal/dataobject/codegen/CodegenTableDO.java`）：

| 字段 | 类型 | 说明 |
|---|---|---|
| id | bigint PK | 表定义编号 |
| data_source_config_id | bigint | 数据源配置编号 |
| scene | tinyint | 生成场景：1 管理后台（CodegenSceneEnum.ADMIN，Controller/VO 无前缀、包在 controller.admin）/ 2 用户 APP（APP 前缀 `App`、包在 controller.app） |
| table_name / table_comment | varchar(200/500) | 物理表名与注释 |
| module_name / business_name | varchar(30) | 模块名 / 业务名（见 2.1.3 默认值规则） |
| class_name / class_comment | varchar(100/50) | 类名（首字母大写）/ 类描述（去"表"字后缀） |
| author | varchar(50) | 作者 |
| template_type | tinyint | 模板类型，见 2.1.5 |
| front_type | tinyint | 前端类型，见 2.1.4 |
| parent_menu_id | bigint | 生成菜单 SQL 挂载的父菜单 |
| master_table_id | bigint | 主子表：主表编号（SUB 类型用） |
| sub_join_column_id | bigint | 主子表：子表关联主表的字段编号 |
| sub_join_many | bit(1) | 主表与子表是否一对多 |
| tree_parent_column_id / tree_name_column_id | bigint | 树表：父字段 / 名字字段编号 |

注意：codegen 两表本身**无 tenant_id**。

`infra_codegen_column`（DDL 行 107；DO：`infra/dal/dataobject/codegen/CodegenColumnDO.java`）：

| 字段 | 说明 |
|---|---|
| table_id | 所属表定义编号（索引 idx_table_id） |
| column_name / data_type / column_comment | 数据库字段名 / JDBC 类型 / 注释 |
| nullable / primary_key / ordinal_position | 可空 / 主键 / 排序 |
| java_type / java_field | Java 属性类型（Byte 统一升为 Integer）/ 属性名 |
| dict_type | 关联字典类型（前端生成下拉/字典渲染） |
| example | Swagger example 示例值 |
| create_operation / update_operation | 是否出现在 CreateReqVO / UpdateReqVO（SaveReqVO） |
| list_operation / list_operation_condition / list_operation_result | 是否作查询条件 / 条件运算符 / 是否在列表返回 |
| html_type | 前端控件类型：input/textarea/select/radio/checkbox/datetime/imageUpload/fileUpload/editor 等（`CodegenColumnHtmlTypeEnum`） |

### 2.1.3 导入与默认值规则（CodegenBuilder）

导入流程（`CodegenServiceImpl.createCodegen`）：
1. `databaseTableService.getTable(dataSourceConfigId, tableName)` 拿 `TableInfo`。
2. 校验：表存在、表注释非空、每个字段注释非空（否则抛 `CODEGEN_TABLE_INFO_TABLE_COMMENT_IS_NULL` 等错误）。
3. 按 dataSourceConfigId + tableName 查重，已导入报 `CODEGEN_TABLE_EXISTS`。
4. `codegenBuilder.buildTable` + `buildColumns` → 插入两表；无主键时取第一个字段当主键。scene 默认 ADMIN，frontType 取配置 `yudao.codegen.front-type`，author 取当前登录人。

表默认值（`CodegenBuilder.initTableDefault`，以 `system_dept` 为例）：
- `moduleName` = 表名第一个 `_` 之前，小写 → `system`。
- `businessName` = 第一个 `_` 之后转驼峰再小写 → `dept`。
- `className` = 同上转驼峰后首字母大写 → `Dept`（想带模块前缀如 `SystemDept` 可在界面手动改）。
- `classComment` = 表注释去掉结尾"表"字；注释中的英文单双引号统一替换为中文引号（`sanitizeComment`，避免破坏生成的字符串字面量）。
- `templateType` 默认 ONE（单表）。

字段默认值（`buildColumns` + `processColumnOperation/processColumnUI/processColumnExample`）：
- `java_type`：Byte → Integer。
- CRUD 归属：BaseDO 五字段 + `tenantId` 加入排除集——`create_operation`/`list_operation` 排除它们与主键；`update_operation` 排除但**主键保留**；`list_operation_result` 排除但保留 `createTime`（创建时间要显示、也允许作为查询条件）。
- 查询条件运算符（按 java_field 后缀匹配）：`name` → LIKE、`time`/`date` → BETWEEN，其余默认 `=`（`CodegenColumnListConditionEnum`）。
- 控件类型（按 java_field 后缀匹配）：`status`/`sex` → radio；`type` → select；`image` → imageUpload；`file` → fileUpload；`content`/`description`/`demo` → editor；`time`/`date` → datetime；Boolean 类型 → radio；LocalDateTime 类型 → datetime；兜底 input。
- example 生成：`id/price/count` 后缀 → 随机整数；`name` → 随机人名（张三/李四/王五/赵六/芋艿）；`status/type` → "1"/"2"；`url` → `https://www.iocoder.cn`；`reason` → 随机短语；`description/memo/remark` → 随机短语。

同步（`syncCodegenFromDB`）：重新读库表结构，与已存列对比——"修改"判定 = JDBC 类型/可空/主键/注释任一变化或 `ordinal_position` 变化；变化的列按"删除重建"处理，库里多余列删除，库中新增列补插；无任何变化报 `CODEGEN_SYNC_NONE_CHANGE`。

### 2.1.4 模板清单与生成路径

模板目录：`yudao-module-infra/src/main/resources/codegen/`，全部为 **Apache Velocity `.vm`**（经 hutool `TemplateConfig(ResourceMode.CLASSPATH)` + `VelocityEngine` 封装，见 `CodegenEngine` 构造器）。

后端模板（`SERVER_TEMPLATES`，有序 Map：模板路径 → 生成路径）：

| 模板 | 生成物 |
|---|---|
| `java/controller/vo/pageReqVO.vm` | `.../controller/{admin|app}/{businessName}/vo/{prefix}{ClassName}PageReqVO.java` |
| `java/controller/vo/listReqVO.vm` | 同上 `ListReqVO`（**树表专属**） |
| `java/controller/vo/respVO.vm`、`saveReqVO.vm` | RespVO / SaveReqVO（vo-type=VO 时才有，见 2.1.6） |
| `java/controller/vo/importExcelVO.vm`、`importRespVO.vm` | Excel 导入 VO（`yudao.codegen.import-enable=true` 才生成） |
| `java/controller/controller.vm` | `{prefix}{ClassName}Controller.java` |
| `java/dal/do.vm`、`do_sub.vm`（主子表） | `dal/dataobject/{businessName}/{ClassName}DO.java` |
| `java/dal/mapper.vm`、`mapper_sub.vm`（主子表） | `dal/mysql/{businessName}/{ClassName}Mapper.java` |
| `java/dal/mapper.xml.vm` | `src/main/resources/mapper/{businessName}/{ClassName}Mapper.xml` |
| `java/service/serviceImpl.vm`、`service.vm` | ServiceImpl / Service 接口 |
| `java/test/serviceTest.vm` | 单元测试（`unit-test-enable=true` 才生成） |
| `java/enums/errorcode.vm` | `enums/ErrorCodeConstants_手动操作.java`（提示性，人工合并） |
| `sql/sql.vm`、`sql/h2.vm` | 菜单 SQL 脚本（含 parent_menu_id 下挂菜单+权限）/ H2 测试建表脚本 |

Java 生成路径规则（`javaModuleFilePath`，Cloud 风格）：`yudao-module-${moduleName}/yudao-module-${moduleName}-server/src/main/java/${basePackage}/module/${moduleName}/...`；**Boot 单体**（检测不到 `RpcConfiguration` 类时，`cloudEnable=false`）自动去掉路径中的 `/yudao-module-${moduleName}-server`、`/yudao-module-${moduleName}-api` 段。jakarta/javax 兼容：JDK≥17 且 classpath 仍存在 `javax.annotation.Resource` 时用 `javax`，否则 `jakarta`（bindingMap 变量 `jakartaPackage`）。

前端模板（`FRONT_TEMPLATES`，Guava `Table<frontType, 模板, 路径>`，按 `front_type` 选择行）：

| frontType（CodegenFrontTypeEnum，证据 `infra/enums/codegen/CodegenFrontTypeEnum.java`） | 模板目录 | 生成物 |
|---|---|---|
| 10 VUE2_ELEMENT_UI | `codegen/vue/` | `views/{module}/{biz}/index.vue`、`{SimpleClassName}Form.vue`、`api/{module}/{biz}/index.js` |
| 20 VUE3_ELEMENT_PLUS | `codegen/vue3/` | index.vue、Form.vue、ImportForm.vue（导入）、api/index.ts |
| 30 VUE3_VBEN2_ANTD_SCHEMA | `codegen/vue3_vben/` | index.vue、Form.vue（Modal）、data.ts、api/index.ts |
| 40/41 VUE3_VBEN5_ANTD_SCHEMA/GENERAL | `codegen/vue3_vben5_antd/`（schema|general 两套） | index.vue、modules/form.vue、modules/import-form.vue、data.ts（schema 版）、api/index.ts |
| 42/43 VUE3_VBEN5_ANTDV_NEXT_SCHEMA/GENERAL | `codegen/vue3_vben5_antdv_next/` | 同上结构 |
| 50/51 VUE3_VBEN5_EP_SCHEMA/GENERAL | `codegen/vue3_vben5_ele/` | 同上结构 |
| 60 VUE3_ADMIN_UNIAPP_WOT | `codegen/vue3_admin_uniapp/` | `pages-${module}/${biz}/index.vue`（树表用 index_tree.vue）、`form/index.vue`、`detail/index.vue`、`components/search-form.vue`、breadcrumb 等 |

主子表前端专属模板（每种前端均有）：`form_sub_normal.vue`（普通模式）、`form_sub_inner.vue`（内嵌模式）、`form_sub_erp.vue`（ERP 模式）、`list_sub_inner.vue`、`list_sub_erp.vue`，生成到 `components/{SubSimpleClassName}Form.vue` / `{SubSimpleClassName}List.vue`。

### 2.1.5 模板类型：单表 / 树表 / 主子表

`CodegenTemplateTypeEnum`（证据 `infra/enums/codegen/CodegenTemplateTypeEnum.java`）：

| type | 枚举 | 行为差异（CodegenEngine.execute） |
|---|---|---|
| 1 | ONE 单表 | 生成 PageReqVO；跳过 listReqVO |
| 2 | TREE 树表 | 需要 `tree_parent_column_id`/`tree_name_column_id`，bindingMap 注入 `treeParentColumn`/`treeNameColumn`（含下划线 case 变量）；**跳过 pageReqVO**，改生成 `listReqVO`；前端走树表格模板（uniapp 用 index_tree.vue） |
| 10 | MASTER_NORMAL 主子表-普通模式 | 表单一次性提交主表+子表明细（子表 List 随 SaveReqVO 一起提交）；子表字段合并进主表 binding 校验重名 |
| 11 | MASTER_ERP 主子表-ERP 模式 | 主表列表页每行展开操作子表（独立 Form/List 组件） |
| 12 | MASTER_INNER 主子表-内嵌模式 | 子表列表内嵌在主表详情/编辑页内 |
| 15 | SUB 子表 | `master_table_id` + `sub_join_column_id` 指向主表；不单独生成页面，生成 do_sub/mapper_sub 与子组件 |

主子表生成流程（`CodegenServiceImpl.generationCodes` + `CodegenEngine`）：
1. `CodegenTemplateTypeEnum.isMaster(templateType)` 为真时，查 `selectListByTemplateTypeAndMasterTableId(SUB, tableId)` 得子表列表；无子表报 `CODEGEN_MASTER_GENERATION_FAIL_NO_SUB_TABLE`；任一子表的 `subJoinColumnId` 在其列中不存在报 `CODEGEN_SUB_COLUMN_NOT_EXISTS`。
2. bindingMap 注入主子表变量：`subTables`/`subColumnsList`/`subPrimaryColumns`/`subJoinColumns`/`subJoinColumn_strikeCases`/`subSimpleClassNames`/`subClassNameVars`/`subSimpleClassName_strikeCases` 等；子表类名与主表去重（`CODEGEN_MASTER_TABLE_NAME_DUPLICATE`），NORMAL/INNER 模式子表字段名合并查重（`CODEGEN_MASTER_TABLE_FIELD_DUPLICATE`）。
3. `_sub` 模板按模式过滤：路径含 `_normal` 仅 MASTER_NORMAL 生成、`_erp` 仅 MASTER_ERP、`_inner` 仅 MASTER_INNER；每个子表循环一次（bindingMap 临时放 `subIndex=i`，文件路径里的 `${subTable.*}`、`${subSimpleClassName}` 按 subIndex 替换），生成路径重复即抛 IllegalStateException。

className 派生变量（`initBindingMap`）：`simpleClassName`（类名去掉模块名前缀，如 TestDictType→DictType）、`classNameVar`（首字母小写）、`simpleClassName_underlineCase`（dict_type）、`simpleClassName_strikeCase`（dict-type）、`permissionPrefix`（`moduleName:dict-type`，用于生成 @PreAuthorize）。

代码后处理（`prettyCode`）：去对象尾部多余逗号；`dateFormatter` 只出现 1 次（未使用）则删相关 import 行；Vue2 `this.refs` → `this.$refs`；`getIntDictOptions` 等只用一次时清理 import；全文无 `DICT_TYPE.` 时删所有含 DICT_TYPE 的行；uniapp 模板清空空白行并补末尾换行。

### 2.1.6 引擎配置与全局变量

`CodegenProperties`（前缀 `yudao.codegen`，证据 `infra/framework/codegen/config/CodegenProperties.java`；yml 见 2.14 节）：`base-package`、`db-schemas`、`front-type`（默认前端类型）、`vo-type`、`delete-batch-enable`（批量删除接口开关）、`unit-test-enable`、`import-enable`。

VO 类型（`CodegenVOTypeEnum`）：`VO(10)`——生成 SaveReqVO/RespVO，Controller 入出参用 VO；`DO(20)`——不生成这两个 VO 模板，Controller 直接用 DO 入出参（bindingMap 中 `saveReqVOClass` 等改指 `XxxDO`）。

全局 bindingMap（`initGlobalBindingMap`）注入：basePackage、baseFrameworkPackage、jakartaPackage、voType、deleteBatchEnable、importEnable、常用类全限定名（CommonResult/PageResult/PageParam/BaseDO/DictFormat/LambdaQueryWrapperX/BaseMapperX/ServiceExceptionUtil/ExcelUtils/DictConvert/ApiAccessLog/OperateTypeEnum/JacksonTypeHandler/JsonUtils/BeanUtils/CollectionUtils 等）以及模板辅助对象 `codegenHelper`（`CodegenHelper`，承载 checkbox 多选集合字段判定：htmlType=checkbox 且 javaType∈{String,Integer,Long} 时派生为 List<T>，DB 存 JSON 数组字符串 + JacksonTypeHandler；另有表单组件按需导入判定）。

### 2.1.7 API 端点（`infra/controller/admin/codegen/CodegenController.java`，基路径 `/admin-api/infra/codegen`）

| 方法 | 路径 | 说明 | perm |
|---|---|---|---|
| GET | /db/table/list | 列出数据库物理表（过滤已导入） | infra:codegen:query |
| GET | /table/list?dataSourceConfigId | 已导入表定义列表 | infra:codegen:query |
| GET | /table/page | 表定义分页 | infra:codegen:query |
| GET | /detail?tableId | 表+字段明细 | infra:codegen:query |
| POST | /create-list | 批量导入表（body: dataSourceConfigId + tableNames[]，author=当前用户） | infra:codegen:create |
| PUT | /update | 修改表/字段定义（主子表校验主表与关联列存在） | infra:codegen:update |
| PUT | /sync-from-db?tableId | 同步表结构 | infra:codegen:update |
| DELETE | /delete?tableId、/delete-list?tableIds | 删除（连带删列） | infra:codegen:delete |
| GET | /preview?tableId | 预览（返回 List<{filePath,content}>） | infra:codegen:preview |
| GET | /download?tableId | ZIP 下载（返回 byte[]，浏览器保存） | infra:codegen:download |

## 2.2 infra 文件服务 file

### 2.2.1 三张表（DDL：ruoyi-vue-pro.sql 行 294/320/357）

| 表 | 关键字段 | 说明 |
|---|---|---|
| `infra_file` | config_id（上传时所用配置）、name（原文件名）、path（存储路径，唯一语义）、url（访问 URL）、type（MIME）、size(int) | 文件记录表，无 tenant_id |
| `infra_file_config` | name、storage tinyint（存储器类型）、master bit(1)（是否主配置）、config varchar(4096)（JSON 配置） | 存储配置表 |
| `infra_file_content` | config_id + path（联合索引 idx_config_id_path）、content **mediumblob** | 仅 storage=DB 时存文件内容 |

存储器枚举 `FileStorageEnum`（证据 `infra/framework/file/core/enums/FileStorageEnum.java`）：

| storage | 实现 | Config 类字段 |
|---|---|---|
| 1 DB | `DBFileClient` | 无（内容写 infra_file_content） |
| 10 LOCAL | `LocalFileClient` | basePath、domain |
| 11 FTP | `FtpFileClient` | host/port/username/password/basePath/domain/mode(主动/被动) |
| 12 SFTP | `SftpFileClient` | host/port/username/password/privateKey(privateKeyPassphrase)/basePath/domain |
| 20 S3 | `S3FileClient` | endpoint（内置七牛/阿里/腾讯/华为等常量判断）、domain、bucket、accessKey、accessSecret、enablePathStyleAccess、enablePublicAccess |

客户端工厂：`FileClientFactoryImpl`（`infra/framework/file/core/client/FileClientFactoryImpl.java`）按 storage 反射实例化 `clientClass`（构造参数 id+config），`createOrUpdateFileClient` 创建或按编号替换缓存中的实例。

### 2.2.2 配置缓存与主配置（`infra/service/file/FileConfigServiceImpl.java`）

1. Guava `LoadingCache<Long, FileClient>`，`buildAsyncReloadingCache(Duration.ofSeconds(10))`：key=配置编号，**0L 是魔法值 CACHE_MASTER_ID 表示 master 配置**；load 时查 `infra_file_config`（master 或 byId），调用工厂 createOrUpdateFileClient 后返回实例。即：配置变更后最多 10 秒异步生效，无需手动失效。
2. `updateFileConfigMaster(id)`：先把**全部**配置置 `master=false`，再把指定 id 置 true。
3. 删除校验：master 配置不可删（`FILE_CONFIG_DELETE_FAIL_MASTER`）。
4. `testFileConfig(id)`：上传一个 `public/{uuid}.jpg` 测试连通性并返回 URL。

### 2.2.3 上传流程（`infra/service/file/FileServiceImpl.java#createFile`）

byte[] 版：
1. `FilePathUtils.validateFileName(name)`：文件名禁携带目录（防穿越）；`validatePath/validateDirectory` 校验路径合法性。
2. 内容类型校验（**不信任客户端传的 type**）：`FileTypeUtils.getMineType(content, name)`（Tika 探测内容）→ 必须在 `ALLOWED_FILE_TYPES` 白名单（图片/文档/压缩包/音视频，含 SVG、HEIC 等；`FileServiceImpl` 顶部常量）；`application/octet-stream` 不整体放行，仅后缀 `.bin`（ALLOWED_BINARY_EXTENSIONS）且内容确实是 octet-stream 时放行；图片与 `.bin` 还要求内容类型与后缀一致，否则 `FILE_TYPE_NOT_ALLOWED`。
3. name 为空 → `sha256Hex(content)` 命名；无后缀 → 按探测类型补后缀（`appendExtension`）。
4. `generateUploadPath(name, directory)`：前缀目录 `yyyyMMdd`（`PATH_PREFIX_DATE_ENABLE=true`）+ 可选唯一后缀（`PATH_SUFFIX_TIMESTAMP_ENABLE=false` 关闭；开启时后缀可作目录或拼进文件名）+ 可选 directory 前缀 → 形如 `20261210/原名.ext`。
5. `fileConfigService.getMasterFileClient()`（断言非空）→ `client.upload(content, path, type)` 返回 URL。
6. 插入 `infra_file`（config_id=client.getId()），返回 URL。

InputStream 版（大文件友好）：先落临时文件计算 sha256 命名，`BufferedInputStream` 支持 mark/reset（类型探测只读头部），`client.upload(InputStream, size, path, type)` 边读边写。

前端直传（S3 预签名）：`presignPutUrl(name, directory)` 生成 path → `client.presignPutUrl(path)` 上传地址 + `presignGetUrl(path,null)` 访问地址（仅按文件名校验类型，无法校验内容）；直传完成后调 `createFile(FileCreateReqVO)` 登记记录（URL 先 `HttpUtils.removeUrlQuery` 去签名参数保证唯一）。

### 2.2.4 下载与访问 URL

- 生成 URL：`AbstractFileClient.formatFileUrl(domain, path)` = `domain + "/" + path`（domain 来自配置；S3 可用桶域名/自定义域名）。
- 兜底访问端点：`GET /admin-api/infra/file/{configId}/get/**`（`infra/controller/admin/file/FileController.java` 行 103，`@PermitAll + @TenantIgnore`）：从 URI `/get/` 之后截取 path → `HttpUtils.decodeUrlPath` 解码（中文/%/+）→ `fileService.getFileStream(configId, path)` 打开文件流边读边写（try-with-resources），404 或按 `infra_file` 记录的 name 输出附件（`writeAttachment`）。即：即使存储后端不可公网访问，也能经后端中转下载。
- 删除：`deleteFile(id)` 校验存在 + path 合法性 → 按 `config_id` 取对应 client 删物理文件 → 删记录；`deleteFileList` 批量同构。
- App 端：`infra/controller/app/file/AppFileController.java`（`/app-api/infra/file`）提供 upload、presigned-url、create 三个对应接口。

### 2.2.5 API 端点（基路径 /admin-api/infra/file、/admin-api/infra/file-config）

| 方法 | 路径 | 说明 | perm |
|---|---|---|---|
| POST | /infra/file/upload（multipart file + directory） | 上传，返回 URL | 无（登录即可） |
| GET | /infra/file/presigned-url | 预签名直传地址 | 无 |
| POST | /infra/file/create | 直传后登记 | 无 |
| GET | /infra/file/page | 文件分页（name/path/type 过滤） | infra:file:query |
| GET | /infra/file/get?id | 文件详情（含签名访问 URL） | infra:file:query |
| DELETE | /infra/file/delete?id、/delete-list?ids | 删除（物理+记录） | infra:file:delete |
| GET | /infra/file/{configId}/get/** | 文件内容下载（@PermitAll） | 无 |
| POST | /infra/file-config/create、PUT /update、PUT /update-master?id | 配置 CRUD / 设主 | infra:file-config:* |
| DELETE | /infra/file-config/delete?id、/delete-list | 删配置 | infra:file-config:delete |
| GET | /infra/file-config/get?id、/page | 查询 | infra:file-config:query |
| GET | /infra/file-config/test?id | 连通性测试 | infra:file-config:query |

## 2.3 infra 定时任务 job

### 2.3.1 技术选型：Quartz（非自研、非 xxl-job）

- 框架封装：`yudao-framework/yudao-spring-boot-starter-job`（quartz 包）。与 xxl-job 无任何关系。
- Quartz 原生 11 张 QRTZ_ 表：`sql/mysql/quartz.sql`（284 行），JDBC JobStore、集群模式。
- 自动装配：`quartz/config/YudaoQuartzAutoConfiguration.java`（装配 SchedulerManager + JobHandlerInvoker 依赖）与 `YudaoAsyncAutoConfiguration`（@Async 线程池）。

### 2.3.2 两张业务表 + Quartz 表分工

| 表 | 角色 |
|---|---|
| `infra_job`（DDL 行 381） | 任务**元数据**：name、status、handler_name（唯一，Spring Bean 名）、handler_param、cron_expression、retry_count、retry_interval、monitor_timeout |
| `infra_job_log`（DDL 行 452，索引 job_id、create_time） | 执行**日志**：job_id、handler_name/param、execute_index（第几次执行，重试递增）、begin/end_time、duration、status(0 运行中/1 成功/2 失败)、result varchar(4000) |
| QRTZ_* | Quartz 自身的 trigger/job 细节，业务不感知 |

### 2.3.3 执行器注册与调用链

1. 业务任务实现 `JobHandler` 接口（`yudao-framework/.../quartz/core/handler/JobHandler.java`：`String execute(String param)`），注册为 Spring Bean，**Bean 名即 handlerName**。
2. `JobServiceImpl.createJob`（`infra/service/job/JobServiceImpl.java`）：Cron 合法性（CronUtils.isValid）→ handlerName 唯一 → **校验 Bean 存在且是 JobHandler**（`SpringUtil.getBean(handlerName)`，否则 `JOB_HANDLER_BEAN_NOT_EXISTS`/`JOB_HANDLER_BEAN_TYPE_ERROR`）→ 插入 infra_job（status=INIT）→ `schedulerManager.addJob(...)` → 更新 status=NORMAL(1)。
3. `SchedulerManager.addJob`：`JobBuilder.newJob(JobHandlerInvoker.class)` + JobDataMap{JOB_ID, JOB_HANDLER_NAME, JOB_HANDLER_PARAM, JOB_RETRY_COUNT, JOB_RETRY_INTERVAL}，JobDetail/Trigger 的 key 都用 handlerName；Trigger 用 CronTrigger（misfire 策略）。
4. 触发时 `JobHandlerInvoker.executeInternal`（`quartz/core/handler/JobHandlerInvoker.java`，`@DisallowConcurrentExecution + @PersistJobDataAfterExecution`）：
   1. 从 MergedJobDataMap 读 jobId/handlerName/param/retryCount/retryInterval，`refireCount = context.getRefireCount()`。
   2. `jobLogFrameworkService.createJobLog(...)` 先插入 RUNNING 日志。
   3. `applicationContext.getBean(jobHandlerName, JobHandler.class).execute(param)` 执行任务。
   4. `updateJobLogResultAsync(...)`（@Async，见 `infra/service/job/JobLogServiceImpl`）更新日志 endTime/duration/status(成功 SUCCESS/失败 FAILURE，失败存根因消息)/result。
   5. 异常重试：`refireCount >= retryCount` 时抛 JobExecutionException 终止；否则 `ThreadUtil.sleep(retryInterval)` 后 `new JobExecutionException(ex, true)` 立即重试（execute_index+1）。

### 2.3.4 操作 API 与内置任务（`infra/controller/admin/job/JobController.java`，基路径 /admin-api/infra/job）

| 方法 | 路径 | 说明 |
|---|---|---|
| POST | /job/create | 创建（同步写 Quartz） |
| PUT | /job/update | 修改（仅 NORMAL 状态可改，否则改 Quartz 会误触发暂停任务） |
| PUT | /job/update-status?id&status | 启动/暂停：resumeJob/pauseJob；status 仅允许 1/2 |
| PUT | /job/trigger?id | 手动执行一次（schedulerManager.triggerJob） |
| POST | /job/sync | **全量同步**：遍历 infra_job 逐个 deleteJob + addJob（暂停的补 pause），用于多节点/Quartz 数据漂移修复 |
| DELETE | /job/delete?id、/delete-list | 删除（连带 Quartz + 日志不删） |
| GET | /job/get?id、/page、/get_next_times?id | 详情/分页/下 n 次触发时间（CronUtils 计算预览） |
| GET | /job-log/page、/job-log/get | 日志分页/详情（按 jobId、status、时间过滤） |

内置任务（均 `implements JobHandler`，@TenantIgnore）：
- `infra/job/logger/AccessLogCleanJob.java`、`ErrorLogCleanJob.java`、`infra/job/job/JobLogCleanJob.java`：物理删除 14 天前日志（JOB_CLEAN_RETAIN_DAY=14），每批 DELETE_LIMIT=100 循环删到删不动，返回清理数量字符串。

Quartz 配置（application-local.yaml）：`spring.quartz.auto-startup=true、job-store-type=jdbc、jdbc.initialize-schema=NEVER（手动建表）、org.quartz.jobStore.isClustered=true、clusterCheckinInterval=15000、misfireThreshold=60000、threadPool.threadCount=25`；dev 同构。local 的 `spring.autoconfigure.exclude` 里排除了默认 `QuartzAutoConfiguration`（由 starter 接管）。

## 2.4 infra API 日志（access_log / error_log）

### 2.4.1 表结构（DDL 行 24 / 64）

`infra_api_access_log`：trace_id、user_id、user_type、application_name、request_method/url/params(text，JSON `{query:{},body:{}}`)、response_body(text，默认不记)、user_ip、user_agent、operate_module/operate_name/operate_type、begin_time/end_time/duration(int 毫秒)、result_code/result_msg、tenant_id；索引 idx_create_time。

`infra_api_error_log`：trace_id、user_id/user_type、application_name、request_method/url/params(varchar 8000)、user_ip、user_agent、exception_time、exception_name(异常类全名)、exception_message、exception_root_cause_message、exception_stack_trace(text)、exception_class_name/file_name/method_name/line_number、process_status(0 未处理/1 已处理/2 已忽略，`ApiErrorLogProcessStatusEnum`)、process_time、process_user_id、tenant_id。

### 2.4.2 采集点 1：访问日志 Filter（`yudao-framework/yudao-spring-boot-starter-web/.../apilog/core/filter/ApiAccessLogFilter.java`）

1. 只拦截 API 请求（父类 `ApiRequestFilter` 按 `yudao.web.admin-api/app-api` 前缀匹配）。
2. doFilterInternal：进前置参数（`getParamMap` + `getBody`，避免 XssFilter 改写后取不到原文）→ 放行 → 正常/异常两条路径都调 `createApiAccessLog`（异常时 result 记 500+根因消息并 rethrow）。
3. buildApiAccessLog 填充：
   - userId/userType 从请求属性取（登录后 Filter 注入）。
   - result_code/msg：优先 `WebFrameworkUtils.getCommonResult(request)`（响应体已缓存为 attribute）。
   - operateModule/operateName 取值优先级：`@ApiAccessLog` 注解显式值 > Swagger `@Tag(name)`/`@Operation(summary)` > null；operateType 优先注解，否则按 HTTP 方法映射（GET→1 CREATE POST→2 UPDATE PUT→3 DELETE→4 EXPORT 5 IMPORT 6 其他 OTHER 0，`OperateTypeEnum`）。
   - 请求参数记录开关 `@ApiAccessLog.requestEnable`（默认 true）；响应记录 `responseEnable`（默认 false，需显式开启）；脱敏键 = 默认 `SANITIZE_KEYS`（password、token、accessToken、refresh_token、oldPassword/newPassword、secret、clientSecret、apiKey/apiSecret、accessKey/accessSecret、privateKey 等）∪ 注解 `sanitizeKeys`；递归删除 Map/JSON 中的这些键。
   - 方法级注解优先，找不到再找类级（`AnnotatedElementUtils.findMergedAnnotation`）。
4. 异步入库：`apiAccessLogApi.createApiAccessLogAsync(dto)`——接口 default 方法标 `@Async`（证据 `yudao-framework/yudao-common/.../biz/infra/logger/ApiAccessLogCommonApi.java`），Boot 单体内直连 `infra/api/logger/ApiAccessLogApiImpl` → `ApiAccessLogServiceImpl.createApiAccessLog`：截断 requestParams/resultMsg 超长文本 → insert；**无租户上下文时 `TenantUtils.executeIgnore` 兜底插入**。

### 2.4.3 采集点 2：错误日志（`yudao-framework/.../web/core/handler/GlobalExceptionHandler.java`）

- 所有未匹配具体处理器的 Throwable 走兜底 `defaultExceptionHandler`：构造 `ApiErrorLogCreateReqDTO`（用户信息 + exceptionName/Message/RootCauseMessage/StackTrace/ClassName/FileName/MethodName/LineNumber，见 `buildExceptionLog` 行 372）→ `apiErrorLogApi.createApiErrorLogAsync(errorLog)`（同为 @Async default）→ 返回 500 CommonResult。
- 记录失败只打 log，不影响原异常响应（try-catch 包裹）。

### 2.4.4 查询与清理

- 端点（`infra/controller/admin/logger/ApiAccessLogController.java`、`ApiErrorLogController.java`）：GET /infra/api-access-log/get|page|export-excel（perm infra:api-access-log:*）；GET /infra/api-error-log/get|page|export-excel、PUT /infra/api-error-log/update-status（body: id + processStatus 1 已处理 / 2 已忽略，perm infra:api-error-log:update-status）。
- 自动清理：`AccessLogCleanJob`/`ErrorLogCleanJob`（见 2.3.4）物理删除 14 天前数据，分批 100 条循环。

## 2.5 infra 其余组成

### 2.5.1 参数配置 config

- 表 `infra_config`（DDL 行 183，索引 idx_config_key）：category（参数分组 biz/infra…）、type tinyint（1 系统内置 2 自定义；内置不可删，`CONFIG_CAN_NOT_DELETE_SYSTEM_TYPE`）、name、config_key（唯一）、value varchar(500)、visible。
- Service：`infra/service/config/ConfigServiceImpl.java`（无 Redis 缓存，直接查库；config_key 重复校验 `CONFIG_KEY_DUPLICATE`）。
- 端点 `/admin-api/infra/config`：create/update/delete/delete-list/get/page/export-excel + `GET /get-value-by-key?key=`（getConfigKey，`ConfigController` L82；**无 @PermitAll 也无 @PreAuthorize——登录即可访问，无权限点校验**；按 key 查值，查无返回 success(null)，`visible=false` 的配置抛 `CONFIG_GET_VALUE_ERROR_IF_VISIBLE` 不返回）。
- 内置示例：`system.user.init-password=123456`（新用户初始密码，被 system 域用户创建读取）。

### 2.5.2 数据源配置 db 与表元数据

- 表 `infra_data_source_config`（DDL 行 270）：name、url(1024)、username、password。master（id 由 yml datasource 对应）隐式约定。
- Service：`infra/service/db/DataSourceConfigServiceImpl.java`（create/update/delete/list，**无缓存**，直接查库；动态数据源本身的注册由 framework dynamic-datasource 完成）。
- `DatabaseTableService`：见 2.1.1，本域在当前版本只服务代码生成。
- **差异说明**：旧版 yudao 有"数据库文档"功能（DocController 导出 HTML/Word/Markdown 数据字典），本版本已移除——`infra/controller/admin/db/` 下仅 `DataSourceConfigController`。
- 端点 `/admin-api/infra/data-source-config`：create/update/delete/delete-list/get/list（perm infra:data-source-config:*）。

### 2.5.3 Redis 监控

`infra/controller/admin/redis/RedisController.java`：GET /infra/redis/get-info 返回 Redis info（内存/键数等，RedisConvert 组装），供前端"监控"页展示；无写操作。

### 2.5.4 demo 示例（代码生成器的三类样板）

| 示例 | 模板类型 | 表 | 后端包 |
|---|---|---|---|
| demo01 联系人 | 单表 ONE | `yudao_demo01_contact` | `infra/controller/admin/demo/demo01` |
| demo02 分类 | 树表 TREE（parent_id） | `yudao_demo02_category` | `infra/controller/admin/demo/demo02` |
| demo03 学生 | 主子表三种：normal(课程 course)/inner(年级 grade)/erp(学生 student+course) | `yudao_demo03_student/course/grade` | `infra/controller/admin/demo/demo03/{normal,inner,erp}` |

（DDL 见 ruoyi-vue-pro.sql 行 10240-10390；controller/service/dal 目录即生成器产物的标准形态，复现时可对照。）

### 2.5.5 模块内 API 供跨模块调用（`infra/api/`）

`ConfigApi`（按 key 查参数）、`FileApi`（createFile）、`ApiAccessLogApi`/`ApiErrorLogApi`（异步建日志）、`SseSenderApi`/`WebSocketSenderApi`（向用户发消息）。Boot 单体内为本地 @Service 实现（如 `api/file/FileApiImpl.java`），Cloud 下换 RPC——这是 codegen 判定 `cloudEnable` 的分界。

### 2.5.6 SSE 与 WebSocket 推送

- 配置（application.yaml `yudao.websocket` / `yudao.sse`）：websocket enable=true、path=/infra/ws、sender-type=local（可选 redis/rocketmq/kafka/rabbitmq 多机广播）；sse enable=false、path=/infra/sse、heartbeat-interval=25s、emitter-timeout=30m、retry-interval=5s、send-timeout=3s、max-send-failures=3。
- infra 侧提供 `SseSenderApi`/`WebSocketSenderApi` 与 controller/admin/sse（send 消息给指定用户/全部），供通知公告 push 等业务复用（见 2.7.1）。

## 2.6 system 字典 dict

### 2.6.1 两张表（DDL：`system_dict_data` 行 528、`system_dict_type` 行 2744；均**无 tenant_id，全平台共享**）

`system_dict_type`：name（字典名称）、type varchar(100)（字典编码，唯一）、status(0 开启/1 禁用)、remark、**deleted_time datetime**（删除时间，逻辑删除的辅助字段）。
`system_dict_data`：sort、label（标签）、value varchar(100)（键值）、dict_type varchar(100)（关联 type 字段而非外键）、status、color_type（default/primary/success/info/warning/danger，前端 Tag 配色）、css_class、remark。

### 2.6.2 Service 规则（`system/service/dict/DictTypeServiceImpl.java`、`DictDataServiceImpl.java`）

1. 类型：name 唯一、type 编码唯一（`validateDictTypeNameUnique`/`validateDictTypeUnique`）；**删除前校验该 type 下有数据则报 `DICT_TYPE_HAS_CHILDREN`**；删除走 `updateToDelete(id, now)`（逻辑删除 + 写 deleted_time，规避唯一索引冲突）。
2. 数据：必须引用已存在且未删除的 dict_type（`validateDictTypeExists`）；同一 dictType 下 value 唯一（`validateDictDataValueUnique`）；列表按 `dictType 升序 + sort 升序` 双比较器排序。
3. 全部查询直接走 MySQL（Service 层无缓存）。

### 2.6.3 缓存策略（重点）

- **system 模块自身对字典无 Redis 缓存**（`system/dal/redis/` 下只有 auth/oauth2/sms 三个 DAO，无 dict）。
- 框架侧本地缓存：`yudao-framework/yudao-spring-boot-starter-excel/.../dict/core/DictFrameworkUtils.java`——静态 `LoadingCache<String, List<DictDataRespDTO>>`，`buildAsyncReloadingCache(Duration.ofMinutes(1))`（**1 分钟异步刷新的本地缓存**），load 走 `DictDataCommonApi.getDictDataList(dictType)`；供 Excel 导出 DictConvert、操作日志解析函数等后端场景使用；`clearCache()` 全量失效。
- 前端场景：直接调精简接口全量拉取后由前端缓存（无后端失效问题）。
- 对比完整版 yudao：完整版用 Redis 缓存 + 消息失效；boot-mini 简化为本地 1 分钟滑动刷新。

### 2.6.4 API 端点

`DictTypeController`（基路径 /admin-api/system/dict-type）：

| 方法 | 路径 | 说明 | perm |
|---|---|---|---|
| POST | /create | 创建（name/type 唯一校验） | system:dict:create |
| PUT | /update | 修改 | system:dict:update |
| DELETE | /delete?id、/delete-list | 删除（有数据报错） | system:dict:delete |
| GET | /page | 分页（name/type/status） | system:dict:query |
| GET | /get?id | 详情 | system:dict:query |
| GET | /simple-list | 全部类型精简列表（**无 perm**，前端下拉） | 无 |
| GET | /export-excel | 导出 | system:dict:query |

`DictDataController`（/system/dict-data）：create/update/delete/delete-list/page/get/export-excel + **GET /simple-list（返回全部字典数据 `List<DictDataSimpleRespVO>`，无 perm，前端字典渲染的统一入口）**。perm 与类型一致（system:dict:*）。

## 2.7 system 通知公告 notice 与站内信 notify

### 2.7.1 通知公告（单表）

- 表 `system_notice`（DDL 行 6918，带 tenant_id）：title varchar(50)、content text、type tinyint（1 通知/2 公告）、status（0 正常/1 关闭）。
- Service：纯 CRUD（`system/service/notice/NoticeServiceImpl.java`），无缓存无流程。
- 端点（`NoticeController`，/admin-api/system/notice，perm system:notice:*）：POST /create、PUT /update、DELETE /delete?id、/delete-list、GET /page、GET /get?id。
- 特色端点 **POST /push?id&transport**（perm system:notice:update）：按 transport=WEBSOCKET（默认，兼容旧值）或 SSE，把公告对象以 `notice-push` 消息推给**在线的 ADMIN 用户**（`webSocketSenderApi.sendObject(UserTypeEnum.ADMIN, "notice-push", notice)` / `sseSenderApi.sendObject(...)`）——公告本身不做逐人投递，只有在线推送。

### 2.7.2 站内信 notify（模板 + 消息两表）

- 表 `system_notify_template`（DDL 行 7073，无 tenant_id）：name、code(唯一语义)、nickname（发送人显示名）、content varchar(1024)（`{param}` 占位）、type、params（JSON 数组字符串）、status、remark。
- 表 `system_notify_message`（DDL 行 6946，带 tenant_id，索引 idx_user_id_user_type_read_status）：user_id、user_type、template_id、template_code、template_nickname、template_content（渲染后）、template_type、template_params、read_status bit(1)、read_time。
- 发送流程（`system/service/notify/NotifySendServiceImpl.java#sendSingleNotify`）：
  1. 按 code 取模板：`getNotifyTemplateByCodeFromCache`——**Spring Cache @Cacheable(cacheNames="notify_template", key="#code")**（Redis，见 `system/dal/redis/RedisKeyConstants.NOTIFY_TEMPLATE`；模板增删改 @CacheEvict allEntries）。
  2. 模板禁用直接返回 null 不发送（记 info 日志）。
  3. `validateTemplateParams` 校验模板声明的 params 必传。
  4. `StrUtil.format(content, params)` 渲染 → `notifyMessageService.createNotifyMessage` 插入消息表 → 返回消息 id。**同步落库，无 MQ**。
- 消息操作端点（`NotifyMessageController`，/system/notify-message，用户本人操作均无 perm）：GET /get（perm system:notify-message:query，管理端）、GET /page（同）、GET /my-page、PUT /update-read?ids（标记已读）、PUT /update-all-read、GET /get-unread-list（默认最近 10 条）、GET /get-unread-count（未读数，供小红点轮询）。
- 模板管理端点（`NotifyTemplateController`，/system/notify-template，perm system:notify-template:*）：create/update/delete/delete-list/get/page/simple-list + **POST /send-notify**（body: userId/userType/templateCode/templateParams，手动触发一次发送，perm `system:notify-template:send-notify`）。

## 2.8 system 短信 sms

### 2.8.1 四张表（DDL 行 9784-9930）

| 表 | 关键字段 |
|---|---|
| `system_sms_channel` | signature（签名）、code（渠道编码）、status、api_key、api_secret、callback_url（接收回执的回调地址）、remark。无 tenant_id |
| `system_sms_template` | type（1 验证码/2 通知/3 营销/4 个人订阅）、status、code、name、content（`{param}` 占位）、params(JSON 数组)、api_template_id（三方平台的模板 id）、channel_id、channel_code |
| `system_sms_log` | channel_id/channel_code、template_id/code/type/content/params、api_template_id、mobile、user_id/user_type、send_status(0 初始化/1 成功/2 失败/3 不发送)、send_time、api_send_code/api_send_msg/api_request_id/api_serial_no、receive_status(0 未接收/1 已接收/2 接收失败)、receive_time、api_receive_code/api_receive_msg |
| `system_sms_code`（带 tenant_id，索引 idx_mobile） | mobile、code varchar(6)、create_ip、scene（SmsSceneEnum）、today_index（今日第几条）、used tinyint、used_time、used_ip |

渠道枚举 `SmsChannelEnum`（`system/framework/sms/core/enums/SmsChannelEnum.java`）：DEBUG_DING_TALK（调试，钉钉机器人代替真实短信）/ ALIYUN / TENCENT / HUAWEI / QINIU。每渠道一个 `SmsClient` 实现（`system/framework/sms/core/client/impl/*.java`），`SmsClientFactoryImpl` 按渠道 id 缓存实例（渠道配置变更时重建）。

### 2.8.2 短信发送流程（`system/service/sms/SmsSendServiceImpl.java#sendSingleSms`）

1. 校验模板：`smsTemplateService.getSmsTemplateByCodeFromCache(templateCode)`——**Redis @Cacheable("sms_template", key="#code")**，增删改 @CacheEvict allEntries；不存在报 `SMS_SEND_TEMPLATE_NOT_EXISTS`。
2. 校验渠道：模板 channel_id 对应渠道必须存在（`SMS_CHANNEL_NOT_EXISTS`）。
3. 校验手机号非空（`SMS_SEND_MOBILE_NOT_EXISTS`）；mobile 为空时按 userId+userType 反查（admin 查 `system_users.mobile`、member 走 MemberService API）。
4. `buildTemplateParams`：按模板 `params` 声明顺序输出 `List<KeyValue>`（**有序**——腾讯云等平台按数组下标取参），缺参报 `SMS_SEND_MOBILE_TEMPLATE_PARAM_MISS`。
5. `formatSmsTemplateContent` 渲染内容；`isSend = 模板启用 && 渠道启用`；**先插 sms_log**（isSend=false 时 send_status=3 不发送，日志仍留档）。
6. isSend=true → `SmsProducer.sendSmsSendMessage(logId, mobile, channelId, apiTemplateId, params)`：Boot 单体用 **Spring 事件当 MQ**（`applicationContext.publishEvent(SmsSendMessage)`，证据 `system/mq/producer/sms/SmsProducer.java`；Cloud 下换 RocketMQ）。
7. `system/mq/consumer/sms/SmsSendConsumer` `@EventListener onMessage` → `smsSendService.doSendSms(message)`：`smsChannelService.getSmsClient(channelId).sendSms(...)` → `updateSmsSendResult(logId, success, apiCode, apiMsg, apiRequestId, serialNo)` 回写日志。
8. 接收回执：渠道控制台配置 `callback_url` → `system/controller/admin/sms/SmsCallbackController.java`（`/system/sms/callback/{channelCode}`）解析各渠道报文 → 更新 receive_status/receive_time/api_receive_code/msg。

### 2.8.3 短信验证码（`system/service/sms/SmsCodeServiceImpl.java` + `SmsCodeRedisDAO`）

配置 `yudao.sms-code`（`system/framework/sms/config/SmsCodeProperties.java`）：yaml 实际只配了 **5 项**——expire-times=10m、send-frequency=1m、send-maximum-quantity-per-day=10、begin-code/end-code（9999/9999 便于测试）；**per-IP 日上限 20 / 小时上限 10、validate-maximum-quantity=5（错误 5 次作废）是 `SmsCodeProperties` 的类字段默认值，application*.yaml 未覆盖**（可配但不必配，复现时按类默认值实现）。

发送 `sendSmsCode(mobile, scene, ip)`：
1. scene 必须在 `SmsSceneEnum`（1 会员登录/2 会员改手机/3 会员改密/4 会员忘记密码/5 会员注册；21 管理端登录/22 管理端注册/23 管理端忘记密码，各场景绑定模板 code）。
2. 频控①：同手机号+同场景，距上次发送 < send-frequency 报 `SMS_CODE_SEND_TOO_FAST`（跨场景不互斥）。
3. 频控②：同手机号当日条数（today_index，跨场景累计防绕过）≥ 上限报错。
4. 频控③（Redis，防换号轰炸）：`sms_code_send_ip_count:{yyyyMMdd}:{ip}` 日额度、`sms_code_send_ip_hour_count:{yyyyMMddHH}:{ip}` 小时额度，先占日再占时，小时超限**归还已占日额度**再报错。
5. 生成 6 位随机码（begin~end 区间）插入 sms_code 表（today_index=今日序号），经 `sendSingleSms` 按场景模板发出。

校验 `useSmsCode/validateSmsCode`：手机号+code+scene+used=false 查最新一条；不存在→`SMS_CODE_NOT_FOUND`；过期（create_time+expire-times）→`SMS_CODE_EXPIRED`；已用→`SMS_CODE_USED`；校验错误次数经 Redis `sms_code_validate_count:{id}` 预占计数，达到 validate-maximum-quantity 作废 →`SMS_CODE_EXCEED_VALIDATE_MAXIMUM_QUANTITY`；通过则置 used=true+used_time/used_ip。

### 2.8.4 API 端点

| Controller | 端点 | perm |
|---|---|---|
| SmsChannelController /system/sms-channel | create/update/delete/delete-list/get/page/simple-list | system:sms-channel:* |
| SmsTemplateController /system/sms-template | create/update/delete/delete-list/get/page/simple-list/export-excel + **POST /send-sms**（mobile+userId+userType+templateCode+params 手动发送） | system:sms-template:*（send-sms 专属 perm） |
| SmsLogController /system/sms-log | get/page/export-excel（只读） | system:sms-log:* |
| SmsCallbackController /system/sms/callback/{channelCode} | 渠道回执（各渠道格式不同） | 无（渠道回调） |

## 2.9 system 邮件 mail

### 2.9.1 三张表（DDL 行 3277-3377）

| 表 | 关键字段 |
|---|---|
| `system_mail_account` | mail（邮箱地址）、username、password、host（SMTP 域名）、port、ssl_enable、starttls_enable、timeout(毫秒,0 不限)。无 tenant_id |
| `system_mail_template` | name、code、account_id、nickname（发件人显示名）、title（标题模板）、content varchar(10240)（正文模板，HTML）、params(JSON 数组)、status、remark |
| `system_mail_log` | user_id/user_type、to_mails/cc_mails/bcc_mails(各 1024)、account_id、from_mail、template_id/code/nickname/title/content、template_params、send_status、send_time、send_message_id、send_exception varchar(4096) |

### 2.9.2 发送流程（`system/service/mail/MailSendServiceImpl.java#sendSingleMail`）

1. 校验模板（Redis @Cacheable("mail_template", key="#code")）与账号（@Cacheable("mail_account", key="#id")），校验模板 params 必传。
2. 组装收件人：userId/userType 对应用户的 email（admin→system_users.email、member→MemberService）+ 显式 to/cc/bcc，逐个 `Validator.isEmail` 过滤；to 为空报 `MAIL_SEND_MAIL_NOT_EXISTS`。
3. 标题渲染 `StrUtil.format(title, params)` 后做 HTML 实体反转义（&amp;/&lt;/&gt;/&quot;/&#39;/&nbsp;——标题按纯文本处理）；正文 `formatMailTemplateContent` 同为 StrUtil.format。
4. `isSend = 模板启用`；先插 mail_log（禁用时只记日志）。
5. `MailProducer.sendMailSendMessage` → Spring 事件（同短信机制）→ `MailSendConsumer` → `doSendMail(message)`：
   1. `buildMailAccount` 构造 hutool `MailAccount`（from=`nickname <mail>`、auth、host/port/ssl/starttls/timeout）。
   2. `MailUtil.send(account, to, cc, bcc, title, content, true(isHtml), attachments)` —— **hutool MailUtil 直发，支持附件**。
   3. 成功回写 `send_message_id`；异常回写 `send_exception`（`updateMailSendResult`）。

### 2.9.3 API 端点

| Controller | 端点 | perm |
|---|---|---|
| MailAccountController /system/mail-account | create/update/delete/delete-list/get/page/simple-list | system:mail-account:* |
| MailTemplateController /system/mail-template | create/update/delete/delete-list/get/page/simple-list + **POST /send-mail** | system:mail-template:*（send-mail 专属） |
| MailLogController /system/mail-log | get/page（只读，无导出） | system:mail-log:* |

## 2.10 system 登录日志 login_log 与操作日志 operate_log

### 2.10.1 登录日志

表 `system_login_log`（DDL 行 3246，带 tenant_id，索引 idx_username/idx_create_time）：log_type bigint、trace_id、user_id、user_type、username varchar(50)、**result tinyint（登录结果）**、user_ip、user_agent。

- 日志类型 `LoginLogTypeEnum`（`system/enums/logger/LoginLogTypeEnum.java`）：100 账号登录 / 101 社交登录 / 103 手机登录 / 104 短信登录 / 105 扫码登录；200 自己登出 / 202 强制退出。
- 成功失败判定：`LoginResultEnum`（`system/enums/logger/LoginResultEnum.java`）——0 成功；10 账号或密码不正确；20 用户被禁用；30 图片验证码不存在；31 图片验证码不正确；…其余登录链路错误码。记录点在认证域（`AdminAuthServiceImpl.login` 等）：登录成功/抛 ServiceException（携带 result 错误码）后调 `loginLogService.createLoginLog(dto)`。
- Service：`system/service/logger/LoginLogServiceImpl.java` 纯 insert + page/get 查询（无缓存无异步——登录动作低频，同步写）。
- 端点（`LoginLogController` /system/login-log，只读）：get（perm system:login-log:query）、page、export-excel（perm system:login-log:export）。查询条件含 username、log_type（多选）、result、user_ip、时间区间。

### 2.10.2 操作日志（V2 版本）

表 `system_operate_log`（DDL 行 7258，带 tenant_id，索引 idx_user_id/idx_create_time）：trace_id、user_id、user_type、**type varchar(50)（操作模块类型，如"角色"）、sub_type varchar(50)（操作名，如"创建角色"）、biz_id bigint（业务数据编号）**、action varchar(2000)（操作内容描述）、success bit(1)、extra varchar(2000)、request_method/url、user_ip、user_agent。

机制：**基于第三方 mzt-biz-log（美团的 biz-log）注解化操作日志**：
1. 业务 Service 方法标注 `@LogRecord(type=..., subType=..., bizNo="{{#role.id}}", success=...)`（SpEL 取值），证据：`system/service/permission/RoleServiceImpl.java` 行 56/76、`system/service/user/AdminUserServiceImpl.java`。system 域当前在角色/用户两处使用（infra 域暂无）。
2. mzt-biz-log 的 LogRecordInterceptor 解析注解并调 `ILogRecordService.record(LogRecord)`；yudao 提供 `yudao-framework/yudao-spring-boot-starter-security/.../operatelog/core/service/LogRecordServiceImpl.java`：填充用户字段（SecurityFrameworkUtils.getLoginUser，兼容 rpc/mq/job 非 web 上下文）、模块字段（type/subType/bizId/action/extra）、请求字段（method/url/ip/ua）→ **`operateLogApi.createOperateLogAsync(reqDTO)` 异步落库**（@Async default 方法，`yudao-common/.../biz/system/logger/OperateLogCommonApi.java`）→ `system/service/logger/OperateLogServiceImpl.createOperateLog` 直接 insert。
3. 模板变量与 `{{#xxx}}` 差异分析由 mzt-biz-log 内部完成（第三方库行为，复现时等价实现为：方法执行成功后按 SpEL 生成 action/bizId，失败记录 fail 日志）。
4. 前端展示的"日志类型/操作名"下拉来自各业务模块常量类（如 `OperateLogSystemConstants`/`LogRecordConstants` 中定义的 type/subType 常量与模板文案）。

端点（`OperateLogController` /system/operate-log，只读）：get?id、page（userId/userType/type/subType/bizId/action 模糊/时间区间/排序）、export-excel（perm system:operate-log:query|export）。

## 2.11 system 部门 dept 与岗位 post（管理接口部分）

### 2.11.1 部门（树表）

表 `system_dept`（DDL 行 483，带 tenant_id）：name varchar(30)、parent_id（根 0）、sort、leader_user_id、phone(11)、email(50)、status(0 正常/1 停用)。

Service 规则（`system/service/dept/DeptServiceImpl.java`）：
1. 创建/修改：同父部门下 name 唯一（`validateDeptNameUnique`）。
2. **防环校验 `validateParentDept(id, parentId)`**：parentId 不能是自身；从 parent 沿 `parent_id` 向上遍历整条祖先链，若回到 id 自身则报 `DEPT_PARENT_IS_CHILD`（防 A→B→A 环）。
3. 删除：存在子部门报 `DEPT_EXITS_CHILDREN`；批量删除另有数据权限校验（`validateDeptListDataScope`）与关联用户校验。
4. 缓存：`dept_children_ids:{id}`（Redis，子部门编号集合，@Cacheable/@CacheEvict，见 `system/dal/redis/RedisKeyConstants.DEPT_CHILDREN_ID_LIST`）——供用户/角色过滤子部门场景。

端点（`DeptController` /system/dept）：POST /create（system:dept:create）、PUT /update、DELETE /delete?id、DELETE /delete-list、GET /list（perm system:dept:query，全量列表按条件）、GET /simple-list（无 perm，前端部门下拉）、GET /get?id。

### 2.11.2 岗位

表 `system_post`（DDL 行 7294，带 tenant_id）：code varchar(64)（唯一）、name、sort、status、remark。与用户的关联表 `system_user_post`（user_id+post_id，认证代理覆盖范围，此处只列存在性）。

Service：`system/service/dept/PostServiceImpl.java`——code/name 唯一校验（`validatePostNameUnique`/`validatePostCodeUnique`）；删除校验被用户引用（`POST_HAVE_USER`）。

端点（`PostController` /system/post）：create/update/delete/delete-list/get/simple-list（无 perm）/page/export-excel，perm system:post:*。

## 2.12 system 社交登录 social

### 2.12.1 三张表（DDL 行 9931-10025）

| 表 | 关键字段 | 说明 |
|---|---|---|
| `system_social_client` | name、social_type、user_type、client_id、client_secret、agent_id（企业微信）、public_key、status。**带 tenant_id**（租户可各自配置小程序密钥） | 平台客户端配置 |
| `system_social_user` | type、openid(32)、token、raw_token_info(JSON)、nickname、avatar、raw_user_info(JSON)、code、state。带 tenant_id；索引 idx_type_openid、idx_type_code_state | 社交平台用户 |
| `system_social_user_bind` | user_id、user_type、social_type、social_user_id。带 tenant_id；索引 idx_user_type_social_user_id | 本系统用户↔社交用户绑定 |

socialType 取值 `SocialTypeEnum`：微信小程序/微信公众号/钉钉(OA 与 V2)/企业微信等（`system/enums/social/SocialTypeEnum.java`）。底层依赖：**JustAuth**（通用 OAuth，配置段 `justauth.type.*`）+ **WxJava**（微信小程序/公众号专用能力，`wx.miniapp/wx.mp` 配置）。

### 2.12.2 核心流程（`system/service/social/SocialUserServiceImpl.java`）

授权并获取社交用户 `authSocialUser(socialType, userType, code, state, redirectUri)`：
1. **先查库** `selectByTypeAndCodeAnState(type, code, state)`——code 只能用一次，但"社交登录未绑定时"流程会用同一 code 两次（登录校验+绑定），第二次直接命中库。
2. 未命中 → `socialClientService.getAuthUser(type, userType, code, state, redirectUri)`（JustAuth `AuthRequest` 或 WxJava；微信小程序是 jscode2session）拿 `AuthUser`。
3. 按 openid 查 `social_user`：无则 insert，有则 update（先 `clean()` 清空基础字段再 set，保证 update_time 刷新）；保存 token/raw 信息 + 最后一次 code/state。

绑定 `bindSocialUser(SocialUserBindReqDTO)`（@Transactional）：
1. authSocialUser 拿社交用户。
2. 双向解绑：该社交用户在当前 userType 下的旧绑定删除（一个社交用户同一 user_type 只绑一个本系统用户）；该本系统用户同 socialType 的旧绑定删除（一个用户每平台只绑一个账号）。
3. 插入新 `social_user_bind`，返回 openid。

解绑 `unbindSocialUser(userId, userType, socialType, openid)`：按 openid 找社交用户 → 删绑定。
反查 `getSocialUserByUserId(userType, userId, socialType)`：bind 表 → social_user 表，返回 openid/nickname/avatar。
`getSocialUserByCode(userType, socialType, code, state, redirectUri)`：authSocialUser 后查绑定，供登录链路判断"是否已有系统用户"。

客户端管理 `SocialClientServiceImpl`：按 socialType+userType 取 `system_social_client` 配置（查不到回落 justauth 配置段）；WxMaService 实例按 `clientId` 用 Guava LoadingCache 异步刷新缓存；另有发送小程序订阅消息能力（`sendSubscribeMessage`）。

### 2.12.3 API 端点

| Controller | 端点 | 说明 |
|---|---|---|
| SocialUserController /system/social-user（登录态操作，无 perm） | POST /bind（body: socialType+code+state，绑定当前用户）、DELETE /unbind（socialType+openid）、GET /get-bind-list（当前用户绑定列表） | 管理后台个人中心 |
| SocialUserController（管理端） | GET /get?id、GET /page（perm system:social-user:query） | 社交用户查询 |
| SocialClientController /system/social-client | create/update/delete/delete-list/get/page（perm system:social-client:*）、POST /send-subscribe-message（发小程序订阅消息，perm system:social-client:query） | 租户级平台配置 |

登录流程中社交登录的入口（/admin-api/system/auth/social-login 等）属认证域；本域只提供上述用户/绑定/客户端能力，社交登录 JustAuth 全链路（两种进入方式、绑定分支、配置合并）→ 见 04 章 §4.2。

## 2.13 system 租户管理域 tenant

> 范围声明：本节是**租户管理域**（租户/套餐的增删改查与初始化）。多租户运行机制（TenantLineInnerInterceptor、TenantContext、忽略策略等 framework 层）由认证与机制章覆盖，本节只引用其入口 `TenantUtils`。

### 2.13.1 两张表（DDL 行 10026 / 10060，均无 tenant_id——自身是全局表）

`system_tenant`：name varchar(30)（唯一）、**contact_user_id bigint（租户管理员的用户编号，创建后回写）**、contact_name、contact_mobile、status(0/1)、websites varchar(1024)（绑定域名 JSON 数组，用于域名识别租户）、package_id（套餐）、expire_time（过期时间）、account_count（账号数量上限）。
`system_tenant_package`：name（唯一）、status、remark、**menu_ids text（该套餐可用菜单编号 JSON 数组）**。

### 2.13.2 建租户流程（`system/service/tenant/TenantServiceImpl.java#createTenant`，@DSTransactional + @DataPermission(enable=false)）

1. 校验：租户名不重复（`validTenantNameDuplicate`）；websites 每个域名不与其他租户重复（`validTenantWebsiteDuplicate`）；套餐存在且启用（`tenantPackageService.validTenantPackage`，禁用报 `TENANT_PACKAGE_DISABLE`）。
2. 插入 `system_tenant`（此时 contact_user_id 为空）。
3. `TenantUtils.execute(tenant.getId(), () -> {...})`——切换租户上下文执行初始化（`yudao-framework/yudao-spring-boot-starter-biz-tenant/.../core/util/TenantUtils.java`；GLOBAL_TENANT_ID=0 为平台共享数据；execute 内 setTenantId+setIgnore(false)，finally 恢复）：
   1. **创建租户管理员角色**：name/code 用 `RoleCodeEnum.TENANT_ADMIN`（`tenant_admin`），sort=0，`roleService.createRole(reqVO, RoleTypeEnum.SYSTEM)`；
   2. `permissionService.assignRoleMenu(roleId, tenantPackage.getMenuIds())`——角色权限=套餐菜单全量；
   3. **创建管理员用户**：`userService.createUser(...)`（username/password 来自 createReqVO 的用户名字段，复用用户创建的部门初始化逻辑），`permissionService.assignUserRole(userId, [roleId])`；
   4. 回写 `tenant.contact_user_id = userId`。
4. 注意：租户初始化只建"角色+用户"，**不复制任何业务数据**；租户自己的部门等数据由其管理员后续自建（框架租户隔离自动生效）。

### 2.13.3 套餐变更的权限联动

- `TenantServiceImpl.updateTenant`：套餐变化时调 `updateTenantRoleMenu(tenantId, newMenuIds)`——在租户上下文内遍历该租户**全部角色**：`tenant_admin` 角色直接重置为套餐菜单；普通角色取"现有菜单 ∩ 套餐菜单"（`CollUtil.intersectionDistinct`）重分配，即**超出套餐的权限被剪掉**。
- `TenantPackageServiceImpl.updateTenantPackage`：菜单变化时查出该套餐下**所有租户**（`getTenantListByPackageId`），逐个调用上述 updateTenantRoleMenu——改一次套餐全量生效。
- 删除约束：内置租户不可删/不可改（id=1，`TENANT_CAN_NOT_UPDATE_SYSTEM`，`isSystemTenant`）；套餐被任一租户引用不可删（`getTenantCountByPackageId>0` → `TENANT_PACKAGE_USED`）。
- 有效期与状态校验：`validTenant(id)`——租户不存在/停用/过期分别报 `TENANT_NOT_EXISTS`/`TENANT_DISABLE`/`TENANT_EXPIRE`（登录链路调用）。

### 2.13.4 租户与用户的关联约束

- 用户表带 tenant_id（归认证章），租户上下文由框架按"请求头 tenant-id / 域名匹配 websites / 登录用户租户"注入。
- 账号数量限制：`account_count` 由用户创建链路读取校验（超限报错），本域只存储。
- 配置忽略清单（application.yaml `yudao.tenant`）：ignore-urls（`/jmreport/*`，无法带租户头）；ignore-visit-urls（`/admin-api/system/user/profile/**`、`/admin-api/system/auth/**`，跨租户访问个人信息豁免）；ignore-tables（默认空，即全表按 tenant_id 过滤）；**ignore-caches（9 项）：`user_role_ids`、`permission_menu_ids`、`oauth_client`、`notify_template`、`mail_account`、`mail_template`、`sms_template`、`iot:device`、`iot:thing_model_list`**——这些 cacheName 不拼租户前缀（模板类与 oauth_client 全局共享的配套约定；iot 两项为具体值，匹配是 `CollUtil.contains` 精确比对，不支持通配）。

### 2.13.5 API 端点

| Controller | 端点 | perm |
|---|---|---|
| TenantController /system/tenant | GET /get-id-by-name?name（登录页按租户名换 id，无 perm）、GET /get-by-website?website（域名识别，无 perm）、GET /simple-list（无 perm）、create/update/delete/delete-list/get/page/export-excel | system:tenant:* |
| TenantPackageController /system/tenant-package | create/update/delete/delete-list/get/page/simple-list（simple-list 无 perm） | system:tenant-package:* |
| AppTenantController /app-api/system/tenant | GET /get-by-website（App 端域名识别） | 无 |

## 2.14 yudao-server 启动装配与 application*.yaml 关键配置

### 2.14.1 application.yaml（全环境公共，`yudao-server/src/main/resources/application.yaml`）

| 配置段 | 关键项 | 值与作用 |
|---|---|---|
| spring.application / profiles | name=yudao-server、active=local | 入口为 yudao-server，默认 local profile |
| spring.servlet.multipart | max-file-size 16MB / max-request-size 32MB | 文件上传上限（叠加 2.2.3 的类型白名单） |
| spring.jackson | write-dates-as-timestamps=true 等 | 时间戳序列化 |
| spring.cache | type=REDIS、redis.time-to-live=1h | Spring Cache 后端（dict 之外的 @Cacheable 如 notify_template/sms_template/mail_* 全走这里） |
| springdoc + knife4j | enabled=true、/v3/api-docs、/swagger-ui、zh_cn | 接口文档 |
| mybatis-plus | id-type=NONE（智能适配 AUTO/INPUT）、logic-delete 1/0、encryptor.password | 全局 ORM 约定 |
| aj.captcha（验证码） | type=blockPuzzle（滑块）、cache-type=redis、water-mark=芋道源码、req-* 限流项 | **AJ-Captcha 行为验证码**（开关在 profile 层，见下）；服务认证登录使用 |
| rocketmq/kafka/rabbitmq 段 | producer group、acks、序列化等 | 多 MQ 预置配置（boot 用 Spring Event，Cloud 才真正启用） |
| yudao.security | permit-all_urls: /admin-api/mp/open/** | 免登录白名单（与 TokenHeader="Authorization"、mock 配置类 `SecurityProperties` 配套，证据 `yudao-framework/yudao-spring-boot-starter-security/.../config/SecurityProperties.java`） |
| yudao.xss | enable=false、exclude-urls | XSS 清理开关 |
| yudao.api-encrypt | enable=false、AES request/response-key | API 报文加密开关 |
| yudao.websocket | enable=true、path=/infra/ws、sender-type=local（可 redis/rocketmq/kafka/rabbitmq） | WebSocket |
| yudao.sse | enable=false、path=/infra/sse、heartbeat 25s、emitter-timeout 30m、retry 5s、send-timeout 3s、max-send-failures 3 | SSE 推送 |
| yudao.codegen | base-package=cn.iocoder.yudao、db-schemas=${master 数据源名}、**front-type=20（VUE3_ELEMENT_PLUS）**、vo-type=10（VO）、delete-batch-enable=true、unit-test-enable=false、import-enable=false | 代码生成器（2.1.6） |
| yudao.tenant | enable=true、ignore-urls=[/jmreport/*]、ignore-visit-urls=[/admin-api/system/user/profile/**、/admin-api/system/auth/**]、ignore-tables=[]、ignore-caches=[user_role_ids、permission_menu_ids、oauth_client、notify_template、mail_account、mail_template、sms_template、iot:device、iot:thing_model_list]（9 项，yaml L404-413；iot 是两条具体值，无 `iot:*` 通配写法，匹配为精确比对） | 多租户（2.13.4） |
| yudao.sms-code | expire-times=10m、send-frequency=1m、send-maximum-quantity-per-day=10、begin-code/end-code=9999（测试值） | 短信验证码（2.8.3） |
| yudao.ai / spring.ai | 各大模型 key、向量库、知识库 | AI 域（非本章范围） |

### 2.14.2 application-local.yaml（本地环境，`yudao-server/src/main/resources/application-local.yaml`）

| 配置段 | 关键项 | 值 |
|---|---|---|
| server | port | 48080（admin-api/app-api 同端口） |
| spring.autoconfigure.exclude | 排除 Druid 默认装配、**默认 QuartzAutoConfiguration**、AI 向量库自动装配 | 由 dynamic-datasource 与 starter-job 接管 |
| spring.datasource | dynamic：master/slave 双 MySQL（Druid 池，监控页 /druid/*），预置 Oracle/PG/DM/Kingbase/OpenGauss/HighGo/SQLServer 注释样例 | 多数据源 |
| spring.data.redis | 127.0.0.1:6379 db0 | 全部缓存/验证码/令牌存储 |
| spring.quartz | auto-startup=true、scheduler-name=schedulerName、job-store-type=jdbc、jdbc.initialize-schema=NEVER、org.quartz.jobStore.isClustered=true、clusterCheckinInterval=15000、misfireThreshold=60000、threadPool.threadCount=25 | 定时任务（2.3） |
| rocketmq/rabbitmq/kafka | 127.0.0.1 各自默认端口 | Cloud/MQ 预留 |
| lock4j | acquire-timeout=3000、expire=30000 | 分布式锁 |
| management/spring-boot-admin | /actuator 全暴露、admin 控制台 /admin | 监控 |
| logging | 各模块 mapper debug、ApiErrorLogMapper/JobLogMapper/SmsChannelMapper/INFO | 避免日志重复打印 |
| wx.mp / wx.miniapp | 测试号 appid/secret、config-storage type=RedisTemplate（跨节点共享 access_token，key 前缀 wx/wa） | 社交登录微信侧 |
| yudao.captcha | **enable=false**（本地关闭图片验证码，方便测试） | 登录验证码开关 |
| yudao.security | **mock-enable=true**（mock 令牌，密钥默认 test） | 本地联调 |
| yudao.access-log | **enable=false** | 访问日志总开关（关闭后 Filter 不入库） |
| yudao.demo | false | 演示模式（禁写）开关 |
| justauth.type | DINGTALK_V2、WECHAT_ENTERPRISE（含 agent-id）、WECHAT_MINI_PROGRAM、WECHAT_MP、ALIPAY，均 ignore-check-redirect-uri=true | JustAuth 社交平台配置（与 system_social_client 表二选一/回落） |

### 2.14.3 application-dev.yaml

与 local 同构（数据库/Redis/Quartz/MQ 全配），差异：`yudao.security.mock-enable` 等按环境收紧；lock4j 同款。**令牌有效期不在 yaml**：存 `system_oauth2_client` 表字段 `access_token_validity_seconds`/`refresh_token_validity_seconds`（default 客户端 1800s/2592000s，证据 ruoyi-vue-pro.sql 行 7190；签发时 `OAuth2TokenServiceImpl` 取 `clientDO.getAccessTokenValiditySeconds()` 计算 expiresTime）——属于认证域细节，此处仅指明配置位置。

## 2.15 覆盖清单与未覆盖点（如实声明）

已覆盖域（表 DDL 级字段 + 端点清单 + 流程 + 缓存/异步机制 + 源码证据）：
1. infra：codegen 代码生成（2.1）、file 文件（2.2）、job 定时任务（2.3）、apilog 访问/错误日志（2.4）、config 参数（2.5.1）、db 数据源与元数据（2.5.2）、redis 监控（2.5.3）、demo 示例（2.5.4）、sse/websocket（2.5.6）。
2. system：dict（2.6）、notice+notify（2.7）、sms（2.8）、mail（2.9）、login_log+operate_log（2.10）、dept+post 管理接口（2.11）、social（2.12）、tenant 管理域（2.13）。

未覆盖或移交说明：
1. **错误码管理**：本版本不存在该模块（无表、无 Controller；`infra_codegen` 生成的 errorcode 模板只是把错误码常量类写进 api 模块的 `ErrorCodeConstants`，由人工合并）。完整版 yudao 亦无独立"错误码管理"界面（那属于更早 RuoYi 版本）。
2. **敏感词**：本版本不存在（无 `system_sensitive_word` 表、无 service/controller；完整版 yudao-boot 有，boot-mini 精简掉了）。
3. **数据库文档（db doc）**：本版本已移除 DocController（2.5.2 已说明），db 域仅剩数据源配置与表元数据服务。
4. 认证鉴权与多租户 framework 机制：归 01 章；用户/角色/菜单/权限管理端点清单见 01 章 §1.10.6（审查缺失项 M1 已由 01 章补全）；OAuth2 开放端点与授权码模式 → 见 04 章 §4.1；社交登录全链路 → 见 04 章 §4.2。本章只在交叉处（token 有效期位置、ignore-caches、TenantUtils 入口）给出指引。
5. mzt-biz-log 内部拦截器/AOP 细节、JustAuth/WxJava 库内部行为：第三方库，本章写到 yudao 集成边界为止。
6. infra demo03 三种主子表 controller/vo 的逐字段清单、各前端模板 .vm 的逐行逻辑：属"生成产物样例"，复现时以 2.1 的规则 + `resources/codegen/` 模板目录为准，未逐一展开。
7. system_oauth2_client、system_users、system_role 等认证/组织表的完整 DDL 未在本章展开（属另一章）。

## 2.16 审查补遗（缺失项处理，2026-12 修订）

> 依据 05 审查报告缺失清单（M2/M3/M4/M5/M7/M8/M9/M10/M11）：已被 04 章覆盖的只给指引不展开；归属本章且 04 章未覆盖的，在此给出源码核实过的最小补全。各条附证据路径。

1. **OAuth2 开放端点/客户端管理**（M2）→ 见 04 章 §4.1（OAuth2OpenController 的 token/authorize/check-token 五 grantType 全流程、approve/code 生命周期、OAuth2UserController 的 scope 校验）；客户端管理端点在 04 章 §4.1.5 复现步骤中以 `POST /admin-api/system/oauth2-client/create` 出现。
2. **WebSocket/SSE 框架机制**（M9 部分、M10）→ 见 04 章 §4.8（握手鉴权、JsonWebSocketMessageHandler 路由、WebSocketMessageListener 扩展点即 M10 的 DemoWebSocketMessageListener 所实现接口、SSE 连接/心跳）。
3. **infra SSE 管理端点清单**（M11）：`infra/controller/admin/sse/SseController.java`（基路径 /infra/sse）共 2 个端点——GET /get-config（无权限注解，返回 `SseConfigRespVO{websocketEnabled, sseEnabled, ssePath, sseHeartbeatInterval, sseRetryInterval}`，SSE/WS 关闭时对应 sender/properties Bean 不注入、开关为 false）；POST /send-demo（perm `infra:sse:send`，body `SseDemoSendReqVO{text, toUserId 可选}`；SSE 未开启抛 501"SSE 未开启，请配置 yudao.sse.enable=true"；消息类型常量 `demo-sse-test`，未指定接收人时发给全部 ADMIN）。
4. **system ip 域**（M3）：`system/controller/admin/ip/AreaController.java`（基路径 /system/area，两端点均无权限注解、登录即可）——GET /tree（返回 `List<AreaNodeRespVO>` 地区树）、GET /get-by-ip?ip（按 ip 解析地区名，查不到返回空串）。数据与解析来自 framework `yudao-spring-boot-starter-biz-ip`（`ip/core/Area.java`、`AreaTypeEnum`、`AreaUtils`（地区树/格式化工具）、`IPUtils`（geoip 离线库解析 ip→地区 id），与认证无关）。前端地区选择器的数据源即 /tree。
5. **App 端 controller**（M4）：`system/controller/app/` 下共 3 套——`AppDictDataController`（GET /app-api/system/dict-data/type?type=，@PermitAll，返回该类型启用字典数据 `List<AppDictDataRespVO>`）、`AppAreaController`（GET /app-api/system/area/tree，@PermitAll）、`AppTenantController`（2.13.5 已列）。
6. **MemberService 桩**（M5）：`system/service/member/MemberService(+Impl)`——sms/mail 发送时 mobile/email 为空且 userType=MEMBER 的反查桩：经反射 `SpringUtil.getBean("…module.member.api.user.MemberUserApi")` 拿 Bean 后 invoke `getUser(id)`/`getMobile()`/`getEmail()`（`MemberServiceImpl`）。**如实**：boot-mini 无 member 模块时 `ClassUtil.loadClass` 找不到该类，实际调用会抛异常——桩只在引入 member 模块后可用；admin 侧反查直接查 `system_users`，不经此类。
7. **AdminUserProducer / AdminUserProfileUpdateMessage**（M7）：`system/mq/producer/user/AdminUserProducer.sendUserProfileUpdateMessage(userId, nickname, avatar)` 发布 Spring 事件 `AdminUserProfileUpdateMessage`（`system/api/message/user/`）；触发点在 `AdminUserServiceImpl.updateUserProfile`（L211-228，仅昵称/头像实际变化时发，注释注明供下游订阅如 IM 模块推 FRIEND_INFO_UPDATED）。**如实**：boot-mini 内无任何消费者（mq/consumer 仅 mail/sms），事件发出后无人处理。
8. **OAuth2Utils / SystemWebConfiguration**（M8）：`system/util/oauth2/OAuth2Utils.java`——OAuth2 重定向与 scope 工具（buildAuthorizationCodeRedirectUri / buildImplicitRedirectUri / buildUnsuccessfulRedirect / getExpiresIn / buildScopeStr / buildScopes），行为已在 04 章 §4.1 引用处展开；`system/framework/web/SystemWebConfiguration.java`——仅注册 system 模块的 Swagger GroupedOpenApi 分组，无其他 web 定制。
9. **framework 其余 starter 内部机制**（M9 未被 04 章覆盖部分）：mq starter 含 redis pub/sub 与 stream 封装（RedisMQTemplate、AbstractRedisChannelMessageListener、AbstractRedisStreamMessageListener、RedisPendingMessageResendJob、RedisStreamMessageCleanupJob、RedisMessageInterceptor）与 rabbitmq 配置（`yudao-framework/yudao-spring-boot-starter-mq/`）；elasticsearch starter 仅一个 `YudaoElasticsearchAutoConfiguration`；biz-ip starter 见本节第 4 条。这些在 boot-mini 运行时基本闲置（短信/邮件用 Spring 事件、sender-type=local），保持"点名"深度（如实，复现按需展开）。

## 2.17 修订记录（依据 05 审查报告逐条修正，2026-12）

> 格式：审查条目 → 修正内容 → 源码证据路径。

| 审查条目 | 修正内容 | 源码证据 |
|---|---|---|
| 错误 3（config 按键查询端点双错） | §2.5.1 改为 `GET /get-value-by-key?key=`，删 @PermitAll 表述（实为无 @PermitAll 也无 @PreAuthorize，登录即可）；补 visible=false 抛 CONFIG_GET_VALUE_ERROR_IF_VISIBLE、查无返回 null | `infra/controller/admin/config/ConfigController.java` L82-93（全文件 0 处 @PermitAll） |
| 错误 4（dict 两表 DDL 行号互换） | §2.6.1 行号绑定修正：`system_dict_data`=L528、`system_dict_type`=L2744 | `sql/mysql/ruoyi-vue-pro.sql` L528/L2744（sed 验证 CREATE TABLE） |
| 错误 8（ignore-caches 清单缺 iot、iot:* 通配） | §2.13.4 补 `iot:device`、`iot:thing_model_list`（共 9 项）；§2.14.1 删 `iot:*` 改两条具体值并注明精确匹配不支持通配 | `yaml` L404-413；`FW/tenant/…/core/redis/TenantRedisCacheManager.java` L42（CollUtil.contains） |
| 含糊 5（sms-code 参数配置位置误导） | §2.8.3 标明 yaml 只配 5 项；per-IP 日 20/时 10、validate-maximum-quantity=5 为类字段默认值，yaml 未覆盖 | `system/framework/sms/config/SmsCodeProperties.java` L33-46；`yaml` L414-419 |
| 含糊 6（cacheName 与 key 精确值未给全） | 通用约定新增第 6 条：Spring Cache cacheName 用 RedisKeyConstants 常量（无 %s），手写 RedisDAO 用 %s 格式化 | `system/dal/redis/RedisKeyConstants.java`（NOTIFY_TEMPLATE 等无占位，OAUTH2_ACCESS_TOKEN 带 %s） |
| 缺失 M2/M9（部分）/M10 | 不重复展开，§2.16 第 1/2 条指向 04 章 §4.1/§4.8 | `MS/controller/admin/oauth2/OAuth2OpenController.java`、`FW/websocket/…`（04 章已覆盖） |
| 缺失 M11（infra SSE 端点清单） | §2.16 第 3 条补全 2 个端点（get-config/send-demo） | `infra/controller/admin/sse/SseController.java` |
| 缺失 M3/M4/M5/M7/M8 | §2.16 第 4-8 条给出源码核实过的最小补全（ip 域、app controller、MemberService 桩、AdminUserProducer、OAuth2Utils/SystemWebConfiguration） | `system/controller/admin/ip/AreaController.java`、`system/controller/app/`、`system/service/member/MemberServiceImpl.java`、`system/mq/producer/user/AdminUserProducer.java`、`AdminUserServiceImpl.java` L211-228、`system/util/oauth2/OAuth2Utils.java`、`system/framework/web/SystemWebConfiguration.java` |
| 缺失 M1（RBAC 端点真空，第二章声明"归另一章"） | §2.15 第 4 条改为明确指向 01 章 §1.10.6（真空消除） | 01 章 §1.10.6（5 个 Controller） |
| §2.12.3 社交登录入口指引 | "由另一章覆盖"改为明确指向 04 章 §4.2 | `MS/service/social/SocialUserServiceImpl.java`（04 章已覆盖） |

—— 本章完 ——




