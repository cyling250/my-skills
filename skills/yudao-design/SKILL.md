---
name: yudao-design
description: yudao-boot-mini（芋道/ruoyi-vue-pro）复现级完整设计知识库——经对抗审查修正的三千行设计文档。凡涉及 yudao/芋道/RBAC 后台设计参考、借鉴其登录鉴权体系（双 token 双表、401 下线弹窗、无感刷新）、多租户、权限链、操作/登录日志、代码生成器、infra 基础设施（文件/定时任务/字典/短信邮件）、Vue3 admin 前端交互，或用户要求复现 yudao 任何机制时，必须加载本技能，即使用户没说"yudao"三字。回答引用文档章节与源码路径；文档与源码冲突时以源码为准并提示更新。
---

# yudao-design：yudao 完整设计知识库

## 资源

- `references/yudao完整设计.md`——主文档（约 2900 行，复现级，全部结论附源码相对路径）。结构：
  - §0 总览（模块地图/技术栈/复现顺序/已核实的"yudao 没有的东西"）
  - 第一章 框架层 10 starter + 认证流程逐步骤 + 双 token 四表 DDL + RBAC 八表与 38 管理端点清单 + 错误码全表
  - 第二章 infra 全域 + system 其余域（字典/短信/邮件/租户管理/登录与操作日志）+ application.yaml 逐段
  - 第三章 前端鉴权交互（token 存取/拦截器 8 步/401 强制下线弹窗逐行/登录页/动态路由/权限指令）
  - 第四章 深化补遗（OAuth2 授权码全流程/社交登录/aj-captcha 源码级/API 加密/WS·SSE/starter 自动装配/前端契约 schema/强制下线踢人链路）
- `references/05-审查报告.md`——对抗审查原始报告（质量审计留痕；修正已回写正文，各章文末有修订记录）
- 源码仓库（本地克隆，用于核对）：`F:\GoodyBox\_yudao-ref\yudao-boot-mini` 与 `F:\GoodyBox\_yudao-ref\yudao-ui-admin-vue3`（gitee 主分支，克隆于 2026-12-10）

## 使用原则

1. **先查文档再回答**：答案要带文档章节号（如"见第一章 §1.9"）；文档内每条结论自带源码路径，需要更细粒度时按该路径回 `F:\GoodyBox\_yudao-ref\` 源码核对。
2. **冲突以源码为准**：若发现文档与源码不符，以源码为准回答，并提示用户文档该处过时。
3. **借用设计时对照 GoodyBox 取舍结论**：《F:\GoodyBox\docs\design\GoodyBox待加入设计.md》已有"引入/不引入"裁决（双 token、多租户、RBAC 等已裁定不引入），GoodyBox 项目内再遇同类问题先查该文档，不要推翻已定裁决。
4. **复现任务**：按主文档 §0.2 复现顺序执行——SQL 建库 → 框架层 → 认证 RBAC（端点直接抄 §1.10.6）→ 业务域 → 外围 → 前端契约（schema 以 §4.12 为准）。
