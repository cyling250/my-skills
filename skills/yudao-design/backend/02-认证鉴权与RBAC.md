# 第 1 章（下）认证流程、双 token、RBAC、错误码（原文 §1.8–1.10、§1.12–1.14）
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

