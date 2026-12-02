# Rakugaki for CF Server Monitor

[简体中文](#安装) · [English](#installation)

为 [CF-Server-Monitor](https://github.com/huilang-me/CF-Server-Monitor) 移植的纸感前台主题。保留 [Rakugaki](https://github.com/akanotanin/monitor-theme-rakugaki) 的手写字体、墨线卡片和可转动的节点地球，使用 Vue 3 与 CFSM 原生接口。不替换管理后台，不需要改 Worker 源码、迁移数据库或重新安装 Agent。

## 安装

打开 CFSM 管理后台 `/admin#/admin` → 主题，粘贴 `https://github.com/liuweiqiang0523/cfsm-rakugaki/tree/dist`，先「预览」再「应用」。生产建议将 `dist` 替换成验收通过的 `dist` 分支完整提交 SHA，避免未验证的构建自动进入线上。要回退，在同一处填回原主题 URL 或选择内置主题。

- 首页一次取列表，之后只使用 WebSocket；没有定时 REST 轮询、逐台查历史或外部地图／字体请求。回到前台补当前页快照；详情订阅单台，历史默认 10 分钟，切换范围才再请求。
- 六种卡片形态：延迟、经典、简约、详细、宽卡、紧凑。访客可临时切换形态、明暗、地球。站点默认值可在 CFSM 后台主题配置 JSON 的 `rakugaki` 对象里设置，如 `{ "layout": "detailed", "globe": true }`；请保留同一 JSON 对象中其他主题的设置。标题、背景、语言和默认亮暗来自 CFSM 外观设置。
- Turnstile 开启时，仅首次验证或凭证过期时额外交换验证凭证。CFSM 通过带验证令牌的 `/api/config` 签发可复用凭证，因此这次请求不用于重新载入配置。验证关闭时不会加载组件或发送相关请求头。

### 开发和可选 GitHub Pages 部署

用 Node.js 22，运行 `npm ci`、`npm test`、`npm run build`。构建结果只包含 `dist/index.html` 和 `dist/assets/`。主分支 push 或手动触发 Actions 时，按源码提交说明与 SHA 追加一条 `dist` 分支构建提交，不重写历史。

同域安装无需任何 Secrets。需要独立静态站时，把 `API_BASE`（一个或多个 HTTP(S) origin，逗号分隔）等配置写入仓库 Actions Secrets；可选项为 `TITLE`、`BACKGROUND_IMAGE`、`CSP_API`、`CSP_STATIC`。这些是公开运行时配置，会出现在 HTML 里，**不得写入凭据**。每台 Worker 的 `CORS_ALLOWED_ORIGINS` 需包含静态站 origin；私有跨域访问还需在静态站域拥有有效 JWT，推荐直接同域安装。Settings → Pages 可选 `dist` 根目录作为发布源，并确保 workflow 保留 `contents: write`。GitHub 不会因 `GITHUB_TOKEN` 推送 `dist` 自动触发分支 Pages 部署；若需持续更新独立 Pages 站点，改用单独的 Pages Actions 部署。CFSM 的主题 URL 直接读取 GitHub 静态文件，不依赖 Pages 启用。

## Installation

In CFSM administration → Themes, enter `https://github.com/liuweiqiang0523/cfsm-rakugaki/tree/dist`, preview, and apply. Pin the URL to a tested full build commit SHA for production. Keep the previous URL for rollback. Use Node.js 22, `npm ci`, `npm test`, and `npm run build` to develop. The workflow appends deployable builds to the `dist` branch. Optional cross-origin hosting needs `API_BASE` in Actions Secrets and the Pages origin in every Worker's `CORS_ALLOWED_ORIGINS`. Same-origin installation is recommended and requires no Pages site.

## Credits and licenses

Derived from [Rakugaki 1.25.0](https://github.com/akanotanin/monitor-theme-rakugaki/tree/1.25.0), originally based on `monitor-theme-default`. Original MIT notices are in [LICENSE](LICENSE). Bundled fonts retain their [SIL OFL notices](FONTS.md). Globe geometry and coastline data are attributed to the Rakugaki upstream. The theme uses the flags and OS icons already served by CFSM.
