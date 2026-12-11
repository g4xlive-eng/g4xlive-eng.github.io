---
name: ICMF 机构周期日历
description: 区分在线日历、温度研究与观察复盘的浅色大字工作台
colors:
  canvas: "#f5f5f1"
  surface: "#fff"
  ink: "#182821"
  body: "#34443c"
  muted: "#455448"
  line: "#dce2dc"
  accent: "#155b48"
  accent-hover: "#0b4737"
  accent-soft: "#edf4ef"
  macro: "#2d5e96"
  institutional: "#19735c"
  derivatives: "#7457a1"
  corporate: "#926718"
  custom: "#9a4870"
  urgent: "#b63e43"
  planned: "#2f6293"
  event-ink: "#17212d"
  star: "#17212d"
  importance-5: "#f1aab6"
  importance-5-row: "#f5c7ce"
  importance-5-border: "#c64862"
  importance-4: "#f4c26c"
  importance-4-row: "#f8ddb0"
  importance-4-border: "#b27820"
  importance-3: "#a9cdf8"
  importance-3-row: "#cfe0f7"
  importance-3-border: "#3b75b4"
  importance-2: "#cfb2f1"
  importance-2-row: "#e2d2f5"
  importance-2-border: "#8660b5"
  importance-1: "#c2cedd"
  importance-1-row: "#dce3ec"
  importance-1-border: "#64748b"
  surface-subtle: "#f7f8f5"
  star-empty: "#455448"
typography:
  month-wide:
    fontFamily: "'Noto Sans SC Variable','Microsoft YaHei UI',sans-serif"
    fontSize: "calc(40px * var(--read-scale))"
    fontWeight: 650
    lineHeight: 1.25
    letterSpacing: "-.025em"
  event-wide:
    fontFamily: "'Noto Sans SC Variable','Microsoft YaHei UI',sans-serif"
    fontSize: "calc(20px * var(--read-scale))"
    fontWeight: 550
    lineHeight: 1.35
  body:
    fontFamily: "'Noto Sans SC Variable','Microsoft YaHei UI',sans-serif"
    fontSize: "18px"
    fontWeight: 400
    lineHeight: 1.65
  detail-body:
    fontFamily: "'Noto Sans SC Variable','Microsoft YaHei UI',sans-serif"
    fontSize: "calc(17px * var(--read-scale))"
    fontWeight: 400
    lineHeight: 1.85
  button:
    fontFamily: "'Noto Sans SC Variable','Microsoft YaHei UI',sans-serif"
    fontSize: "calc(15px * var(--read-scale))"
    fontWeight: 550
  label:
    fontFamily: "'Noto Sans SC Variable','Microsoft YaHei UI',sans-serif"
    fontSize: "calc(15px * var(--read-scale))"
    fontWeight: 500
  nav:
    fontFamily: "'Noto Sans SC Variable','Microsoft YaHei UI',sans-serif"
    fontSize: "calc(16px * var(--read-scale))"
    fontWeight: 450
    lineHeight: 1.5
rounded:
  event: "7px"
  control: "8px"
  panel: "12px"
spacing:
  event-gap: "5px"
  control-gap: "8px"
  key-gap: "12px"
  group: "24px"
  detail-inline: "32px"
components:
  button-primary:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.surface}"
    typography: "{typography.button}"
    rounded: "{rounded.control}"
  button-primary-hover:
    backgroundColor: "{colors.accent-hover}"
    textColor: "{colors.surface}"
  button-secondary:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.body}"
    rounded: "{rounded.control}"
  nav-active:
    backgroundColor: "{colors.accent-soft}"
    textColor: "{colors.accent}"
    rounded: "{rounded.control}"
  calendar:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.panel}"
  event:
    textColor: "{colors.event-ink}"
    rounded: "{rounded.event}"
---

# Design System: ICMF 机构周期日历

## Overview

本文件记录 2026-11-02 用户已选择的 B 方案及 ICMF 界面约束。它服务于重复扫描事件、核对日期、阅读证据的工作流程；采用浅色背景、深色正文和深绿色操作，按用户确认的 3440×1440、大字号与七列日历要求组织界面。

用户明确选择了 `icmf-design-options/b.html` 的 B 方案；配色以 `../icmf-design-options/b.css` 为参照：暖灰、白色、深绿与深墨字，强调研报式阅读与事件扫描。原有字体、阅读倍率及业务约束保留。现有事件、星级、评分、来源、未核验状态与研究记录仍由业务层管理。

B日历负责日期、事件与三阶段窗口；未来盘前简报负责重点事件、新闻、快讯和观点；温度研究保持价格状态与评分定义；复盘保留事前记录、发布结果及验证。四者通过公司代码、事件ID和来源联动，不把新闻全文塞入日格，也不用新闻热度替代温度评分。

本轮三个主模块均接入同一线上站点：`#calendar` 事件日历、`#temperature` 温度研究、`#review` 观察复盘。温度保留292项资产、8个板块和284项资产的历史温度序列，行情仍截至2026-10-02；复盘保留22份不可变归档，按T+1／T+3／T+5逐节点显示可验证指标与缺项。界面迁移不承诺实时行情，也不回填缺少的历史证据。

个人记录由按登录用户ID分区的D1保存，浏览器另留恢复副本。界面持续显示连接、同步、保存、离线和冲突状态；CAS修订控制及三方合并保留并发修改，冲突须显式选择。旧本机笔记通过研究备份导出／导入迁移，不假装跨来源自动读取。

**Key Characteristics:**

- B 方案：暖灰页面、白色工作面、深绿操作与深色文字
- 单一中文可变字体，字重区分层级
- 七列月历，财报双星独立次行
- 分类、重要性与时间紧迫度分别编码
- 三个主入口均在线，研究对象通过公司代码与事件ID联动
- 云端记录状态可辨，历史行情日期与证据缺项持续可见

实现依据：`src/app/semantic-theme.css` 为既有主题基线；B 方案覆盖层的具体实现随本轮 UI 同步更新；`src/app/font-face.css` 提供字体声明；`src/app/wide-calendar.css` 提供阅读倍率；月历与财报、指数组件样式保留各自结构。配色记录用户已选 B 方案；其余阅读与业务约束沿用既有实装基线，后续修改应同步更新本文与 sidecar。

## Colors

主操作使用深绿色；事件标题、说明、星数与重要性标签统一使用深色 `#17212d`。星级区别由有色小框的底色与边框表达，不再通过字体颜色分档。分类色、星级框色与状态色是不同语义。

### Primary

- **操作深绿**：`accent` 用于主按钮、链接、当前导航、今天标记与键盘焦点；悬停使用 `accent-hover`，浅绿底使用 `accent-soft`。

### Secondary

- **宏观蓝、机构绿、衍生品紫、公司金、自定义玫红**：分别对应事件分类的小色点、短标签及弱底色。分类色不传递给事件标题；事件标题使用统一深色。
- **紧迫红**：仅用于临近事件与相关状态；近期使用金色，事后验证使用机构绿，计划状态使用独立计划蓝。
- **重要性小框**：5星核心用粉红框、4星重点用橙框、3星常规用蓝框、2星辅助用紫框、1星背景用灰蓝框。每条日历事件按统一研究分档使用实底小卡片；市场／行业双星各自置于对应等级的小框中。框内与框外的事件文字统一使用深色 `#17212d`，不再为不同星级更换字体颜色。`star` 为统一深色星字的兼容别名，`importance-N` 为该等级小框底色，`importance-N-row` 为事件行底色，`importance-N-border` 为边框色。

| 星级 | 事件行底色 | 星级小框底色 | 边框色 | 统一文字 |
| --- | --- | --- | --- | --- |
| 5星 · 核心 | `#f5c7ce` | `#f1aab6` | `#c64862` | `#17212d` |
| 4星 · 重点 | `#f8ddb0` | `#f4c26c` | `#b27820` | `#17212d` |
| 3星 · 常规 | `#cfe0f7` | `#a9cdf8` | `#3b75b4` | `#17212d` |
| 2星 · 辅助 | `#e2d2f5` | `#cfb2f1` | `#8660b5` | `#17212d` |
| 1星 · 背景 | `#dce3ec` | `#c2cedd` | `#64748b` | `#17212d` |
- **重要性口径**：公司双星分别保留，统一排序和筛选取两者较高值；不把分档颜色或星数转换为温度、风险或方向结论。统一深色字对各等级事件行底色的对比度为10.79–12.57:1，对星级小框底色为8.64–10.19:1，均高于4.5:1；最低为5星粉红小框的约8.64:1。

### Neutral

- **页面暖灰**：`canvas` 为应用背景，`surface` 为白色工作面。
- **内层浅灰**：`surface-subtle` 对应本项目的 `--ui-inner`，用于星期栏、次要容器和悬停。
- **深墨、正文灰、辅助深灰**：分别对应 `ink`、`body`、`muted`；辅助文字使用 `#455448`，通过字重与排版而非浅色降低层级。`line` 组织网格与内容分隔。

**The Semantic Separation Rule.** 分类色点、重要性星级和紧迫度进度条各自承载一种信息，不相互替代。

## Typography

同一族 **Noto Sans SC Variable** 承担标题、正文、按钮、日期和数据。字体由 Fontsource 5.3.1 的本地 WOFF2 资源提供，通过 Unicode 范围按需载入，`font-display:swap`；字体声明支持可变字重 100–900。中文备用字体为 Microsoft YaHei UI。

- **年月**：宽屏使用 `month-wide`；普通桌面为 `36px × read-scale`，窄屏为 30px。
- **事件**：宽屏使用 `event-wide`；普通桌面为 `17px × read-scale`。重点依靠位置与中等字重，不把全部文字加粗。
- **正文**：使用 `body`；详情段落使用 `detail-body`，较宽行距用于证据与观察条件。
- **导航**：未选项字重 450，选中项 600。标题通常 650；公司模块的部分既有标题与品牌仍使用 700。
- **财报双星**：独立次行，字重 450；宽屏为 `14px × read-scale`，避免挤占事件标题。
- **数据**：日期、时间和指标使用 `font-variant-numeric:tabular-nums`，字体保持一致。

阅读倍率为标准 1、大字 1.1、特大 1.25，默认大字；宽屏默认事件标题为 22px。700px 及以下月格采用简写，完整内容在当日日程及详情中阅读；窄屏详情正文为 17px。

**The Type Role Rule.** 先用字号、字重与间距表达信息层级，再使用颜色表达操作或状态。

## Layout

B 方案日历主视图采用顶部导航、七列月历与右侧常驻证据阅读区；窄屏将阅读区移至下方。既有非日历页面可保留侧栏与内容区，侧栏宽 264px；701–1150px 范围收至 224px。日历工作面填满可用宽度，普通桌面水平留白 36px，2400px 及以上为 40px。标题、月份切换、视图与筛选先于分类图例和月历。

月历保持七列；每周行可随真实事件内容增高，不再把所有日期格强制为 240px。普通桌面基础周高为 `156px × read-scale`，月网格同时使用视口剩余高度。日期头紧凑，普通桌面日期为 `28px × read-scale`，宽屏为 `30px × read-scale`。

700px 及以下侧栏由菜单打开，主内容取消左边距；月历仍为七列，基础周高 123px，日期 20px，事件简写 11px。详情在窄屏使用底部阅读面；桌面详情宽度为 `min(760px, 100vw - 24px)`。

## Elevation & Depth

常驻工作面以白色、浅灰和细分隔组织层次；月历、事件节点与研究容器取消装饰性阴影。浮层才使用有方向的软阴影：

- **筛选面板**：`0 12px 32px #1828211a`。
- **事件详情**：`-12px 0 42px #1828211a`。
- **遮罩**：`#18282140`，本轮取消背景模糊。

按钮沿用背景色约 150ms 的状态过渡；交互不依靠位移动画说明信息。键盘焦点是 3px 操作深绿轮廓，外偏移 3px；输入光标及选中文本也使用主题色。

## Shapes

事件节点使用小圆角，操作控件使用中等圆角，主要工作面使用面板圆角；具体值由 frontmatter 的 `rounded` 记录。分类标记为小圆点；进度条是细横条。选择日期使用细轮廓与弱底色，不增加粗侧边条。

## Components

### Buttons

主按钮深绿底白字；次按钮白底深字、细边框。常规按钮最小高度 40px，月份控件为 42px。悬停采用对应操作色；禁用项使用可读灰字和浅灰底，保持不透明，不沿用白色主按钮文字。

### Inputs / Fields

白底、正文色、细边框，字体继承同一字体族；占位文本使用辅助色。聚焦变为操作深绿边框，并保留可见键盘焦点。月份输入、筛选、事件表单的原有语义与校验保持不变。

### Navigation

按工作流分组。普通项使用正文色和字重 450；当前项使用操作深绿、浅绿底和字重 600。桌面保持完整标签；手机通过菜单显示同一组入口。

### Chips / Labels

分类标签以短文字和分类色表达语义；状态标签区分紧迫、计划与验证。星级标签采用不同颜色的实底小框、细边框与统一深色文字；标签是辅助信息，不替代事件标题和原始日期。

### Cards / Containers

主要容器为白色平面、细边界及面板圆角。详情中的财报证据改用上下分隔和内部留白，双评分列保持无嵌套卡片，段落使用深色正文。

### Calendar Event

普通事件用有色小卡片、统一深色标题、星级框、分类圆点和独立紧迫条组成；财报节点将“市场 / 行业”星级放在第二行的两个独立小框中。每条日历事件的卡片底色按统一研究分档决定，两个星级框分别按各自星数决定颜色；本月重点、日历列表、当天日程、事件详情和复盘记录延续“彩色框、深色字”的规则。一般标题最多两行，财报标题一行；完整内容由可点击详情提供。观察窗口使用虚线，选中状态增加轮廓但不清除星级底色。

### Online Research

事件日历、温度研究、观察复盘共用B方案导航、浅底深字、阅读倍率与焦点样式。温度界面先显示行情截至日、覆盖和缺项，再提供资产／板块筛选、历史序列与个股证据；复盘先显示归档覆盖，再提供事件与日期筛选、T+1／T+3／T+5表、缺项来源与同事件记录。两者不借用事件星级替代其指标。

### Research Records

记录状态应明确区分“浏览器暂存”与“已保存云端”。D1按登录用户ID隔离个人记录，浏览器保留恢复副本；CAS修订与冲突双方选择作为可理解的同步操作呈现。旧本机工作区使用现有研究备份导出／导入，导入前保留检查点；不在前端声称已自动读取另一来源的浏览器数据。

## Do's and Don'ts

### Do:

- Do 使用深色标题、正文与辅助字，并用字重、间距和位置区分信息层级，不用浅色字体削弱可读性。
- Do 保持星级表示重要性、进度条表示时间紧迫度；分类使用独立色点。
- Do 保留七列月历结构、日期选择、事件详情和可见键盘焦点。
- Do 使用同一字体与等宽数字显示日期、时间和指标。
- Do 为1至5星保留不同颜色的小框及星数／短标签；标题、说明、星字均用统一深色，持续区分市场／行业双星、温度和时间紧迫度。
- Do 为云端同步、离线保留与冲突选择提供明确状态，并显示历史行情的真实日期。

### Don't:

- Don't 用彩色字体代替星级小框，或把分类色当作紧迫等级。
- Don't 用额外的粗侧边条和多层阴影替代清楚的文字层级。
- Don't 因为外观变化改写评分、事件事实、数据日期或个人记录。

宽屏阅读核验：3440×1440 大字模式的事件标题22px，时间／星级17.6px；事件行52px，218px周行保留三条完整事件。周末／跨月日期使用深灰#475569，禁用按钮用明确背景与深色文字代替整体透明化。
