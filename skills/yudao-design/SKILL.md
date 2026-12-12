---
name: yudao-design
description: yudao-boot-mini（芋道/ruoyi-vue-pro）复现级完整设计知识库，覆盖后端（Spring Boot 框架层/认证鉴权 RBAC/多租户/infra）与前端（yudao-ui-admin-vue3 工程结构/请求层 401 无感刷新/动态路由权限/CRUD 页面模式/组件库）——经对抗审查修正。凡涉及 yudao/芋道/RBAC 后台设计参考、借鉴其登录鉴权体系（双 token 双表、401 下线弹窗、无感刷新）、多租户、权限链、操作/登录日志、代码生成器、infra 基础设施（文件/定时任务/字典/短信邮件）、Vue3 admin 前端交互，或用户要求复现 yudao 任何机制时，必须加载本技能，即使用户没说"yudao"三字。回答引用文档章节与源码路径；文档与源码冲突时以源码为准并提示更新。
---

# yudao-design：yudao 前后端复现级设计知识库

## 目录结构与阅读路径

**后端**（`backend/`，源自已对抗审查的 2900 行主文档拆分）：

| 文件 | 内容 |
|---|---|
| [backend/00-总览.md](backend/00-总览.md) | 模块地图、技术栈、复现顺序、已核实的"yudao 没有的东西"——**任何任务先读这篇** |
| [backend/01-框架层与安全组件.md](backend/01-框架层与安全组件.md) | 10 个 starter（web/security/mybatis/redis/tenant/protection/数据权限）+ 安全机制汇总 |
| [backend/02-认证鉴权与RBAC.md](backend/02-认证鉴权与RBAC.md) | 认证流程逐步骤、双 token 四表 DDL、RBAC 八表与 38 管理端点、错误码全表、复现顺序 |
| [backend/03-infra与system域.md](backend/03-infra与system域.md) | 代码生成器/文件/定时任务/API 日志、字典/短信/邮件/租户管理/社交登录、application.yaml |
| [backend/04-深化补遗.md](backend/04-深化补遗.md) | OAuth2 授权码、社交登录全链路、aj-captcha、API 加密、Excel、WS/SSE、starter 自动装配、多数据源、踢人链路 |

**前端**（`frontend/`，源码：yudao-ui-admin-vue3）：

| 文件 | 内容 |
|---|---|
| [frontend/00-总览与技术栈.md](frontend/00-总览与技术栈.md) | 技术栈清单、src 目录地图、env/vite 配置 |
| [frontend/01-工程结构与API层规范.md](frontend/01-工程结构与API层规范.md) | api 模块写法、views 页面组织、CRUD 页面代码骨架、字典用法 |
| [frontend/02-请求层与鉴权-401无感刷新.md](frontend/02-请求层与鉴权-401无感刷新.md) | token 存取、请求/响应拦截器 8 步、401 与 refreshToken 无感刷新逐行 |
| [frontend/03-登录-动态路由-权限.md](frontend/03-登录-动态路由-权限.md) | 登录页交互、登录后初始化、动态路由、权限指令、全局错误处理 |
| [frontend/04-CRUD页面模式与代码生成对接.md](frontend/04-CRUD页面模式与代码生成对接.md) | codegen 生成的前端代码、按钮权限落地、Excel 导入导出、表单校验 |
| [frontend/05-组件库与hooks工具清单.md](frontend/05-组件库与hooks工具清单.md) | components 清单、hooks、utils、样式主题、layout 布局系统 |
| [frontend/06-前后端契约.md](frontend/06-前后端契约.md) | CommonResult/分页/时间等前后端契约 schema |

**审计留痕**：[references/05-审查报告.md](references/05-审查报告.md)（后端对抗审查原始报告）；旧主文档 [references/yudao完整设计.md](references/yudao完整设计.md) 已拆入上述分册，仅作留痕，以分册为准。

## 使用原则

1. **先查文档再回答**：答案带分册文件名＋章节号（如"见 backend/02 §1.9"）；每条结论自带源码相对路径，需更细粒度时按路径回本地克隆核对：`F:\GoodyBox\_yudao-ref\yudao-boot-mini` 与 `F:\GoodyBox\_yudao-ref\yudao-ui-admin-vue3`（gitee 主分支，2026-12-10）。
2. **冲突以源码为准**：发现文档与源码不符，以源码为准回答，并提示用户文档该处过时。
3. **借用设计先对照取舍结论**：《F:\GoodyBox\docs\design\GoodyBox待加入设计.md》已有"引入/不引入"裁决（双 token、多租户、RBAC 等已裁定不引入），GoodyBox 项目内先查该文档，不要推翻已定裁决。
4. **复现任务按序执行**：后端按 backend/00 §0.2——SQL 建库 → 框架层 → 认证 RBAC（端点抄 backend/02 §1.10.6）→ 业务域 → 外围；前端按 frontend/00 目录地图搭工程 → 请求层与鉴权（frontend/02）→ 路由权限（frontend/03）→ 业务页面（模式抄 frontend/01 §CRUD 骨架）。
