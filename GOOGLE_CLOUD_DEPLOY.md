# ICMF 美股事件投研与主动预警工作台 v4.0（Google 全栈版）部署与使用手册

本工程已将原**线上版 `icmf-calendar` v3.3（B 方案浅色大屏七列月历 + 5 星独立色框 + 事件扫描器）**与原**本机版 `market-workbench`（292 项美股常规盘五因子温度重算引擎）**合二为一，并新增：
1. **《盘前简报》（`#briefing`）**：聚合市场环境温度、8 大板块轮动、圣路易斯联储 **FRED 10 大官方宏观实值/前值/边际变化**、未来 72 小时高星排期（含个股温度过热/冰冻交叉风控）、近 14 天 SEC `8-K` / 国会法案 / BIS 规则增量与股票池显著温度异动。
2. **多通道幂等预警推送中心（`#push`）**：内置 **Google Chat Space 富文本卡片**、**企业微信群机器人（同步个人微信）**、**PushPlus（个人微信服务号）**、**Server酱** 四大通道，带 SQLite 幂等去重账本（同一事件同一状态绝不重复刷屏）。
3. **Google Gemini 双层智能研判**：支持填入 `GEMINI_API_KEY`（4 星常规扫描调用 `gemini-2.5-flash`，5 星核心重磅与盘前简报调用 `gemini-2.5-pro`，可选开启 Google Search Grounding 联网核查）；未填密钥时自动降级为内置 **ICMF 确定性规则 + 个股温度交叉引擎**，零密钥开箱即用。
4. **完全脱离旧 `.openai` / Cloudflare D1 锁定**：使用 Node.js 22 原生 `node:sqlite`（WAL 持久化）与标准 HTTP 服务，原生支持 Google Cloud Run 与 Cloud IAP 身份识别。

---

## 一、本地或云主机直接启动

要求：Node.js `>= 22.5`（内置 `node:sqlite`）与 `pnpm`。

```bash
pnpm install --frozen-lockfile
pnpm test          # 运行 2,170+ 项日历/规则/温度/推送幂等回归测试
pnpm build         # 构建前端静态资源至 out/
pnpm start         # 启动全栈服务（默认监听 http://0.0.0.0:3017）
```

独立命令行巡检（适合系统 `crontab` 或定时触发器调用）：

```bash
pnpm patrol                       # 执行全源巡检并向已配置通道去重推送新 4/5 星预警
pnpm patrol -- --refresh-temp     # 巡检同时同步重点股票池最新美股常规盘温度
pnpm briefing                     # 生成并向已配置通道推送今日《盘前简报》
```

---

## 二、一键部署到 Google Cloud Run + Cloud Scheduler（7×24 无人值守盯盘）

工程根目录已附带生产级 `Dockerfile` 与一键部署脚本 `deploy-cloud-run.sh`（通过 Cloud Storage FUSE 挂载 `/data` 持久化 SQLite，按量计费，`max-instances=1` 避免并发写锁，个人规模几乎在 GCP 免费额度内）：

```bash
chmod +x deploy-cloud-run.sh
export GCP_PROJECT_ID="你的-google-cloud-项目ID"
export ICMF_PATROL_TOKEN="$(openssl rand -hex 24)"

# 可选：直接通过环境变量注入密钥（也可部署后在网页「推送配置」中填写保存）
export GOOGLE_CHAT_WEBHOOK_URL="https://chat.googleapis.com/v1/spaces/..."
export WECOM_WEBHOOK_URL="https://qyapi.weixin.qq.com/cgi-bin/webhook/send?key=..."
export GEMINI_API_KEY="AIzaSy..."

./deploy-cloud-run.sh
```

脚本会自动创建两个按美东时区（`America/New_York`，自动处理夏令时/冬令时）运行的 **Cloud Scheduler** 任务：
- **`icmf-workbench-patrol-15m`**：美股周一至周五每 15 分钟自动扫描 SEC EDGAR（16 家美股科技/医药龙头异常 `8-K`）、参众两院听证、GovInfo 法案、BIS 芯片规则与 FRED 宏观，发现新 4/5 星事件即刻推送到 Google Chat 与微信；
- **`icmf-workbench-premarket-briefing`**：美股每个交易日盘前 **08:35 ET** 自动汇总并推送《ICMF 美股盘前简报》。

---

## 三、Google Chat 与微信接收配置指南

1. **Google Chat**：打开目标 Google Chat Space（聊天室） $\rightarrow$ 点击顶部聊天室名称 $\rightarrow$ **应用和集成 (Apps & integrations)** $\rightarrow$ **添加 Webhook** $\rightarrow$ 复制 URL 填入工作台顶部「推送配置」。
2. **个人微信（推荐方案 A：企业微信插件同步）**：注册免费企业微信并建一个只有你自己的群 $\rightarrow$ 添加「群机器人」复制 Webhook URL；在企业微信「我 $\rightarrow$ 设置 $\rightarrow$ 微信插件」用个人微信扫码关注后，所有美股预警卡片都会直接在你的**个人微信**实时弹窗，免费且无条数限制。
3. **个人微信（免装企业微信方案 B：PushPlus / Server酱）**：微信扫码登录 `pushplus.plus` 或 `sct.ftqq.com` 关注服务号，复制 Token / SendKey 填入「推送配置」即可。
