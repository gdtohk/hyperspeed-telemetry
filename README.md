# HyperSpeed Telemetry v3.1

赛博科技风、零依赖（纯原生 Node.js + HTML/CSS/SVG/Canvas）的真实网络测速终端。

## 核心特性

- **零第三方依赖**：后端仅使用 Node.js 内置模块（`http` / `fs` / `path` / `crypto`），无需 `npm install`，离线 VPS 也可秒级部署。
- **单文件打包防丢失**：`scripts/build.js` 将 CSS 与 JS 内联进 `public/index.html`，兼容反向代理与子路径转发。
- **三段式网络拓扑栏（Client → Edge → Server）**：
  - 优先识别代理/本机 **IPv4**、运营商（ISP）与归属地，并附带标注实际连接用的 IPv6；
  - 自动解析 Cloudflare `CF-Ray` 边缘节点城市并实测就近边缘延迟；
  - 清晰展示目标 VPS 节点与跨洲延迟差值。
- **12× 连续往返采样示波器（RTT Probe）**：实时逐根点亮 12 次 Ping 柱状条，统计最低 / 平均 / 最高延迟、抖动与丢包率。
- **真实多线程下载 & 高 BDP 并发上传测速**：
  - 4 线程流式不可压缩随机字节下载（`/api/download`），排除 TCP 慢启动预热；
  - 8 线程错峰 512KB 上传（`/api/upload`），全部字节经服务端真实确认（`{ received }`），适应跨洲高延迟链路；
  - 240° 霓虹发光 SVG 仪表盘 + Canvas 双色（下载/上传）实时波形图 + 本地历史测速记录。

## 项目结构

```text
.
├── server.js               # 零依赖 Node.js 后端（/api/ping, /api/info, /api/download, /api/upload）
├── package.json            # 项目清单（npm start / npm run build）
├── hyperspeed.service      # systemd 守护进程配置模板
├── public/
│   ├── index.html          # 已内联打包的生产单文件（可直接部署）
│   ├── index.src.html      # 前端 HTML 源码模板
│   ├── styles.css          # 赛博 HUD 样式源码
│   └── app.js              # 测速引擎与可视化逻辑源码
└── scripts/
    ├── build.js            # 将源码重新打包为 public/index.html
    └── deploy.sh           # Ubuntu/Debian VPS 一键部署并配置 systemd 自启脚本
```

## 快速恢复部署（新 VPS 实例）

### 方式 1：有公网权限的 VPS 直接克隆部署
```bash
git clone https://github.com/gdtohk/hyperspeed-telemetry.git ~/speedtest
cd ~/speedtest
bash scripts/deploy.sh
```

### 方式 2：无出站网络的免费 VPS（如 prepare.sh）
在本地电脑打包推送到新 VPS 并启动：
```bash
git clone https://github.com/gdtohk/hyperspeed-telemetry.git
tar -czf - -C hyperspeed-telemetry . | ssh -p 2222 <USER>@ssh.environment.sh "mkdir -p ~/speedtest && tar -xzf - -C ~/speedtest && bash ~/speedtest/scripts/deploy.sh"
```
然后在 `prepare.sh` 面板 **DNS** 中添加端口 **`3000`**（保持 `HTTPS` 开关关闭）即可通过公网访问。

### 本地开发与重新打包（Node.js VPS 版）
修改 `public/index.src.html`、`public/styles.css` 或 `public/app.js` 后执行：
```bash
npm run build
npm start
```
默认监听 `http://0.0.0.0:3000`（可通过环境变量 `PORT=8080 npm start` 修改端口）。

## Cloudflare Workers + PWA 手机应用版（v4.0）

位于 `cloudflare/` 目录，已绑定部署至 **`https://speed.hk01.one`**，支持 **iPhone (Safari)** 与 **Android (Chrome/Edge)** 一键安装为全屏独立 App（PWA）。

```bash
# 重新打包 Worker（将 HTML、manifest.json、sw.js 与 PNG 图标内联进 worker.js）
node cloudflare/build-worker.js

# 使用 Wrangler 部署
cd cloudflare && npx wrangler deploy
```
