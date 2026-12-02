# 墨简研习 · DocuLearn UI 工程改造与视觉复盘报告 (V3.3)

> **核心设计定位**：**方案 A（核心精读真做成书 + 其余功能页面克制学术布局）**。  
> 坚决摒弃“大圆角泛滥、贴图式复古、自我解说文案、SaaS 营销落地页套路”，将核心研读场景聚焦于真实物理书籍装帧体验，辅以严密克制的学术页面排版与真实后端出处校验。

---

## 1. 关键走查问题与代码重构明细

在本轮走查与修复中，团队针对用户指出的结构缺陷、视觉干扰、响应式缩放与数据一致性问题，落实了代码级重构：

### 1.1 首页书架卡片与排版修复 ([HomePortal.vue](file:///d:/studySpace/ai-directive/src/views/Home/HomePortal.vue))
- **修复卡片挤压与封面排版混乱**：
  - **根因排查**：`.case-card` 在 `<style scoped>` 中错误书写了 `flex-col: column;`（非标准 CSS 属性），导致浏览器忽略并回退至默认的横向 `flex-direction: row`，使左侧 `<StudyMaterialCover>` 封面被挤压在 20px 窄列内，封面英文竖排字母被切碎为 `M / C / E / M`。
  - **重构落实**：纠正为 `flex-direction: column; width: 100%; min-width: 0;`，封面组件恢复正常的上部横向展开，信息条目不再横向挤压。
- **标题长文本溢出防截断**：
  - **重构落实**：将标题样式的 `truncate`（单行截断导致部分标题顶右边缘或生硬截字）替换为 `line-clamp-2 leading-snug min-w-0`。如《现代操作系统 · 进程同步与死锁避免》与《计算机网络 · 传输层协议与流量控制》均能平滑折行为两行，完整展现且边距留白充裕。
- **背景降噪与对比度提升 ([DossierBackground.vue](file:///d:/studySpace/ai-directive/src/components/common/DossierBackground.vue))**：
  - **重构落实**：彻底移除 Layer 1 中带有 AI 生成人物在书房看书的实景照片（`scholarDarkBg` / `scholarLightBg`），背景回归纯净的书台桌色（`bg-theme-desk`）并叠加极低透明度胡桃木/橡木案台微纹理（Layer 2，暗夜透明度 0.14，白昼 0.07），书架卡片与标题文字的对比度显著提升，完全消除 AI 生成图的视觉味道。
- **文案去自解说**：
  - 将 Hero 原副标题“以真实书本装帧与双页对开精读为载体，解构讲义核心知识点……”替换为客观的学术文案：“收录高等数学与计算机核心讲义。支持考点逐段锚定原文、即时研答核验与掌握度长效追踪。”

### 1.2 答题页对开等高与双页脚对齐 ([StudyQuizWorkspace.vue](file:///d:/studySpace/ai-directive/src/components/study/StudyQuizWorkspace.vue), [GameView.vue](file:///d:/studySpace/ai-directive/src/views/GameView.vue))
- **页脚页码与页面等高物理真实性**：
  - **根因排查**：外层容器链路使用 `min-h-screen` 且缺少有界高度约束，使得左页长篇数学文本将容器高度向下撑开至 1200px+，导致左页 `· 18 ·` 被推到视口折线以下；而右页仅有一道考题，自然高度约为 550px，导致右页纸面在约 y=1060 提前结束并露出下方桌面底色，两页高度不平齐，破坏了物理开本书籍的整体感。
  - **重构落实**：
    1. 在 [App.vue](file:///d:/studySpace/ai-directive/src/App.vue) `<main>` 容器增加 `min-h-0`；
    2. 在 [GameView.vue](file:///d:/studySpace/ai-directive/src/views/GameView.vue) 外层固定视口高度：`h-[calc(100dvh-4rem)] overflow-hidden`；
    3. 在 `StudyQuizWorkspace.vue` 中，`.book-board` 声明 `h-full min-h-0 flex flex-col lg:flex-row items-stretch`；
    4. 左页 `.book-left-page` 与右页 `.book-right-page` 均设为 `w-full lg:w-1/2 flex-1 h-full min-h-0 flex flex-col justify-between overflow-hidden`；
    5. 中间正文 `.book-text-body` 限制为 `flex-1 min-h-0 overflow-y-auto`，两页页脚 `.book-page-footer` 采用 `flex-shrink: 0` 刚性锚定在各自纸张最底部。
  - **实测覆盖**：在常见 1080p/900p 视口以及 Windows 常见缩放（DPR 1.25 与 DPR 1.5）下，左页 `· 18 ·` 与右页 `· 19 ·` 始终在同一水平线上平齐展现，且两页纸张底部完全对齐，不再出现一方露出桌面底色的情况。

### 1.3 公式符号规范化与字母 o 智能纠偏 ([KaTeXFormula.vue](file:///d:/studySpace/ai-directive/src/components/common/KaTeXFormula.vue), [MaterialExtractWorkspace.vue](file:///d:/studySpace/ai-directive/src/components/studio/MaterialExtractWorkspace.vue))
- **不等式字母 o 误用校正**：
  - 检查并确认内置数学讲义与范本中关于局部保号性条件均已规范为数字 0：`$a > 0$`、`$0 < r < a$` 与 `$x_n > r > 0$`（ASCII 48）；
  - 在 [KaTeXFormula.vue](file:///d:/studySpace/ai-directive/src/components/common/KaTeXFormula.vue) 中增加了 `sanitizeMathExpression` 智能防呆过滤，自动纠正常见 OCR 扫描或手工录入时误将数字 0 打成英文字母 o 的情况；
  - 在工坊录入区增加 `normalizeAcademicMathText` 处理，并在源码编辑与排版预览之间保持一致。

### 1.4 掌握度数据严密性修正 ([MasteryAnalyticsWorkspace.vue](file:///d:/studySpace/ai-directive/src/components/analytics/MasteryAnalyticsWorkspace.vue))
- **正确率均值与统计数据对齐**：
  - 6 个核心考点的正确率分别为：96、65、72、92、60、84。
  - 原看板顶部硬编码为 `82.4%`，经实际算术验算 `(96 + 65 + 72 + 92 + 60 + 84) / 6 = 469 / 6 = 78.166...%`。
  - 重构为动态计算变量 `averageMastery = 78.2%`，与下方的柱状图分布以及“已掌握 3/6 处考点 (≥80%)”完全吻合，经得起计算器核验。

### 1.5 真实后端出处校验接口对接 ([server.ts](file:///d:/studySpace/ai-directive/server.ts), [src/api/academic.ts](file:///d:/studySpace/ai-directive/src/api/academic.ts))
- **脱离前端假溯源**：
  - 在 `server.ts` 中新增了 `POST /api/academic/verify-grounding` 真实后端端点；
  - 后端实现了基于 N-Gram 分词、Jaccard 词元包含率与最大连续字符匹配度的确定性学术溯源算法，并在配置了 `GEMINI_API_KEY` 时自动调用大模型进行上下文事实查证（Fact-checking / Grounding）；
  - 前端封装 `src/api/academic.ts`，用户在答题页点击“核验本题作答”时，触发真实的 HTTP POST 网络调用，返回真实的置信度评分与核验证据。

---

## 2. 全站色彩 Token 与规则边界澄清

| 主题模式 | 主色调与材质基调 | 唯一主操作强调色 | 印章与辅助标记规则 |
|:---|:---|:---|:---|
| **暗夜书斋 (Dark Scholar)** | 深沉黑胡桃木案台（`#0E0A08`）、暗牛皮纸张（`#1A140F`） | **暗金烫金**（`#D4A244`）用于“核验本题作答”主按键、右侧书签切口、柱状图达标高亮 | 朱砂红（`#8F2414`）在暗夜模式下**严格仅用于答对后的微缩“已掌握”印章**，不作常规按钮或卡片边框背景 |
| **白昼手稿 (Light Manuscript)** | 暖实木桌色（`#F3EBDD`）、象牙熟宣纸（`#FAF6EE`）、文字古墨深灰（`#1C160C`） | **朱砂红**（`#8F2414`），白昼本身以朱砂为主色，主按钮、书签带、当前高亮标签均采用朱砂色 | 遵循传统朱墨批注规范，朱砂实心为已掌握，浅底细框为未掌握 |

---

## 3. 核心代码落点与工程组件清单

| 功能场景 | 核心组件源码落点 | 关键职责与工程改造 |
|:---|:---|:---|
| **研习答题对开大书** | [StudyQuizWorkspace.vue](file:///d:/studySpace/ai-directive/src/components/study/StudyQuizWorkspace.vue) | 严格视口约束、左右双页脚首屏平齐（· 18 · / · 19 ·）、单选圆形指示器、接入真实后端出处核验 |
| **全屏舞台视口包裹** | [GameView.vue](file:///d:/studySpace/ai-directive/src/views/GameView.vue) | 声明 `h-[calc(100dvh-4rem)] overflow-hidden`，打通弹性盒高度传递链 |
| **讲义文库与书架** | [HomePortal.vue](file:///d:/studySpace/ai-directive/src/views/Home/HomePortal.vue) | 修复 `.case-card` 纵向 flex 属性、卡片标题 `line-clamp-2`、精简学术副标 |
| **书房环境桌面材质** | [DossierBackground.vue](file:///d:/studySpace/ai-directive/src/components/common/DossierBackground.vue) | 移除 AI 生成人物看书底图，纯桌色加低透明度木质微纹理 |
| **掌握度分析看板** | [MasteryAnalyticsWorkspace.vue](file:///d:/studySpace/ai-directive/src/components/analytics/MasteryAnalyticsWorkspace.vue) | 动态计算综合正确率 78.2%、单强调色深浅逻辑（达标实心/待攻坚空心虚线） |
| **讲义解析工坊** | [MaterialExtractWorkspace.vue](file:///d:/studySpace/ai-directive/src/components/studio/MaterialExtractWorkspace.vue) | 源码编辑与排版预览双模切换、§ 编号去重清洗、数学符号标准化 |
| **数学公式渲染与防呆**| [KaTeXFormula.vue](file:///d:/studySpace/ai-directive/src/components/common/KaTeXFormula.vue) | KaTeX 公式解析、自动纠正不等式中字母 o 为数字 0 |
| **真实出处校验后端** | [server.ts](file:///d:/studySpace/ai-directive/server.ts) | 暴露 `POST /api/academic/verify-grounding`，提供两端比对与大模型 Grounding 校验 |
| **前端校验 API 模块** | [src/api/academic.ts](file:///d:/studySpace/ai-directive/src/api/academic.ts) | 封装后端核验请求，支持离线自适配降级 |

---

## 4. 实景截图核验

以下为通过无头浏览器抓取的最新实景截图：

### 4.1 首页 · 研读书架与讲义文库
- **暗夜版**（无 AI 人物图、纯桌色微纹理、书架卡片完整未截断）：
  ![首页书架-暗夜](screenshots/01_home_library_dark.png)
- **白昼版**：
  ![首页书架-白昼](screenshots/01_home_library_light.png)
- **书架卡片展开流**：
  ![书架卡片流](screenshots/01_home_library_cards_scrolled.png)

### 4.2 研习答题对开大书与多 DPI 缩放验证
- **暗夜版**（左页 · 18 · 与右页 · 19 · 均在首屏底部且水平对齐，无漏出桌面色）：
  ![研习答题-暗夜](screenshots/03_study_quiz_dual_page.png)
- **白昼版**：
  ![研习答题-白昼](screenshots/03_study_quiz_light.png)
- **Windows 125% 缩放实测 (DPR 1.25)**：
  ![研习答题-DPR125](screenshots/03_study_quiz_dpr125.png)
- **Windows 150% 缩放实测 (DPR 1.50)**：
  ![研习答题-DPR150](screenshots/03_study_quiz_dpr150.png)

### 4.3 掌握度分析看板
- **改动验证**：综合考点掌握度准确显示为 78.2%（与 6 个考点数据吻合）；单强调色柱状图（达标实心、待攻坚空心虚线）：
  ![掌握度分析看板](screenshots/04_mastery_analytics.png)

### 4.4 资料解析工坊
- **改动验证**：[源码编辑] 与 [排版预览] 自由切换；§ 编号去重修复；公式不等式规范为数字 0：
  ![资料解析工坊](screenshots/05_material_extract_studio.png)

### 4.5 侧栏大纲与答题卡抽屉
- **答题卡抽屉**：
  ![答题卡抽屉](screenshots/06_answer_sheet_drawer.png)
- **考点大纲树**：
  ![考点树抽屉](screenshots/07_knowledge_tree_drawer.png)

---

## 5. 当前工程状态与已知待办清单

### 5.1 已完成项
- [x] 全站 Vue 3 + TypeScript 严格类型检查（`npm run lint` 0 报错通过）；
- [x] UI 样式防劣化规则守卫（`scripts/check-ui-style.ts` 0 告警通过）；
- [x] 生产打包验证（`npm run build` 成功生成产物）；
- [x] 首页书架卡片排版修复（CSS 纵向 flex 修正，长标题折行防溢出）；
- [x] 首页背景剔除 AI 生成读书人物图片，回归纯桌色与微木纹；
- [x] 答题页对开等高与双页脚页码对齐（覆盖标准视口及 DPR 1.25 / 1.5 缩放）；
- [x] 单选交互修正为圆形单选按钮，杜绝多选方框误导；
- [x] 掌握度看板数据修正为算术均值 78.2%，柱状图统一单强调色深浅逻辑；
- [x] 工坊公式及文本规范化，纠正不等式字母 o 为数字 0；
- [x] 实现并接入真实后端出处校验接口 `POST /api/academic/verify-grounding`。

### 5.2 已知待办项 (Backlog)
- [ ] **复杂格式长篇 PDF 原文解析**：
  - *现状*：当前工坊对用户上传文本进行了段落分块与考点提炼，但对于包含复杂排版、矢量图表与多栏排版的扫描版 PDF，仍依赖外部 OCR 或纯文本预处理；
  - *计划*：后续接入基于 Python 的多模态版面分析流水线（如 Marker 或 MinerU），提升复杂排版学术论文的解构能力。
- [ ] **多端移动端单页翻阅动效**：
  - *现状*：在 `< 1024px` 窄屏设备上，对开书自动折叠为垂直纵向流；
  - *计划*：在移动端增加手势翻页（Page Flip）动效，使小屏幕用户也能模拟单页精读翻书体验。
- [ ] **主观推导证明题评估**：
  - *现状*：目前核心题型为单选题与关键公式填空题；
  - *计划*：引入分步证明推导题的步骤图校验，利用大模型做多步骤逻辑推断打分。
