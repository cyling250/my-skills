# yudao-boot-mini 完整设计（复现级）

> 本文档目标：读者（人或 AI）**不查看 yudao 任何源码**，仅凭本文档即可完整复现 yudao-boot-mini 的 `yudao-framework`、`yudao-module-system`、`yudao-module-infra` 三个模块的全部设计——底层架构、数据模型、业务逻辑、安全防护、前后端交互契约。全部结论均附源码相对路径证据（以仓库根 `yudao-boot-mini/`、`yudao-ui-admin-vue3/` 为基准）。
>
> 学习基准：gitee.com/yudaocode/yudao-boot-mini 与 yudaocode/yudao-ui-admin-vue3 主分支（克隆于 2026-12-10）。

## 0. 项目是什么

芋道（ruoyi-vue-pro / yudao）是一套**多租户 RBAC 后台管理脚手架**：Spring Boot 后端 + Vue3 管理前端分离。核心价值在其"开箱即用的基础设施"：认证鉴权（双 token + RBAC + 数据权限）、多租户隔离、操作/API 日志、代码生成器、文件服务、定时任务、短信/邮件/站内信等能力域。

| 项 | 内容 |
|---|---|
| 后端技术栈 | Spring Boot 3.x、Spring Security、MyBatis Plus、Redis（**必备依赖**）、Quartz(JDBC 集群)、 Druid、mzt-biz-log（操作日志）、JustAuth/WxJava（社交登录） |
| 前端技术栈 | Vue 3 + TypeScript + Element Plus + Vite + Pinia + axios + vue-router |
| 工程结构 | `yudao-dependencies`（BOM）→ `yudao-framework`（10 个 starter）→ `yudao-module-system` / `yudao-module-infra`（业务模块）→ `yudao-server`（装配启动）；前端 `yudao-ui-admin-vue3` |
| 数据库 | MySQL；全量 DDL 与种子数据：`sql/mysql/ruoyi-vue-pro.sql`（复现时以此脚本建库） |
| 复现硬前提 | **Redis 必须部署**：oauth2 token 缓存、字典缓存、短信模板缓存、幂等/限流均依赖 Redis；表结构初始化跑 `sql/mysql/ruoyi-vue-pro.sql` |

## 0.1 模块地图

```
yudao-framework/（10 starter，机制层）
├── yudao-spring-boot-starter-web        统一响应 CommonResult / 全局异常 / 分页 / XSS / 脱敏 / API 加密
├── yudao-spring-boot-starter-security   认证 TokenAuthenticationFilter + @ss 鉴权方法 + BCrypt 密码
├── yudao-spring-boot-starter-mybatis    BaseDO 公共字段 / 插件链 / TypeHandler
├── yudao-spring-boot-starter-redis      RedisTemplate 配置 / cacheName#ttl 缓存语法
├── yudao-spring-boot-starter-tenant     多租户上下文 / SQL 自动改写 / 忽略表策略
├── yudao-spring-boot-starter-protection 幂等 / 限流 / 分布式锁(lock4j) / 签名
├── yudao-spring-boot-starter-data-permission  数据权限 SQL 改写（部门/自定义规则）
├── yudao-spring-boot-starter-excel / job / test  Excel 导入导出 / Quartz 集成 / 测试基座
yudao-module-system/（system 业务域）
├── 认证鉴权核心：auth(登录/登出) oauth2(双 token 双表) user permission(role/menu/dept/post RBAC)
├── 其余域：dict 字典 / notice 通知 / notify 站内信 / sms 短信 / mail 邮件 / tenant 租户管理
│           operatelog 操作日志 / loginlog 登录日志 / social 社交登录
yudao-module-infra/（infra 业务域）
├── codegen 代码生成器 / file 文件服务 / job 定时任务 / apilog API 日志
├── config 参数 / db 数据源管理 / redis 监控 / demo 样板
yudao-ui-admin-vue3/（前端）
├── axios 拦截器（401 → refreshToken 无感刷新 → 失败弹窗强制下线）
├── 登录页 / 动态路由 / v-hasPermi 权限指令 / 全局错误处理
```

## 0.2 本文档结构与导读

| 章节 | 文件来源 | 内容 |
|---|---|---|
| 第一章 | `01-后端框架与认证鉴权.md` | 框架层 10 starter 机制全解 + 认证流程逐步骤 + **双 token 四表 DDL** + RBAC 八表与三级缓存鉴权链 + **RBAC 管理端点清单（38 端点）** + 安全防护汇总 + 错误码全表 + 复现顺序路线 |
| 第二章 | `02-infra与system其余域.md` | 代码生成器 / 文件服务 / 定时任务 / API 日志 / 字典 / 短信 / 邮件 / 通知站内信 / 登录与操作日志 / 租户管理域 / application.yaml 逐段配置 / SSE 端点 / 审查补遗 |
| 第三章 | `03-前端鉴权交互.md` | 前端 token 存取 / 请求响应拦截器 8 步 / **401 → 无感刷新 → 强制下线弹窗逐行逻辑** / 登录页（密码传输形态、验证码、租户）/ 动态路由与守卫 / 权限指令 / 全局错误口径 |
| 第四章 | `04-深化补遗.md` | OAuth2 授权码模式全流程（approve 表 DDL）/ 社交登录三表与逐步骤 / member vs admin 双侧 / aj-captcha 后端源码级还原 / API 加密 starter / Excel / WS·SSE / **starter 自动装配原理（13 个 imports 全列）** / @LogRecord 桥接 / infra_job 种子 / **前端契约核实（refresh-token 失败 JSON、get-permission-info schema、web-storage-cache 包装格式）** / dynamic-datasource / **强制下线三条删除链路（改密不踢线）** |
| 审查 | `05-审查报告.md` | 对抗审查报告：8 错误/11 缺失/8 含糊的仲裁轨迹（修正已回写各章，各章文末有修订记录；质量审计留痕，不属设计正文） |

> 质量声明：第一至三章已由独立审查代理对抗审查（约 70 处行号回验、13 张核心表 DDL 逐字段比对），27 条问题全部回源码核实修正（含 1 条审查误报仲裁），修正留痕见各章"修订记录"；两独立代理交叉印证的勘误（TokenCleanJob 14 天）已双确认。

复现建议顺序：先跑 `sql/mysql/ruoyi-vue-pro.sql` 建库 → 按 §1.14 复现顺序路线搭框架层 → 按第一章 §1.8–1.10 实现认证与 RBAC（端点清单直接抄 §1.10.6）→ 按第二章实现各业务域 → 按第四章实现授权码/社交/验证码/WS·SSE 等外围 → 按第三章对齐前端交互契约（前端契约 schema 以 §4.12 为准）。

## 0.3 已核实的"yudao 没有的东西"（复现时不要臆造）

- 无登录失败锁定/防暴力（安全防护表已标注"复现需自行加"）
- 无错误码管理模块、无敏感词模块、无数据库文档 DocController（本版本不存在）
- 前端无登录状态心跳/无 storage 跨 tab 同步/无闲置超时；登录密码为**明文 JSON 走 HTTPS**（内置 RSA 公私钥为遗留死代码，`login` API 显式关闭加密通道）
- token 有效期不在 yaml：在 `system_oauth2_client` 表（default access 1800s / refresh 2592000s=30 天）

---
# 第 1 章 后端框架与认证鉴权

> 本章目标：读者（AI）只看本章、不看 yudao 源码，即可完整复现 yudao-boot-mini 的框架层能力与认证鉴权（登录/登出/刷新、双 token、RBAC、数据权限、多租户拦截）设计。
> 基线版本：本仓库快照（2026-12 提取），Spring Boot 2.7 + Spring Security 5.x（javax.servlet）+ MyBatis Plus 3.5.x。
> 所有结论均附源码证据位置。

**证据路径简写约定**（全章通用，均为相对 `yudao-boot-mini/` 的路径）：

| 简写 | 实际路径 |
|---|---|
| `FW/security/…` | `yudao-framework/yudao-spring-boot-starter-security/src/main/java/cn/iocoder/yudao/framework/…` |
| `FW/web/…` | `yudao-framework/yudao-spring-boot-starter-web/src/main/java/cn/iocoder/yudao/framework/…` |
| `FW/mybatis/…` | `yudao-framework/yudao-spring-boot-starter-mybatis/src/main/java/cn/iocoder/yudao/framework/…` |
| `FW/redis/…` | `yudao-framework/yudao-spring-boot-starter-redis/src/main/java/cn/iocoder/yudao/framework/…` |
| `FW/tenant/…` | `yudao-framework/yudao-spring-boot-starter-biz-tenant/src/main/java/cn/iocoder/yudao/framework/…` |
| `FW/protection/…` | `yudao-framework/yudao-spring-boot-starter-protection/src/main/java/cn/iocoder/yudao/framework/…` |
| `FW/datapermission/…` | `yudao-framework/yudao-spring-boot-starter-biz-data-permission/src/main/java/cn/iocoder/yudao/framework/…` |
| `FW/common/…` | `yudao-framework/yudao-common/src/main/java/cn/iocoder/yudao/framework/common/…` |
| `MS/…` | `yudao-module-system/src/main/java/cn/iocoder/yudao/module/system/…` |
| `SQL` | `sql/mysql/ruoyi-vue-pro.sql`（表结构以此文件为准） |
| `yaml` | `yudao-server/src/main/resources/application.yaml` |

---

## 1.0 总览

### 1.0.1 工程结构

```
yudao-boot-mini/
├── yudao-dependencies                # BOM，统一依赖版本
├── yudao-framework/                  # 框架层，每个能力一个 starter
│   ├── yudao-common                  # 公共 POJO/错误码/工具类（无 Spring 依赖）
│   ├── yudao-spring-boot-starter-web             # web：统一响应/异常/分页/XSS/脱敏/API加密/接口日志/Swagger
│   ├── yudao-spring-boot-starter-security        # security：token 认证过滤器 + @ss 权限校验 + 操作日志桥接
│   ├── yudao-spring-boot-starter-mybatis         # mybatis：BaseDO/自动填充/插件/TypeHandler/多数据源
│   ├── yudao-spring-boot-starter-redis           # redis：RedisTemplate(JSON序列化) + 自定义TTL CacheManager
│   ├── yudao-spring-boot-starter-biz-tenant      # tenant：多租户上下文/SQL拦截/缓存/过滤器
│   ├── yudao-spring-boot-starter-protection      # protection：幂等/分布式锁(lock4j)/限流/接口签名
│   ├── yudao-spring-boot-starter-biz-data-permission  # 数据权限（部门维度 SQL 改写）
│   ├── yudao-spring-boot-starter-biz-ip          # IP 库（geoip），与认证无关
│   ├── yudao-spring-boot-starter-job / mq / excel / websocket / monitor / elasticsearch
├── yudao-module-system               # 系统管理模块（单模块，含 admin/app 两套 controller）
├── yudao-module-infra                # 基础设施模块（本章不展开）
└── yudao-server                      # 启动器，聚合模块 + application.yaml
```

### 1.0.2 一次请求的过滤器链（顺序是复现的硬约束）

`FW/common/enums/WebFilterOrderEnum.java` 定义了全部 Filter 的 order 常量：

| 顺序 | order 值 | Filter | 职责 |
|---|---|---|---|
| 1 | `Integer.MIN_VALUE` | CorsFilter | 跨域（`FW/web/…/web/config/YudaoWebAutoConfiguration.java` 注册，allowCredentials=true + 全 origin pattern） |
| 2 | `MIN_VALUE+1` | TraceFilter | 链路追踪 |
| 3 | `MIN_VALUE+500` | CacheRequestBodyFilter | 请求体缓存为可重复读（`CacheRequestBodyWrapper`），供日志/签名多次读取 |
| 4 | `+1` | ApiEncryptFilter | API 加解密（`yudao.api-encrypt.enable`，默认 false） |
| 5 | `-104` | TenantContextWebFilter | 从 header `tenant-id` 解析租户 → TenantContextHolder |
| 6 | `-103` | ApiAccessLogFilter | 访问日志（记录请求参数/结果，支持脱敏） |
| 7 | `-102` | XssFilter | XSS 清理（`yudao.xss.enable`，本仓库默认 false） |
| 8 | **`-100`（Spring Security 默认）** | Spring Security 链 | 其中 yudao 自定义的 `TokenAuthenticationFilter` 插在 `UsernamePasswordAuthenticationFilter` 之前 |
| 9 | `-99` | TenantSecurityWebFilter | 租户越权校验/租户合法性校验（必须在 Security 之后） |
| 10 | `-98` | FlowableFilter | 工作流 |
| 末 | `Integer.MAX_VALUE` | DemoFilter | 演示模式拦截写操作（`yudao.demo=true` 时启用） |

> 关键点：TenantContextWebFilter 必须在 Security 之前（Token 校验后写 TenantContextHolder 用），TenantSecurityWebFilter 必须在 Security 之后（需要拿到 LoginUser 比对租户）。这个先后关系由 order 值 -104 / -100 / -99 保证。

---

## 1.1 web starter：统一响应、异常、分页、XSS、脱敏

### 1.1.1 统一响应体 CommonResult

`FW/common/pojo/CommonResult.java`。全部 REST 接口返回该结构，Controller **显式**返回 `CommonResult.success(data)`（框架不做自动包装）：

```json
{ "code": 0, "data": {...}, "msg": "" }
```

- `code=0` 表示成功（`GlobalErrorCodeConstants.SUCCESS`）；成功时 `msg=""`。
- `getCheckedData()`：供内部调用方使用，`code` 非 0 时抛 `ServiceException(code, msg)`，否则返回 data。
- 静态工厂 `error(ErrorCode)` / `error(code, msg)`，断言 code 不能为 0。

### 1.1.2 全局错误码 GlobalErrorCodeConstants（0–999 为系统保留段）

`FW/common/exception/enums/GlobalErrorCodeConstants.java`，完整清单：

| 常量 | code | msg |
|---|---|---|
| SUCCESS | 0 | 成功 |
| BAD_REQUEST | 400 | 请求参数不正确 |
| **UNAUTHORIZED** | **401** | **账号未登录** |
| **FORBIDDEN** | **403** | **没有该操作权限** |
| NOT_FOUND | 404 | 请求未找到 |
| METHOD_NOT_ALLOWED | 405 | 请求方法不正确 |
| LOCKED | 423 | 请求失败，请稍后重试（并发冲突） |
| TOO_MANY_REQUESTS | 429 | 请求过于频繁，请稍后重试 |
| INTERNAL_SERVER_ERROR | 500 | 系统异常 |
| NOT_IMPLEMENTED | 501 | 功能未实现/未开启 |
| ERROR_CONFIGURATION | 502 | 错误的配置项 |
| REPEATED_REQUESTS | 900 | 重复请求，请稍后重试（幂等） |
| DEMO_DENY | 901 | 演示模式，禁止写操作 |
| UNKNOWN | 999 | 未知错误 |

> 注意：HTTP 响应状态码始终是 200，"401/403" 体现在 body 的 `code` 字段。前端依据 `code===401` 弹登录框、`code===403` 提示无权限——这是双 token 体系前端行为约定的锚点。

### 1.1.3 业务错误码分段 ServiceErrorCodeRange

`FW/common/exception/enums/ServiceErrorCodeRange.java`。业务码共 10 位四段 `1-sss-mmm-eee`：类型(1 位，1=业务) + 系统(3 位) + 模块(3 位) + 错误(3 位)。

出处置准（复现时以哪个文件为准）：该文件**没有任何区间常量**，只有两类注释——① javadoc 的格式说明（10 位四段）；② L32-46 的区间注释，逐行列出 `infra=[1_001,1_002)`、`system=[1_002,1_003)`、member=1_004、pay=1_007、bpm=1_009、crm=1_020、ai=1_022 等分配（与下方数值一致）。注意其 javadoc 里"002 - 商品系统"的示例已过时，与同文件的区间注释矛盾——以区间注释和各模块实际取值为准。各模块第 4 段的具体错误码定义在各模块 `ErrorCodeConstants.java`（system 在 `MS/enums/ErrorCodeConstants.java`）。

- system：`[1_002_000_000, 1_003_000_000)`；infra：`1_001_xxx`；member：`1_004_xxx`；pay：`1_007_xxx`；bpm：`1_009_xxx` 等（各模块不重叠）。
- system 模块内部：AUTH=`1_002_000_xxx`、菜单=`1_002_001_xxx`、角色=`1_002_002_xxx`、用户=`1_002_003_xxx`、部门=`1_002_004_xxx`、岗位=`1_002_005_xxx`、OAuth2 客户端=`1_002_020_xxx`（全表见 1.12）。

业务异常抛出统一走 `ServiceExceptionUtil.exception(ErrorCode, params)`（`FW/common/exception/util/ServiceExceptionUtil.java`），msg 支持 `{}` 占位符格式化；错误码定义在 `MS/enums/ErrorCodeConstants.java`。

### 1.1.4 全局异常处理器 GlobalExceptionHandler

`FW/web/…/web/core/handler/GlobalExceptionHandler.java`（`@RestControllerAdvice @Order(0)`）。异常 → CommonResult 的映射表（复现时照抄）：

| 异常 | 返回 code | msg 规则 |
|---|---|---|
| MissingServletRequestParameterException | 400 | `请求参数缺失:{参数名}` |
| MethodArgumentTypeMismatchException / InvalidFormatException / MismatchedInputException | 400 | `请求参数类型错误:…` |
| MethodArgumentNotValidException / BindException / ConstraintViolationException | 400 | `请求参数不正确:{第一条校验消息}` |
| HttpMessageNotReadableException（body 缺失） | 400 | `请求参数类型错误: request body 缺失` |
| MaxUploadSizeExceededException | 400 | `上传文件过大，请调整后重试` |
| NoHandlerFoundException | 404 | `请求地址不存在:{url}` |
| HttpRequestMethodNotSupportedException | 405 | `请求方法不正确:…` |
| HttpMediaTypeNotSupportedException | 400 | `请求类型不正确:…` |
| AccessDeniedException（@PreAuthorize 失败） | 403 | 没有该操作权限 |
| ServiceException（业务异常） | 业务码 | 业务 msg（code 为 0 时兜底按 500 处理，见 Issue #1196 修复） |
| 其它 Exception（兜底） | 500 | 系统异常；同时异步写 `infra_api_error_log`（经 `ApiErrorLogCommonApi`），并按表名前缀（bpm_/pay_/crm_…）识别"模块表未导入"返回 501 提示 |

另外提供 `allExceptionHandler(request, ex)` 公共入口：**Filter 内**（不走 SpringMVC）发生异常时也调用同一套映射逻辑，`TokenAuthenticationFilter` 与 `TenantSecurityWebFilter` 都靠它兜底。

`GlobalResponseBodyHandler`（同目录）只做一件事：把 Controller 返回的 CommonResult 记到 request attribute，供 ApiAccessLogFilter 记录响应，不改变返回结构。

### 1.1.5 API 前缀与用户类型约定

`FW/web/…/web/config/WebProperties.java`（`yudao.web`）：

- `admin-api`: prefix=`/admin-api`，controller 包匹配 `**.controller.admin.**`
- `app-api`: prefix=`/app-api`，controller 包匹配 `**.controller.app.**`

`YudaoWebAutoConfiguration` 通过 `WebMvcRegistrations#getRequestMappingHandlerMapping` 给所有 `@RestController` 按**包名**自动加 URL 前缀——Controller 类上只写 `/system/auth`，实际暴露 `/admin-api/system/auth`。

`FW/web/…/web/core/util/WebFrameworkUtils.java` 是跨 Filter 的取值枢纽：

- `getLoginUserType(request)`：优先取 request attribute（TokenAuthenticationFilter 写入），否则按 URL 前缀推断：`/admin-api`→ADMIN(2)、`/app-api`→MEMBER(1)。
- `getTenantId(request)`：读 header `tenant-id`；`getVisitTenantId(request)`：读 header `visit-tenant-id`（跨租户访问场景）。
- `setLoginUserId/setLoginUserType`：由 `SecurityFrameworkUtils.setLoginUser` 调用，写入 request attribute，供排在 Security 之后的组件（访问日志、租户校验）使用。
- 用户类型枚举 `FW/common/enums/UserTypeEnum.java`：MEMBER=1（C 端会员）、ADMIN=2（管理后台）。

### 1.1.6 分页约定

`FW/common/pojo/PageParam.java` / `PageResult.java`：

- 请求：`pageNo`（默认 1，min=1）+ `pageSize`（默认 10，min=1，**max=200**；特殊值 `-1`=`PAGE_SIZE_NONE` 表示不分页，用于导出）。
- 响应：`{ "total": Long, "list": [...] }`。
- 排序：`SortablePageParam`（`FW/common/pojo/SortablePageParam.java`）在 PageParam 上加 `SortingField[field, order(ASC/DESC)]`。

### 1.1.7 XSS 防护（双通道）

包 `FW/web/…/xss/`，配置 `yudao.xss`（`XssProperties`：`enable` 默认 true、`excludeUrls` Ant 通配）。本仓库 yaml 中 `yudao.xss.enable: false`（默认关，富文本场景需自行开启）。

复现两条通道（`YudaoXssAutoConfiguration`）：

1. **Filter 通道**：`XssFilter`（order=-102，在 CacheRequestBodyFilter 之后）包装 request 为 `XssRequestWrapper`，对 query param 做清理；`shouldNotFilter` 支持 enable 开关与 excludeUrls。
2. **Jackson 反序列化通道**：注册 `XssStringJsonDeserializer`（对 `String` 类型生效），JSON body 中的字符串字段在反序列化时清理——这解决了 Filter 包不住 `@RequestBody` JSON 的问题。

清理器 `JsoupXssCleaner`：基于 Jsoup `Safelist.relaxed()`，额外放行所有标签的 `style/class` 属性、`a[target]`、`img[src]` 的 `data:` 协议（支持 base64 图）；`prettyPrint(false)` 避免改写格式。

### 1.1.8 敏感信息脱敏

包 `FW/web/…/desensitize/`。机制：`@DesensitizeBy` 元注解 + Jackson 自定义 Serializer（`StringDesensitizeSerializer`）——**序列化响应时**对标注字段脱敏。内置两类：

- 滑动脱敏（保头留尾）：`@MobileDesensitize`(前3后4)、`@IdCardDesensitize`、`@BankCardDesensitize`、`@ChineseNameDesensitize`、`@EmailDesensitize`(正则)、`@PasswordDesensitize`(全掩码)、`@CarLicenseDesensitize`、`@FixedPhoneDesensitize`。
- 正则脱敏：`@RegexDesensitize` 自定义 pattern/matcher。

另有一层**日志脱敏**：`ApiAccessLogFilter.sanitizeParamMap/sanitizeJson` 按 `@ApiAccessLog(sanitizeKeys=[...])` 声明的 key 对记录到日志的请求参数脱敏（`FW/web/…/apilog/core/filter/ApiAccessLogFilter.java`）。

### 1.1.9 API 加密（可选）

包 `FW/web/…/encrypt/`：`@ApiEncrypt` 注解 + `ApiEncryptFilter`（order=MIN+500+1）+ AES/RSA 请求解密包装器/响应加密包装器。配置 `yudao.api-encrypt`（enable 默认 false、algorithm、request-key/response-key 须 16/24/32 位）。本仓库默认关闭。

---

## 1.2 security starter：Token 认证 + @ss 权限校验

### 1.2.1 配置项 SecurityProperties

`FW/security/…/security/config/SecurityProperties.java`（前缀 `yudao.security`）：

| 配置 | 默认值 | 说明 |
|---|---|---|
| `tokenHeader` | `Authorization` | 从该 header 取 token |
| `tokenParameter` | `token` | header 取不到时从该 query parameter 取（为 WebSocket 场景设计） |
| `mockEnable` | false | mock token 开关（`{mockSecret}{userId}` 直接伪装登录，**生产必须关**） |
| `mockSecret` | `test` | mock token 前缀 |
| `permitAllUrls` | 空 | 额外免认证 URL 列表 |
| `passwordEncoderLength` | **4** | BCrypt 强度因子（复杂度，越高越慢） |

### 1.2.2 密码编码器：BCrypt，强度 4

`FW/security/…/security/config/YudaoSecurityAutoConfiguration.java`：

```java
@Bean
public PasswordEncoder passwordEncoder() {
    return new BCryptPasswordEncoder(securityProperties.getPasswordEncoderLength()); // 默认 4
}
```

- 密码存储格式 `$2a$04$<22位salt><31位hash>`，BCrypt 自带盐，无需单独 salt 字段。种子数据可证：`SQL` 中 `system_users` 的 admin 密码为 `$2a$04$.vd8nPeLwxt6hnSzmAoAyul8BOLX7Cib6QhcxRe30rfvrIPQHH1OG`（成本因子 04），明文 `admin123`。
- 校验：`passwordEncoder.matches(rawPassword, encodedPassword)`（`MS/…/service/user/AdminUserServiceImpl.java` `isPasswordMatch`，L645）。
- 加密：`passwordEncoder.encode(password)`（同文件 `encodePassword`，L655）。

### 1.2.3 SecurityFilterChain 装配

`FW/security/…/security/config/YudaoWebSecurityConfigurerAdapter.java`（`@AutoConfiguration @AutoConfigureOrder(-1) @EnableMethodSecurity(securedEnabled=true)`）。`filterChain(HttpSecurity)`：

1. `cors(withDefaults())`；`csrf(disable)`（无 Session）；`sessionCreationPolicy(STATELESS)`（纯 token）；`frameOptions(disable)`。
2. `exceptionHandling`：`authenticationEntryPoint` = `AuthenticationEntryPointImpl`；`accessDeniedHandler` = `AccessDeniedHandlerImpl`。
3. 免认证 URL 三来源，按序 permitAll：
   - 静态资源 `GET /*.html,/*.css,/*.js`；
   - **注解扫描**：启动时遍历 `RequestMappingHandlerMapping`，凡方法或类带 `@PermitAll` 的 URL（含未写 method 的 `@RequestMapping` 视为全方法）自动加入 permitAll——所以登录接口 `/system/auth/login` 无需手配放行；
   - 配置 `yudao.security.permit-all-urls`。
4. 各模块自定义规则：`List<AuthorizeRequestsCustomizer>` 逐个 `customize()`（扩展点接口，同包 `AuthorizeRequestsCustomizer.java`）。
5. 兜底：`dispatcherTypeMatchers(ASYNC).permitAll()`（SSE），`anyRequest().authenticated()`。
6. `addFilterBefore(authenticationTokenFilter, UsernamePasswordAuthenticationFilter.class)`：Token 过滤器插入 Spring Security 链。
7. 同文件 `authenticationManagerBean()` 暴露 AuthenticationManager 为 Bean（yudao 登录实际不走它，是自写 Service 流程，见 1.8）。

`YudaoSecurityAutoConfiguration` 另有两个关键动作：

- 把 `TokenAuthenticationFilter` 的 `FilterRegistrationBean` `setEnabled(false)`——防止 Spring Boot 把它重复注册为全局 Servlet Filter（issue #1198）。
- `securityContextHolderMethodInvokingFactoryBean`：把 SecurityContext 策略换成 `TransmittableThreadLocalSecurityContextHolderStrategy`（同包 `core/context/`），使 LoginUser 上下文可跨线程池传递（配合 TTL 的线程池）。
- `@Bean("ss")`：`SecurityFrameworkServiceImpl` 注册为名为 `ss` 的 Bean，供 `@PreAuthorize("@ss.hasPermission(...)")` 引用。

### 1.2.4 TokenAuthenticationFilter（token 校验 → LoginUser → SecurityContext）

`FW/security/…/security/core/filter/TokenAuthenticationFilter.java`，逐步骤：

1. `SecurityFrameworkUtils.obtainAuthorization(request, tokenHeader, tokenParameter)`：
   - 先取 header `Authorization`，为空再取 parameter `token`；
   - 若值中含 `"Bearer "` 前缀则截掉（`token.indexOf("Bearer ")+7` 起截取并 trim），所以 `Bearer xxx` 与裸 token 均可。无 token → 返回 null，**直接放行过滤链**（匿名）。
2. `WebFrameworkUtils.getLoginUserType(request)`：attribute 优先，否则按 URL 前缀推断（`/admin-api`→2，`/app-api`→1）；`/ws/*` 等非 API 路径为 null。
3. `buildLoginUserByToken(token, userType)`：
   a. `oauth2TokenApi.checkAccessToken(token)` —— 实现在 `MS/api/oauth2/OAuth2TokenApiImpl.java`，委托 `OAuth2TokenServiceImpl.checkAccessToken`（Redis 缓存优先，详见 1.8.4；**此处含 DB/Redis 读写**）。
   b. 返回 null（token 不存在的 ServiceException 已在方法内 catch 住返回 null）→ 尝试 mock。
   c. `userType != null && accessToken.userType != userType` → 抛 `AccessDeniedException("错误的用户类型")`（防止 admin token 打 app 接口）。
   d. 构造 `LoginUser{id, userType, info(昵称/部门), tenantId, scopes, expiresTime}`。
   > ServiceException（401"访问令牌不存在/已过期"）在此被 catch 返回 null——**设计意图**：部分接口是 @PermitAll 的，不能因坏 token 直接 403，让匿名请求继续走，受保护接口由 Spring Security 入口点统一回 401。
4. `mockLoginUser`：`mockEnable=true` 且 token 以 `mockSecret` 开头时，取后缀为 userId 构造 LoginUser（tenantId 取 header `tenant-id`），跳过一切校验。
5. `SecurityFrameworkUtils.setLoginUser(loginUser, request)`：
   - `new UsernamePasswordAuthenticationToken(loginUser, null, emptyList())` + WebAuthenticationDetails，`SecurityContextHolder.getContext().setAuthentication(...)`——**principal 就是 LoginUser**；
   - 同时 `WebFrameworkUtils.setLoginUserId/setLoginUserType` 写 request attribute（供后置 Filter 与访问日志用）。
6. 异常兜底：步骤 3 抛出的 `AccessDeniedException`（以及一切 Throwable）→ `globalExceptionHandler.allExceptionHandler` → `ServletUtils.writeJSON(response, CommonResult.error(403,"没有该操作权限"))` 并**中断**过滤链。

### 1.2.5 LoginUser 上下文对象

`FW/security/…/security/core/LoginUser.java`：

| 字段 | 类型 | 说明 |
|---|---|---|
| id | Long | 用户编号 |
| userType | Integer | 1=会员 2=管理员 |
| info | Map<String,String> | 额外用户信息；常量键 `INFO_KEY_NICKNAME`="nickname"、`INFO_KEY_DEPT_ID`="deptId"，签发 token 时写入（见 1.8.3） |
| tenantId | Long | 登录用户所属租户 |
| scopes | List<String> | OAuth2 授权范围 |
| expiresTime | LocalDateTime | token 过期时间 |
| context | Map（@JsonIgnore） | 运行期临时缓存（如数据权限结果），不持久化 |
| visitTenantId | Long | 本次访问的目标租户（跨租户运维场景，header `visit-tenant-id` 注入） |

取用方式：`SecurityFrameworkUtils.getLoginUser()/getLoginUserId()/getLoginUserNickname()/getLoginUserDeptId()`（`core/util/SecurityFrameworkUtils.java`，从 SecurityContext 的 principal 取）。

### 1.2.6 401 / 403 出口

- `AuthenticationEntryPointImpl`（`core/handler/`）：访问受保护 URL 但未认证 → `CommonResult.error(UNAUTHORIZED)` 即 `{code:401, msg:"账号未登录"}`。**前端 401 弹窗就依赖这个码**。
- `AccessDeniedHandlerImpl`（同目录）：已认证但权限不足 → `{code:403, msg:"没有该操作权限"}`，并 warn 日志记录 URL+userId。
- `@PreAuthorize` 抛出的 `AccessDeniedException` 走 MVC 时由 `GlobalExceptionHandler.accessDeniedExceptionHandler` 捕获，同样返回 403。

### 1.2.7 @ss 权限校验链（@PreAuthorize 执行链上半段）

`FW/security/…/security/core/service/SecurityFrameworkService(+Impl).java`：

```java
@PreAuthorize("@ss.hasPermission('system:user:list')")   // 单权限
@PreAuthorize("@ss.hasAnyPermissions('a','b')")          // 任一
@PreAuthorize("@ss.hasRole('super_admin')")              // 角色
@PreAuthorize("@ss.hasAnyRoles('super_admin','x')")      // 任一角色
@PreAuthorize("@ss.hasScope('user.read')")               // OAuth2 scope（比对 LoginUser.scopes）
```

`SecurityFrameworkServiceImpl` 执行序（以 hasAnyPermissions 为例）：

1. `skipPermissionCheck()`：`loginUser.visitTenantId != null && visitTenantId != tenantId`（跨租户访问）→ 直接 true 跳过校验（`SecurityFrameworkUtils.skipPermissionCheck`）。
2. `getLoginUserId()` 为 null → false。
3. `permissionApi.hasAnyPermissions(userId, permissions)` → 接口 `FW/common/biz/system/permission/PermissionCommonApi.java`，单机实现为 `MS/api/permission/PermissionApiImpl.java` → `PermissionServiceImpl.hasAnyPermissions`（下半段，见 1.10.3）。

`hasAnyRoles` 同构，最终比对用户启用角色的 `code` 集合；`hasAnyScopes` 直接比对 LoginUser.scopes，不走 permissionApi。

### 1.2.8 操作日志注解机制（security starter 内的 operatelog 桥接）

yudao 操作日志基于 **mzt-biz-log**（`@EnableLogRecord(tenant="")`）：

- 配置 `FW/security/…/operatelog/config/YudaoOperateLogConfiguration.java`：注册 `@Primary ILogRecordService`。
- 实现 `FW/security/…/operatelog/core/service/LogRecordServiceImpl.java`：mzt-biz-log 拦截 `@LogRecord` 注解后回调 `record(LogRecord)`，yudao 在此把 mzt 的记录转成 `OperateLogCreateReqDTO`：traceId、userId/userType（取 LoginUser）、type/subType/bizId/action/extra（业务声明）、requestMethod/Url/userIp/userAgent（取当前 request），最后 `operateLogApi.createOperateLogAsync(reqDTO)` **异步**写库（接口 `FW/common/biz/system/logger/OperateLogCommonApi.java`，实现在 MS/api/logger）。
- 业务侧用法示例：`MS/…/service/user/AdminUserServiceImpl.java` 的 `createUser` 上 `@LogRecord(type = SYSTEM_USER, subType = ..., bizId = "{{#result}}", action = ...)`（常量在 `MS/enums/LogRecordConstants.java`），配合 `LogRecordContext` 与 `DiffParseFunction` 做字段 diff。
- 注意区分：这是**操作日志**（system_operate_log）；接口**访问日志**是 web starter 的 `@ApiAccessLog` + ApiAccessLogFilter（infra_api_access_log），两者独立。

---

## 1.3 mybatis starter：BaseDO、自动填充、插件、TypeHandler

### 1.3.1 BaseDO 公共字段（所有表都带这五列）

`FW/mybatis/…/mybatis/core/dataobject/BaseDO.java`：

| 字段 | 类型 | 填充 | DDL 对应 |
|---|---|---|---|
| createTime | LocalDateTime | `@TableField(fill=INSERT)` | `create_time datetime NOT NULL DEFAULT CURRENT_TIMESTAMP` |
| updateTime | LocalDateTime | `@TableField(fill=INSERT_UPDATE)` | `update_time datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP` |
| creator | String | INSERT | `creator varchar(64) DEFAULT ''`（存用户 id 字符串） |
| updater | String | INSERT_UPDATE | `updater varchar(64) DEFAULT ''` |
| deleted | Boolean | `@TableLogic`（逻辑删除） | `deleted bit(1) NOT NULL DEFAULT b'0'` |

逻辑删除生效后，MP 的 select 自动拼 `AND deleted = 0`，delete 变 `UPDATE ... SET deleted = 1`。

多租户实体再继承 `FW/tenant/…/tenant/core/db/TenantBaseDO.java`，多一列 `tenantId` → `tenant_id bigint NOT NULL DEFAULT 0`。

### 1.3.2 DefaultDBFieldHandler 自动填充

`FW/mybatis/…/mybatis/core/handler/DefaultDBFieldHandler.java`（`MetaObjectHandler`）：

- insertFill：createTime/updateTime 为空 → now；creator/updater 为空且 `SecurityFrameworkUtils.getLoginUserId() != null` → 当前登录用户 id 字符串。
- updateFill：updateTime 为空 → now；updater 同理。
- 意义：业务代码永远不用手动赋值审计字段；后台任务（无登录上下文）时 creator 为 null，落到 DDL 默认值。

### 1.3.3 插件链 MybatisPlusInterceptor

`FW/mybatis/…/mybatis/config/YudaoMybatisAutoConfiguration.java`：

1. 静态块：JSqlParser 解析缓存（Caffeine 1024 条/5 秒）；`JacksonTypeHandler.setObjectMapper(JsonUtils.getObjectMapper())`（支持 LocalDateTime 的全局 mapper）。
2. `MybatisPlusInterceptor` 内置三个 InnerInterceptor：
   - `PaginationInnerInterceptor`（分页，配合 PageParam/PageResult）；
   - `OptimisticLockerInnerInterceptor`（带 `@Version` 字段且值非空的实体更新走乐观锁，其余实体不受影响）；
   - `ForUpdateInnerInterceptor`（自定义，SQL Server 行锁改写，必须放最后）。
3. 运行期由 tenant starter / data-permission starter **用 `MyBatisUtils.addInterceptor(interceptor, inner, 0)` 把租户拦截器、数据权限拦截器插到 index 0**（先于分页插件执行 SQL 改写，这是 MP 的硬规定）。
4. `@MapperScan("${yudao.info.base-package}")` + `@Mapper.class`；`IdTypeEnvironmentPostProcessor` 按数据库类型决定主键策略（MySQL 自增 / PG·Oracle 序列 `@KeySequence`）。
5. `YudaoSqlInjector`（`core/injector/`）：注入 `selectForUpdate` 等自定义方法；`LambdaQueryWrapperX`（`core/query/`）提供 `eqIfPresent/likeIfPresent/inIfPresent` 等"参数为空自动跳过条件"的便捷构造器。

### 1.3.4 TypeHandler 清单（`core/type/`）

| TypeHandler | 用途 | 典型字段 |
|---|---|---|
| JacksonTypeHandler（MP 自带，全局换 mapper） | 对象/集合 ↔ JSON 字符串 | `user_info`、`scopes`、`post_ids`、`data_scope_dept_ids` |
| EncryptTypeHandler | **AES 加密存储**，密钥取配置 `mybatis-encryptor.password`（`SecureUtil.aes`），encryptBase64 写入/解密读出 | 手机号等敏感列（按需在 `@TableField(typeHandler=...)` 使用） |
| LongListTypeHandler / IntegerListTypeHandler / StringListTypeHandler / LongSetTypeHandler | 逗号分隔字符串 ↔ 集合 | 历史遗留场景 |
| IntegerBooleanTypeHandler | Integer ↔ Boolean | 兼容 tinyint 布尔 |
| OracleClobTypeHandler | Oracle CLOB | — |

> 使用带 typeHandler 的字段时，`@TableName(autoResultMap = true)` 必须开（如 `OAuth2AccessTokenDO`），否则查询结果不映射。

---

## 1.4 redis starter

`FW/redis/…/redis/config/YudaoRedisAutoConfiguration.java`：

- `RedisTemplate<String,Object>`：key/hashKey 用 String 序列化；value/hashValue 用 JSON 序列化（`RedisSerializer.json()` 反射取出 ObjectMapper 注册 `JavaTimeModule`，解决 LocalDateTime）。业务自建的 RedisDAO（如 OAuth2AccessTokenRedisDAO）多用 `StringRedisTemplate` + `JsonUtils` 手动序列化，效果一致。
- 引入 Redisson（`RedissonAutoConfigurationV2` 之前自动配置）。
- `TimeoutRedisCacheManager`（`redis/core/`）：Spring Cache 注解（`@Cacheable/@CacheEvict`）的 cacheNames 支持 **`name#ttl`** 语法自定义过期，单位 `d/h/m/s` 后缀，无后缀按秒。如 `@Cacheable(cacheNames="role#100s", key="#id")`。
- 多租户环境下实际生效的是 `TenantRedisCacheManager`（见 1.5.6），它继承 TimeoutRedisCacheManager 并在 cache name 后拼 `:{tenantId}`。

Spring Cache 的 Redis key 命名规约（yudao 业务）：cacheName 即 key 前缀，如 `role:{id}`、`user_role_ids:{userId}`、`menu_role_ids:{menuId}`、`permission_menu_ids:{permission}`、`oauth_client:{clientId}`（全表见 `MS/dal/redis/RedisKeyConstants.java`——注意 Spring Cache 用其常量做 cacheName，手写 RedisDAO 用 `%s` 格式化）。

---

## 1.5 tenant starter：多租户机制（framework 层）

### 1.5.1 配置项 TenantProperties（`yudao.tenant`）

`FW/tenant/…/tenant/config/TenantProperties.java`：

| 配置 | 说明 | 本仓库值（yaml） |
|---|---|---|
| `enable` | 总开关（false 时整个 starter 不装配） | true |
| `ignoreUrls` | 免租户 URL（不带 tenant-id 也放行） | `/jmreport/*` |
| `ignoreVisitUrls` | 免"跨租户访问校验"的 URL | `/admin-api/system/user/profile/**`、`/admin-api/system/auth/**` |
| `ignoreTables` | 强制忽略租户的表（白名单式补丁） | 未配（靠 DO 继承关系自动判定） |
| `ignoreCaches` | 不拼租户后缀的 cacheName | 9 项：`user_role_ids`、`permission_menu_ids`、`oauth_client`、`notify_template`、`mail_account`、`mail_template`、`sms_template`、`iot:device`、`iot:thing_model_list`（yaml L404-413） |

### 1.5.2 上下文 TenantContextHolder

`FW/tenant/…/tenant/core/context/TenantContextHolder.java`：两个 `TransmittableThreadLocal`——`tenantId`（当前租户）与 `ignore`（是否忽略租户）。`getRequiredTenantId()` 在无租户时抛 NPE 提示文档；`clear()` 在 Filter finally 中清理。

### 1.5.3 三个 Web 组件

1. **TenantContextWebFilter**（order=-104，`core/web/`）：把 header `tenant-id`（`WebFrameworkUtils.getTenantId`）写入 TenantContextHolder，finally 清理。
2. **TenantSecurityWebFilter**（order=-99，`core/security/`，继承 `ApiRequestFilter` 只拦 `/admin-api`、`/app-api`）：
   - 已登录时：请求未带 tenant-id → 用 `loginUser.tenantId` 补入上下文；带了但 ≠ `loginUser.tenantId` → 直接写回 `{code:403, msg:"您无权访问该租户的数据"}`（防越权），中断链。
   - 非 ignore URL 且 tenantId 仍为 null → 写回 `{code:400, msg:"请求的租户标识未传递，请进行排查"}`。
   - 非 ignore URL → `tenantFrameworkService.validTenant(tenantId)` 校验租户存在/启用/未过期（实现在 `MS/service/tenant` 域，查 `system_tenant` 表），失败按异常处理返回。
   - ignore URL 且无 tenantId → `TenantContextHolder.setIgnore(true)`。
   - ignore URL 集合来源：`yudao.tenant.ignore-urls` + 启动时扫描 `@TenantIgnore` 注解的接口 URL（`YudaoTenantAutoConfiguration#getTenantIgnoreUrls`）。
3. **TenantVisitContextInterceptor**（MVC 拦截器）：读 header `visit-tenant-id` 写入 `LoginUser.visitTenantId`（excludePathPatterns=ignoreVisitUrls）。

### 1.5.4 DB 层拦截 TenantDatabaseInterceptor（核心）

`FW/tenant/…/tenant/core/db/TenantDatabaseInterceptor.java` 实现 MP `TenantLineHandler`，由 `TenantLineInnerInterceptor` 在 **index 0** 调用（`YudaoTenantAutoConfiguration#tenantLineInnerInterceptor`）。效果：所有 SQL 自动拼 `WHERE tenant_id = ?`（select/update/delete/insert 均改写）。

- `getTenantId()` → `new LongValue(TenantContextHolder.getRequiredTenantId())`。
- `ignoreTable(tableName)` 判定链（**复现要点**）：
  1. `TenantContextHolder.isIgnore()` == true → 忽略（全局开关，如定时任务、`@TenantIgnore` AOP 包裹的代码段）；
  2. 配置 `ignoreTables` 命中（大小写均登记，另强制忽略 `DUAL`）→ 忽略；
  3. 未命中则按实体类计算并缓存：`TableInfoHelper.getTableInfo(tableName)` 为 null（非本项目表）→ 忽略；实体继承 `TenantBaseDO` → **不忽略**（拼租户）；实体类标了 `@TenantIgnore`（`core/aop/TenantIgnore.java`）→ 忽略。
- 由此，yudao 里"要不要拼 tenant_id"完全由 DO 的继承/注解决定：如 `MenuDO`、`OAuth2ClientDO`、`system_tenant` 自身都是 `@TenantIgnore` 的非租户表；`AdminUserDO`、`RoleDO`、两张 token 表、`DeptDO` 等继承 TenantBaseDO 自动拼。

### 1.5.5 @TenantIgnore 注解与 AOP

`core/aop/TenantIgnoreAspect.java`：`@TenantIgnore` 标在**方法**上时，方法执行期间 `setIgnore(true)`、finally 恢复。**切面前有 enable 条件**：注解带 `enable` 属性（SpEL 表达式，默认 `"true"`），切面先经 `SpringExpressionUtils.parseExpression(tenantIgnore.enable())` 求值，结果为 true 才 `setIgnore(true)`；方法级注解优先于类级。用于读全局数据（如按 refreshToken 查 token，见 1.8.4 的 Mapper `@TenantIgnore` default 方法是另一用法：标在 Mapper 方法上时靠 TenantSecurityWebFilter/扫描机制与上面第 3 步的类注解共同生效；Mapper 上的 `@TenantIgnore` 由 `TenantIgnoreAspect` 同样拦截 Mapper 代理方法生效）。

### 1.5.6 周边传播与缓存

- **Spring Cache**：`TenantRedisCacheManager`（`core/redis/`，@Primary 覆盖 redis starter 的 TimeoutRedisCacheManager）——`getCache(name)` 时若未忽略且有租户且不在 ignoreCaches，把 cacheName 改为 `name:{tenantId}`，实现"同一 cacheName 各租户隔离"（如 `role:{id}` 实际是 `role:{tenantId}:{id}` 结构下的隔离命名）。
- **Job**：`@TenantJob`（`core/job/TenantJobAspect.java`）逐租户循环执行。
- **MQ**：Redis/RocketMQ/RabbitMQ/Kafka 各有 Producer 拦截器把 tenantId 塞进消息头，Consumer 侧还原上下文（`core/mq/`）。
- **token 表的租户角色**：`system_oauth2_access_token` / `system_oauth2_refresh_token` 均继承 TenantBaseDO 带 `tenant_id` 列；但 token 查询 Mapper 方法标 `@TenantIgnore`（`MS/dal/mysql/oauth2/OAuth2AccessTokenMapper.java#selectByAccessToken`）——因为文件上传、积木报表等场景请求头可能不带 tenant-id，token 校验必须跨租户可查；签发时把租户写死进行（见 1.8.3 步骤 6），后续请求的租户一致性由 TenantSecurityWebFilter 比对保证。

---

## 1.6 protection starter：幂等 / 限流 / 分布式锁 / 接口签名

包根 `FW/protection/…`，四个子包：

### 1.6.1 幂等 @Idempotent

- 注解（`idempotent/core/annotation/Idempotent.java`）：`timeout` 默认 1s、`timeUnit`、`message`（默认"重复请求，请稍后重试"）、`keyResolver`（Default=方法签名+参数 MD5 / User=userId+方法签名 / Expression=SpEL `keyArg`）、`deleteKeyWhenException` 默认 true。
- `IdempotentAspect`：`idempotentRedisDAO.setIfAbsent(key, timeout)`（Redis `SETNX`，key 格式 `idempotent:{resolverKey}`）失败 → 抛 `ServiceException(REPEATED_REQUESTS=900, message)`；执行异常时删 key 允许重试。
- 语义：短时间窗防重复提交，不是分布式锁。

### 1.6.2 限流 @RateLimiter

- 注解（`ratelimiter/core/annotation/RateLimiter.java`）：`time` 默认 1s、`count` 默认 100、`message`（空则用 429 默认 msg）、`keyResolver` 五种：Default（方法+参数）/ User（userId）/ ClientIp / ServerNode / Expression。
- `RateLimiterAspect` + `RateLimiterRedisDAO`：Redis 计数器（INCR+EXPIRE）超 `count` 抛 `ServiceException(TOO_MANY_REQUESTS=429, message)`。
- 示例（未启用，代码里注释保留）：`MS/…/controller/admin/auth/AuthController.java#smsLogin` 注释 `@RateLimiter(time=60, count=6, keyResolver=ExpressionRateLimiterKeyResolver.class, keyArg="#reqVO.mobile")`。

### 1.6.3 分布式锁 lock4j 与接口签名 ApiSignature

- `lock4j/`：配置 lock4j（Redisson executor）+ `DefaultLockFailureStrategy`（获取锁失败抛 423 LOCKED"请求失败，请稍后重试"）。业务用 `@Lock4j` 注解。
- `signature/`：`@ApiSignature` + `ApiSignatureAspect` + `ApiSignatureRedisDAO`——appid+secret+时间戳+nonce 签名校验，nonce 存 Redis 防重放（open API 场景用，管理后台不用）。

---

## 1.7 biz-data-permission starter：数据权限（部门维度）

### 1.7.1 装配

`FW/datapermission/…/datapermission/config/YudaoDataPermissionAutoConfiguration.java`：

1. `DataPermissionRuleFactory` = `DataPermissionRuleFactoryImpl(rules)`；
2. `DataPermissionRuleHandler`（实现 MP `MultiDataPermissionHandler`）包在 MP `DataPermissionInterceptor` 里，同样 **insert 到 index 0**；
3. `DataPermissionAnnotationAdvisor`：拦截 `@DataPermission` 注解（类/方法），把注解放入 `DataPermissionContextHolder`（TTL ThreadLocal）。

另有 `YudaoDeptDataPermissionAutoConfiguration`：存在 `DeptDataPermissionRuleCustomizer` Bean 时装配 `DeptDataPermissionRule`，并逐个执行 customizer 注册"哪张表用哪个列做数据权限"。

### 1.7.2 SQL 改写执行链

`DataPermissionRuleHandler#getSqlSegment(table, where, mappedStatementId)`（`core/db/`）：

1. `SecurityFrameworkUtils.skipPermissionCheck()`（跨租户访问）→ null（不拼条件）；
2. `ruleFactory.getDataPermissionRule(mappedStatementId)` 取生效规则（见下）；
3. 对每条规则：表名命中 `rule.getTableNames()` → `rule.getExpression(tableName, alias)` 生成 Expression → And 拼接 → MP 拦截器把表达式 AND 进原 SQL 的 WHERE。

`DataPermissionRuleFactoryImpl`（`core/rule/`）规则筛选：

- 未标注 `@DataPermission` → 全部规则生效（默认开启）；
- `enable=false` → 无规则；
- easy-trans 数据翻译调用（栈帧含 `SimpleTransService`）→ 强制忽略（防止翻译查询被过滤）；
- `includeRules` / `excludeRules` 按类过滤。

### 1.7.3 DeptDataPermissionRule（唯一内置规则）

`FW/datapermission/…/datapermission/core/rule/dept/DeptDataPermissionRule.java`：

- 两张配置表：`deptColumns`（表名→部门列，默认 `dept_id`）、`userColumns`（表名→用户列，默认 `user_id`），由 `DeptDataPermissionRuleCustomizer` 注册。system 模块的注册实现在 `MS/framework/datapermission/config/DataPermissionConfiguration.java`：`addDeptColumn(AdminUserDO)`（表 system_users 列 dept_id）、`addDeptColumn(DeptDO, "id")`（表 system_dept 自身主键即部门列）、`addUserColumn(AdminUserDO, "id")`。
- `getExpression` 逻辑：
  1. 未登录 → null；非 ADMIN 用户类型 → null（数据权限只管管理后台）；
  2. 取部门数据权限 `DeptDataPermissionRespDTO{all, self, deptIds}`（先查 `LoginUser.context` 缓存 key=`DeptDataPermissionRule`，miss 则 `permissionApi.getDeptDataPermission(userId)`，见 1.10.5）；
  3. `all=true` → null（不加条件）；
  4. `deptIds` 空且 `self=false` → `WHERE null = null`（恒假，一行都查不出）；
  5. 拼接：部门条件 `dept_id IN (...)`，本人条件 `user_id = userId`；两者都有时 `WHERE (dept_id IN (...) OR user_id = ?)`。

`@DataPermission(enable=false)` 的典型使用：登录（`AdminAuthServiceImpl.login`）、获取个人信息/权限信息（`AuthController#getPermissionInfo`）、`getDeptDataPermission` 自身——防止"查数据权限的过程本身被数据权限过滤"造成递归或查不到用户。

---

## 1.8 认证流程（module-system：auth + oauth2 两域协作）

### 1.8.1 涉及组件与职责

| 组件 | 位置 | 职责 |
|---|---|---|
| AuthController | `MS/controller/admin/auth/AuthController.java` | `/admin-api/system/auth/*` 端点，全部 `@PermitAll` |
| AdminAuthService(+Impl) | `MS/service/auth/AdminAuthServiceImpl.java` | 编排：验证码→账号密码→签发/刷新/登出 + 登录日志 |
| OAuth2TokenService(+Impl) | `MS/service/oauth2/OAuth2TokenServiceImpl.java` | **双 token 核心**：签发/校验/刷新/删除 |
| OAuth2ClientService(+Impl) | `MS/service/oauth2/OAuth2ClientServiceImpl.java` | 客户端校验（带 Spring Cache） |
| OAuth2AccessTokenRedisDAO | `MS/dal/redis/oauth2/OAuth2AccessTokenRedisDAO.java` | access token 的 Redis 缓存 |
| OAuth2AccessTokenMapper / OAuth2RefreshTokenMapper | `MS/dal/mysql/oauth2/` | 两张 token 表的 CRUD |
| OAuth2TokenCommonApi(+Impl) | `FW/common/biz/system/oauth2/`、`MS/api/oauth2/OAuth2TokenApiImpl.java` | framework 与模块的桥接接口（TokenAuthenticationFilter 依赖它） |
| LoginLogService | `MS/service/logger/` | 写 `system_login_log` |
| CaptchaService（anji-plus AJ-Captcha） | `MS/framework/captcha/` | 图形验证码（滑块 blockPuzzle） |

账号体系：管理后台用户存 `system_users`（`AdminUserDO`，`MS/dal/dataobject/user/AdminUserDO.java`，`@TableName("system_users")`——表名复数是因为 SQL Server 里 `system_user` 是关键字）；C 端会员是 member 域，`userType=2`/`1` 区分，本章只覆盖 ADMIN 侧，但 token 机制对两者一致。

> 范围补注：OAuth2 **开放端点**（`OAuth2OpenController`：POST /system/oauth2/token 五种 grantType、GET/POST /authorize 授权页、POST /check-token 内省、DELETE /token 吊销）与 OAuth2 客户端管理端点不在本节展开——授权码模式全流程见 **04 章 §4.1**；管理后台自登录链路不经过它们（只共用 `createAccessToken` 签发函数）。

### 1.8.2 密码登录全链路（逐步骤，含每次 DB/Redis 读写）

入口 `POST /admin-api/system/auth/login`（`@PermitAll`；URL 前缀 `/admin-api` 由 web starter 按 controller 包自动拼）。请求体 `AuthLoginReqVO`（`MS/…/auth/vo/AuthLoginReqVO.java`）：username（4–30 位字母数字）、password（4–16 位）、captchaVerification（继承自 `CaptchaVerificationReqVO`，仅在验证码开启时必填）；可选 socialType/socialCode/socialState（登录同时绑定社交账号）。

逐步骤（`AdminAuthServiceImpl.login`，注意方法标了 `@DataPermission(enable=false)`，避免数据权限把用户行过滤掉导致登录失败）：

1. **验证码校验** `validateCaptcha` → `doValidateCaptcha`：
   - 开关 `yudao.captcha.enable`（`@Value` 注入，默认 true）为 false 直接通过；
   - 否则 JSR-303 分组校验 captchaVerification 非空 → `captchaService.verification(CaptchaVO)`（AJ-Captcha，二级缓存 local/redis，滑动拼图坐标校验）；
   - 失败：写登录日志（`system_login_log` INSERT，logType=LOGIN_USERNAME(100)，result=CAPTCHA_CODE_ERROR(31)），抛 `AUTH_LOGIN_CAPTCHA_CODE_ERROR` = `1_002_000_004`"验证码不正确，原因：{repMsg}"。
2. **认证** `authenticate(username, password)`：
   a. `userService.getUserByUsername(username)`——DB SELECT `system_users`（逻辑删除过滤 + 租户插件拼 tenant_id）；
   b. 用户不存在：写登录日志（userId=null，result=BAD_CREDENTIALS(10)），抛 `AUTH_LOGIN_BAD_CREDENTIALS`=`1_002_000_000`"登录失败，账号密码不正确"（不区分"用户不存在/密码错"，防用户名枚举）；
   c. `userService.isPasswordMatch(password, user.password)` → `BCryptPasswordEncoder.matches`；失败同 b；
   d. `validateUserStatus`：`status` 为禁用（CommonStatusEnum 1）→ 登录日志 result=USER_DISABLED(20)，抛 `AUTH_LOGIN_USER_DISABLED`=`1_002_000_001`。
3. **社交绑定**（可选）：socialType 非空时 `socialUserService.bindSocialUser(...)`。
4. **签发 + 日志** `createTokenAfterLoginSuccess`（所有登录方式——账密/短信/社交/扫码/注册——最终都汇到这里）：
   a. 再做一次 `validateUserStatus`（覆盖其它登录路径）；
   b. 写登录日志：INSERT `system_login_log`（logType=100、result=SUCCESS(0)、user_ip/user_agent/trace_id）；
   c. `userService.updateUserLogin(userId, clientIP)`：UPDATE `system_users` 的 `login_ip`、`login_date`；
   d. `oauth2TokenService.createAccessToken(userId, userType=2, clientId="default", scopes=null)`（完整逻辑见 1.8.3；本步 DB INSERT×2 + Redis SET×1）；
   e. 返回 `AuthLoginRespVO{userId, accessToken, refreshToken, expiresTime}`。
5. **登录失败锁定**：**没有**。源码中无失败计数、无账号锁定逻辑（防暴力仅靠：验证码 + 登录日志审计 + 可选的接口级 @RateLimiter）。复现时如需锁定要自行加（如实说明，勿臆造）。

### 1.8.3 双 token 签发逻辑 createAccessToken

`OAuth2TokenServiceImpl.createAccessToken`（`@Transactional`）：

1. `oauth2ClientService.validOAuthClientFromCache(clientId)`：
   - 底层读缓存在 `getOAuth2ClientFromCache`：`@Cacheable(cacheNames="oauth_client", key="#clientId", unless="#result == null")`。**`oauth_client` 在 yaml `yudao.tenant.ignore-caches` 白名单内（yaml L404-413 共 9 项之一）**，`TenantRedisCacheManager.getCache` 对命中白名单的 cacheName **不拼** `:{tenantId}` 租户后缀（`CollUtil.contains` 精确匹配）——该缓存是全租户共享一份的全局缓存（`system_oauth2_client` 本身也是 `@TenantIgnore` 全局表，见 1.9.3）；`unless` 使查无结果的 clientId 不写缓存（每次落库）。miss 则 DB SELECT `system_oauth2_client` WHERE client_id=?；
   - 校验存在（`OAUTH2_CLIENT_NOT_EXISTS=1_002_020_000`）、启用（status=0，否则 `OAUTH2_CLIENT_DISABLE`）；管理后台登录链路只传 clientId 不传 secret，密钥/授权类型/scope/redirect_uri 校验仅在 OAuth2 开放端点做（`OAuth2ClientServiceImpl.validOAuthClientFromCache` 的各 if 分支：secret 明文比对、grantType 包含、scopes 包含、redirectUri 完全相等——RFC 9700 4.1.3）。
   - **default 客户端**（SQL 种子）：`clientId=default, secret=admin123, accessTokenValiditySeconds=1800（30 分钟）, refreshTokenValiditySeconds=2592000（30 天）`。这两个时长即"过期时长配置在哪"的答案：**存库配置，不在 yaml**。
2. **签发 refresh token** `createOAuth2RefreshToken`：
   - `refreshToken = IdUtil.fastSimpleUUID()`（32 位十六进制随机串，无签名不加密，**不可解析出用户信息**，查库才有意义）；
   - 字段：userId、userType、clientId、scopes（登录链路为 null）、`expiresTime = now + client.refreshTokenValiditySeconds`；
   - **只 INSERT `system_oauth2_refresh_token` 表，不写 Redis**（refresh token 使用频率低）。
3. **签发 access token** `createOAuth2AccessToken(refreshTokenDO, clientDO)`：
   - `accessToken = IdUtil.fastSimpleUUID()`；
   - `userInfo`：ADMIN 用户查一次 `system_users`（DB SELECT）取 nickname、deptId 组成 Map（`LoginUser.INFO_KEY_*` 常量键）；member 暂为空 Map；
   - `expiresTime = now + client.accessTokenValiditySeconds`；
   - `tenantId`：**优先取 refresh token 行上的 tenant_id**（防 ThreadLocal 污染），fallback `TenantContextHolder`；
   - INSERT `system_oauth2_access_token`；
   - **写 Redis**：`OAuth2AccessTokenRedisDAO.set`——key=`oauth2_access_token:{accessToken}`，value=DO 的 JSON（剔除 creator/createTime/updater/updateTime/deleted 五个审计字段），**TTL = expiresTime - now 的秒数**（≤0 不写）。
4. 事务提交后返回 `OAuth2AccessTokenDO`（含双 token 与 expiresTime）。

关系结论：**refresh : access = 1 : N**。一次登录产生 1 条 refresh + 1 条 access；每次 refresh 成功会新增 1 条 access（旧的保留，见 1.8.5）；登出时一锅端。两张表没有外键约束，关联字段是 `refresh_token` 字符串。

### 1.8.4 token 校验链 getAccessToken / checkAccessToken

`TokenAuthenticationFilter` 每请求调用 `OAuth2TokenServiceImpl.getAccessToken(token)`：

1. **Redis 优先**：GET `oauth2_access_token:{token}` → 命中直接反序列化返回（**不查过期时间也能命中**——Redis TTL 与 expiresTime 同步，TTL 到期自动蒸发，相当于过期即失效）；
2. **未命中查 MySQL**：SELECT `system_oauth2_access_token` WHERE access_token=?（Mapper 方法 `@TenantIgnore`，跨租户可查）；
3. **仍无 → 拿 token 当 refresh token 兜底**：SELECT `system_oauth2_refresh_token` WHERE refresh_token=? 且未过期——把 refresh 行转成伪 access DO（`convertToAccessToken`：accessToken 字段=refreshToken，userInfo 在租户上下文中重建）。设计动机（源码注释）：积木报表/WebSocket 场景只能传一个 token，不便刷新，直接拿 refresh token 当 access 用；
4. **回写 Redis**：查到且未过期 → `oauth2AccessTokenRedisDAO.set`（下次走步骤 1）。已过期的不回写、原样返回；
5. `checkAccessToken(token)` 在 getAccessToken 之上做判定：
   - 查无此 token → 抛 `401 / "访问令牌不存在"`；
   - `DateUtils.isExpired(expiresTime)` → 抛 `401 / "访问令牌已过期"`；
   - 通过 → 返回 DO。

结合 1.2.4：filter 里 ServiceException 被吞 → LoginUser=null → 匿名继续 → 受保护接口由 `AuthenticationEntryPointImpl` 统一返回 `{code:401, msg:"账号未登录"}`。**即：token 失效后，接口层表现为 401；至于"不存在"还是"已过期"的细分 msg 只在 filter 吞掉前存在，正常前端看到的是统一 401。**（OAuth2 开放端点 `/system/oauth2/check-token` 走 checkAccessToken 时才会把细分 msg 带出去。）

每次请求的读写成本结论：热路径 = 1 次 Redis GET；冷路径 = 1 次 Redis GET + 1~2 次 MySQL SELECT + 1 次 Redis SET。

### 1.8.5 刷新链路 refreshAccessToken

入口 `POST /admin-api/system/auth/refresh-token?refreshToken=xxx`（`@PermitAll`，前端在 access token 快过期时主动调）。`AdminAuthServiceImpl.refreshToken(refreshToken)` → `OAuth2TokenServiceImpl.refreshAccessToken(refreshToken, clientId="default")`（`@Transactional(noRollbackFor=ServiceException.class)`）：

1. SELECT `system_oauth2_refresh_token` WHERE refresh_token=?（`@TenantIgnore`）。查无 → 抛 **`400 / "无效的刷新令牌"`**（GlobalErrorCodeConstants.BAD_REQUEST 的码 + 自定义 msg；常量未入 ErrorCodeConstants，直接 `exception0` 内联）。
2. `validOAuthClientFromCache(clientId)` 校验客户端存在/启用；`clientId != refreshTokenDO.clientId` → 抛 `400 / "刷新令牌的客户端编号不正确"`。
3. **refresh token 已过期**：删除该 refresh 下所有 access token（含 Redis key）+ DELETE refresh 行 → 抛 **`401 / "刷新令牌已过期"`** → 前端收到 401 → 弹登录框重登。
4. 未过期 → **只签发新 access token**（走 1.8.3 步骤 3，新增一条 access 行 + 写 Redis）。**不删除旧 access token**——源码注释明确原因（issue #1332）：多个浏览器标签页共享同一 refresh token，若刷新时删旧 access，会把其它标签页踢下线引发互相刷新；旧 access 靠自身有效期（30 分钟）自然死亡。
5. 刷新后 access 有效期重置为完整 `accessTokenValiditySeconds`（不是续期，是新签）。refresh token 的有效期**不滚动**：始终是最初登录时刻 +30 天，到期必须重登。

### 1.8.6 登出 removeAccessToken

入口 `POST /admin-api/system/auth/logout`（`@PermitAll`；Controller 自己从 header/parameter 取 token，因为登出请求本身不带有效 token 也能安全返回 true）。`AdminAuthServiceImpl.logout(token, logType=LOGOUT_SELF(200))` → `OAuth2TokenServiceImpl.removeAccessToken`（`@Transactional`）：

1. SELECT access 行；查无 → 返回 null（AdminAuthService 直接 return，不记日志）；
2. `removeAccessTokenListByRefreshToken(refreshToken, 当前accessDO)`：SELECT 该 refresh token 下**所有** access 行（多标签页各持一条）→ 逐条物理 DELETE + 批量删 Redis key；
3. DELETE `system_oauth2_refresh_token` WHERE refresh_token=?；并 `oauth2AccessTokenRedisDAO.delete(refreshToken)`（refresh token 可能因 1.8.4 步骤 3 的兜底被当作 access 缓存过）；
4. 回到 AdminAuthService：写登出日志（`system_login_log`，logType=200/202，result=SUCCESS）。

### 1.8.7 强制下线（管理员踢人/禁用触发）

- 按 token：管理界面 `OAuth2TokenController` 删 token（走 removeAccessToken）。
- 按用户：`removeAccessToken(userId, userType)`——遍历该用户全部 access 行，逐条删 access 行 + 删 access/refresh 的 Redis key + 删 refresh 行（`system_users` 禁用/改密码等场景由 `AdminUserServiceImpl` 调用）。
- 批量：`removeAdminUserTokens(userIds)`（`Propagation.MANDATORY`，500 个一批）：按主键批量删 code/refresh/access 三表行（避免无索引条件扩大写锁），收集全部相关 Redis key，注册 `TransactionSynchronization.afterCompletion` **事务提交后**再删 Redis（失败重试一次，只 log 不抛）。禁用用户批量导入即走此路径。

### 1.8.8 过期数据清理（定时任务）

`cleanAccessToken/cleanRefreshToken(exceedDay, deleteLimit)`（`OAuth2TokenServiceImpl` 末尾）：物理删除 `expires_time < now - exceedDay` 的行，`deleteLimit` 一批（注解 SQL 由 `SqlDialectUtils.deleteBatchByLessThan` 按方言生成 LIMIT），循环删到删完为止。

调度入口是 `MS/job/token/TokenCleanJob.java`（@Component，handler Bean 名 `tokenCleanJob`，方法标 `@TenantIgnore`）：清理参数为**类内硬编码常量** `JOB_CLEAN_RETAIN_DAY = 14`（注释"清理过期（14）天的令牌"）与 `DELETE_LIMIT = 100`。注意：**`infra_job` 种子数据里没有该任务行**（43 条种子只有 accessLogCleanJob/errorLogCleanJob/jobLogCleanJob 等与本仓库 JobHandler Bean 对应的行），部署后需手动在定时任务界面建一条 handlerName=`tokenCleanJob` 的任务（如 cron `0 30 0 * * ?`）清理才会执行（种子与错位说明见 04 章 §4.11）。

---

## 1.9 双 token 表结构（DDL 级，以 SQL 为准）

### 1.9.1 system_oauth2_access_token（OAuth2 访问令牌）

`SQL` L7101。继承 BaseDO+tenant 审计列。字段：

| 字段 | 类型 | 默认 | 说明 |
|---|---|---|---|
| id | bigint NOT NULL AUTO_INCREMENT | — | 主键 |
| user_id | bigint NOT NULL | — | 用户编号 |
| user_type | tinyint NOT NULL | — | 1=会员 2=管理员 |
| user_info | varchar(512) NOT NULL | — | JSON，`{"nickname":"…","deptId":"…"}`（JacksonTypeHandler ↔ Map） |
| access_token | varchar(255) NOT NULL | — | 访问令牌（32 位 UUID） |
| refresh_token | varchar(32) NOT NULL | — | 所属刷新令牌（**关联键，无外键**） |
| client_id | varchar(255) NOT NULL | — | 客户端编号（default） |
| scopes | varchar(255) NULL | NULL | JSON 数组，管理后台登录为 null |
| expires_time | datetime NOT NULL | — | 过期时间 |
| creator/create_time/updater/update_time/deleted | 审计五件套 | — | 见 1.3.1 |
| tenant_id | bigint NOT NULL | 0 | 租户编号（签发时写死） |

索引：`PRIMARY(id)`、`INDEX idx_access_token(access_token)`、`INDEX idx_refresh_token(refresh_token)`。

### 1.9.2 system_oauth2_refresh_token（OAuth2 刷新令牌）

`SQL` L7230。字段：

| 字段 | 类型 | 默认 | 说明 |
|---|---|---|---|
| id | bigint NOT NULL AUTO_INCREMENT | — | 主键 |
| user_id | bigint NOT NULL | — | 用户编号 |
| refresh_token | varchar(32) NOT NULL | — | 刷新令牌（32 位 UUID） |
| user_type | tinyint NOT NULL | — | 用户类型 |
| client_id | varchar(255) NOT NULL | — | 客户端编号 |
| scopes | varchar(255) NULL | NULL | JSON 数组 |
| expires_time | datetime NOT NULL | — | 过期时间（= 登录时刻 + 30 天，不滚动） |
| 审计五件套 + tenant_id | — | — | 同上 |

索引：`PRIMARY(id)`、`INDEX idx_refresh_token(refresh_token)`。

### 1.9.3 system_oauth2_client（OAuth2 客户端表）

`SQL` L7160。`@TenantIgnore` 全局表（无 tenant_id 列）：

| 字段 | 类型 | 说明 |
|---|---|---|
| id | bigint AI | 主键 |
| client_id | varchar(255) NOT NULL | 客户端编号，索引 idx_client_id |
| secret | varchar(255) NOT NULL | 客户端密钥（**明文存储**，default 客户端=admin123） |
| name / logo / description | varchar | 应用信息 |
| status | tinyint NOT NULL | 0 开启 1 禁用 |
| access_token_validity_seconds | int NOT NULL | **access 有效期秒数**（default=1800） |
| refresh_token_validity_seconds | int NOT NULL | **refresh 有效期秒数**（default=2592000） |
| redirect_uris | varchar(255) NOT NULL | JSON 数组 |
| authorized_grant_types | varchar(255) NOT NULL | JSON：password/authorization_code/implicit/refresh_token/client_credentials |
| scopes / auto_approve_scopes / authorities / resource_ids | varchar(255) | JSON 数组 |
| additional_information | varchar(4096) | 附加 JSON |
| 审计五件套 | — | — |

### 1.9.4 system_oauth2_code（授权码表，OAuth2 授权码模式用）

`SQL` L7200：id、user_id、user_type、code(varchar 32，索引 idx_code)、client_id、scopes、expires_time、redirect_uri、state、审计五件套、tenant_id。管理后台自登录链路不使用。

### 1.9.5 Redis 缓存约定

- key：`oauth2_access_token:{accessToken}`（`MS/dal/redis/RedisKeyConstants.java#OAUTH2_ACCESS_TOKEN`）；
- value：`OAuth2AccessTokenDO` JSON（剔除审计五字段）；
- TTL：= `expires_time - now`（秒）；
- 同一 Redis key 空间里，refresh token 兜底场景会以 refreshToken 为 key 写入相同结构（value.accessToken=refreshToken），登出时两个 key 都要删（1.8.6 步骤 3）。

---

## 1.10 RBAC 权限体系

### 1.10.1 表结构与关系（DDL 级）

关系图：`system_users --N:N(system_user_role)--> system_role --N:N(system_role_menu)--> system_menu`；`system_users --> system_dept`（dept_id）；`system_users --N:N(system_user_post)--> system_post`。

**system_users（用户信息表，SQL L10174）**

| 字段 | 类型 | 默认 | 说明 |
|---|---|---|---|
| id | bigint AI | — | 主键 |
| username | varchar(30) NOT NULL | — | 账号，索引 idx_username |
| password | varchar(100) NOT NULL | '' | BCrypt 串（$2a$04$…） |
| nickname | varchar(30) NOT NULL | — | 昵称 |
| remark | varchar(500) NULL | NULL | 备注 |
| dept_id | bigint NULL | NULL | 部门 ID，索引 idx_dept_id |
| post_ids | varchar(255) NULL | NULL | JSON 数组（JacksonTypeHandler ↔ Set<Long>，冗余的岗位关联，规范关联在 system_user_post） |
| email | varchar(50) NULL | '' | 索引 idx_email |
| mobile | varchar(11) NULL | '' | 索引 idx_mobile |
| sex | tinyint NULL | 0 | 性别 |
| avatar | varchar(512) NULL | '' | 头像 |
| status | tinyint NOT NULL | 0 | 0 正常 1 停用 |
| login_ip | varchar(50) NULL | '' | 最后登录 IP |
| login_date | datetime NULL | NULL | 最后登录时间 |
| 审计五件套 + tenant_id | — | — | 租户表（TenantBaseDO） |

**system_role（角色信息表，SQL L7324）**

| 字段 | 类型 | 默认 | 说明 |
|---|---|---|---|
| id | bigint AI | — | 主键 |
| name | varchar(30) NOT NULL | — | 角色名 |
| code | varchar(100) NOT NULL | — | 角色标识字符串（super_admin/common/tenant_admin…） |
| sort | int NOT NULL | — | 显示顺序 |
| data_scope | tinyint NOT NULL | 1 | 数据范围 1~5（见 1.10.5） |
| data_scope_dept_ids | varchar(500) NOT NULL | '' | JSON 数组，data_scope=2 时生效 |
| status | tinyint NOT NULL | — | 0 正常 1 停用 |
| type | tinyint NOT NULL | — | 1 内置 2 自定义（内置不可删） |
| remark | varchar(500) NULL | NULL | 备注 |
| 审计五件套 + tenant_id | — | — | 租户表 |

种子：id=1 `super_admin`（超级管理员，data_scope=1 全部）、id=2 `common`。

**system_menu（菜单权限表，SQL L3378）**

| 字段 | 类型 | 默认 | 说明 |
|---|---|---|---|
| id | bigint AI | — | 主键（根节点=0） |
| name | varchar(50) NOT NULL | — | 菜单名 |
| permission | varchar(100) NOT NULL | '' | **权限标识**（空=目录/纯菜单，非空=按钮/API 权限点） |
| type | tinyint NOT NULL | — | 1 目录 2 菜单 3 按钮（MenuTypeEnum） |
| sort | int NOT NULL | 0 | 显示顺序 |
| parent_id | bigint NOT NULL | 0 | 父菜单 |
| path / icon / component / component_name | varchar | — | 前端路由信息 |
| status | tinyint NOT NULL | 0 | 0 正常 1 停用 |
| visible / keep_alive / always_show | bit(1) NOT NULL | b'1' | 前端展示控制 |
| 审计五件套 | — | — | **无 tenant_id：@TenantIgnore 全局表**（MenuDO 继承 BaseDO 而非 TenantBaseDO） |

菜单全局共享、按租户套餐控制可见性（tenant 域职责，本章不展开）。

**system_user_role（用户角色关联表，SQL L10121）**：id、user_id、role_id、审计五件套、tenant_id；索引 idx_user_id。
**system_role_menu（角色菜单关联表，SQL L7374）**：id、role_id、menu_id、审计五件套、tenant_id；索引 idx_role_id。
**system_dept（部门表，SQL L483）**：id、name、parent_id(0=根)、sort、leader_user_id、phone、email、status、审计五件套、tenant_id。
**system_post（岗位表，SQL L7294）**：id、code、name、sort、status、remark、审计五件套、tenant_id。
**system_user_post（用户岗位关联表，SQL L10087）**：id、user_id、post_id、审计五件套、tenant_id。

### 1.10.2 权限字符串约定

`MenuDO.permission`（`MS/dal/dataobject/permission/MenuDO.java`）格式 `${系统}:${模块}:${操作}`：

- 例：`system:user:list`（用户查询）、`system:user:create`、`system:user:update`、`system:user:delete`、`system:user:update-password`；
- 前端用同一字符串控制按钮显隐，后端用它保护 API——一份标识两端使用；
- 一个 permission 可挂在多个 menu 上（查权限时先 permission→menuIds 再展开，见下）。

### 1.10.3 功能权限校验执行链（@PreAuthorize 后半段）

`MS/service/permission/PermissionServiceImpl.java#hasAnyPermissions(userId, permissions...)`：

1. permissions 空 → true；
2. `getEnableUserRoleListByUserIdFromCache(userId)`：
   a. `getUserRoleIdListByUserIdFromCache(userId)`：`@Cacheable(user_role_ids:{userId})` → miss 则 SELECT `system_user_role` WHERE user_id=?；
   b. `roleService.getRoleListFromCache(roleIds)`：逐个 `@Cacheable(role:{roleId})` → miss 则 SELECT `system_role`；
   c. 剔除 `status != 0`（停用角色无效）。
3. 对每个 permission 串行判断 `hasAnyPermission(roles, permission)`（任一满足即 true）：
   a. `menuService.getMenuIdListByPermissionFromCache(permission)`：`@Cacheable(permission_menu_ids:{permission})` → miss 则 SELECT `system_menu` WHERE permission=?；空 → **严格模式返回 false**；
   b. 对每个 menuId：`getMenuRoleIdListByMenuIdFromCache(menuId)`：`@Cacheable(menu_role_ids:{menuId})` → miss 则 SELECT `system_role_menu` WHERE menu_id=?；
   c. 该集合与用户角色 id 集合有交集 → 有权限。
4. 兜底：`roleService.hasAnySuperAdmin(roleIds)` 为 true → 直接放行（见 1.10.4）。

缓存失效：授权变动方法上的 `@CacheEvict` 全量/按 key 清理（`PermissionServiceImpl` 各 assign/process 方法：assignRoleMenu 清 MENU_ROLE_ID_LIST+PERMISSION_MENU_ID_LIST 全部、assignUserRole 清 USER_ROLE_ID_LIST 按 userId、processRoleDeleted/processMenuDeleted/processUserDeleted 对应清理；角色增删改在 `RoleServiceImpl` 清 `role` 缓存）。热路径一次鉴权 = 0 次 SQL、至多 **4 类** Redis GET（`user_role_ids`、`role`、`permission_menu_ids`、`menu_role_ids` 四个 cacheName；`role` 键按角色逐个展开）。

### 1.10.4 超级管理员判定

- 判据是**角色 code 字符串**：`RoleCodeEnum.SUPER_ADMIN = "super_admin"`，`RoleCodeEnum.isSuperAdmin(code)` 即字符串相等（`MS/enums/permission/RoleCodeEnum.java`）；
- `RoleServiceImpl.hasAnySuperAdmin(ids)`（L240 附近）：任一 id 的缓存角色 code 为 super_admin → true；
- 生效点：①鉴权兜底（1.10.3 步骤 4）；②`getRoleMenuListByRoleId`：含超管角色时返回**全部菜单**；③数据权限 ALL（super_admin 的 data_scope=1）；
- 保护：创建/修改角色时 code 为 super_admin 直接拒绝（`RoleServiceImpl.validateRoleDuplicate`，L150：`ROLE_ADMIN_CODE_ERROR`）。

### 1.10.5 数据权限（DataPermission）的权限来源计算

`PermissionServiceImpl#getDeptDataPermission(userId)`（`@DataPermission(enable=false)` 防递归）：

1. 取用户启用角色（同 1.10.3 步骤 2）；
2. 无角色 → `{all=false, self=true, deptIds=[]}`（只能看自己）；
3. 遍历角色按 `data_scope` 累计：
   - `DataScopeEnum.ALL(1)` → all=true；
   - `DEPT_CUSTOM(2)` → 并入 `role.data_scope_dept_ids`，**并保证并入用户自己部门**（防止查自己被过滤）；
   - `DEPT_ONLY(3)` → 并入用户部门 id（惰性查一次 `system_users.dept_id`，Guava Suppliers.memoize）；
   - `DEPT_AND_CHILD(4)` → 并入用户部门 + 其全部子部门（deptService.getChildDeptIdListFromCache）；
   - `SELF(5)` → self=true；
4. 返回 `DeptDataPermissionRespDTO{all, self, deptIds}`。

该结果进入 1.7.3 的 DeptDataPermissionRule 拼 SQL。system 模块注册的三条规则（1.7.3 末尾）意味着：查 `system_users` 时拼 `dept_id IN (...) OR id = userId`，查 `system_dept` 时拼 `id IN (...) OR ...`（dept 表无 user 列，user 条件不生效）。

### 1.10.6 RBAC 管理端点清单（38 个）

> 前文只讲 RBAC 的校验机制，不涉及数据的管理入口；本节补全 user/role/menu/permission/user-profile 五个 Controller 的全部管理端点（审查缺失项 M1）。URL 基路径 `/admin-api`（省略不写）；"perm" 即 @PreAuthorize 权限串，`—` 表示未标注权限注解（**登录即可访问**，无权限点校验）；入参/返回列给出 VO 与关键形态。

**UserController（`MS/controller/admin/user/UserController.java`，基路径 /system/user，15 个）**

| 方法 | 路径 | 入参要点 | 返回 | perm |
|---|---|---|---|---|
| POST | /create | body `UserSaveReqVO`（username/nickname/mobile 等全量字段） | Long（新用户 id） | system:user:create |
| PUT | /update | body `UserSaveReqVO`（含 id） | Boolean | system:user:update |
| DELETE | /delete?id | query id | Boolean | system:user:delete |
| DELETE | /delete-list?ids | query ids | Boolean | system:user:delete |
| PUT | /update-password | body `UserUpdatePasswordReqVO{id, password}` | Boolean（重置密码，不踢线，见 04 章 §4.14.2） | system:user:update-password |
| PUT | /update-status | body `UserUpdateStatusReqVO{id, status}`；禁用即触发踢线（04 章 §4.14.2） | Boolean | system:user:update |
| GET | /page | query `UserPageReqVO`（pageNo/pageSize/username/mobile/status/deptId/roleId/createTime 区间） | `PageResult<UserRespVO>`（逐行拼接部门名） | system:user:query |
| GET | /list?ids | query ids | `List<UserRespVO>`（拼接部门） | system:user:query |
| GET | /list-all-simple 与 /simple-list（双路径等价） | query deptId 可选 | `List<UserSimpleRespVO>`（仅启用用户，前端下拉） | — |
| GET | /get?id | query id | `UserRespVO`（拼接部门；查无返回 null） | system:user:query |
| GET | /export-excel | query `UserPageReqVO`（pageSize 强制 PAGE_SIZE_NONE） | Excel 流 | system:user:export |
| GET | /get-import-template | 无 | Excel 模板流（内置两行示例） | — |
| POST | /import | multipart `file` + query `updateSupport`（默认 false） | `UserImportRespVO`（汇总成功/失败） | system:user:import |
| GET | /get-simple?id | query id | `UserSimpleRespVO` | —（见注） |
| GET | /list-by-nickname?nickname | query nickname（模糊） | `List<UserSimpleRespVO>` | —（见注） |

> 注：`/get-simple`、`/list-by-nickname` 源码注释自称"免鉴权接口（IM 点头像/加好友场景）"，但**未标 @PermitAll、也不在 permit-all 白名单**——实际语义是"需登录、无权限点校验"，复现时按此口径（如实）。

**UserProfileController（同目录，基路径 /system/user/profile，3 个）**：全部操作当前登录人（`getLoginUserId()`），无权限注解。

| 方法 | 路径 | 入参要点 | 返回 | perm |
|---|---|---|---|---|
| GET | /get | 无（取登录用户） | `UserProfileRespVO`（user 基本信息 + roles + dept + posts 拼装）；标 `@DataPermission(enable=false)` | — |
| PUT | /update | body `UserProfileUpdateReqVO{nickname, email, mobile, sex, avatar}` | Boolean（昵称/头像变化时发 `AdminUserProfileUpdateMessage`，见 02 章 §2.16） | — |
| PUT | /update-password | body `UserProfileUpdatePasswordReqVO{oldPassword, newPassword}` | Boolean | — |

**RoleController（`MS/controller/admin/permission/RoleController.java`，基路径 /system/role，8 个）**

| 方法 | 路径 | 入参要点 | 返回 | perm |
|---|---|---|---|---|
| POST | /create | body `RoleSaveReqVO`（name/code/sort/status/remark；数据权限 scope 不在此 VO，走 /system/permission/assign-role-data-scope） | Long（新角色 id） | system:role:create |
| PUT | /update | body `RoleSaveReqVO`（含 id） | Boolean | system:role:update |
| DELETE | /delete?id | query id（内置角色拒绝，1.10.4） | Boolean | system:role:delete |
| DELETE | /delete-list?ids | query ids | Boolean | system:role:delete |
| GET | /get?id | query id | `RoleRespVO` | system:role:query |
| GET | /page | query `RolePageReqVO`（name/code/status/time） | `PageResult<RoleRespVO>` | system:role:query |
| GET | /list-all-simple 与 /simple-list（双路径等价） | 无 | `List<RoleRespVO>`（仅启用角色，按 sort 排序，前端下拉） | — |
| GET | /export-excel | query `RolePageReqVO` | Excel 流 | system:role:export |

**MenuController（同目录，基路径 /system/menu，7 个）**

| 方法 | 路径 | 入参要点 | 返回 | perm |
|---|---|---|---|---|
| POST | /create | body `MenuSaveVO`（parentId/type/name/permission/path/component/componentName/icon/sort/status/visible/keepAlive/alwaysShow） | Long（新菜单 id） | system:menu:create |
| PUT | /update | body `MenuSaveVO`（含 id） | Boolean | system:menu:update |
| DELETE | /delete?id | query id（有子菜单报 MENU_EXISTS_CHILDREN；删除后调 processMenuDeleted 清授权缓存） | Boolean | system:menu:delete |
| DELETE | /delete-list?ids | query ids | Boolean | system:menu:delete |
| GET | /list | query `MenuListReqVO`（name/status 等过滤） | `List<MenuRespVO>`（按 sort 排序；经 `getMenuListByTenant`——非超管受租户套餐菜单过滤） | system:menu:query |
| GET | /list-all-simple 与 /simple-list（双路径等价） | 无 | `List<MenuSimpleRespVO>`（启用 + filterDisableMenus，角色分配菜单的选项源） | — |
| GET | /get?id | query id | `MenuRespVO` | system:menu:query |

**PermissionController（同目录，基路径 /system/permission，5 个）**

| 方法 | 路径 | 入参要点 | 返回 | perm |
|---|---|---|---|---|
| GET | /list-role-menus?roleId | query roleId | `Set<Long>`（该角色已分配菜单 id 全集） | system:permission:assign-role-menu |
| POST | /assign-role-menu | body `PermissionAssignRoleMenuReqVO{roleId, menuIds}`；先经 `tenantService.handleTenantMenu` 剔除租户套餐未开通的菜单再落库 | Boolean（触发 1.10.3 的缓存清理） | system:permission:assign-role-menu |
| POST | /assign-role-data-scope | body `PermissionAssignRoleDataScopeReqVO{roleId, dataScope, dataScopeDeptIds}` | Boolean | system:permission:assign-role-data-scope |
| GET | /list-user-roles?userId | query userId | `Set<Long>`（用户角色 id 列表） | system:permission:assign-user-role |
| POST | /assign-user-role | body `PermissionAssignUserRoleReqVO{userId, roleIds}` | Boolean（触发 USER_ROLE_ID_LIST 缓存清理） | system:permission:assign-user-role |

> 合计 38 个端点（15+3+8+7+5）。VO 字段全集见 `MS/controller/admin/user/vo/` 与 `MS/controller/admin/permission/vo/` 各类；前端消费同一批 permission 串控制按钮显隐（03 章 §3.8）。

---

## 1.11 安全防护机制汇总（复现清单）

| 机制 | 实现 | 证据 |
|---|---|---|
| 密码存储 | BCrypt，强度因子默认 **4**（可配 `yudao.security.password-encoder-length`），自带盐；校验 `matches`，永无明文 | `FW/security/…/config/YudaoSecurityAutoConfiguration.java` L64；`MS/…/service/user/AdminUserServiceImpl.java` L645/L655 |
| 登录防暴力 | **无账号锁定**；依赖：图形验证码（可开关）+ 登录日志（system_login_log 可审计 IP）+ 可选 @RateLimiter（smsLogin 处注释示例） | `AdminAuthServiceImpl` 全文（无失败计数逻辑）；`AuthController` L135 注释 |
| 图形验证码 | AJ-Captcha（anji-plus）：滑块 blockPuzzle/点选 clickWord；底图 `resources/images/jigsaw|pic-click`；缓存 redis；开关 `yudao.captcha.enable` 默认 true；端点 `/admin-api/system/captcha/get|check`（@PermitAll） | `MS/framework/captcha/`；`MS/…/controller/admin/captcha/CaptchaController.java`；yaml L104-110 |
| SQL 注入 | MyBatis Plus 全参数化（#{} 预编译），查询用 LambdaWrapper 不拼字符串；租户/数据权限经 JSqlParser AST 改写；唯一的 `${}` 注解 SQL（token 清理）插值来自静态常量非用户输入 | `FW/mybatis/…/core/query/`、`MS/dal/mysql/oauth2/*.java` 的 @Delete |
| XSS | 双通道清理（Filter param + Jackson 反序列化），Jsoup Safelist；默认 enable=false（按需开） | 1.1.7 |
| 敏感信息脱敏 | 响应字段注解脱敏（@Mobile/@IdCard/@Password…）+ 日志参数 sanitizeKeys | 1.1.8 |
| 垂直越权（功能权限） | @PreAuthorize + @ss 链（1.2.7 + 1.10.3）；未认证 401、未授权 403 | 1.2.6 |
| 水平越权（用户类型） | TokenAuthenticationFilter 比对 token.userType 与 URL 前缀推断的 userType，不符 403 | 1.2.4 步骤 3c |
| 租户越权 | TenantSecurityWebFilter 比对 header tenant-id 与 loginUser.tenantId，不符 403"您无权访问该租户的数据" | 1.5.3 |
| 数据越权（行级） | DataPermission SQL 改写（1.7 + 1.10.5） | — |
| 跨租户运维豁免 | `visit-tenant-id` header → LoginUser.visitTenantId → skipPermissionCheck 跳过功能+数据权限 | `SecurityFrameworkUtils.skipPermissionCheck` |
| token 伪造 | token 为 32 位随机 UUID 无自包含信息，必须查库/缓存验证；mock 模式默认关闭 | 1.8.3、`SecurityProperties.mockEnable=false` |
| CSRF/Session | 无 Session（STATELESS）+ CSRF disable（token 机制天然免疫） | `YudaoWebSecurityConfigurerAdapter` L116-118 |
| API 报文加密 | @ApiEncrypt AES/RSA（默认关闭，低版本 JDK 有 bcprov 兼容问题） | 1.1.9 |
| 接口防重 | @Idempotent（900）/ @RateLimiter（429）/ @Lock4j（423） | 1.6 |
| 客户端密钥 | OAuth2 client secret 明文存储比对（default=admin123），仅开放端点校验 | 1.8.3 步骤 1 |

---

## 1.12 错误码与响应约定（认证鉴权相关全表）

### 1.12.1 全局码（HTTP 语义段）

见 1.1.2 全表。认证鉴权链路涉及：**401**（未登录/token 无效/过期/refresh 过期）、**403**（无权限/用户类型不符/租户越权）、**400**（参数缺失、refresh token 无效）、**423/429/900**（锁/限流/幂等）。

### 1.12.2 system 模块业务码（1-002 段，本章相关部分）

`MS/enums/ErrorCodeConstants.java`（码值即四位分段数字）：

| 码 | 常量 | msg |
|---|---|---|
| 1_002_000_000 | AUTH_LOGIN_BAD_CREDENTIALS | 登录失败，账号密码不正确 |
| 1_002_000_001 | AUTH_LOGIN_USER_DISABLED | 登录失败，账号被禁用 |
| 1_002_000_004 | AUTH_LOGIN_CAPTCHA_CODE_ERROR | 验证码不正确，原因：{} |
| 1_002_000_005 | AUTH_THIRD_LOGIN_NOT_BIND | 未绑定账号，需要进行绑定 |
| 1_002_000_007 | AUTH_MOBILE_NOT_EXISTS | 手机号不存在 |
| 1_002_000_008 | AUTH_REGISTER_CAPTCHA_CODE_ERROR | 验证码不正确，原因：{} |
| 1_002_000_009 / _010 | AUTH_QRCODE_INVALID / ALREADY_CONFIRMED | 二维码已失效或领取凭证不正确，请重新扫码 ／ 二维码已被其他用户确认，请重新扫码 |
| 1_002_003_001 | USER_MOBILE_EXISTS | 手机号已经存在 |
| 1_002_003_003 | USER_NOT_EXISTS | 用户不存在 |
| 1_002_003_010 | USER_MOBILE_NOT_EXISTS | 该手机号尚未注册 |
| 1_002_020_000~_006 | OAUTH2_CLIENT_* | 客户端不存在/已存在/已禁用/不支持授权类型/授权范围过大/redirect_uri 无效/client_secret 无效 |
| 1_002_022_000~_001 | OAUTH2_CODE_NOT_EXISTS / EXPIRE | code 不存在/已过期 |

内联错误（不走 ErrorCodeConstants，`exception0` 直接给码+msg）：

| 码 | msg | 触发点 |
|---|---|---|
| 400 | 无效的刷新令牌 | `refreshAccessToken` 查无 refresh（`OAuth2TokenServiceImpl` L94） |
| 400 | 刷新令牌的客户端编号不正确 | 同方法 L100 |
| **401** | **刷新令牌已过期** | 同方法 L107（并删该 refresh 及其全部 access） |
| **401** | **访问令牌不存在** | `checkAccessToken` L148 |
| **401** | **访问令牌已过期** | `checkAccessToken` L151 |

### 1.12.3 前端契约（复现前后端时必须一致）

1. 所有响应 HTTP 200，错误在 `code`；`code===0` 成功。
2. 收到 `code===401`（任何 msg）→ 清空本地 token，弹登录框（token 过期/无效/未登录统一走此码）。
3. 收到 `code===403` → 提示无权限。
4. access token 过期前，前端用 refreshToken 调 `/admin-api/system/auth/refresh-token` 换新；收到 `401"刷新令牌已过期"` 或 `400"无效的刷新令牌"` → 强制重登。
5. 登录响应 `{userId, accessToken, refreshToken, expiresTime}`；后续请求 header 带 `Authorization: Bearer {accessToken}` + `tenant-id: {tenantId}`。

---

## 1.13 复现顺序建议（工程落地路线）

1. 搭 `yudao-common`：CommonResult/ErrorCode/GlobalErrorCodeConstants/ServiceErrorCodeRange/PageParam/PageResult/UserTypeEnum/ServiceExceptionUtil。
2. 搭 `web` starter：PathPrefix 注册、GlobalExceptionHandler、CORS、CacheRequestBodyFilter、XSS（可后置）。
3. 搭 `mybatis` starter：BaseDO/TenantBaseDO/DefaultDBFieldHandler/插件链/TypeHandler。
4. 搭 `redis` starter + `tenant` starter（先不做租户业务表，只做上下文与 SQL 拦截）。
5. 建 `system_oauth2_client` 表并插 default 种子（1800s/2592000s）→ 实现 OAuth2ClientService（@Cacheable）。
6. 建 `system_oauth2_refresh_token`、`system_oauth2_access_token` 表 → 实现 OAuth2TokenServiceImpl 五个核心方法（create/get/check/refresh/remove）+ RedisDAO。
7. 建 `system_users`、`system_dept` → AdminUserService（getUserByUsername/isPasswordMatch/updateUserLogin）+ AdminAuthService（login/refreshToken/logout + 登录日志表 system_login_log）。
8. 搭 `security` starter：BCrypt(4)、TokenAuthenticationFilter、SecurityFilterChain、401/403 handler、@ss Bean。
9. 建 RBAC 五表 + menu → PermissionServiceImpl 三级缓存鉴权 + @CacheEvict。
10. 装配 `biz-data-permission` starter + DeptDataPermissionRule + customizer。
11. 最后接验证码（AJ-Captcha）与 protection（幂等/限流按需）。

每一步验收锚点：步骤 6 后可用 curl 走通 login→带 token 请求→refresh→logout 闭环；步骤 9 后 `@PreAuthorize("@ss.hasPermission('system:user:list')")` 生效。

---

## 1.14 修订记录（依据 05 审查报告逐条修正，2026-12）

> 格式：审查条目 → 修正内容 → 源码证据路径。核实后"报告错了、原文档对的"的条目不改正文，在此标注。

| 审查条目 | 修正内容 | 源码证据 |
|---|---|---|
| 错误 1（§1.8.8 清理周期 7 天） | 改为 TokenCleanJob 硬编码 14 天 + 单批 100 条；删"以 infra_job 种子数据为准"；补点名 TokenCleanJob 类（@Component、handler 名 `tokenCleanJob`、@TenantIgnore、无种子行需手动建任务） | `MS/job/token/TokenCleanJob.java`（JOB_CLEAN_RETAIN_DAY=14、DELETE_LIMIT=100）；`sql/mysql/ruoyi-vue-pro.sql` 无 tokenCleanJob 种子行（grep 零命中） |
| 错误 2（§1.8.3 oauth_client 拼租户后缀） | 删"拼租户后缀"表述，改为 ignore-caches 白名单命中不拼后缀、全租户共享；补 `unless="#result == null"`；同步修正 §1.5.1 表中 ignoreCaches "未配"为实际 9 项 | `MS/service/oauth2/OAuth2ClientServiceImpl.java` L109-110；`FW/tenant/…/core/redis/TenantRedisCacheManager.java` L37-48；`yaml` L404-413 |
| 缺失 M1（RBAC 管理端点真空） | 新增 §1.10.6 端点清单：UserController 15 + UserProfileController 3 + RoleController 8 + MenuController 7 + PermissionController 5 = 38 个（路径/方法/入参 VO/返回/perm） | `MS/controller/admin/user/UserController.java`、`UserProfileController.java`、`MS/controller/admin/permission/RoleController.java`、`MenuController.java`、`PermissionController.java` |
| 缺失 M2（OAuth2 开放端点） | §1.8.1 末尾补范围补注，指向 04 章 §4.1（不重复展开） | `MS/controller/admin/oauth2/OAuth2OpenController.java`（04 章已覆盖） |
| 缺失 M6（TokenCleanJob 未点名） | 并入错误 1 处理（§1.8.8 已点名类与常量） | `MS/job/token/TokenCleanJob.java` |
| 含糊 1（错误码分段出处） | §1.1.3 补出处置准：区间数值以 `ServiceErrorCodeRange.java` L32-46 区间注释 + 各模块 ErrorCodeConstants 为准；注明该文件无区间常量、javadoc"002=商品系统"示例过时。审查报告"该文件只有格式注释、分配数值非该文件"的说法不准确——区间分配注释确实在此文件且与正文数值一致（部分误报，正文数值维持） | `FW/common/exception/enums/ServiceErrorCodeRange.java` L32-46 |
| 含糊 2（QRCODE 文案意译） | §1.12.2 两行改为逐字文案 | `MS/enums/ErrorCodeConstants.java` L19-20 |
| 含糊 3（TenantIgnoreAspect 漏 enable） | §1.5.5 补 enable SpEL 条件（默认 "true"，为 true 才 setIgnore）与方法级优先于类级 | `FW/tenant/…/core/aop/TenantIgnoreAspect.java` L36-39、`TenantIgnore.java`（enable 属性） |
| 含糊 4（"至多 3 类 Redis GET"计数） | 改为 4 类（user_role_ids、role、permission_menu_ids、menu_role_ids 四个 cacheName） | `MS/service/permission/PermissionServiceImpl.java` L197/L241、`MenuServiceImpl.java` L201、`RoleServiceImpl.java` L193 |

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




# 03 前端鉴权交互（yudao-ui-admin-vue3 复现级设计）

> 学习对象：`F:\GoodyBox\_yudao-ref\yudao-ui-admin-vue3\`（Vue3 + TypeScript + Element Plus + Vite + Pinia + vue-router4/5 + axios）。
> 本章目标：读者（AI）**只看本章、不看前端源码**，即可完整复现该管理后台的鉴权交互设计。
> 证据约定：所有结论后附 `src/...:行号`，行号以当前克隆版本为准。行号引用如 `service.ts:193` 均指 `yudao-ui-admin-vue3/src/config/axios/service.ts` 第 193 行，其余文件同理（首次出现给全路径，之后用短名）。

## 3.0 模块地图（先认人，再读流程）

| 职责 | 文件 |
|---|---|
| axios 实例 + 请求/响应拦截器 + 401 刷新 + 强制下线弹窗 | `src/config/axios/service.ts` |
| 请求封装（get/post/download 等方法、取消能力） | `src/config/axios/index.ts`、`src/config/axios/requestCancellation.ts` |
| 全局 axios 常量（baseURL、成功码、超时） | `src/config/axios/config.ts` |
| HTTP/业务错误码默认文案 | `src/config/axios/errorCode.ts` |
| token / 登录表单 / 租户 ID 缓存 | `src/utils/auth.ts` |
| localStorage 封装（web-storage-cache）与缓存 key 常量 | `src/hooks/web/useCache.ts` |
| 用户 store（用户信息拉取、登出、会话代号） | `src/store/modules/user.ts` |
| 菜单路由 store（动态路由生成入口） | `src/store/modules/permission.ts` |
| 后端菜单 → vue-router 路由的转换算法 | `src/utils/routerHelper.ts` |
| 全局路由守卫（白名单、bootstrap 动态路由注册） | `src/permission.ts`（注意：在 `src/` 根，不在 `src/router/`） |
| 路由实例、静态路由名保护、resetRouter | `src/router/index.ts` |
| bootstrap 失败跳转的登记/消费机制 | `src/router/bootstrapTarget.ts` |
| 登录页各表单（账号/短信/扫码/注册/忘记密码/社交回调） | `src/views/Login/`、`src/views/Login/components/`、`src/views/Login/SocialLogin.vue` |
| 登录/租户/验证码/登出等 API | `src/api/login/index.ts`、`src/api/login/types.ts`、`src/api/login/oauth2/index.ts` |
| 权限指令与函数 | `src/directives/permission/hasPermi.ts`、`hasRole.ts`、`src/utils/permission.ts`、`src/components/Permission/` |
| 密码 RSA 工具（**遗留死代码，未被调用**） | `src/utils/jsencrypt.ts` |
| API 整包加解密（AES/RSA 通道，登录不使用） | `src/utils/encrypt.ts`、`.env:27-34` |
| 滑动验证码组件 | `src/components/Verifition/`（滑块实现为 `src/components/Verifition/src/Verify/VerifySlide.vue`） |

---

## 3.1 token 的存取

### 3.1.1 存储介质与 key 名

- 存储介质：**localStorage**。所有缓存经 `web-storage-cache` 库读写（`src/hooks/web/useCache.ts:5,31-39`）：`useCache(type='localStorage')` 返回 `wsCache` 实例，值为该库的包装 JSON（含创建时间 `c`、过期时间戳 `e`、原始值 `v`——包装格式已由 04 章 §4.12.4 反编译 v1.1.1 源码确认；读取时过期条目自动删除）。
- token 相关 key（裸 key 名，非常量对象成员，`src/utils/auth.ts:6-7`）：
  - accessToken → localStorage key `ACCESS_TOKEN`
  - refreshToken → localStorage key `REFRESH_TOKEN`
- 其他鉴权相关 key（`src/hooks/web/useCache.ts:9-29` 的 `CACHE_KEY` 常量）：
  - 用户信息 → `user`
  - 后端菜单树 → `roleRouters`
  - 访问租户 → `visitTenantId`；登录租户 → `tenantId`
  - 登录表单（记住我）→ `loginForm`
  - 字典缓存 → `dictCache`

### 3.1.2 token 数据结构（后端返回体）

`TokenType`（`src/api/login/types.ts:10-18`）：TS 声明为 `{ id, accessToken, refreshToken, userId, userType, clientId, expiresTime }` 7 字段。**后端实际只返回 4 字段**：`AuthLoginRespVO{ userId, accessToken, refreshToken, expiresTime }`（证据 `MS/controller/admin/auth/vo/AuthLoginRespVO.java`，恰好 4 个属性；refresh-token、扫码登录 qrcode-login 返回同构）——`id / userType / clientId` 三个字段后端从不返回，TS 类型是超集声明（照它定义响应体就会多出三个恒缺字段）。前端运行时**只取 accessToken/refreshToken 两个字段入缓存**（auth.ts:22-25），多余声明无实际消费。schema 与失败结构核对见 04 章 §4.12。

### 3.1.3 存取函数（src/utils/auth.ts）

| 函数 | 行号 | 行为 |
|---|---|---|
| `getAccessToken()` | auth.ts:10-14 | 读 `ACCESS_TOKEN`；取不到再兜底读一次同名字符串 key（防御性重复读，实际同 key） |
| `getRefreshToken()` | auth.ts:17-19 | 读 `REFRESH_TOKEN` |
| `setToken(token)` | auth.ts:22-25 | **先写 refreshToken 再写 accessToken**（两次 `wsCache.set`，无事务性） |
| `removeToken()` | auth.ts:28-31 | 删两个 key |
| `formatToken(token)` | auth.ts:34-36 | 返回 `'Bearer ' + token`（辅助函数；请求拦截器实际是内联拼接，见 3.3） |
| `get/setTenantId` | auth.ts:102-108 | 登录租户（`tenantId` key） |
| `get/setVisitTenantId` | auth.ts:110-116 | 访问租户（`visitTenantId` key），多租户登录后切换查看其他租户数据用 |

### 3.1.4 用户信息缓存

- 写入时机：登录后首次进系统时，`userStore.setUserInfoAction()` 拉取 `/system/auth/get-permission-info`，把整个返回对象（含 `user / roles / permissions / menus`）写入 `CACHE_KEY.USER`（`user`），把 `menus` 单独写入 `CACHE_KEY.ROLE_ROUTERS`（`roleRouters`）（user.ts:82-87）。
- 读取优先级：**先读缓存，但仍会再发一次 getInfo 刷新**；缓存命中时的刷新失败被吞掉（`try {} catch {}`），保证能进系统；无缓存时 getInfo 失败则视为登录态损坏（user.ts:69-77，处理见 3.7.4 bootstrap 失败分支）。
- 头像/昵称修改会同步回写 `USER` 缓存（user.ts:89-102）。

### 3.1.5 登出/下线时清什么（三个口径，复现时必须区分）

| 场景 | 清理动作 | 证据 |
|---|---|---|
| 401 强制下线（用户点弹窗"重新登录"） | `resetRouter()`（移除动态路由）→ `deleteUserCache()`（删 `user`/`roleRouters`/`visitTenantId`）→ `removeToken()`（删两个 token）→ `window.location.href = window.location.href` 整页刷新重过守卫 | service.ts:327-334 |
| 主动登出（`userStore.loginOut`，内部 `clearSession`） | 调 `/system/auth/logout` 接口（失败也继续）→ `sessionEpoch++` → `removeToken()` → `deleteUserCache()` → `resetState()`（store 内存态复位）→ 清空标签页 `delAllViews()` → `permissionStore.$reset()` → `resetRouter()` | user.ts:104-110、113-122 |
| `deleteUserCache()` 本体 | 只删 `USER`、`ROLE_ROUTERS`、`VisitTenantId` 三项；**注释明确：不清 `LoginForm` 登录表单**（保住"记住我"） | useCache.ts:41-47 |

即：**任何登出路径都不清 `loginForm`（记住我）与 `tenantId`（登录租户）**，这是有意设计（下次登录免输入租户名/账号）。

---

## 3.2 请求拦截器全流程（发出前，步骤化）

实例：`axios.create({ baseURL: VITE_BASE_URL + VITE_API_URL, timeout: 30000, withCredentials: false, paramsSerializer: qs.stringify(params, {allowDots:true}) })`（service.ts:53-61；config.ts:10,19）。鉴权不走 Cookie（`withCredentials:false`），全靠 `Authorization` 头。

请求拦截器按以下顺序处理（service.ts:64-128）：

1. **处理 `isVisitTenant` 私有头**（service.ts:66-73）：调用方可在 headers 传 `isVisitTenant: false` 表示本请求不带"访问租户"头。为 false 时删除 `visit-tenant-id` 头（保留 `isVisitTenant=false` 本身——Axios 不会发送值为 false 的头，但刷新后重放复用同一 config 时需要这个标记仍在）。
2. **处理 `isToken` 私有头 + 白名单**（service.ts:74-78）：默认 `isToken = headers.isToken !== false`；若请求 URL **包含** `/login` 或 `/refresh-token` 子串（模块级常量 `whiteList`，service.ts:50），强制 `isToken=false`——白名单接口即使误传 token 也不会带上。
3. **注入 Authorization**（service.ts:79-81）：`getAccessToken()` 有值且 `isToken` 为真时，`config.headers.Authorization = 'Bearer ' + getAccessToken()`。**格式是 `Bearer <token>`（带空格）**；本地无 token 时不注入、也不报错（匿名请求照发）。
4. **注入租户头**（service.ts:82-91，受环境开关 `VITE_APP_TENANT_ENABLE === 'true'` 控制，`.env:11`）：
   - `tenant-id: <登录租户ID>`——只要缓存里有就带（登录页获取租户 ID 之后的所有请求都带）；
   - `visit-tenant-id: <访问租户ID>`——**仅当请求已带 Authorization 且缓存有值且未传 `isVisitTenant:false`** 时才带（service.ts:88-90）。后端用它实现"超管登录 A 租户、操作 B 租户数据"。`getInfo` 就显式传了 `isVisitTenant: false`（api/login/index.ts:80-86）。
5. **GET 防缓存**（service.ts:92-97）：加 `Cache-Control: no-cache`、`Pragma: no-cache`。
6. **POST 表单序列化**（service.ts:99-106）：Content-Type 为 `application/x-www-form-urlencoded` 且 data 是对象时，用 `qs.stringify` 序列化。
7. **API 整包加密**（service.ts:107-120）：仅当 headers 显式传 `isEncrypt` 真值且未标记 `isEncrypted` 时，把 `config.data` 经 `ApiEncrypt.encryptRequest()` 加密（AES-256-ECB 或 RSA，见 3.6.3），并加头 `<API_ENCRYPT_HEADER>: 'true'`（默认头名 `X-Api-Encrypt`）。加密失败直接 throw。
8. 返回 config；拦截器同步抛错走 request error 分支原样 reject（service.ts:123-127）。

**私有头约定汇总（复现必记）**：`isToken:false` / `isVisitTenant:false` / `isEncrypt:true` / `isEncrypted:true`（回放标记）/ `requestKey`（取消键，不进 headers，index.ts:15）——这些"头"只是前端内部控制位，值为 false 的头 Axios 不会真正发送。

---

## 3.3 响应拦截器：失败判定标准与通用分支

### 3.3.1 判定标准：认 CommonResult.code，不认 HTTP 状态码

- 后端约定 HTTP 恒为 200，成败由响应体 `{ code, data, msg }` 的 `code` 表达（0 或 200 为成功）。
- 拦截器取 `const code = data.code ?? result_code`（service.ts:187，`result_code = 200`，config.ts:14）——**响应体没有 `code` 字段时按成功处理并原样返回整个 body**（这正是验证码接口能透传 aj-captcha 非标准返回结构的原因，见 3.6.4）。
- HTTP 非 2xx 走 axios error 分支（service.ts:275-300），只做文案提示（见 3.10.4），**没有任何 HTTP 401 特判**——401 判定只发生在 `data.code === 401`（service.ts:193）。
- blob/arraybuffer 响应直接透传（service.ts:174-179）；但若 blob 的 MIME 是 `application/json`，说明"下载接口实际返回了错误"，把它解析回 JSON 再走统一的 code 判定（service.ts:180-186）。

### 3.3.2 成功响应处理步骤（service.ts:131-273）

1. 取消复核：已取消的请求直接抛 CanceledError，不提示（service.ts:150、137-149 的 `withMessage` 包装）。
2. 空响应 → 报错"请求没有返回值"（service.ts:151-154）。
3. 响应解密：响应头 `X-Api-Encrypt: true` 且 body 是字符串时 `ApiEncrypt.decryptResponse()` 解密并 JSON.parse（service.ts:156-169）；解密失败抛错并提示（167）。
4. blob 特判（3.3.1 所述，171-186）。
5. `code`/`msg` 提取（187、189：`msg = data.msg || errorCode[code] || errorCode['default']`）。
6. **ignoreMsgs 静默拦截**（service.ts:25-28、190-192）：msg 等于 `'无效的刷新令牌'` 或 `'刷新令牌已过期'` 时直接 `Promise.reject(msg)`，**不弹任何提示、不进任何分支**——这两个文案来自后端对失效 refreshToken 的响应，静默是为了让 401 刷新机制接管、避免重复弹窗。注意：此判断在 401 分支**之前**，所以这两条 msg 的响应即使 code===401 也不会触发刷新流程。
7. `code === 401` → 进入无感刷新流程（3.4 重点）。
8. `code === 500` → `ElMessage.error('服务器错误,请联系管理员!')`（i18n key `sys.api.errMsg500`，locales/zh-CN.ts:373），silent 模式改为 reject `SilentRequestError`（service.ts:240-245）。
9. `code === 901` → 演示模式：`ElMessage.error` 弹 HTML 富文本（offset 300、dangerouslyUseHTMLString，提示"演示模式，无法进行写操作!"并附文档链接，service.ts:246-259；文案 locales/zh-CN.ts:379）。
10. 其余 `code !== 0 && code !== 200`：
    - msg 恰为 `'无效的刷新令牌'` → 直接 `handleAuthorized()` 强制下线（service.ts:261-264，注释自称 hard coding；实际上因第 6 步先行拦截，此分支在该版本中基本不可达，属兜底冗余——如实记录）；
    - silent 请求 → reject `SilentRequestError(msg)`（265-266）；
    - 默认 → **`ElNotification.error({ title: msg })`**（右上角通知条，268），然后 `Promise.reject('error')`（270，注意 reject 的是字符串 `'error'`，不是 Error 对象）。
11. 成功（code 为 0 或 200）→ `return data`（整个 CommonResult body，service.ts:271-273）；上层 `request.get/post` 再取 `res.data` 返回给业务（index.ts:32-39），`postOriginal` 则不解包、返回整个 body（index.ts:40-43，验证码组件靠它拿 `repCode/repData`）。

---

## 3.4 401 与 refreshToken 无感刷新（核心重点）

### 3.4.1 模块级状态（service.ts:44-50）

```
let requestList: any[] = []      // 刷新期间挂起的请求回放队列（存回调）
let isRefreshToken = false       // 刷新进行中的互斥锁
const whiteList = ['/login', '/refresh-token']   // 不带 token 的接口子串
```
另有一个 `export const isRelogin = { show: false }`（service.ts:30）：强制下线弹窗的单例开关，也被路由守卫在首次加载期间置 true 以抑制弹窗（permission.ts:63,75）。

### 3.4.2 触发条件

某业务请求的响应体 `code === 401`（service.ts:193）且 msg 不在 ignoreMsgs（190）。

### 3.4.3 首个 401：发起刷新（`!isRefreshToken` 分支，service.ts:195-226）

1. **无 refreshToken 直接下线**（197-198）：`getRefreshToken()` 取不到 → 不进入刷新状态（防止后续 401 请求无限排队）→ `handleAuthorized()`（3.4.6）。
2. **上锁**：`isRefreshToken = true`（200）。
3. **调刷新接口**（202-204）：`refreshToken()`（service.ts:303-311）用**裸 axios**（不经过本拦截器，避免递归）：
   - `POST {base_url}/system/auth/refresh-token?refreshToken=<REFRESH_TOKEN>`——refreshToken 放在 **query 参数**里；
   - 唯一头：`tenant-id: <登录租户ID>`（309）；注释明确**不把 tenant-id 写进 axios.defaults**，避免污染裸 axios 请求和 createRequest 新建的实例（304-305）；
   - 不带 Authorization。
4. **刷新成功**（205-214）：
   - `setToken(res.data.data)` 覆盖写两个新 token（205）；
   - 给**当前这个 401 请求**的 config 换新 Authorization（206）；
   - 依次执行 `requestList` 里挂起的回放回调并清空队列（207-210）；
   - 若原请求是加密请求，标记 `isEncrypted = true`（211-213，防止请求拦截器对已加密的 body 二次加密）；
   - `return service(config)` **重放当前请求**并把它作为本次调用方的最终响应（214）。
5. **刷新失败**（215-222，catch）：
   - 先**只回放队列**（218-220）——注意队列回调会读 `getAccessToken()`，此时 token 未更新，回放请求仍带旧 token；
   - 当前请求**不回放**（注释：回放会形成递归，221）→ `handleAuthorized()` 弹强制下线框（222）。
   - 失败判定口径（如实记录）：`refreshToken()` 是裸 axios，HTTP 200 + body 无 data 时，`setToken(undefined as any)` 抛 TypeError 也会进入此 catch；HTTP 层错误（网络断、超时）同样进 catch。
6. **finally**（223-226）：清空 `requestList`、`isRefreshToken = false` 解锁。

### 3.4.4 并发 401：排队等待（`isRefreshToken === true` 分支，service.ts:227-239）

刷新期间到达的其他 401 响应**不重复发起刷新**（这就是防并发重复刷新机制：模块级布尔锁 + 回调队列，无 Promise 缓存复用）：

```
return new Promise((resolve) => {
  requestList.push(() => {
    config.headers.Authorization = 'Bearer ' + getAccessToken()  // 回放时取新 token
    if (config.headers.isEncrypt) config.headers.isEncrypted = true
    resolve(service(config))                                      // 重放并以结果 resolve
  })
})
```
（service.ts:229-238）

- 排队请求的 resolve 依赖刷新成功路径第 4 步的 `requestList.forEach(cb)`；刷新失败路径也会 forEach（把挂起的 Promise 以旧 token 重放的结果 settle），随后 finally 清队列——两个路径都保证队列 Promise 不悬挂。
- 与取消机制的交互：挂起中的请求若被 `cancelRequest/cancelAllRequest` 取消，立即以 CanceledError 拒绝，刷新完成后不再重发（requestCancellation.ts:25-28 注释、index.ts:61-67）。

### 3.4.5 刷新成功后的请求回放细节

- 回放**复用原 config 对象**（含原 body/query），仅替换 Authorization 头。
- 加密请求的 body 在首发时已变成密文，`isEncrypted` 标记保证回放不再二次加密（service.ts:211-213 与 232-235 两处对称处理）。

### 3.4.6 刷新失败 / refreshToken 也失效：强制下线弹窗（核心交互，逐行复现）

`handleAuthorized()`（service.ts:312-337）：

1. **去重与场景豁免**（315-318）：`isRelogin.show === true`（弹窗已在）或当前路由 path 属于 `['/login', '/social-login']`（登录类页面，service.ts:313）时，**不弹窗**。注意是按 `router.currentRoute.value.path` 精确匹配而不是 URL 包含 "login"——否则 `/system/login-log` 这类业务页会被误判为登录页而不提示（317 行注释原话）。
2. **弹窗规格**（320-326）：`ElMessageBox.confirm`，参数逐项：
   - 消息正文：`t('sys.api.timeoutMessage')` → **"登录超时,请重新登录!"**（locales/zh-CN.ts:363）；
   - 标题：`t('common.confirmTitle')` → **"系统提示"**（locales/zh-CN.ts:63）；
   - `showCancelButton: false`（只有"重新登录"一个按钮）；
   - `closeOnClickModal: false`、`showClose: false`、`closeOnPressEscape: false`（**用户无法绕过弹窗**）；
   - `confirmButtonText: t('login.relogin')` → **"重新登录"**（locales/zh-CN.ts:158）；
   - `type: 'warning'`。
3. **用户点"重新登录"后的清理**（327-334）：`resetRouter()`（移除全部动态路由）→ `deleteUserCache()`（删 user/roleRouters/visitTenantId）→ `removeToken()`（删双 token）→ `isRelogin.show = false` → **`window.location.href = window.location.href` 整页刷新**（332 行注释原话："干掉token后再走一次路由让它过 router.beforeEach 的校验"）。刷新后守卫发现无 token，按 3.7.5 逻辑跳 `/login?redirect=<当前页>`。
4. **返回值**：无论弹不弹窗，函数返回 `Promise.reject(t('sys.api.timeoutMessage'))`（336）——调用方拿到的总是 rejected Promise（reject 的是文案字符串）。
5. 弹窗期间（用户未点击前）：token 与用户缓存**都未清**；其他新请求若再 401，因 `isRelogin.show === true` 不会重复弹窗，但每个都会 reject。

### 3.4.7 与"记住我"的衔接

强制下线跳登录页后，`loginForm` 缓存仍在（3.1.5），登录页 `onMounted` 会回填租户名/账号（LoginForm.vue:352-355）——用户只需重输密码。

---

## 3.5 登录页交互

### 3.5.1 页面形态与状态机

- 登录页 `src/views/Login/Login.vue` 是布局壳，六个表单互斥切换，由模块级共享状态 `useLoginState()` 驱动（useLogin.ts:12-29）：`LOGIN / REGISTER / RESET_PASSWORD / MOBILE / QR_CODE / SSO`。每次进入登录页强制回到账号登录态（Login.vue:103-105）。
- 表单组件：`LoginForm.vue`（账号）、`MobileForm.vue`（短信）、`QrCodeForm.vue`（扫码）、`RegisterForm.vue`、`ForgetPasswordForm.vue`、`SSOLogin.vue`；第三方回调页独立为 `src/views/Login/SocialLogin.vue`。

### 3.5.2 账号密码登录：提交字段与密码传输（重点查明结论）

**提交数据**（LoginForm.vue:263-265 → api/login/index.ts:32-40；类型 UserLoginVO，types.ts:1-8）：

```json
POST /system/auth/login
{ "tenantName": "芋道源码", "username": "admin", "password": "admin123",
  "captchaVerification": "<验证码通过凭证>", "rememberMe": true }
```

**密码传输结论：明文 JSON（依赖 HTTPS 通道），未做任何应用层加密。** 证据链：
1. `login` API 显式声明 `headers: { isEncrypt: false }`（api/login/index.ts:36-38）——连全局 API 加密通道也对登录关闭；
2. 全源码检索 `encrypt(` 无任何登录链路调用（唯一命中是验证码组件内部的 `ase.ts`，见 3.5.4）；
3. `src/utils/jsencrypt.ts` 存在完整的 RSA `encrypt/decrypt` 函数与一对**硬编码在前端的 512 位 RSA 公私钥**（jsencrypt.ts:5-17），但**全工程无任何 import 使用它**（检索 `jsencrypt` 仅命中 encrypt.ts 引 npm 包做通用 RSA 类）——这是历史版本"前端 RSA 加密密码"的遗留死代码，如实记录；其"私钥放在前端"的做法本身不可复用。

**rememberMe 字段**会随登录请求一起提交（整个表单对象展开提交，连同 tenantName 一起进入 body），**但后端并不消费它**：`AuthLoginReqVO` 只有 username/password/socialType/socialCode/socialState + 继承的 captchaVerification（证据 `MS/controller/admin/auth/vo/AuthLoginReqVO.java`，无 rememberMe/tenantName 字段，Jackson 静默丢弃）——**token 有效期唯一来自 `system_oauth2_client` 表的 validity 字段**（01 章 §1.8.3，default 客户端 1800s/2592000s）。rememberMe 只决定前端是否缓存表单（3.5.6）。

### 3.5.3 登录提交流程步骤（LoginForm.vue:251-297 `handleLogin`）

1. 同步锁 `loginPending` 防重（199,252-254）：Enter 键（LoginForm.vue:48）、登录按钮（74）、验证码 success 回调（85）三个入口共用一次执行；刻意不复用 `loginLoading`，避免社交登录失败未复位时阻塞账号登录（197-198 注释）。
2. `getTenantId()`：租户开关开启时，用表单里的**租户名**调 `GET /system/tenant/get-id-by-name?name=<租户名>` 换租户 ID 并 `setTenantId` 入缓存（215-220；API 定义 api/login/index.ts:64-66）。
3. 表单校验：tenantName/username/password 均 required（172-176）。
4. 浅拷贝表单，把验证码组件回调带来的 `captchaVerification` 塞进去（263-264）。
5. `LoginApi.login(...)`（265）。
6. 成功后：全屏 `ElLoading`（"正在加载系统中..."，269-273）→ 按 rememberMe 写/删 `loginForm` 缓存（274-278）→ `setToken(res)` 写双 token（279）→ 跳转：
   - redirect 含 `'sso'` → `window.location.href` 整页跳（284-285，SSO 外跳场景）；
   - 否则 `router.push(resolveLoginRedirect(redirect))`（288）。`resolveLoginRedirect`（useLogin.ts:35-39）只接受**以 `/` 开头且非 `//` 的站内绝对路径**，其余回退 `/`（防开放重定向）。
   - redirect 来源：监听 `route.query.redirect`（343-351）。
7. finally：复位锁与 loading（290-296）。

登录成功后**不立即拉用户信息**——跳转后的路由守卫发现 `isSetUser === false` 触发 bootstrap（3.6），这是"登录页只管拿 token、初始化交给守卫"的设计。

### 3.5.4 验证码（aj-captcha 滑动验证）

- 开关：`VITE_APP_CAPTCHA_ENABLE`（.env:14，默认 true）。关闭时点登录直接 `handleLogin({})`；开启时点登录/回车先弹验证码组件 `verify.value.show()`，**验证通过后的 success 回调才真正执行 handleLogin**（LoginForm.vue:201-213、79-86）。类型默认滑块 `blockPuzzle`（168，另支持 clickWord/pictureWord）。
- 取图：组件挂载/刷新时 `POST system/captcha/get`（api/login/index.ts:117-119，**postOriginal 原样返回**）。后端返回非 CommonResult 结构 `{repCode, repData, repMsg}`，`repCode === '0000'` 为成功，`repData` 含 `originalImageBase64 / jigsawImageBase64 / token / secretKey`（`src/components/Verifition/src/Verify/VerifySlide.vue:356-369`，下文短名 VerifySlide.vue）。响应体无 `code` 字段 → 拦截器按成功透传（3.3.1）。
- 滑动校验：松手时 `POST system/captcha/check`，参数 `{captchaType, pointJson, token}`，其中 `pointJson = aesEncrypt(JSON.stringify({x, y:5.0}), secretKey)`（VerifySlide.vue:276-283）。这个 AES 是**会话级密钥**（取图时后端下发 secretKey），AES-128-ECB/PKCS7，兜底 key `'XwKsGlMcdPMEhR1B'`（components/Verifition/src/utils/ase.ts:6-13）。
- **登录凭证组装**（VerifySlide.vue:300-309）：校验通过后 `captchaVerification = aesEncrypt(token + '---' + JSON.stringify({x, y:5.0}), secretKey)`，`$emit('success', { captchaVerification })` 交给登录表单塞进提交体。后端用同一 secretKey 解密核对滑动轨迹与 token（get/check/verification 三步源码级还原见 04 章 §4.4）。

### 3.5.5 租户（tenant）交互

- 开关：`VITE_APP_TENANT_ENABLE === 'true'`（.env:11；LoginForm.vue:19,180）。
- 三种确定租户的方式：
  1. **租户名输入框**（登录表单第一个字段，LoginForm.vue:19-27）：提交前 `get-id-by-name` 换 ID（215-220）；默认值来自 `VITE_APP_DEFAULT_LOGIN_TENANT`（.env:23，示例环境内置"芋道源码/admin/admin123"，LoginForm.vue:182-184）。
  2. **域名自动识别**：`onMounted` 时用 `location.host` 调 `GET /system/tenant/get-by-website?website=<host>`，命中则回填租户名并 `setTenantId`（239-248；API 69-71）。
  3. **社交登录兜底弹窗**：社交按钮登录时若换不到租户 ID，`message.prompt` 让用户现输租户名（LoginForm.vue:305-320）。
- 扫码登录入口也先执行 `getTenantId()` 再切换到二维码表单（222-225）。
- 租户 ID 的传输：进入 `tenant-id` 请求头（3.2 第 4 步），**不在登录 body 里传 tenantId**。body 里的 `tenantName` 登录链路**不核对**（`AuthLoginReqVO` 无该字段，被 Jackson 丢弃）——租户识别的真实链路是：登录页先调 `GET /system/tenant/get-id-by-name`（核对租户名的是这个接口，`TenantController`）换取 id 并入缓存，后续所有请求经 `TenantContextWebFilter` 从 `tenant-id` 头注入租户上下文（01 章 §1.5.3）。
- 登录后的"访问租户"切换：顶栏 `TenantVisit` 组件写 `setVisitTenantId`（layout/components/TenantVisit/index.vue:26-31），此后每个带 Authorization 的请求附 `visit-tenant-id` 头（service.ts:87-90）。

### 3.5.6 记住我

- 复选框默认**勾选**（LoginForm.vue:186）。勾选时 `setLoginForm` 缓存；取消勾选立即 `removeLoginForm`（watch，335-342）。
- **只缓存 `tenantName / username / rememberMe` 三字段**，`pickLoginForm` 白名单显式剔除 `password`、`captchaVerification`（auth.ts:45-61 注释："只缓存租户名、账号，不缓存密码"）。
- 有效期 30 天（`LOGIN_FORM_EXPIRE_SECONDS = 30*24*60*60`，auth.ts:52,93）。
- 旧版本缓存过"可还原的加密密码"，新代码读到含未知字段的旧缓存时**丢弃密码字段并按剩余有效期重写**（auth.ts:80-88）——安全升级的兼容处理，如实记录。
- 回填：`onMounted → getLoginFormCache()`（227-237,352-355）。

### 3.5.7 其他登录形态（步骤摘要）

- **短信登录**（MobileForm.vue）：表单 `{tenantName, mobileNumber, code}`（125-130）。发验证码：先换租户 ID → `POST /system/auth/send-sms-code {mobile, scene:21}` → 60 秒倒计时（144-158）。登录：`POST /system/auth/sms-login {mobile, code}` → `setToken` → push redirect（176-205）。验证码**无图形验证码前置**。
- **扫码登录**（QrCodeForm.vue）：切到表单时 `POST /system/auth/create-qrcode`（isToken:false）拿 `{qrcodeId, secret, qrContent, expiresIn}`（50-70）→ 渲染二维码 → **setTimeout 链式轮询** `POST /system/auth/qrcode-login {qrcodeId, secret}` 每 2 秒一次（73-82,106）→ `WAITING(0)` 继续轮询；`CONFIRMED(1)` 且带 `login` → `deleteUserCache()` + `setToken(result.login)` + **`location.assign` 整页跳转**（重载清内存态，84-101）；否则视为失效展示"二维码已失效"。visibility 切换与卸载时停轮询（112-120）。凭证同 TokenType。
- **社交登录**：登录页图标（微信30/钉钉20/GitHub/支付宝，LoginForm.vue:190-195）→ `GET /system/auth/social-auth-redirect?type=..&redirectUri=..` 拿授权跳转地址 → `window.location.href` 跳出（300-333）。回调页 `SocialLogin.vue`：从 URL 解出 `type/redirect` 与 `code/state`（读取后立刻清理地址栏防 code 泄露复用，SocialLogin.vue:272-276）→ 已绑定用户直接 `socialLogin(type, code, state)` 拿 token（279-287）；未绑定则展示账号密码表单，提交时把 social 三元组并入 login 请求体做绑定登录（290-347）。参数缺失回 `/login`（349-357）。
- **注册**（RegisterForm.vue）：表单含租户名/账号/昵称/密码/确认密码 + 同款 Verify 验证码；`POST /system/auth/register`，body 带 `captchaVerification`（185,193）。
- **忘记密码**（ForgetPasswordForm.vue）：短信验证码 `scene` 重置密码，`POST /system/auth/reset-password`（245），新密码**明文提交**（与登录一致的传输口径）。
- **OAuth2 授权页 API**（`src/api/login/oauth2/index.ts`，L4/L9）：导出函数为 **`getAuthorize`**（GET /system/oauth2/authorize?clientId=…）与 **`authorize`**（POST /system/oauth2/authorize，`Content-Type: x-www-form-urlencoded`，但**参数经 axios `params` 走 query**：response_type/client_id/redirect_uri/state/auto_approve/scope——scope 是 `JSON.stringify({scope: true/false, …})` 的 JSON 串放在 query，**不在 body 表单里**），供第三方应用授权流程使用；后端授权页逻辑见 04 章 §4.1.3。

---

## 3.6 登录后初始化与动态路由

### 3.6.1 用户信息拉取（setUserInfoAction，user.ts:63-88）

1. 无 accessToken → `resetState()` 直接返回（64-67）。
2. 读 `USER` 缓存；无论有无缓存都发 `GET /system/auth/get-permission-info`（API 定义 api/login/index.ts:79-86，带 `isVisitTenant:false`），有缓存时失败吞掉（69-77）。
3. 会话代号校验：发起前记 `epoch = getSessionEpoch()`，返回时已变（期间登出/换人）则抛错丢弃结果，不写入（68,79-81；epoch 机制见 3.7.4）。
4. 写状态与缓存：`permissions → Set<string>`（权限字符串集合）、`roles → string[]`、`user → {id, avatar, nickname, deptId}`、`isSetUser = true`；整个返回写 `USER` 缓存，`menus` 写 `ROLE_ROUTERS` 缓存（82-87）。

即后端一次接口返回四件套：`{ user, roles, permissions[], menus[] }`（确切 JSON schema 见 04 章 §4.12.2）。`permissions` 是角色可见菜单的 **permission 串集合**（后端 `AuthConvert.convert`：`convertSet(menuList, MenuDO::getPermission)`，证据 `MS/convert/auth/AuthConvert.java` L32-39），元素形如 `'system:user:create'`。**超管拿到的就是全部真实权限串**——后端源码与 SQL 种子数据都不产生 `'*:*:*'`（grep 零命中）；该通配串只存在于前端 `hasPermi.ts:24` 的判断分支（`permissions.has('*:*:*')` 豁免，属防御性/历史逻辑，正常数据永不命中）。复现时**不要**给超管造 `'*:*:*'` 权限数据。

### 3.6.2 后端菜单 → vue-router 路由（generateRoute，routerHelper.ts:122-274）

输入：`ROLE_ROUTERS` 缓存的菜单树 `AppCustomRouteRecordRaw[]`（permission.ts:43-47）。注意：后端返回前已在 `buildMenuTree` 里**剔除 type=3 按钮节点**，且菜单 VO **不含 type/status 字段**——前端拿到的只有 visible/keepAlive/alwaysShow + path/component/componentName 等 10 个字段（见 04 章 §4.12.2/§4.12.3）。逐节点转换：

1. **meta 生成**（137-148）：`title = 菜单名 route.name`（并打 `titleSource: BACKEND_TITLE_SOURCE` 标记，避免被 i18n 误翻译）、`icon`、`hidden = !visible`、`noCache = !keepAlive`、`alwaysShow`（有子节点默认 true）。菜单的 path/component 可携带 `?a=b`、`#hash`，解析后并入 `meta.query/hash/params`（149-168）。
2. **路由 name**：`componentName`（后端可指定）优先，否则路径转大驼峰 `toCamelCase(path, true)`（172-177）。
3. **四种形态**：
   - 顶级非目录（无 children 且 parentId=0 且有 component）→ 包一层 Layout 父路由（name 加 `Parent` 后缀、`alwaysShow`），原节点变 `path:''` 的子路由（182-200）；
   - 目录（有 children）→ 顶级用 `Layout`，非顶级用 `getParentLayout()` 占位（避免多级嵌套 Layout）（203-206）；随后**递归 generateRoute(children)**（235-236）；
   - 外链（path 是 URL）→ Layout 父 + `IFrameView` 子，`iframeSrc`（内嵌 iframe）或 `link`（新窗口）（208-229）；
   - 叶子菜单 → `findViewComponent` 找组件（231-234）。
4. **组件匹配**（findViewComponent，106-119）：候选集是构建期 `import.meta.glob('@/views/**')` 的 key 列表；后端传了 `component` 字段则先精确匹配、未命中再模糊包含；没传则按 `path` 模糊包含。找不到时**console.error 诊断但不阻断**（返回 undefined，路由照注册）。
5. **父子同名折叠**（237-258）：vue-router 要求 name 全局唯一；后端"目录与其默认子页同名"时，父 name 加 `Parent` 后缀；若目录下只有这一个同名叶子则折叠（子组件上提为父组件）。
6. **目录默认 redirect**（259-268）：沿第一个子路由补默认跳转路径（仅可见、无 query/params/hash、叶子有组件的静态页才补，341-368）。

### 3.6.3 路由 store 组装（permission.ts:40-67 `generateRoutes`）

1. 读 `ROLE_ROUTERS` 缓存（43-46）。
2. `generateRoute(res)` 得 `routerMap`（47）。
3. **尾部追加 catch-all 404**：`{ path: '/:path(.*)*', name: '404Page', component: views/Error/404.vue, hidden }`（50-61）——动态 404 必须在最后。
4. 菜单渲染用的完整表 `routers = cloneDeep(remainingRouter静态路由).concat(routerMap)`（63）。
5. 全部成功后才一次性写入 `addRouters / routers`（64-66，失败不改状态，39 行注释）。
6. `getAddRouters` getter 每次返回 `flatMultiLevelRoutes(cloneDeep(addRouters))`（28-30）：深拷贝 + 三级以上扁平化。

### 3.6.4 首次加载 bootstrap（permission.ts:60-106，路由守卫调用的核心）

1. `isRelogin.show = true`（63，抑制期间可能的 401 弹窗）。
2. `await userStore.setUserInfoAction()`（65）；失败（无缓存且 getInfo 挂）→ `removeToken() + deleteUserCache()`，返回 `'failed'`（66-72，对应 issue：无缓存用户信息加载失败会卡 loading）。
3. finally 复位 `isRelogin.show`（74-76）。
4. `await permissionStore.generateRoutes()`（82）→ 取 `getAddRouters`（86-88）。
5. **注册前预检 `validateRoutes`**（44-54,89）：在一棵**临时 matcher**（`createRouterMatcher([], router.options)`）里完整注册整批路由——路径非法等会在 `router.addRoute` 中途抛错的问题在这里先暴露（此时真 router 未被改动）；同时校验动态路由名不得与初始静态路由同名（防止 addRoute 覆盖删除静态路由，路由名集合来自 router/index.ts:42-45）。
6. 预检通过后 `router.addRoute(route)` 逐条注册并记录 `removeRoutes`（90-92）。
7. 失败回滚（93-103）：撤销已注册路由 → `permissionStore.$reset()` + `userStore.resetState()` + `removeToken()` + `deleteUserCache()` → 返回 `'failed'`。
8. **会话代号贯穿全程**：`bootstrap(epoch)` 每个阶段后查 `isCurrentSession(epoch)`，加载期间登出（可能已换人登录）→ 返回 `'stale'`：不写入、不注册、也不清理（防止清掉新用户的登录态）（67,78,83,98；epoch 定义 user.ts:13-19）。

### 3.6.5 全局前置守卫（permission.ts:127-190 `router.beforeEach`）

按序判定：

1. NProgress + 页面 loading 启动（129-130）；记录 `pendingTo`（128，用于 afterEach/onError 只处理最新导航）。
2. **公开分享页直通**：`to.name ∈ publicRouteNames`（如报表分享页 `ReportAjShareLink`）→ 直接 `next()`，**无论有无 token 都不加载字典/用户/菜单**（131-132,121）——防止残留失效 token 把访客送去登录页。
3. **有 token**（133 `getAccessToken()`）：
   - 目标是 `/login` → 重定向 `/{ path: '/' }`（134-136，已登录访问登录页回首页）；
   - 否则：异步加载字典（未加载过就 `dictStore.setDictMap()`，不 await，141-143；dict 缓存 60 秒过期重拉，store/modules/dict.ts:65,99）；然后判断是否需要 bootstrap：`!userStore.getIsSetUser || bootstrapTask?.epoch === 当前epoch`（146）。
4. **bootstrap 需要执行时**（146-178）：
   - 计算 redirect：优先取 `from.query.redirect`（站内绝对路径校验同 3.5.3），否则 `to.fullPath`（147-154）；
   - **并发导航共享同一次加载**：`bootstrapTask` 按 epoch 复用（156-161，模块级 `let bootstrapTask: {epoch, promise}`，permission.ts:29），避免并发跳转的成败结果互相覆盖登录状态；
   - `await bootstrapTask.promise` 后**不在 beforeEach 里直接 next(目标)**，而是登记跳转意图（见 3.6.6）：`stale` → 按 to 重新进入守卫（169）；`failed` → 目标改为 `/login?redirect=<redirect>`（171）；`success` → 用 `router.resolve(redirect)` 重新解析后 `replace` 跳转（173-176，动态路由注册后按 URL 重新匹配）；
   - 最后 `next()` 放行（178）。
   - 用户信息已就绪且无进行中加载 → 直接 `next()`（179-181）。
5. **无 token**（183-188）：
   - `whiteList = ['/login','/social-login','/auth-redirect','/bind','/register','/oauthLogin/gitee','/pms/kb/document/share']`（109-117），匹配 `to.path === path || to.path.startsWith(path + '/')` → 放行（184-185）；
   - 其余一律 `next('/login?redirect=' + encodeURIComponent(to.fullPath))`（187）——**redirect 编码进 query**，登录成功后由 resolveLoginRedirect 校验回跳。
6. 配套守卫：`beforeResolve` 消费 bootstrap 跳转目标（198）；`afterEach` 设标题（含后端菜单标题识别）、结束进度条（200-210）；`onError` 结束加载态（215-219）；动态 import 失败（发版后 chunk 哈希变化）整页刷新到目标（router/index.ts:29-39）。

### 3.6.6 bootstrapTarget：为什么不在 beforeEach 直接 next(目标)（router/bootstrapTarget.ts）

设计动机（bootstrapTarget.ts:34-36、permission.ts:192-197 注释）：beforeEach 里直接 `next(目标)` 的重定向先于 vue-router 的导航取消检查生效——等待 bootstrap 期间被新导航取代的旧导航会"复活"并覆盖新导航。实现：

- `bootstrapTargets: WeakMap<RouteLocationNormalized, {location, failed}>`（bootstrapTarget.ts:10-13）按**导航对象**登记目标；
- `setBootstrapTarget(to, location, failed)` 登记（15-21）；
- 消费两处：路由记录的 `beforeEnter`（只取 failed，借 `withBootstrapFailureGuard` 给静态+动态路由各级都挂上，37-53）——在取消检查之后、懒加载组件之前执行，失败导航尽早跳登录页且不加载原页面组件；`beforeResolve`（permission.ts:198）取剩余的成功目标。
- 复现要点：这套"登记-消费"机制是并发导航正确性的关键，简化实现至少要保证：等待期被取代的导航不得再触发跳转。

---

## 3.7 登录状态维护

如实记录——该前端**没有**以下机制（全源码检索证据）：

1. **无 token 心跳/定时续期**：检索全部 `setInterval`，无一涉及 token 或 refresh（命中的均为业务轮询：消息未读数 layout/components/Message/src/Message.vue:16,44、IM websocket 心跳 views/im/home/store/websocketStore.ts:1092、各种页面计时器）。token 过期完全**被动**：靠业务请求 401 触发刷新（3.4）。
2. **无 tab 间显式同步**：无 `storage` 事件监听（检索零命中）。多 tab 共享同一 localStorage，token 天然互通；但 A tab 登出后 B tab 不会主动感知，B tab 下一次请求 401 走刷新失败→弹窗下线路径。
3. **无闲置超时**：无用户操作空闲检测。
4. **token 过期时间不参与前端判断**：TokenType.expiresTime 存了但从未读取比较。

有的机制：

5. **会话代号 sessionEpoch**（user.ts:13-19）：每次 `clearSession` 递增；所有异步加载（用户信息、菜单）开始时记 epoch、写入前校验，防止"登出后旧请求返回污染新会话"（3.6.1 第 3 步、3.6.4 第 8 步）。
6. **主动登出**（layout/components/UserInfo/src/UserInfo.vue:34-47）：`ElMessageBox.confirm("是否退出本系统?", "提示")` → `userStore.loginOut()`（先调 `/system/auth/logout`，失败也清本地，user.ts:104-110）→ `replace('/login?redirect=/index')`。锁屏页"返回登录"同路径（LockPage.vue:47-52）。
7. **锁屏**（可选功能）：锁屏密码**明文存在 pinia store（persist:true → localStorage）本地比对**，不经后端（store/modules/lock.ts:34-43）；解锁失败仅本地提示。

---

## 3.8 权限指令与权限校验

### 3.8.1 v-hasPermi（directives/permission/hasPermi.ts:5-21）

- 用法 `v-hasPermi="['system:user:create']"`（值必须是**非空数组**，否则 throw）。
- 原理：指令钩子里调 `hasPermission(value)`，无权限时 **`el.parentNode.removeChild(el)` 直接摘除 DOM 元素**（12-14）——不是 display:none，元素彻底消失。
- `hasPermission`（24-32）：权限集合来自 **pinia 内存态** `userStore.permissions`（Set，登录后由 getInfo 写入，3.6.1）；判定 = 权限集合含通配串 `'*:*:*'`（前端防御分支，后端数据不产生该值，见 3.6.1）或数组中**任一**权限字符串命中（some）。模块加载早于 pinia 初始化，故 store 在调用时才取（26 注释）。

### 3.8.2 v-hasRole（hasRole.ts:4-28）

- 同构；角色来源是 **USER 缓存**（`wsCache.get(CACHE_KEY.USER)?.roles`）而非 store（9-10）；`'super_admin'` 角色全通过；无权限同样 removeChild。
- 注意差异：hasPermi 读内存 store（响应式），hasRole 读 localStorage 缓存（非响应式）——复现时按需取舍。

### 3.8.3 函数式校验与组件式封装

- `checkPermi(arr)` = 直接复用 `hasPermission`（utils/permission.ts:9-11）；`checkRole(arr)` 与指令同逻辑、返回布尔，非法参数 console.error 并返回 false（18-35）。
- `<Permission permission="system:user:create">` 组件（components/Permission/src/Permission.vue）：内部调同一个 `hasPermission`，有权限渲染默认 slot，无权限渲染 `fallback` slot（33-37）；依赖 store 因此权限变化自动响应（27 注释）。
- **如实记录：不存在 `v-checkPermi` 指令**——"checkPermi"只是 utils 里的函数。
- 指令注册：`setupAuth(app)` 在 main.ts 装配（directives/index.ts:10-13；main.ts:70）。

---

## 3.9 全局错误处理机制（汇总口径）

| 错误类型 | 判定位置 | 用户看到的行为 | 证据 |
|---|---|---|---|
| 业务错误（code≠0/≠200） | 响应拦截器 | **ElNotification.error 右上角通知**，标题为后端 msg；后端 msg 为空时回退 errorCode 表（`'401':'认证失败…' / '403':'当前操作没有权限' / '404':'访问资源不存在' / default:'系统未知错误…'`）；随后 reject 字符串 `'error'` | service.ts:260-270；errorCode.ts:1-6 |
| 403 | 同上（**无专门分支**，走通用业务错误） | 通知条"当前操作没有权限"（后端通常自带 msg，errorCode 文案是兜底）；**无独立 404/403 页面跳转**（views/Error/403.vue 存在但拦截器不引用，路由层才有 404） | service.ts:260-270 |
| 404（页面） | 前端路由 catch-all `/:path(.*)*` → 404Page（动态路由尾部） | 404 页面 | permission store（src/store/modules/permission.ts:50-61） |
| 404（接口 HTTP 404） | axios error 分支 | ElMessage：`'请求出错，请稍候重试' + 状态码后三位`（如 "...404"） | service.ts:291-293,298；文案 locales/zh-CN.ts:365 |
| 网络错误 | axios error 分支 | ElMessage："操作失败,系统异常!" | service.ts:287-288；locales/zh-CN.ts:362 |
| 超时 | axios error 分支（message 含 'timeout'） | ElMessage："接口请求超时,请刷新页面重试!" | service.ts:289-290；locales/zh-CN.ts:364 |
| code=500 | 响应拦截器专门分支 | ElMessage："服务器错误,请联系管理员!" | service.ts:240-245 |
| code=901 | 演示模式 | HTML 富文本 ElMessage（附文档链接） | service.ts:246-259 |
| 刷新令牌失效两文案 | ignoreMsgs | **完全静默** reject（配合 401 流程防重复弹窗） | service.ts:25-28,190-192 |
| 请求取消 | 取消识别 | 不弹任何提示，原样 reject（axios.isCancel 可识别） | service.ts:276-283；requestCancellation.ts:97-101 |
| **silent 请求**（调用方传 `silent:true`） | 各分支 | 业务错误/500/HTTP/网络错误**一律不弹**，改 reject `SilentRequestError(message)` 由调用方自行提示；401 刷新、901、取消不受 silent 影响 | service.ts:35,38-43,240-243,265-266,294-297 |

错误提示组件选用规律（复现惯例）：一般业务失败 → ElNotification；500/网络/超时 → ElMessage；会话失效 → ElMessageBox（阻塞确认）。

---

## 3.10 复现要点清单（AI 实现时的易错点核对表）

1. Authorization 格式 `Bearer <token>`，本地无 token 则不发该头，匿名请求照发。
2. 401 判定在**响应体 code**，不在 HTTP 状态码；HTTP 层错误只做文案提示。
3. 响应体**无 code 字段 = 成功**并原样透传（验证码等非标准接口依赖此规则）。
4. 刷新互斥 = 模块级布尔锁 + 回调队列；**重放必须复用原 config 且只换 Authorization 头**；加密请求重放前打 `isEncrypted` 标记防二次加密。
5. 刷新请求走**裸 axios**（绕过本拦截器防递归），refreshToken 在 **query**，带 `tenant-id`，不写 axios.defaults。
6. 刷新失败：只回放队列、当前请求不回放（防递归），当前请求转 `handleAuthorized`。
7. 强制下线弹窗：单按钮、四重禁止关闭、文案"登录超时,请重新登录!"/"系统提示"/按钮"重新登录"；按 `router.currentRoute.path` 精确豁免登录类页面；确认后清（动态路由+用户缓存+双 token）再整页刷新。
8. ignoreMsgs 两条文案必须与后端返回逐字一致，否则刷新失败路径会重复弹错误通知。
9. 双 token 写入顺序先 refreshToken 后 accessToken；登出三口径（见 3.1.5 表）清理范围不同，`loginForm`/`tenantId` 永不清。
10. 登录请求密码明文 + `isEncrypt:false`；"记住我"白名单缓存**绝不含密码**。
11. redirect 回跳值必须校验"以 `/` 开头且非 `//`"（防开放重定向），登录页与守卫两处同规则。
12. 动态路由：404 catch-all 追加在**最后**；注册前用临时 matcher 预检 + 静态路由名冲突检查；失败要可回滚。
13. 首次加载的跳转延后到 beforeEnter/beforeResolve 消费，不能在 beforeEach 直接 next(目标)。
14. bootstrap 全程挂会话代号，"加载期间登出"的结果一律作废。
15. 权限判定只有"权限字符串 Set + `*:*:*` 通配豁免（仅前端防御分支，后端不下发该串）"一种算法；指令无权限 = removeChild。

## 3.11 覆盖度说明（如实）

已覆盖：token 存取、请求/响应拦截器全流程、401 刷新与并发队列、强制下线弹窗逐行复现、登录页六种形态、密码传输口径（明文 + 死代码 jsencrypt 如实记录）、API 整包加密通道、验证码凭证组装、租户三来源与双租户头、记住我、动态路由生成与注册预检、路由守卫与并发导航、登出三口径、锁屏、权限指令/函数/组件、全局错误口径、复现清单。

未覆盖/该前端不存在（均如实）：
- token 心跳、tab 同步（storage 事件）、闲置超时——**前端不存在**（3.7）。
- `v-checkPermi` 指令——不存在，只有函数 `checkPermi`。
- jsencrypt 密码加密——文件存在但零调用，属历史遗留（其前端内置私钥的做法不可复用）。
- 后端侧契约（refresh-token 失败响应结构、get-permission-info 确切 JSON schema、菜单字段全集、web-storage-cache 包装格式）初稿只能从前端消费方式反推；**2026-12 修订已由 04 章 §4.12 逐一核对后端源码补齐**，本章 3.1.2/3.5.2/3.5.5/3.6.1 等契约描述已同步修正并标注出处。

## 3.12 修订记录（依据 05 审查报告逐条修正，2026-12）

> 格式：审查条目 → 修正内容 → 源码证据路径。

| 审查条目 | 修正内容 | 源码证据 |
|---|---|---|
| 错误 5（rememberMe 后端语义虚构） | §3.5.2 改为：后端 `AuthLoginReqVO` 无 rememberMe/tenantName 字段（Jackson 静默丢弃），token 有效期唯一来自 `system_oauth2_client` validity 字段；rememberMe 仅前端缓存开关 | `MS/controller/admin/auth/vo/AuthLoginReqVO.java`（全字段核对）；`MS/service/oauth2/OAuth2TokenServiceImpl.java` L254/L272 |
| 错误 6（TokenType 7 字段 vs 后端 4 字段） | §3.1.2 改为：TS 7 字段为超集声明，后端实际返回 4 字段 `AuthLoginRespVO{userId, accessToken, refreshToken, expiresTime}`，登录/刷新/扫码同构；引用 04 章 §4.12 | `MS/controller/admin/auth/vo/AuthLoginRespVO.java`；`src/api/login/types.ts:10-18` |
| 错误 7（超管 `'*:*:*'` 表述） | §3.6.1/§3.8.1/§3.10 第 15 条改为：permissions 是菜单 permission 串集合（AuthConvert.convert），超管拿全部真实权限串；`'*:*:*'` 仅存在于前端 hasPermi.ts 判断分支，后端源码与 SQL 种子均不产生 | `MS/convert/auth/AuthConvert.java` L32-39；`src/directives/permission/hasPermi.ts:24`；`yudao-boot-mini` 全源码与 `sql/mysql/ruoyi-vue-pro.sql` grep `*:*:*` 零命中 |
| 契约 2（tenantName 由后端核对——不准） | §3.5.5 改为：登录链路不核对 tenantName（VO 无该字段）；租户识别走 `tenant-id` 头，租户名核对发生在 get-id-by-name 接口 | `MS/controller/admin/auth/vo/AuthLoginReqVO.java`；`MS/controller/admin/tenant/TenantController.java`（get-id-by-name） |
| 含糊 7（OAuth2 API 函数名与参数位置） | §3.5.7 改为导出函数 `getAuthorize`/`authorize`；authorize 参数走 query（axios params），scope 为 JSON 串在 query 不在 body 表单 | `src/api/login/oauth2/index.ts` L4/L9 |
| 含糊 8（VerifySlide.vue 路径层级） | §3.0 模块地图与 §3.5.4 首次引用补全为 `src/components/Verifition/src/Verify/VerifySlide.vue`（行号本身无误） | `yudao-ui-admin-vue3/src/components/Verifition/src/Verify/VerifySlide.vue`（find 验证） |
| 契约 4（菜单树按钮已被后端剔除，前端未提） | §3.6.2 开头补注：后端 buildMenuTree 剔除 type=3 按钮、菜单 VO 无 type/status 字段 | `MS/convert/auth/AuthConvert.java` buildMenuTree（04 章 §4.12.2） |
| §3.1.1 web-storage-cache 格式"无法给行号" | 补注包装格式已由 04 章 §4.12.4 反编译确认；§3.11 未覆盖清单同步收敛 | 04 章 §4.12.4（web-storage-cache v1.1.1） |
# 第 4 章 深化补遗（对抗组·学习方第二轮）

> 本章定位：补齐前三章明确声明"未覆盖/移交"的机制，并挖深一层。目标不变——只看本章（配合前三章）不看源码即可复现。
> 基线：与前三章同一仓库快照。与前三章重复的内容只写"见 0X 章 §Y"，不展开。
> 所有结论附源码相对路径。路径简写沿用 01 章（`FW/…`、`MS/…`、`SQL`、`yaml`），另加：
>
> | 简写 | 实际路径 |
> |---|---|
> | `UI` | `yudao-ui-admin-vue3/`（前端仓库根） |
> | `SDK(anji)` | anji-plus/captcha 官方仓库源码（github.com/anji-plus/captcha，master 分支；本仓库依赖 com.anji-plus:captcha-spring-boot-starter:2.0.0，见 `yudao-dependencies/pom.xml` L59），库内部行为以此为准（本地无 2.0.0 源码，用官方源码 + 同源 fork captcha-plus 1.0.8 反编译双确认） |

## 4.0 本章内容与前三章"未覆盖点"的对应关系

| 来源章 | 未覆盖点声明 | 本章节 |
|---|---|---|
| 01 §1.8（只覆盖管理后台自登录链路） | OAuth2 授权码模式、OAuth2GrantService、OAuth2Approve 未展开 | 4.1 |
| 02 §2.12（只到 service 边界） | 社交登录认证入口、JustAuth 集成细节、social 登录两种进入方式 | 4.2 |
| 01 §1.8.1 | member 会员侧未覆盖 | 4.3 |
| 01 §1.11（只列集成点） | aj-captcha 生成/校验内部流程、AES 会话约定 | 4.4 |
| 01 §1.1.9（只有 4 行） | API 加密 starter 机制、前后端配合 | 4.5 |
| 01/02 未覆盖 | Excel starter、test starter | 4.6 / 4.7 |
| 02 §2.5.6（只有 yaml 参数） | WebSocket/SSE 连接鉴权、路由、session 管理 | 4.8 |
| 未覆盖 | starter 自动装配注册机制 | 4.9 |
| 02 §2.10.2（写明"第三方库内部未展开"） | @LogRecord 变量填充、operatorId、失败影响 | 4.10 |
| 02 §2.3.4（内置任务只写类名） | infra_job 种子的实际 cron/参数 | 4.11 |
| 03 §3.11 | refresh-token 失败结构、get-permission-info schema、菜单枚举核对、web-storage-cache 格式 | 4.12 |
| 02 §2.5.2（只写"由 framework 完成"） | dynamic-datasource 多数据源机制 | 4.13 |
| 01 §1.8.7（只有三行结论） | 踢人下线的全部触发点与删除链路 | 4.14 |
| 自选 | Druid 监控、SpringDoc/Knife4j、monitor、对 01 章的一处勘误 | 4.15 |

---

## 4.1 OAuth2 授权码模式全流程（开放端点）

### 4.1.1 组件与存储

| 组件 | 位置 | 职责 |
|---|---|---|
| OAuth2OpenController | `MS/controller/admin/oauth2/OAuth2OpenController.java` | `/system/oauth2/*` 开放端点：GET/POST /authorize、POST /token、DELETE /token、POST /check-token |
| OAuth2GrantService(+Impl) | `MS/service/oauth2/OAuth2GrantServiceImpl.java` | 按 grantType 授予（只做编排，不含校验） |
| OAuth2CodeService(+Impl) | `MS/service/oauth2/OAuth2CodeServiceImpl.java` | 授权码的创建与一次性消费 |
| OAuth2ApproveService(+Impl) | `MS/service/oauth2/OAuth2ApproveServiceImpl.java` | 用户对 scope 的批准记录（预批准/批准后更新） |
| OAuth2Utils | `MS/util/oauth2/OAuth2Utils.java` | 重定向 URL 拼接（authorization_code / implicit / 失败回调） |
| `system_oauth2_approve` 表 | `SQL` L7132 | 批准记录（01 章未给 DDL，见下） |
| `system_oauth2_code` 表 | 见 01 章 §1.9.4 | 授权码 |

**system_oauth2_approve（OAuth2 批准表，SQL L7132-7148）**

| 字段 | 类型 | 默认 | 说明 |
|---|---|---|---|
| id | bigint AI | — | 主键 |
| user_id | bigint NOT NULL | — | 用户编号 |
| user_type | tinyint NOT NULL | — | 1 会员 / 2 管理员 |
| client_id | varchar(255) NOT NULL | — | 客户端编号 |
| scope | varchar(255) NOT NULL | '' | 单个授权范围（每 scope 一行） |
| approved | bit(1) NOT NULL | b'0' | 是否接受 |
| expires_time | datetime NOT NULL | — | 过期时间（创建时刻 + 30 天，常量 TIMEOUT=30*24*3600 秒，`OAuth2ApproveServiceImpl` L32） |
| 审计五件套 + tenant_id | — | — | 带租户 |
| 索引 | — | — | `idx_user_id_user_type_client_id(user_id,user_type,client_id)` |

唯一性靠 update-then-insert 语义保证（见 4.1.3 步骤），无唯一索引。

### 4.1.2 grantType 分发（POST /system/oauth2/token，@PermitAll）

`OAuth2OpenController.postAccessToken`（L100-144）逐步骤：

1. **解析 scope**：`OAuth2Utils.buildScopes(scope)`——请求参数按**空格**拆成 List（RFC 6749 口径）。
2. **校验授权类型**：`OAuth2GrantTypeEnum.getByGrantType(grantType)`；枚举值仅 5 个：`password` / `authorization_code` / `implicit` / `client_credentials` / `refresh_token`（`MS/enums/oauth2/OAuth2GrantTypeEnum.java`）。未知值抛 400"未知授权类型({})"；`implicit` 在 token 端点直接拒绝（400"Token 接口不支持 implicit 授权模式"）。
3. **校验客户端**：`obtainBasicAuthorization(request)`——从 **HTTP Basic 认证头**取 `client_id:client_secret`（`FW/common/…/util/http/HttpUtils.obtainAuthorization`，无 Basic 头时抛 400"client_id 或 client_secret 未正确传递"）。然后 `validOAuthClientFromCache(clientId, secret, grantType, scopes, redirectUri)` 做**五连校验**（`OAuth2ClientServiceImpl` L121-150，每项非空才校验）：
   1. 客户端存在（否则 `1_002_020_000`）；
   2. status=0 启用（否则 `1_002_020_002`）；
   3. secret 明文等于库中 secret（否则 `1_002_020_005`）；
   4. `authorized_grant_types` JSON 数组包含本次 grantType（否则 `1_002_020_003`）；
   5. 请求 scopes ⊆ 注册 scopes（否则 `1_002_020_004`）；redirect_uri 与注册的**完全相等**（否则 `1_002_020_006`，注释援引 RFC 9700 §4.1.3 防拼接绕过）。
4. **按 grantType 分发**到 `OAuth2GrantServiceImpl`（switch，L126-141）：

| grantType | GrantService 方法 | 行为 |
|---|---|---|
| authorization_code | `grantAuthorizationCodeForAccessToken(clientId, code, redirectUri, state)` | 见 4.1.4 |
| password | `grantPassword(username, password, clientId, scopes)` | 复用 `AdminAuthService.authenticate`（与登录页同一套 BCrypt 校验+禁用校验）→ `createAccessToken(userId, ADMIN, clientId, scopes)` |
| client_credentials | `grantClientCredentials(clientId, scopes)` | **userId=0**（无真实用户的机器令牌）+ ADMIN userType → createAccessToken |
| refresh_token | `grantRefreshToken(refreshToken, clientId)` | 直接转调 `OAuth2TokenServiceImpl.refreshAccessToken`（同 01 章 §1.8.5，与 `/auth/refresh-token` 完全同一条代码路径） |
| implicit | — | 已在步骤 2 拒绝 |

5. **响应转换**（`MS/convert/oauth2/OAuth2OpenConvert.java`）：返回 `OAuth2OpenAccessTokenRespVO`，字段名是 **snake_case JSON**（`@JsonProperty`）：`access_token` / `refresh_token` / `token_type`（"bearer"）/ `expires_in`（秒，实时算）/ `scope`（空格连接）。注意与管理后台登录响应（camelCase `accessToken/refreshToken/expiresTime`，见 01 章 §1.8.2 步骤 4e）字段名不同。

### 4.1.3 approve（批准）逻辑

**GET /system/oauth2/authorize**（需登录态，无 @PermitAll；L184-196）：
1. `validOAuthClientFromCache(clientId)`（单参重载=只查存在+启用）；
2. `getApproveList(userId, ADMIN, clientId)`——SELECT `system_oauth2_approve` 按 user+type+client，**removeIf 已过期**（`OAuth2ApproveServiceImpl.getApproveList` L83-88）；
3. 返回 `OAuth2OpenAuthorizeInfoRespVO{client:{name,logo}, scopes:[{key:scope, value:是否已批准}]}`（Convert L38-50：以**客户端注册的全部 scopes**为序，逐个查批准记录，没有记录= false）。前端 sso.vue 据此渲染勾选框。

**POST /system/oauth2/authorize**（approveOrDeny，需登录态；L208-256）逐步骤：
1. `response_type` 只允许 `code`（→ authorization_code）或 `token`（→ implicit），否则 400。
2. 校验客户端：`validOAuthClientFromCache(clientId, null, grantType, scopes.keySet(), redirectUri)`（secret 传 null 跳过密钥校验，其余四项全查）。
3. 参数 `auto_approve=true`（场景一，进入页面自动尝试）：`checkForPreApproval(userId, ADMIN, clientId, scopes)`（L42-60）：
   1. `client.autoApproveScopes ⊇ requestedScopes` → 全部自动通过，并**补写批准记录**（saveApprove，30 天）后返回 true；
   2. 否则查用户已有批准记录（未过期的 approved=true 的 scope 集合）⊇ requestedScopes → true；
   3. 都不满足 → 返回 false → Controller 返回 `CommonResult.data=null`，前端不跳转，**展示手动授权页**。
4. `auto_approve=false`（场景二，用户点了同意/拒绝按钮）：`updateAfterApproval(userId, ADMIN, clientId, scopes)`（L64-80）——scope 参数是 JSON `{"user_info":true,"xxx":false}`；每个 scope 一条 saveApprove；**至少一个 true 才算成功**（全拒绝返回 false → 302 错误回调 `OAuth2Utils.buildUnsuccessfulRedirect`：`redirect_uri?error=access_denied&error_description=User denied access&state=…`）。
5. saveApprove（L91-101）是 **update-then-insert**：先按 (user_id,user_type,client_id,scope) UPDATE；影响行数=1 结束；否则 INSERT。实现幂等续期。
6. 成功且 grantType=authorization_code → `getAuthorizationCodeRedirect`（L279-286）：`grantAuthorizationCodeForCode(...)` 签发 code → 返回**重定向 URL 字符串**给前端（不服务端 302，因为 axios 处理不了 302，注释 L206）：格式 `{redirect_uri}?code={code}&state={state}`（`OAuth2Utils.buildAuthorizationCodeRedirectUri`，state 为 null 不拼）。implicit 则直接签发 access token 拼 fragment（`buildImplicitRedirectUri`：`redirect_uri#access_token=…&token_type=bearer&expires_in=…&scope=…&extra_*`）。

### 4.1.4 code 的生命周期

`OAuth2CodeServiceImpl`：
- **签发** `createAuthorizationCode`（L36-45）：code=`IdUtil.fastSimpleUUID()`（32 位），`expiresTime = now + 300s`（常量 TIMEOUT=5*60，L30），INSERT `system_oauth2_code`（带 redirect_uri、state、scopes）。**无 Redis 缓存，纯 DB**。
- **消费** `consumeAuthorizationCode`（L48-58）：SELECT by code → 查无抛 `1_002_022_000`（code 不存在）→ 过期抛 `1_002_022_001`（code 已过期）→ **deleteById 物理删除**（一次性）。物理删除意味着同一 code 换 token 失败重试也过不去，必须重新走一遍 approve。
- `grantAuthorizationCodeForAccessToken`（GrantServiceImpl L49-70）在消费后再做三重比对：clientId 匹配（否则 `1_002_021_000`）、redirect_uri 匹配（否则 `1_002_021_001`，nullToDefault 空）、state 匹配（否则 `1_002_021_002`，两边 null→"" 归一）→ 以 code 行上的 userId/userType/scopes 签发双 token（`createAccessToken`，见 01 章 §1.8.3——此时 scopes 非 null，会写进 access/refresh 行的 scopes 字段）。

### 4.1.5 授权码模式端到端（复现步骤）

前置：`system_oauth2_client` 有一条测试客户端（如 client_id=sso-app，authorized_grant_types 含 "authorization_code"，redirect_uris 含 `https://app.example.com/cb`，scopes 含 user_info；管理端点 `POST /admin-api/system/oauth2-client/create`，perm system:oauth2-client:*）。

1. **（外部应用）拉起授权**：302 到本系统授权页 `sso.vue?clientId=sso-app&redirect_uri=…&scope=user_info`。
2. **（授权页）GET /admin-api/system/oauth2/authorize?clientId=sso-app**：带管理后台的 `Authorization: Bearer {管理后台access_token}` + tenant-id。响应 `{code:0,data:{client:{name,logo},scopes:[{"user_info":false}]}}`。若 data.scopes 已全 true → 可直接 auto_approve=true 走自动流程。
3. **（授权页）POST /admin-api/system/oauth2/authorize**：form 参数 `response_type=code&client_id=sso-app&scope={"user_info":true}&redirect_uri=https://app.example.com/cb&auto_approve=false&state=xyz`。响应 `{code:0, data:"https://app.example.com/cb?code={32位}&state=xyz"}`。此刻 DB：`system_oauth2_approve` 插入/续期一条 user_info=true（30 天）；`system_oauth2_code` 插入一条（5 分钟）。
4. **（外部应用后端）POST /admin-api/system/oauth2/token**：请求头 `Authorization: Basic base64(sso-app:secret)`，form `grant_type=authorization_code&code=…&redirect_uri=https://app.example.com/cb&state=xyz`。响应 snake_case 五字段。此刻 DB：code 行物理删除；access/refresh 各插一条（scopes=[user_info]）；Redis 写 `oauth2_access_token:{token}`。
5. **（外部应用）调 API**：`Authorization: Bearer {access_token}` 访问 `/admin-api/system/**`（userType 比对通过即放行，见 4.3）；scope 控制仅作用于标注了 `@ss.hasScope` 的端点。
6. **（可选）注销**：DELETE /system/oauth2/token?token={access_token}（Basic 认证，clientId 必须与 token 归属一致才删，GrantServiceImpl.revokeToken L94-102）。

### 4.1.6 check-token 与 scope 校验

- **POST /system/oauth2/check-token**（@PermitAll + Basic 认证；L164-179）：`checkAccessToken(token)`（细分 401 文案"访问令牌不存在/已过期"见 01 章 §1.8.4）→ 返回 `OAuth2OpenCheckTokenRespVO`（snake_case）：`user_id/user_type/tenant_id/client_id/scopes(List)/access_token/exp`（exp=秒级时间戳）。注意 convert2 硬编码 `userType=ADMIN`（Convert L33）。
- **scope 校验**：`@PreAuthorize("@ss.hasScope('user.read')")`，示例在 `MS/controller/admin/oauth2/OAuth2UserController.java`（GET /system/oauth2/user/get 需 user.read；PUT /update 需 user.write）。`@ss.hasScope` 实现：LoginUser.scopes 含该值即过；token scopes 为 null 时（管理后台自登录签发）不通过任何 hasScope——即 scope 与功能权限是**两套独立开关**（RBAC 管后台权限，scope 管开放 API 权限）。

### 4.1.7 与管理后台登录的关系（复现者须知）

管理后台登录（01 章 §1.8.2）**不走**本节任何代码：它只用了同一个 `createAccessToken` 签发函数（clientId=default、scopes=null），不产生 code、不查 approve 表。`system_oauth2_code`/`system_oauth2_approve` 两表在纯管理后台场景下恒空。default 客户端种子的 `authorized_grant_types` JSON 虽列了 authorization_code 等值，但那只是数据，不代表后台登录用到。

---

## 4.2 社交登录全链路（JustAuth）

### 4.2.1 依赖边界

| 依赖 | 版本与证据 | yudao 的封装边界 |
|---|---|---|
| JustAuth（me.zhyd.oauth） | 经 `com.xkcoding:justauth-spring-boot-starter` 引入（`MS/pom.xml`；`yudao-dependencies/pom.xml` 统一版本） | 只用 `AuthRequest` 接口的 `authorize(state)`（生成跳转 URL）与 `login(AuthCallback)`（code 换用户）两个方法 |
| xkcoding justauth starter | JustAuthProperties / AuthStateCache | yudao 自建 `AuthRequestFactory` **替代** starter 自动装配的那份（bean 名 `authRequestFactory2`，见下） |
| WxJava（wx-java-mp-spring-boot-starter / wx-java-miniapp-spring-boot-starter） | `MS/framework/wx/` | 微信公众号 JSAPI 签名 / 小程序 jscode2session 等微信专有能力，绕过 JustAuth |
| Redis StateCache | `justauth.cache.type=redis`，前缀 `social_auth_state:`，24h（yaml L276 起 application-local.yaml） | state 存 Redis，防 CSRF |

**AuthRequestFactory 的偷梁换柱**：`MS/framework/justauth/config/YudaoJustAuthConfiguration.java` 定义 `@Bean("authRequestFactory2") @ConditionalOnProperty(prefix="justauth", value="enabled", havingValue="true", matchIfMissing=true)`——starter 自带的工厂（bean 名 authRequestFactory）仍会装配，但 `SocialClientServiceImpl` 注入的是 yudao 这份（L122-123 `@Autowired(required=false)`，配置可关）。yudao 工厂继承自 xkcoding 源码（文件头版权注释保留），`get(source)` 按 `AuthDefaultSource` 枚举反射 new 各平台 AuthRequest（`AuthGiteeRequest`/`AuthDingTalkV2Request`/`AuthWeChatMpRequest`…，工厂 switch 全表见 `core/AuthRequestFactory.java` L120+）。

### 4.2.2 三张表 DDL（全字段；02 章 §2.12.1 只有摘要，此处为 DDL 级）

`system_social_client`（SQL L9931-9951）：id、name(255)、social_type tinyint、user_type tinyint、client_id(255)、client_secret(255)、agent_id(255) NULL（企业微信用）、public_key varchar(2048) NULL（支付宝小程序用）、status tinyint、审计五件套、tenant_id。**无唯一索引**（同 social_type+user_type 唯一性靠 Service 校验 `validateSocialClientUnique`，`SocialClientServiceImpl` L628）。种子 8 行全是 deleted=b'1'（历史测试数据）。

`system_social_user`（SQL L9972-9993）：id bigint **UNSIGNED** AI、type tinyint、openid varchar(32)（JustAuth 的 `AuthUser.uuid`，即各平台的 openid/unionid）、token varchar(256) NULL、raw_token_info varchar(1024) NOT NULL（AuthToken JSON）、nickname varchar(32) NOT NULL、avatar varchar(255) NULL、raw_user_info varchar(1024) NOT NULL（原始用户 JSON）、code varchar(256) NOT NULL（**最后一次**认证 code）、state varchar(256) NULL、审计五件套、tenant_id。索引：`idx_type_openid(type,openid)`、`idx_type_code_state(type,code,state)`。

`system_social_user_bind`（SQL L9999-10015）：id bigint UNSIGNED AI、user_id bigint、user_type tinyint、social_type tinyint、social_user_id bigint、审计五件套、tenant_id。索引：`idx_user_type_social_user_id(user_type,social_user_id)`。**一个社交用户在同一 userType 下只有一行绑定**（业务约束，靠"先删后插"保证）。

### 4.2.3 SocialTypeEnum 映射（type 数字 ↔ JustAuth source 串）

`MS/enums/social/SocialTypeEnum.java`：

| type | source（justauth.type 配置键） | 平台 |
|---|---|---|
| 10 | GITEE | Gitee |
| 20 | DINGTALK_V2 | 钉钉新版扫码 |
| 30 | WECHAT_ENTERPRISE | 企业微信（二维码） |
| 31 | WECHAT_MP | 微信公众号 |
| 32 | WECHAT_OPEN | 微信开放平台 |
| 34 | WECHAT_MINI_PROGRAM | 微信小程序 |
| 40 | ALIPAY | 支付宝小程序 |
| 50 / 60 | QQ / WEIBO | QQ / 微博 |

type 数字是**前后端契约**（登录页按钮带 type、请求参数校验 `@InEnum(SocialTypeEnum.class)`）。

### 4.2.4 进入方式一：authorize（授权跳转链）

1. 前端登录页点社交按钮 → `GET /admin-api/system/auth/social-auth-redirect?type=20&redirectUri={当前页回跳地址}`（`AuthController` L158-168，@PermitAll）→ 返回的 data 是**第三方授权页 URL**（前端拿后自行 `window.location.href` 跳转）。
2. 后端：`socialClientService.getAuthorizeUrl(type, ADMIN, redirectUri)`（`SocialClientServiceImpl` L184-190）：
   1. `buildAuthRequest(socialType, userType, redirectUri)`（L307-337，细节见 4.2.7）；
   2. `authRequest.authorize(AuthStateUtils.createState())`——JustAuth 生成 `{平台授权URL}?client_id=…&redirect_uri=…&state={随机UUID}`，同时 state 写入 Redis（前缀 `social_auth_state:`，TTL 24h，RedisStateCache）。
3. 用户在第三方登录授权 → 第三方 302 回 `redirectUri?code=…&state=…`。
4. 前端回调页（`UI/src/views/Login/SocialLogin.vue`）解析 URL 参数（L268-275，先 decodeURIComponent 再取 code/state，取完清地址栏防泄露/重复用），进入方式二。

### 4.2.5 进入方式二：social-login（code 登录链）

入口 `POST /admin-api/system/auth/social-login`（@PermitAll；`AuthController` L171-176），body=`AuthSocialLoginReqVO{type, code, state}`（type @InEnum、code/state @NotEmpty）。`AdminAuthServiceImpl.socialLogin`（L188-204）逐步骤：

1. `socialUserService.getSocialUserByCode(ADMIN, type, code, state, null)`（`SocialUserServiceImpl` L110-120）：
   1. `authSocialUser(type, userType, code, state, redirectUri=null)`（L134-161）：
      1. **先查库** `selectByTypeAndCodeAnState(type, code, state)`——命中直接返回。动机（注释 L135-136）：code 在社交平台只能用一次，而"登录未绑定"流程要把同一 code 用两次（登录校验 + 绑定），第二次必须命中库里的缓存行；
      2. 未命中 → `socialClientService.getAuthUser(type, userType, code, state, redirectUri)`（`SocialClientServiceImpl` L192-211）：buildAuthRequest → `authRequest.login(AuthCallback{code, auth_code=code, state})` → `authResponse.ok()` 为假抛 `SOCIAL_USER_AUTH_FAILURE`（msg 带平台返回）；**data 为 null 或 uuid 空也抛**（注释：钉钉新版缺权限时返回 403 但 JustAuth 不校验）；
      3. 按 openid 查 `system_social_user`：无则 new INSERT，有则 `clean()` 清基础字段后 UPDATE（保留 id；clean 是为了强制 update_time 刷新，issue ID7FUL）；写入 token/raw_token_info/nickname/avatar/raw_user_info + **本次 code/state**（保证下次同 code 查询命中）。
   2. 查绑定 `selectByUserTypeAndSocialUserId(userType, socialUser.id)`。
2. 绑定行不存在或 userId=null → 抛 `AUTH_THIRD_LOGIN_NOT_BIND = 1_002_000_005`"未绑定账号，需要进行绑定"。前端 SocialLogin.vue 的 tryLogin catch 后**不报错**，就地渲染同页的账密登录表单（L278-284 + handleLogin），提交时额外带上 socialType/socialCode/socialState 三参。
3. 已绑定 → `userService.getUser(socialUser.userId)`（查无抛 `USER_NOT_EXISTS`）→ `createTokenAfterLoginSuccess(user, username, LOGIN_SOCIAL)`——与账密登录汇合（01 章 §1.8.2 步骤 4：登录日志 logType=101、`createAccessToken(userId, ADMIN, "default", null)`、返回 `{userId, accessToken, refreshToken, expiresTime}`）。**socialLogin 不校验验证码、不校验密码**，安全性取决于第三方授权 + state 校验。
4. **绑定分支**：走 `POST /admin-api/system/auth/login`（账密），`AdminAuthServiceImpl.login` L109-113：`reqVO.socialType != null` → `bindSocialUser(new SocialUserBindReqDTO(userId, ADMIN, socialType, socialCode, socialState, redirectUri=null))`——注意这里传的是**登录表单带来的 code**，bindSocialUser 内部再走一遍 authSocialUser（第 1 步的库缓存让这次不再请求第三方）。

### 4.2.6 bind / unbind（个人中心）

| 端点 | 逻辑（`SocialUserServiceImpl`） |
|---|---|
| POST /system/social-user/bind（body socialType+code+state，需登录） | `bindSocialUser`（L62-81，@Transactional）：authSocialUser → **双向解绑**——删"该社交用户在当前 userType 下的所有旧绑定"（一个社交号只能绑一个系统账号）+ 删"该系统用户同 socialType 的旧绑定"（一个账号每平台只绑一个社交号）→ INSERT 新绑定行 → 返回 openid |
| DELETE /system/social-user/unbind?socialType&openid | `unbindSocialUser`（L84-93）：按 openid 找社交用户（查无抛 `SOCIAL_USER_NOT_FOUND`）→ 按 (userType,userId,socialType) 删绑定 |
| GET /system/social-user/get-bind-list | `getSocialUserList`（L50-58）：bind 表 → social_user 表，返回 openid/nickname/avatar 列表 |

### 4.2.7 配置合并与 AuthRequest 构造（buildAuthRequest，L307-337）

1. 查 `system_social_client`：`selectBySocialTypeAndUserType(socialType, userType)`（行级：**每 (平台, 用户类型) 一行配置**）。
2. `buildAuthConfig`（L274-295）：以 yaml `justauth.type.{source}` 全局配置为基础**深拷贝**；若 social_client 行存在且 status=0（启用），用其 client_id/client_secret/agent_id 覆盖（public_key 不覆盖，另行传递）。全局没有且行未启用 → 返回 null。
3. `isAuthConfigComplete`（L278-293）：clientId/secret 任一空白 → false；WECHAT_ENTERPRISE 还要求 agentId 非空；ALIPAY 还要求 publicKey（启用行取行，否则取全局 `alipay-public-key`）非空。
4. redirectUri 参数非空则覆盖 `authConfig.redirectUri`（每请求独立回调地址）。全局配置里 `ignore-check-redirect-uri: true`（yaml），即 JustAuth 不在构造时强制校验回调地址。
5. 构造：支付宝小程序启用行时 `new AuthAlipayRequest(config, client.publicKey)`；其余平台复制一份 JustAuthProperties（只装本次 config）→ `new AuthRequestFactory(properties, authStateCache).get(source)`；AuthException（凭据/回调格式错误）转 `SOCIAL_USER_AUTH_FAILURE`。
6. **登录页可用平台列表**：`getAvailableSocialTypeList(userType)`（L213-233）——遍历全部枚举做"配置完整性"本地判断（不请求第三方），前端只渲染可用的按钮。

### 4.2.8 与 admin/member 的汇合点

整个 social 域是 **userType 无关**的：`authSocialUser`/`bindSocialUser` 的第一个用户维度参数就是 userType；同一社交号（type+openid）在 user 表里只有一行 `system_social_user`，但可以对 MEMBER(1) 和 ADMIN(2) 各存在一条绑定行（bind 表 user_type 区分）。member 侧登录（本仓库无代码，见 4.3）复用同一套 service，只是 userType=1、配置行不同、登录日志 logType 相同。

---

## 4.3 member 会员侧 vs admin 管理侧登录差异

### 4.3.1 module-member 在本仓库的形态（如实）

- **不存在**。`yudao-boot-mini` 根目录无 `yudao-module-member`；根 `pom.xml` L18 `<module>yudao-module-member</module>` 被注释；`yudao-server/pom.xml` L38 对应依赖被注释；`sql/mysql/ruoyi-vue-pro.sql` 无任何 `member_*` 表；两个业务模块的 controller 均无 `.controller.app` 会员包。
- 仓库里保留的 member 痕迹只有两类：① `UserTypeEnum.MEMBER(1)` 枚举与注释（`FW/common/…/UserTypeEnum.java`）；② 少量 **controller.app** 包的 App 端点（如 `AppTenantController`，`/app-api/system/tenant/get-by-website`，02 章 §2.13.5）——`/app-api` 前缀机制是活的。
- 结论：本仓库复现的是"纯管理后台（ADMIN 单用户类型）"；要支持 member 只需：建 member 模块 → controller 放 `.controller.app` 包（自动获得 /app-api 前缀与 MEMBER 推断）→ 会员登录 service 用 `createAccessToken(userId, MEMBER, clientId, scopes)` 签发。token 机制零改动。

### 4.3.2 LoginUser 全字段（`FW/security/core/LoginUser.java`）

| 字段 | 来源 | 说明 |
|---|---|---|
| id | token 行 user_id | 用户编号 |
| userType | token 行 user_type | 1 会员 / 2 管理员 |
| info | token 行 user_info（JSON→Map） | 键常量 `INFO_KEY_NICKNAME="nickname"`、`INFO_KEY_DEPT_ID="deptId"`（ADMIN 签发时填，member 为空 Map，01 章 §1.8.3 步骤 3） |
| tenantId | token 行 tenant_id | 租户 |
| scopes | token 行 scopes | OAuth2 scope（自登录=null） |
| expiresTime | token 行 expires_time | 仅记录，过期判定走 checkAccessToken |
| context | @JsonIgnore，不持久化 | 请求内 LoginUser 维度临时缓存（如 PermissionService 的角色缓存） |
| visitTenantId | header `visit-tenant-id` | 跨租户运维豁免（01 章 §1.11） |

### 4.3.3 userType 推断与校验路径（两条 API 前缀、一条校验代码）

`WebFrameworkUtils.getLoginUserType(request)`（`FW/web/…/util/WebFrameworkUtils.java` L102-119）优先级：
1. request attribute `REQUEST_ATTRIBUTE_LOGIN_USER_TYPE`（一般无人设置）；
2. servletPath 以 `/admin-api` 开头 → **2**（前缀来自 `WebProperties.adminApi.prefix`，匹配包 `**.controller.admin.**`）；
3. 以 `/app-api` 开头 → **1**；
4. 其余（如 `/infra/ws`、`/druid/*`）→ **null**。

校验路径**只有一条**：`TokenAuthenticationFilter.buildLoginUserByToken`（源码见 01 章 §1.2.4；本节补充 userType 判定原文 L74-79）：`oauth2TokenApi.checkAccessToken(token)` 成功后，`userType != null && accessToken.userType != userType` → 抛 `AccessDeniedException("错误的用户类型")` → 403。即：
- admin token 打 /app-api → 403；member token 打 /admin-api → 403；
- `/infra/ws` 等无前缀路径 userType=null，**不比对**（注释明说 WebSocket 场景）；
- 没有独立的"member 校验器"或独立的 member token 表——`system_oauth2_access_token` 一张表，靠 user_type 列分。
差异点汇总：**登录入口不同（admin: /auth/login；member: 完整版 /app-api/member/auth/login，本仓库无）、用户表不同（system_users vs member_user）、user_info 内容不同（member 空）、权限模型不同（member 无 RBAC，靠 userType 放行全部 /app-api）**；校验与签发代码完全共用。

---

## 4.4 验证码 aj-captcha 后端逐步骤

### 4.4.1 集成边界与装配

- 依赖 `com.anji-plus:captcha-spring-boot-starter:2.0.0`（`yudao-dependencies/pom.xml` L59/L667-669）。
- `MS/framework/captcha/config/YudaoCaptchaConfiguration.java`：`@ImportAutoConfiguration(AjCaptchaAutoConfiguration.class)`（注释：解决 aj-captcha 对 SpringBoot 的自动配置不生效问题）+ `@Bean("AjCaptchaCacheService") @Primary`——从 `CaptchaServiceFactory.getCache("redis")` 取缓存实现，若是 `RedisCaptchaServiceImpl` 则注入 yudao 自己的 `StringRedisTemplate`（`MS/framework/captcha/core/RedisCaptchaServiceImpl.java`：set/get/exists/delete/increment 直转 StringRedisTemplate，value 带秒级 TTL）。
- 端点 `MS/controller/admin/captcha/CaptchaController.java`：`POST /admin-api/system/captcha/get` 与 `/check`，均 **@PermitAll + @TenantIgnore**（无租户上下文也能过）；`browserInfo = ClientIP + User-Agent`（L35-41）塞进 CaptchaVO，供 aj-captcha 限流计数。返回的是 aj-captcha 的 `ResponseModel`（`{repCode, repMsg, repData}`，**非 CommonResult 包装**——前端拦截器因响应无 code 字段按成功透传，见 03 章 §3.3.1）。
- 业务校验入口：`AdminAuthServiceImpl.doValidateCaptcha`（L227-234）——`yudao.captcha.enable=false` 直接通过；否则 JSR303 分组校验 captchaVerification 非空 → `captchaService.verification(CaptchaVO{captchaVerification})`。注册、重置密码、短信重置场景同样调用（`register`/`sendSmsCode`）。

### 4.4.2 get：生成逐步骤（SDK(anji) BlockPuzzleCaptchaServiceImpl L48-81 + pictureTemplatesCut L232-239）

1. 频率限制前置检查（`AbstractCaptchaService.get` → FrequencyLimitHandler，开关 `aj.captcha.req-frequency-limit-enable`，本仓库 false）。
2. 从 classpath 底图缓存取随机原图（`aj.captcha.jigsaw`/`pic-click` 目录，`ImageUtils.getOriginal()`）；底图未初始化成功返回 `API_CAPTCHA_BASEMAP_NULL`。
3. 原图右下角画水印（`aj.captcha.water-mark`="芋道源码"）。
4. `pictureTemplatesCut`：随机生成缺口坐标 point{x,y}（x 在 `[宽-滑块宽-留白, 宽-滑块宽]` 随机，y=5；`generateJigsawPoint`）；若 `captchaAesStatus`（默认 true）则 **secretKey = AESUtil.getKey() = 16 位随机字符串**（`AESUtil` L26-28，RandomUtils.getRandomString(16)）——**每次 get 一个新密钥**；在原图上抠出缺口并干扰化（`aj.captcha.interference-options`=0 不加干扰块），生成 `originalImageBase64`、`jigsawImageBase64`（PNG base64，去换行）。
5. **缓存**：`cache.set("RUNNING:CAPTCHA:{token}", Json(point+secretKey), 120s)`——常量 `REDIS_CAPTCHA_KEY="RUNNING:CAPTCHA:%s"`、`EXPIRESIN_SECONDS=2*60`（`AbstractCaptchaService` L44/L49；token=随机 UUID）。注意缓存的 value 里**带 secretKey**（服务端后续 check 要用），point 本体不回传前端。
6. 返回 `repData = {captchaType, originalImageBase64, jigsawImageBase64, token, secretKey}`（secretKey 明文下发——这是设计约定：密钥在客户端，防的是"机器人重放坐标"，不是保密坐标本身）。

### 4.4.3 check：滑动校验逐步骤（SDK(anji) L84-133）

入参 `{captchaType, pointJson, token}`，其中前端 `pointJson = aesEncrypt(JSON.stringify({x, y:5.0}), secretKey)`（`UI/src/components/Verifition/src/Verify/VerifySlide.vue` L276-283；AES 实现见 4.4.5）。

1. 基础校验 + check 频率限制。
2. `exists("RUNNING:CAPTCHA:{token}")` 否 → `API_CAPTCHA_INVALID`（前端 repCode 631? 统一走 repMsg 提示）。
3. `value = cache.get(codeKey)`；**立刻 delete(codeKey)**——验证码只用一次，重复提交同一 token 直接失败。
4. `point = Json.parse(value)`（含服务端 secretKey）；`pointJson明文 = decrypt(前端pointJson, point.secretKey)`（AES 解密失败或格式错 → 记日志 + `afterValidateFail` 计数 + 返回异常 msg）。
5. 比对：`point.x - 5 > 前端x || 前端x > point.x + 5 || point.y != 前端y` → `API_CAPTCHA_COORDINATE_ERROR`（slipOffset 默认 "5"，`captcha.slip.offset` 可配）。x 容差 ±5，**y 必须完全相等**（所以前端固定 y:5.0）。
6. 通过 → 计算 `value2 = aesEncrypt(token + "---" + pointJson明文, secretKey)`（L120），**缓存 key= `"RUNNING:CAPTCHA:second-" + value2`、value=token、TTL=180s**（`REDIS_SECOND_CAPTCHA_KEY="RUNNING:CAPTCHA:second-%s"`、`EXPIRESIN_THREE=3*60`，L127）。这是"二次校验凭证"：凭证本身就是密文 key。

### 4.4.4 verification：登录时的二次校验逐步骤（SDK(anji) L134-152）

入参只有 `captchaVerification`（前端组装：`aesEncrypt(token + '---' + JSON.stringify({x, y:5.0}), secretKey)`，VerifySlide.vue L300-309——**与 check 成功后服务端算的 value2 完全同构**）。

1. 基础校验 + verify 频率限制。
2. `codeKey = "RUNNING:CAPTCHA:second-" + captchaVerification`。
3. `exists(codeKey)` 否 → `API_CAPTCHA_INVALID`；**是 → delete(codeKey)**（一次性）→ success。

**设计要点（复现关键）**：AES-ECB 是确定性加密，同一明文+同一密钥必得同一密文。服务端在 check 时算过一次 `aesEncrypt(token---pointJson, secretKey)` 存成 key，verification 时客户端原样上送这个密文串，服务端**只需查 key 存在**即可完成校验——全程无需再存 secretKey，也无法伪造（不知道 secretKey 就造不出命中缓存 key 的密文）。这也是为什么 4.4.3 步骤 6 缓存的 value 是 token 而 key 是密文。

### 4.4.5 AES 约定两侧对齐

| 端 | 实现 | 算法/参数 |
|---|---|---|
| 后端 | SDK(anji) `AESUtil`：`ALGORITHMSTR="AES/ECB/PKCS5Padding"` | key=16 位随机 ASCII（get 时生成、随 point 存缓存、随 repData 下发）；`aesEncrypt/aesDecrypt` 走 JCE `Cipher.getInstance("AES/ECB/PKCS5Padding")` |
| 前端 | `UI/src/components/Verifition/src/utils/ase.ts`：CryptoJS `AES.encrypt(srcs, Utf8.parse(keyWord), {mode: ECB, padding: Pkcs7})` | 同一 16 字节 key → AES-128-ECB/PKCS7；兜底 key `'XwKsGlMcdPMEhR1B'`（仅 secretKey 为空时用，正常流程恒有服务端下发的 secretKey） |

两侧兼容：同为 AES-ECB + PKCS，密钥长度 16 字节 → AES-128。密文可互解。

### 4.4.6 配置与 Redis 键全表

yaml（`yaml` L104-118，`aj.captcha` 段）：jigsaw/pic-click 底图路径、`cache-type: redis`、`cache-number: 1000`（local 缓存阈值，redis 模式不用）、`timing-clear: 180`、`type: blockPuzzle`、`water-mark: 芋道源码`、`interference-options: 0`、`req-frequency-limit-enable: false`、`req-get-lock-limit: 5`、`req-get-lock-seconds: 10`、`req-get-minute-limit: 30`、`req-check-minute-limit: 60`、`req-verify-minute-limit: 60`。

Redis 键（前缀可自定义，本仓库无前缀覆盖）：

| 键 | 值 | TTL | 写点 |
|---|---|---|---|
| `RUNNING:CAPTCHA:{token}` | point+secretKey JSON | 120s | get |
| `RUNNING:CAPTCHA:second-{aes密文}` | token | 180s | check 成功 |
| `AJ.CAPTCHA.REQ.LIMIT-{clientUid}-{接口}` | 计数（FAIL 标记） | 按配置分钟 | 限流开启时 |

登录失败联动：验证码不过 → 登录日志 result=CAPTCHA_CODE_ERROR(31)、错误码 `1_002_000_004`"验证码不正确，原因：{repMsg}"（01 章 §1.8.2 步骤 1）。

---

## 4.5 API 加密 starter（yudao.api-encrypt）

### 4.5.1 装配与配置

`FW/web/…/encrypt/config/YudaoApiEncryptAutoConfiguration.java`：`@ConditionalOnProperty(prefix="yudao.api-encrypt", name="enable", havingValue="true")`——**默认关闭**（application.yaml 无该段）。注册 `ApiEncryptFilter`，order=`WebFilterOrderEnum.API_ENCRYPT_FILTER`（MIN_VALUE+500+1，紧跟 CacheRequestBodyFilter 之后，见 01 章 §1.0.2 表第 4 行——顺序重要：先缓存请求体才能安全解密重包）。

`ApiEncryptProperties`（`FW/web/…/encrypt/config/ApiEncryptProperties.java`，前缀 `yudao.api-encrypt`）：

| 配置 | 默认 | 说明 |
|---|---|---|
| enable | （必填） | 总开关 |
| header | `X-Api-Encrypt` | 请求头/响应头同名：请求带头=body 已加密待解密；响应带头=body 已加密待解密 |
| algorithm | （必填） | `AES` 或 `RSA`（注释：SM4/SM2 需自行扩展） |
| requestKey | （必填） | AES→双方同密钥；RSA→**后端私钥**（前端持公钥） |
| responseKey | （必填） | AES→双方同密钥；RSA→**后端公钥**（前端持私钥） |

AES key 长度 16/24/32 字节（AES-128/192/256）；RSA key 为 PEM/Base64 密钥串。

### 4.5.2 ApiEncryptFilter 逐步骤（`FW/web/…/encrypt/core/filter/ApiEncryptFilter.java`）

1. 构造期按 algorithm 建四个加解密器：AES 时 `SecureUtil.aes(utf8Bytes(key))`（Hutool，默认 ECB/PKCS5）；RSA 时 `SecureUtil.rsa(私钥, null)` / `SecureUtil.rsa(null, 公钥)`；其它算法抛 IllegalArgumentException。
2. 每请求：`getApiEncrypt(request)`——通过 `RequestMappingHandlerMapping.getHandler(request)` 反查 HandlerMethod，读方法/类上的 `@ApiEncrypt` 注解（`request()`/`response()` 默认 true）；注解解析前对 SB2.7 兼容性先 `ServletRequestPathUtils.parseAndCache`。
3. 短路条件：`注解为空 && 请求头 X-Api-Encrypt 为空` → 直接放行（不加密的接口零开销）。
4. **解密请求**：方法为 POST/PUT/DELETE 且带头 → `new ApiDecryptRequestWrapper(request, …)`：读原 body 字符串 → `decryptor.decrypt(body)`（Hutool 自动识别 Hex/Base64；RSA 用 PrivateKey）→ 包装为可重复读的 request。注解要求加密但没带头 → 抛"请求未包含加密标头"；解密异常 → GlobalExceptionHandler 统一 JSON 错误。
5. **加密响应**：注解 `response=true` 时把 response 包成 `ApiEncryptResponseWrapper`（body 先写进内存 ByteArrayOutputStream）再放行 chain；chain 返回后 `encrypt(...)`：`response.resetBuffer()` → 加响应头 `X-Api-Encrypt: true` + **`Access-Control-Expose-Headers: X-Api-Encrypt`**（否则浏览器跨域读不到该头）→ body `encryptBase64`（RSA 用 PublicKey）→ 写回。
6. GET 请求不解密（无 body 语义），只做响应加密。

### 4.5.3 前端配合（对照确认，交互细节见 03 章 §3.2/3.3）

- `.env` L26-34：`VITE_APP_API_ENCRYPT_ENABLE=true`、`HEADER=X-Api-Encrypt`、`ALGORITHM=AES`、`REQUEST_KEY=52549111389893486934626385991395`（32 字节 → AES-256）、`RESPONSE_KEY=96103715984234343991809655248883`；RSA 示例密钥注释保留。
- `UI/src/utils/encrypt.ts`：AES 类强制 32 位 key、`CryptoJS.AES.encrypt(data, Utf8.parse(key), {ECB, Pkcs7})`——与 Hutool 默认 ECB/PKCS5 兼容（Pkcs5≡Pkcs7 对 16 字节分组）；RSA 类走 jsencrypt（公钥加密/私钥解密）。
- 请求方向：请求拦截器对 `headers.isEncrypt` 真值且未标记 `isEncrypted` 的请求加密 body 并带头；响应方向：响应头 X-Api-Encrypt=true 且 body 是字符串 → `decryptResponse` 后 JSON.parse（03 章 §3.3.2 步骤 3）。刷新重放时 `isEncrypted` 标记防二次加密。
- 复现密钥方向表：**AES**——前端 requestKey ≡ 后端 requestKey（请求），前端 responseKey ≡ 后端 responseKey（响应）；**RSA**——请求：前端公钥加密 / 后端 requestKey(私钥) 解；响应：后端 responseKey(公钥) 加 / 前端私钥解。`.env` 里注释掉的 RSA 示例值即按此方向放置（requestKey 是公钥、responseKey 是私钥）。
- 登录接口显式 `isEncrypt: false`（03 章 §3.5）：整包加密通道与登录解耦。

---

## 4.6 Excel starter（yudao-spring-boot-starter-excel）

### 4.6.1 引擎与依赖

- Excel 引擎是 **Apache Fesod**（EasyExcel 捐赠到 Apache 后的孵化名）：包名 `org.apache.fesod.sheet.*`，入口类 `FesodSheet`（API 形态与 EasyExcel 一致：`FesodSheet.write(...).sheet(...).doWrite(...)`）。**不是** `com.alibaba:easyexcel`——复现时按包名引依赖即可，API 对照 EasyExcel 使用。
- starter 同时承载**字典框架**（`FW/excel/…/dict/`：`YudaoDictAutoConfiguration` + `DictFrameworkUtils`——字典 label↔value 的框架级缓存工具，excel 的 DictConvert 与 `@InDict` 校验共用它）。

### 4.6.2 ExcelUtils 全部重载（`FW/excel/…/excel/core/util/ExcelUtils.java`）

| 方法 | 行为要点 |
|---|---|
| `write(response, filename, sheetName, head, data)` | 通用导出：`autoCloseStream(false)`（响应流交给 Servlet 关）+ `ColumnWidthMatchStyleStrategy`（按列宽自适应，上限 255）+ `SelectSheetWriteHandler`（见 4.6.4）+ **`LONG_STRING_CONVERTER`**（自定义 `LongStringConverter` 且 `supportExcelTypeKey()` 返回 null——绕过 Fesod 全局转换器查找 bug，防 Long 超 2^53 丢精度，类注释引 fesod issue#648）；响应头 `Content-Disposition: attachment;filename=URLEncode(filename)` + `application/vnd.ms-excel;charset=UTF-8`，**写在写入之后**（报错时不污染 contentType） |
| `write(response, filename, sheetName, List<List<String>> head, List<List<Object>> data)` | 动态表头导出 |
| `read(file, head)` | 全量同步读 `doReadAllSync()`，空文件返回空 List |
| `read(file, head, maxRowCount)` | **限行读取**：自定义 ReadListener，`hasNext()` 在 `rows.size() >= maxRowCount` 时返回 false 提前终止解析（导入上限场景） |
| `read(file)` | 动态表头读：`headRowNumber(1)` + `doReadSync()`，返回 `List<Map<Integer,String>>` |

### 4.6.3 注解与转换器

| 组件 | 位置 | 行为 |
|---|---|---|
| `@DictFormat("dict_type")` | `FW/excel/…/annotations/DictFormat.java` | 字段级注解，配 `DictConvert`（Fesod `Converter<Object>`）：导出时 `DictFrameworkUtils.parseDictDataLabel(type, value)` 把字典值转 label，转不动写空串并 log.error；导入时反向 `parseDictDataValue` 再按字段类型 `Convert.convert` |
| `@ExcelColumnSelect(dictType=… \| functionName=…)` | `annotations/ExcelColumnSelect.java` | 字段级注解，生成**下拉框**列：dictType 从字典取选项；functionName 指向实现 `ExcelColumnSelectFunction` 接口的 Spring Bean 方法（按名反射调用） |
| `SelectSheetWriteHandler` | `handler/SelectSheetWriteHandler.java` | `SheetWriteHandler`：数据从第 1 行起（0 是表头）、默认给 2000 行生成数据有效性；选项写入**隐藏的辅助 sheet**再引用，规避下拉列表 255 字符上限（POI `DataValidation`） |
| `MoneyConvert` / `JsonConvert` / `MultiDictConvert` / `StringListConvert` / `AreaConvert` | `convert/` | 金额分↔元、JSON 串↔Map、多选字典、逗号串↔List<String>、地区码等字段转换器，用 `@ExcelProperty(converter=…)` 挂载 |

### 4.6.4 大数据量导出——本仓库现状（如实）

全部 `export-excel` 端点（system 8 处 + infra 若干，如 `PostController.java` L110、`LoginLogController.java` L64）都是 **`getxxxList` 全量查内存 → `ExcelUtils.write` 一次写**，无分页循环、无多 sheet 分批。Fesod 本身是流式写（SXSSF 思路），内存压力在**查询侧**而非写出侧。复现建议：数据量大时按"循环分页查询 → 同一 sheet 多次 `doWrite`（`ExcelWriter` + `WriteSheet` 复用）"扩展，机制 Fesod 原生支持，只是本仓库无现成样例。

---

## 4.7 test starter——本仓库不存在（如实）

- `yudao-framework/` 下 14 个 starter（见 4.9 清单）**没有** `yudao-spring-boot-starter-test`；全仓库无 `BaseDbUnitTest.java`、无 `BaseMockitoUnitTest`；`yudao-module-system`/`yudao-module-infra` 均无 `src/test` 目录，模块 pom 不含 spring-boot-starter-test/junit 依赖。
- 完整版 yudao（非本快照）提供 `BaseDbUnitTest`：机制是 `@Import` 测试专用配置 + **H2 内存库**执行 `sql/create_tables.sql` 建表 + MyBatis Plus 单测环境（事务默认回滚）。复现者若要写测试，按此思路自建：test resources 放 H2 建表脚本 + `@JdbcTest`/`@MybatisPlusTest` 基类；或直接用 Testcontainers MySQL 保持方言一致（推荐，yudao 的注解 SQL 用了 MySQL 方言，H2 兼容性要自行验证）。

---

## 4.8 WebSocket 与 SSE 深化

### 4.8.1 WebSocket（`FW/websocket/…`）

**连接建立**（逐步骤）：
1. 前端连 `ws(s)://{host}/infra/ws?token={accessToken}`（yaml `yudao.websocket.path`；路径不带 /admin-api 前缀——所以 4.3.3 的 userType 推断为 null，不比对用户类型）。
2. HTTP 升级请求先过 Spring Security：`WebSocketAuthorizeRequestsCustomizer` 把 `path` 放行给 TokenAuthenticationFilter 认证（token 可从 **?token= 参数**读——`SecurityFrameworkUtils.obtainAuthorization` 支持 header 与 parameter 两个来源，01 章 §1.2），匿名连接在握手前被拒。
3. `LoginUserHandshakeInterceptor.beforeHandshake`（`FW/websocket/…/security/LoginUserHandshakeInterceptor.java`）：`SecurityFrameworkUtils.getLoginUser()` 为 null → **return false 拒绝握手**；否则把 LoginUser 与 clientId（`&clientId=` 可选参数，同一客户端重连替换旧连接）塞进 WebSocketSession attributes。
4. Handler 链：`WebSocketSessionHandlerDecorator`（afterConnectionEstablished → sessionManager.addSession；afterConnectionClosed → removeSession）包着 `JsonWebSocketMessageHandler`。
5. `YudaoWebSocketAutoConfiguration`：`@EnableWebSocket` + `setAllowedOriginPatterns("*")`（跨域必须放开否则前端连不上）；`@ConditionalOnProperty(prefix="yudao.websocket", value="enable", matchIfMissing=true)`；`@AutoConfiguration(before = YudaoRedisMQConsumerAutoConfiguration.class)`（保证 redis 广播 consumer 先于 container 创建）。

**Session 管理**（`core/session/WebSocketSessionManagerImpl.java`）：双索引——`idSessions: Map<sessionId, session>` 与 `userSessions: Map<userType, Map<userId, CopyOnWriteArrayList<session>>>`（同一用户多标签页=多 session）；`getSessionList(userType)` 遍历时**按 TenantContextHolder 过滤租户不匹配的连接**（L72-96，发送方带租户上下文时只发给同租户）。全部 ConcurrentHashMap/CopyOnWriteArrayList，无锁查询。

**消息路由**（`core/handler/JsonWebSocketMessageHandler.java`）：上行消息统一 JSON `{type, content}`：
1. 空消息跳过；payload=="ping" 直接回 "pong"（心跳）。
2. `JsonUtils.parseObject` 解析；type 空/监听器不存在 → log.error 返回。
3. 路由表 `Map<type, WebSocketMessageListener>` 在构造时从 Spring 容器所有 `WebSocketMessageListener<?>` Bean 按 `getType()` 建——**业务扩展点**：实现该接口即注册一种上行消息。
4. 按监听器泛型实参反序列化 content，`TenantUtils.execute(sessionTenantId, () -> listener.onMessage(session, msg))`——上行处理自动带租户上下文；异常整段 catch 只记日志（消息处理失败不断连接）。

**下行发送**：`WebSocketMessageSender` 接口 + 5 个实现，按 `yudao.websocket.sender-type` 装配（`config/YudaoWebSocketAutoConfiguration.java` 内 5 个内嵌配置类 @ConditionalOnProperty havingValue）：
- `local`（默认，matchIfMissing）：`LocalWebSocketMessageSender`——直接 `sessionManager.getSessionList(...)` 遍历 `sendMessage(new TextMessage(JSON))`，仅本机有效；
- `redis`：发 `RedisMQTemplate`（Pub/Sub）+ `RedisWebSocketMessageConsumer` 订阅后本地投递（多节点广播）；
- `rocketmq` / `rabbitmq`（独立 TopicExchange）/ `kafka`：同类结构，topic/exchange 配 `yudao.websocket.sender-{rocketmq|rabbitmq|kafka}.*`。
`AbstractWebSocketMessageSender` 组装 `WebSocketPushMessage{userId/userType/sessionId/messageType/content}`。

### 4.8.2 SSE（`FW/sse/…`，默认关闭 `yudao.sse.enable=false`）

**连接建立**（`core/controller/SseController.java`，`@RequestMapping("${yudao.sse.path:/infra/sse}")`）：
1. `GET /infra/sse/connect?clientId={tabId}`：登录校验直接取 `SecurityFrameworkUtils.getLoginUser()`（token 优先 Authorization 头，兼容 `?token=` 参数——原生 EventSource 设不了自定义头）；userType/tenantId **只认 LoginUser**，忽略请求参数与租户头（类注释第 2 条：防跨租户订阅）。未登录 → 401（HTTP 状态码，非 CommonResult）。
2. clientId 校验正则 `^[A-Za-z0-9_-]{1,64}$`，非法 400。`Last-Event-ID` 头只记日志（v1 不补发断线事件，注释明说）。
3. `new SseEmitter(emitterTimeout=30min)` 建 `SseConnection{connectionId, tenantId, userType, userId, clientId, expiresTime}`；注册 onCompletion/onTimeout/onError 三回调，统一 markClosed + 幂等 remove。
4. **先发第一帧** `event: connected`（带 connectionId、心跳间隔、retry 间隔），发送失败 → complete + 503；再 `sessionManager.register(connection)`（停机中 → 503）。
5. 响应头由 `SseResponseHeaderSupport.buildHeaders` 设置（no-cache 等 SSE 标准头）。

**Session 管理**（`core/session/SseEmitterSessionManager.java`）：双索引 `connections: Map<connectionId, SseConnection>` + `userConnectionIds: Map<"tenantId:userType:userId", Set<connectionId>>`，变更走同一把 `indexLock` 保证原子一致、查询无锁；**同一用户同 clientId 重连时替换旧连接**（旧连接在锁外 `close(REPLACED)`，避免锁内网络 IO）；`shutdown` 标志（@PreLogout/停机时置位）拒新连接。

**心跳与僵尸清理**（`core/scheduler/SseHeartbeatScheduler.java`，`SmartLifecycle`）：单线程池 `scheduleWithFixedDelay(heartbeat, 25s)`（`yudao.sse.heartbeat-interval`）；每次心跳遍历连接发 `event: heartbeat`；**连续 3 倍间隔无活跃即判僵尸强制关闭**（`ZOMBIE_HEARTBEAT_TIMES`，L115）；发送连续失败超过 `max-send-failures`(3) 次自动关闭连接。

**下行发送**：`SseMessageSender` 同样 5 种 sender-type（local/redis/rocketmq/rabbitmq/kafka），Bean 名统一 `yudaoSse` 前缀（注释：与 AI 模块自有 SSE 流隔离）。`POST /infra/sse/close?connectionId` 只能关自己的连接（三元组全等校验，集群其它节点返回 false 让前端自行中止）。

**与 infra 域桥接**：`SseSenderApi` / `WebSocketSenderApi`（02 章 §2.5.5），通知公告"推送"即调它们；infra 的 `controller/admin/sse` 提供管理侧发送端点。

---

## 4.9 starter 自动装配原理（复现者如何注册自己的 starter）

### 4.9.1 注册文件清单（Spring Boot 2.7 双轨制）

13 个 starter 全部使用**新式注册文件** `src/main/resources/META-INF/spring/org.springframework.boot.autoconfigure.AutoConfiguration.imports`（每行一个 @AutoConfiguration 类全限定名）：

| starter | imports 内容（配置类简名） |
|---|---|
| web | apilog.YudaoApiLogAutoConfiguration、jackson.YudaoJacksonAutoConfiguration、swagger.YudaoSwaggerAutoConfiguration、web.YudaoWebAutoConfiguration、xss.YudaoXssAutoConfiguration、banner.YudaoBannerAutoConfiguration、encrypt.YudaoApiEncryptAutoConfiguration |
| security | security.YudaoSecurityAutoConfiguration、security.YudaoWebSecurityConfigurerAdapter、operatelog.YudaoOperateLogConfiguration |
| mybatis | datasource.YudaoDataSourceAutoConfiguration（Druid+dynamic-datasource）、mybatis.YudaoMybatisAutoConfiguration、translate.YudaoTranslateAutoConfiguration |
| redis | redis.YudaoRedisAutoConfiguration、redis.YudaoCacheAutoConfiguration |
| biz-tenant | tenant.YudaoTenantAutoConfiguration |
| protection | idempotent / lock4j / ratelimiter / signature 四个 Configuration |
| biz-data-permission | YudaoDataPermissionAutoConfiguration、YudaoDeptDataPermissionAutoConfiguration |
| job | quartz.YudaoQuartzAutoConfiguration、quartz.YudaoAsyncAutoConfiguration |
| mq | redis.YudaoRedisMQProducerAutoConfiguration、redis.YudaoRedisMQConsumerAutoConfiguration、rabbitmq.YudaoRabbitMQAutoConfiguration |
| excel | dict.YudaoDictAutoConfiguration |
| websocket | websocket.YudaoWebSocketAutoConfiguration、sse.YudaoSseAutoConfiguration |
| monitor | tracer.YudaoTracerAutoConfiguration、tracer.YudaoMetricsAutoConfiguration |
| elasticsearch | elasticsearch.YudaoElasticsearchAutoConfiguration |

仅两处残留**旧式 `META-INF/spring.factories`**，注册的不是 AutoConfiguration 而是**环境后置处理器**：
- biz-tenant：`EnvironmentPostProcessor = tenant.core.mq.kafka.TenantKafkaEnvironmentPostProcessor`（kafka 头透传租户，未用 kafka 时空转）；
- mybatis：`EnvironmentPostProcessor = mybatis.config.IdTypeEnvironmentPostProcessor`（按数据库类型预置 MyBatis Plus idType）。

### 4.9.2 条件注解使用模式（照抄即可）

| 模式 | 实例 |
|---|---|
| 配置开关 | `@ConditionalOnProperty(prefix="yudao.websocket", value="enable", matchIfMissing=true)`（默认开）；`yudao.api-encrypt.enable`、`yudao.sse.enable`（havingValue="true"，默认关） |
| sender 多选一 | 内嵌 `@Configuration(proxyBeanMethods=false)` 类各自 `@ConditionalOnProperty(name="sender-type", havingValue="local/redis/…")` |
| 类存在才装 | `@ConditionalOnClass({OpenAPI.class})`（swagger）；monitor 的 tracer 按 skywalking 类名 `@ConditionalOnClass(name={…})` |
| 默认兜底 | `@Bean @ConditionalOnMissingBean`（tracer） |
| 装配顺序 | `@AutoConfiguration(before=…)`（websocket before RedisMQConsumer；swagger before Knife4jAutoConfiguration） |
| 配置属性 | `@EnableConfigurationProperties(XxxProperties.class)` + `@ConfigurationProperties(prefix=…)` |

### 4.9.3 复现步骤（注册自己的 starter）

1. 建模块 `yudao-spring-boot-starter-xxx`，pom 依赖 yudao-common + 所需第三方。
2. 写 `XxxProperties`（@ConfigurationProperties）+ `XxxAutoConfiguration`（@AutoConfiguration + @ConditionalOnProperty + @EnableConfigurationProperties）。
3. 建 `src/main/resources/META-INF/spring/org.springframework.boot.autoconfigure.AutoConfiguration.imports`，写入配置类全限定名（一行一个）。
4. 需要注册 Servlet Filter 时模仿 `YudaoWebAutoConfiguration.createFilterBean`：`FilterRegistrationBean` + order 取 `FW/common/enums/WebFilterOrderEnum` 常量（禁魔法数）。
5. yudao-server 加该 starter 依赖即生效（无需 @ComponentScan——imports 文件就是入口）。

---

## 4.10 操作日志 @LogRecord 桥接深化

### 4.10.1 依赖与开启

- `io.github.mouzt:bizlog-sdk:3.0.6`（mzt-biz-log，`yudao-dependencies/pom.xml` L78 与 L192-198，排除其自带 spring-boot 版本）。
- `FW/security/…/operatelog/config/YudaoOperateLogConfiguration.java`：类上 `@EnableLogRecord(tenant = "")`（开启 mzt 的 AOP 装配，tenant 传空串不用）+ `@Bean @Primary ILogRecordService` → yudao 桥接类 `LogRecordServiceImpl`。注解解析/AOP/SpEL 全由 mzt 拦截器完成，yudao 只替换**落库出口**。

### 4.10.2 yudao 的使用面（本仓库 7 处）

`@LogRecord(type=…, subType=…, bizNo="{{#xxx}}", success=…)`：角色 CRUD 3 处（`MS/service/permission/RoleServiceImpl.java` L56/76/110）、用户创建/更新/重置密码/删除 4 处（`MS/service/user/AdminUserServiceImpl.java` L104/159/241/285）。模板常量集中在 `MS/enums/LogRecordConstants.java`，例：
- `SYSTEM_USER_CREATE_SUCCESS = "创建了用户【{{#user.nickname}}】"`；
- `SYSTEM_USER_UPDATE_SUCCESS = "更新了用户【{{#user.nickname}}】: {_DIFF{#updateReqVO}}"`——`{_DIFF{…}}` 是 mzt 的 diff 占位。

### 4.10.3 变量与模板填充

1. **方法参数 SpEL**：`{{#id}}`、`{{#updateReqVO.id}}` 直接取方法入参（需 -parameters 编译）。
2. **方法内上下文**：`LogRecordContext.putVariable("role", role)`——方法执行中塞值、返回后模板才解析（所以 `{{#role.id}}` 能拿到 INSERT 后自增 id，`RoleServiceImpl.createRole` L69）；`putVariable(DiffParseFunction.OLD_OBJECT, 旧对象)` 供 `{_DIFF{#新对象}}` 字段级差异比较（`updateRole` L94-95）。
3. **返回值** `{{#_ret}}`：mzt 内置，本仓库未用。
解析失败（变量缺失）时 mzt 把占位替换为空/原样字符串，不影响落库。

### 4.10.4 operatorId 的真相

- mzt 拦截器自身需要 `IOperatorGetService` 填 LogRecord.operatorId；yudao **没有提供**实现，走 sdk 自动装配的默认 `DefaultOperatorGetServiceImpl`（反编译 bizlog-sdk 3.0.6 确认：`LogRecordProxyAutoConfiguration` 在无自定义 Bean 时注册默认类，`getUser()` 固定返回 `Operator{operatorId="111"}`）。
- **该 operatorId 被 yudao 完全忽略**：`FW/security/…/operatelog/core/service/LogRecordServiceImpl.java` `fillUserFields`（L44-53）直接 `SecurityFrameworkUtils.getLoginUser()` 取 id/userType 填 `OperateLogCreateReqDTO`——`system_operate_log.user_id` 来自 **Spring Security 上下文的 LoginUser**（注释明说兼容 rpc/mq/job 非 web 上下文；无登录态时 userId=null，日志照记）。

### 4.10.5 失败是否影响业务（逐层兜底）

1. mzt `LogRecordInterceptor` 包装方法执行：成功走 success 模板、抛异常走 fail 模板；yudao 7 处注解**均未配 fail/failMsg**，日志环节异常被 mzt 内部吞掉后**业务异常继续上抛**——业务事务不受影响。
2. `LogRecordServiceImpl.record`（L31-45）整体 try-catch Throwable：填充/落库任何异常只 `log.error`。填充四段：traceId（TracerUtils）→ 用户字段（LoginUser，可空）→ 模块字段（type/subType/bizId=Long.parseLong(bizNo)/action/extra）→ 请求字段（`ServletUtils.getRequest()` 可空，method/URI/IP/UA）。
3. 落库走 `operateLogApi.createOperateLogAsync(reqDTO)` **异步**（@Async default 方法，`FW/common/biz/system/logger/OperateLogCommonApi.java`）→ `OperateLogServiceImpl.createOperateLog` insert（表结构见 02 章 §2.10.2）。
结论：解析、填充、落库三层各有异常兜底，操作日志任何失败不阻断业务事务（mzt 的 joinTransaction 开关 yudao 未启用，异步意味着事务回滚后日志仍可能入队——如实记录）。

---

## 4.11 infra_job 种子参数与内置任务

### 4.11.1 三个日志清理任务的种子（SQL L411-413）

| id | name | handler_name | cron | retry_count | retry_interval | monitor_timeout | status | handler_param |
|---|---|---|---|---|---|---|---|---|
| 25 | 访问日志清理 Job | `accessLogCleanJob` | `0 0 0 * * ?`（每日 0 点） | 3 | 0 | 0 | **2（STOP 停止）** | '' |
| 26 | 错误日志清理 Job | `errorLogCleanJob` | `0 0 0 * * ?` | 3 | 0 | 0 | 2 | '' |
| 27 | 任务日志清理 Job | `jobLogCleanJob` | `0 0 0 * * ?` | 3 | 0 | 0 | 2 | '' |

要点：**种子默认全部 STOP**（`JobStatusEnum` 2=停止），部署后需手动 start 或改 status=1 才生效；保留天数/批量参数**不在种子**，是 Job 类内常量：`JOB_CLEAN_RETAIN_DAY=14`、`DELETE_LIMIT=100`（`infra/job/logger/AccessLogCleanJob.java` L20-25 等，循环删到删不动，@TenantIgnore）。handler_param 留空时这些常量生效；实现里 param 未解析（传参无效，如实）。

### 4.11.2 其余种子行与 handler 的错位（复现者须知）

SQL 种子共约 35 条 infra_job 行（L403-445），handler 覆盖 pay/mall/trade/brokerage/iot/hrm/cms/pms/oa/eam/ai 等域；本仓库实际存在的 `JobHandler` Bean 只有 5 个：
`infra/job/logger/AccessLogCleanJob`、`ErrorLogCleanJob`、`infra/job/job/JobLogCleanJob`、`system/job/DemoJob`（id=33 种子，cron `0 * * * * ?`，`@TenantJob`——逐租户循环执行，输出租户下用户数）、`system/job/token/TokenCleanJob`（**无种子行**）。

后果（源码行为推导）：
- status=2 的陌生 handler 种子不会触发执行，启动无报错；
- 但管理界面 `/admin-api/infra/job/{trigger,sync,update}` 对这些行会因 `SpringUtil.getBean(handlerName)` 找不到 Bean 报 `JOB_HANDLER_BEAN_NOT_EXISTS`（02 章 §2.3.3 步骤 2）——复现时应删除或忽略陌生种子行；
- **TokenCleanJob 补登记**：物理删除过期令牌的 Job（`system/job/token/TokenCleanJob.java`，`cleanRefreshToken/cleanAccessToken`，常量 `JOB_CLEAN_RETAIN_DAY=14`、`DELETE_LIMIT=100`，@TenantIgnore）——01 章 §1.8.8 末尾写的"默认参数 7 天"有误，**以 14 天为准**；且它没有 infra_job 种子，需手动建任务（如 cron `0 30 0 * * ?`）。

---

## 4.12 前端契约补齐（对照后端源码确认）

### 4.12.1 /system/auth/refresh-token 失败的确切响应结构

端点：`POST /admin-api/system/auth/refresh-token?refreshToken=xxx`（@PermitAll，`AuthController` L88-93）。失败全部经 `GlobalExceptionHandler.serviceExceptionHandler` 输出：**HTTP 状态恒为 200**（该 handler 无 @ResponseStatus，返回 CommonResult 由 JSON body 表达错误），body：

```json
{ "code": 400, "data": null, "msg": "无效的刷新令牌" }
{ "code": 400, "data": null, "msg": "刷新令牌的客户端编号不正确" }
{ "code": 401, "data": null, "msg": "刷新令牌已过期" }
```

三个 msg 全是内联字面量（非 ErrorCodeConstants），触发点在 `OAuth2TokenServiceImpl.refreshAccessToken` L94/L100/L107（01 章 §1.8.5 的三条异常路径）。前端行为（03 章 §3.3.2 步骤 6 + §3.4）：`msg` 命中 `'无效的刷新令牌'`/`'刷新令牌已过期'` 先静默 reject；`code===401` 时若无并发刷新保护则强制重登。注意：**401 的判定靠 body.code，不靠 HTTP 状态**；另外 refreshAccessToken 标注 `@Transactional(noRollbackFor=ServiceException.class)`——过期路径删 token 的写操作不会被异常回滚。

### 4.12.2 get-permission-info 响应 JSON schema

端点：`GET /admin-api/system/auth/get-permission-info`（需登录，`@DataPermission(enable=false)` 防行级过滤误伤自己，`AuthController` L94-114）。后端 VO：`MS/controller/admin/auth/vo/AuthPermissionInfoRespVO.java`（注意类名带 Info，03 章原反推名 AuthPermissionRespVO 对应的是独立弃用 VO `AuthMenuRespVO`）。编排（AuthController L96-114）：查 user（null 返回 success(null)）→ 查角色（禁用角色 removeIf）→ 按角色查菜单 → `menuService.filterDisableMenus` → `AuthConvert.convert`（`MS/convert/auth/AuthConvert.java` L32-41）：

```json
{
  "code": 0, "data": {
    "user": { "id": 1, "nickname": "芋道", "avatar": "https://…", "deptId": 103,
              "username": "admin", "email": null },
    "roles": ["super_admin", "common"],           // Set<String>=role.code；无角色时空集合
    "permissions": ["system:user:list", …],       // Set<String>：角色可见菜单的 permission 非空集合（含按钮）
    "menus": [ {                                   // 菜单树，递归 children
      "id": 100, "parentId": 0, "name": "系统管理", "path": "/system",
      "component": null, "componentName": null, "icon": "ep:setting",
      "visible": true, "keepAlive": true, "alwaysShow": true, "children": [ … ] } ]
  }, "msg": ""
}
```

关键转换规则（`AuthConvert.buildMenuTree` L49-75）：**按钮（type=3）在 buildMenuTree 开头被移除**；按 sort 升序排；父节点缺失时 log.error 后该节点挂到顶层（不丢弃）。MenuVO **不含** type/status 字段——前端动态路由只靠 visible/keepAlive/alwaysShow + path/component/componentName。permissions 含 `*:*:*` 仅当 super_admin 拥有全量按钮菜单（01 章 §1.10.3 的通配逻辑在前端，后端给的是真实列表）。

### 4.12.3 system_menu 全字段与菜单类型枚举（核对 01 章）

01 章 §1.10.1 的字段表与 SQL L3378 一致，不重写。补充确认两点：
- `MenuTypeEnum`（`FW/common`→实际在 `MS/enums/permission/MenuTypeEnum.java`）：DIR(1) 目录 / MENU(2) 菜单 / BUTTON(3) 按钮；
- 前端消费的菜单字段集 = 4.12.2 的 MenuVO 字段集（10 个字段 + children），比表字段少了 permission/status/type——permission 已折叠进顶层 permissions，status/type 在后端过滤掉（status 由 `filterDisableMenus`、type 由 buildMenuTree 移除按钮）。

### 4.12.4 web-storage-cache 的存储包装格式（反编译 v1.1.1 源码确认）

前端依赖 `"web-storage-cache": "^1.1.1"`（UI/package.json L100），包装类 `UI/src/hooks/web/useCache.ts`：`new WebStorageCache({storage: 'localStorage' | 'sessionStorage'})`，全部业务键走它（token、user、roleRouters、dictCache、loginForm、tenantId 等，键名常量见该文件 CACHE_KEY）。库源码（cdn.jsdelivr.net/npm/web-storage-cache@1.1.1）还原：

- **存储键 = 原始 key 字符串**，无任何前缀/命名空间包装（`_checkAndWrapKeyAsString` 只做 String 化）；
- **存储值 = JSON 字符串 `{"c":<创建时间ms>,"e":<过期时间ms>,"v":<原值的 JSON 串>}`**——`CacheItemConstructor`（源码 L115-121）：`this.c = Date.now()`、`this.e = expires.getTime()`、`this.v = JSON.stringify(value)`。即 **v 是"双重序列化"**：读出时先 JSON.parse 外层，再 JSON.parse(item.v) 还原原值（字符串原样、对象成对象）；
- 默认过期 = `new Date('Fri, 31 Dec 9999 23:59:59 UTC')`（近似永久）；`set(key, value, {exp})` 支持 exp 秒数或 Date；
- get 时 `e < now` → delete 该键并返回 null；另有 `deleteAllExpires`、quota 超限处理（quotaExceededHandler 里降级重试）；
- yudao 调用几乎全部不传 exp（永不过期），token 的"过期"由后端 401 驱动（03 章 §3.7）而非本地 TTL——复现时 localStorage 里可见形如 `ACCESS_TOKEN → {"c":176…,"e":253402…,"v":"\"abc…\""}` 的记录。

---

## 4.13 dynamic-datasource 多数据源机制

### 4.13.1 依赖与装配

- `com.baomidou:dynamic-datasource-spring-boot-starter:4.6.0`（`yudao-dependencies/pom.xml` L36/L290-292），经 mybatis starter 引入。
- yudao 自己的 `YudaoDataSourceAutoConfiguration`（`FW/mybatis/…/datasource/config/`）只做两件事：`@EnableTransactionManagement` + 注册 `DruidAdRemoveFilter`（当 `spring.datasource.druid.stat-view-servlet.enabled=true` 时过滤 druid 监控页 common.js 里的阿里广告）。**数据源路由本体完全交给 dynamic-datasource 官方 starter**，yudao 无任何自定义路由代码。

### 4.13.2 配置结构（application-local.yaml L14-76）

```
spring.datasource:
  druid:                     # Druid 监控全局配置（web-stat-filter / stat-view-servlet / stat+wall filter）
  dynamic:                   # dynamic-datasource 配置
    druid: …                 # 连接池全局默认（initial 1 / max-active 20 / 检测 SQL SELECT 1 FROM DUAL …）
    primary: master          # 默认数据源
    datasource:
      master: { url, username, password }
      slave:  { lazy: true, url, … }     # 懒加载，首次使用才建连接
```

注释块还给出 TDengine/IoTDB/QuestDB 等异构数据源样例（IoT 场景，IoTDB 用 HikariCP）。

### 4.13.3 yudao 的使用约定

- `FW/mybatis/…/datasource/core/enums/DataSourceEnum.java`：常量接口 `MASTER="master"` / `SLAVE="slave"`，注释指路 `@DS("slave")` / `@Master` / `@Slave` 注解切换数据源。
- 业务实际使用点：**只有 `@DSTransactional`**（多数据源本地事务注解，替代 @Transactional 保证跨库提交语义）——`MS/service/tenant/TenantServiceImpl.java` L98/L143/L193（建租户、更新租户、更新套餐等初始化链路）。**全仓库没有 @DS 切换点**：单库部署下 slave 与 master 同 URL（yaml 注释"模拟从库"），机制就位但未被使用。
- `infra_data_source_config` 表（02 章 §2.5.2）只是管理界面的元数据 CRUD，**不注册**进 dynamic-datasource——运行时数据源只由 yaml 定义。
- 复现最小集：引 starter + yaml `spring.datasource.dynamic` 段 + 需要"一次方法写多个库"的方法标 `@DSTransactional` + 读写分离用 `@Master/@Slave` 标 Mapper/Service。

---

## 4.14 强制下线与踢人链路（01 章 §1.8.7 的展开）

### 4.14.1 三条删除链路（`OAuth2TokenServiceImpl`）

| 方法 | 语义 | 细节 |
|---|---|---|
| `removeAccessToken(accessToken)` L158-172 | 按 token 登出/踢线 | 查 access 行（无则返回 null）→ `removeAccessTokenListByRefreshToken(refreshToken, accessDO)` 删**该 refresh 下全部 access**（多标签页连坐，issue#1332）→ DELETE refresh 行 + 删 refresh 的 Redis key（可能因 01 章 §1.8.4 步骤 3 兜底被当 access 缓存过） |
| `removeAccessToken(userId, userType)` L174-189 | 按用户清线（旧接口） | 查该用户全部 access 行，逐行：DELETE access + 删两个 Redis key（access 本体 + refresh 兜底）+ DELETE refresh 行。**无 @Transactional**（逐行提交） |
| `removeAdminUserTokens(userIds)` L191-238 | 批量踢线（主路径） | `@Transactional(MANDATORY)`——**必须已有外层事务**；500 个/批（`REMOVE_ADMIN_USER_TOKENS_BATCH_SIZE`）；每批分别查 code/refresh/access 三表的行（覆盖"只有 refresh 没有 access"的残留），按**主键**批量删除（避免无索引 userId 条件扩大写锁）；收集全部相关 Redis key；注册 `TransactionSynchronization.afterCompletion`——**仅事务提交（STATUS_COMMITTED）后**批量删 Redis，失败重试一次，再失败只 log.error 不抛（账号变更已提交，缓存残留最多导致多活 30 分钟，下次任何 token 校验 DB 未命中即失效） |

### 4.14.2 触发点全集（`AdminUserServiceImpl`，均 READ_COMMITTED 隔离）

| 触发点 | 位置 | 行为 |
|---|---|---|
| 禁用用户 `updateUserStatus` | L261-282 | status 更新成功且为禁用 → `removeAdminUserTokens([id])`；管理员不可禁用（`USER_ADMIN_NOT_ALLOW_DISABLE`） |
| 删除用户 `deleteUser` | L283-306 | deleteById 成功后踢线；管理员不可删 |
| 批量删除 `deleteUserList` | L308-326 | 只对实际删掉的 id 踢线（避免数据权限变化误撤权） |
| 批量导入 `importUserList` | L630 附近 | 导入中 status=禁用的新账号踢线（防御性，新号本无 token） |
| 管理界面删 token | `OAuth2TokenController` `/system/oauth2-token/delete`、`/delete-list`（perm system:oauth2-token:delete） | 走 `authService.logout(accessToken, LOGOUT_DELETE=202)`——即 4.14.1 第一条链路，并写 `system_login_log`（logType=202 强制退出，02 章 §2.10.1） |

**改密码不踢线**（如实）：`updateUserPassword`（L241 @LogRecord 重置密码）只改密码+清缓存，**不调**任何 remove——旧 token 继续有效到自然过期。需要"改密即下线"要自行补。

**隔离级别注释**（值得抄的设计）：上述三个写用户方法都显式 `isolation = Isolation.READ_COMMITTED`，源码注释：MySQL 默认 REPEATABLE_READ 会沿用首次查询快照，可能漏掉"校验后、更新前"提交的令牌；READ_COMMITTED 保证撤权查询读到已提交令牌。

### 4.14.3 被踢后的感知路径

- HTTP 请求：下一次带旧 token 的请求 Redis 未命中 → 查库行已删 → 401"访问令牌不存在" → 前端统一 401 处理（01 章 §1.8.4、03 章 §3.3）。
- WebSocket：**不主动断开**——握手只在建立时验 token，长连接建立后 JsonWebSocketMessageHandler 不再校验 token 有效性；被踢用户的 WS 连接存活到自然断开（复现注意）。
- SSE：同上；但连接上有 `expiresTime`（LoginUser 过期时间，SseConnection 持有），心跳/发送逻辑可按需检查（当前版本未强制）。

---

## 4.15 自选补充

### 4.15.1 Druid 监控（application-local.yaml L14-33）

- `druid.stat-view-servlet.enabled: true`、`url-pattern: /druid/*`、allow 白名单空=全放行、**login-username/password 空=无需登录**（生产必须配）；`web-stat-filter` 开启 URI/JDBC 维度统计；`filter.stat`：慢 SQL 阈值 100ms + mergeSql；`filter.wall` 允许多语句。
- yudao 的补丁：`DruidAdRemoveFilter`（`FW/mybatis/…/datasource/core/filter/`）拦截 `/druid/js/common.js` 去除阿里广告注入（`YudaoDataSourceAutoConfiguration` L37-52）。
- 监控页路径在 Spring Security 放行清单（yaml `yudao.security.ignore-urls` 含 `/druid/*`，02 章 §2.14 引用过该清单）。

### 4.15.2 SpringDoc / Knife4j

- yaml L41-53：`springdoc.api-docs.path=/v3/api-docs`、`swagger-ui.path=/swagger-ui`、`default-flat-param-object: true`（knife4j 扁平参数）、`knife4j.enable: true`（中文界面）。
- `YudaoSwaggerAutoConfiguration`（`FW/web/…/swagger/config/`）：`@AutoConfiguration(before=Knife4jAutoConfiguration.class)` + `@Import(Knife4jOpenApiCustomizer)`；全局 OpenAPI 注入：`Info`（取 `yudao.info/swagger` 段）、**SecurityScheme**——`Authorization` 头（Bearer）+ `tenant-id` 头参数，Swagger UI 调试时可直接填（buildSecuritySchemes）。
- 分组按包约定生成 admin-api / app-api（GroupedOpenApi，按 `WebProperties` 的两套 controller 包匹配）。

### 4.15.3 monitor starter（tracer/metrics）

`FW/monitor`：`YudaoTracerAutoConfiguration`（`@ConditionalOnClass(name={skywalking 相关类}, …)` + `@ConditionalOnProperty(prefix="yudao.tracer", value="enable", matchIfMissing=true)`）——SkyWalking **可选依赖**，无 agent 时条件不成立、只注册兜底；`TracerUtils.getTraceId()`（common）在无 SkyWalking 时返回空串。`YudaoMetricsAutoConfiguration` 暴露 actuator metrics（配合 Prometheus）。链路 trace_id 落在 `system_login_log`/`system_operate_log`/访问日志的 trace_id 列。

### 4.15.4 其它顺带确认

- `easy-trans.is-enable-global: false`（yaml L100-102）：VO 翻译框架默认全关（性能考量），仅显式注解生效。
- `spring.data.redis.repositories.enabled: false`（yaml）：禁用 Spring Data Redis Repository 加速启动。
- quartz 在 local/dev 的 `spring.autoconfigure.exclude` 排除官方 QuartzAutoConfiguration（由 starter 接管，02 章 §2.3.4）。
- 前端锁定/登出/权限细节全部见 03 章，本章节无重复。

---

## 4.16 覆盖清单与仍未覆盖点（如实声明）

本章已覆盖（源码证据级）：OAuth2 开放端点五 grantType + code/approve 生命周期 + approve 表 DDL + 端到端复现步骤（4.1）；社交登录 JustAuth 边界、三表全 DDL、两种进入方式、绑定/解绑、配置合并、userType 汇合（4.2）；member/admin 差异与 module-member 缺席事实（4.3）；aj-captcha get/check/verification 三步源码级还原 + AES-ECB 确定性设计 + 键表 + 配置表（4.4）；API 加密 starter 全机制 + 前端密钥方向（4.5）；Excel starter（Fesod）全组件 + 大数据量现状（4.6）；test starter 缺席事实与替代方案（4.7）；WebSocket/SSE 连接鉴权、路由、session、心跳、五种 sender（4.8）；13 个 starter 的 imports 注册 + 条件注解模式 + 自建步骤（4.9）；@LogRecord 依赖/变量/operatorId/失败三层兜底（4.10）；infra_job 种子 cron/参数 + TokenCleanJob 勘误（4.11）；refresh-token 失败结构、get-permission-info schema、菜单枚举核对、web-storage-cache 包装格式（4.12）；dynamic-datasource 机制（4.13）；踢人链路三条路径四类触发点（4.14）；Druid/SpringDoc/monitor（4.15）。

仍未覆盖（如实）：
1. **aj-captcha 2.0.0 与 captcha-plus 1.0.8 的逐行 diff**：本章库内行为以 anji-plus 官方 master 源码 + captcha-plus 1.0.8 反编译双确认，两者核心常量与流程一致，但 2.0.0 可能有未比对的细节差异（如 clickWord 的实现细节仅确认存在、未逐步骤还原；`pictureWord` 类型本仓库 yaml 未启用）。
2. **WxJava 内部**（公众号 JSAPI 签名算法、小程序 jscode2session 交互）仍是第三方库边界，本章只写到 `SocialClientServiceImpl` 的调用点。
3. **JustAuth 各平台 AuthRequest 的第三方协议细节**（各平台 token 端点/字段映射）属 JustAuth 源码，未展开；复现以 `AuthRequestFactory.get()` 的构造表为集成边界。
4. **mzt-biz-log 的 SpEL 解析器与 DIFF 算法内部**未反编译（写明行为契约：参数/上下文/diff 三类变量 + 失败兜底），复现 diff 可用任意对象比较实现。
5. **infra_job 种子中 pay/mall/iot/hrm/cms/ai 等 handler 的业务逻辑**不在本仓库（无对应 Bean），种子行仅作数据存在。
6. **前端 03 章 §3.11 自认的"token 心跳、tab 同步、闲置超时"**已确认不存在，无补充。
7. `system_oauth2_client` 的 `additional_information`（varchar 4096）在 implicit 回调里作为 `extra_*` 参数拼接（OAuth2Utils.buildImplicitRedirectUri），其业务用法（哪些端写这个字段）本仓库无样例。

—— 本章完 ——
