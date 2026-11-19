# 「祖先的警告」Ancestors' Warning — Kiro 开工包

> 这个文件夹是给你（和 Kiro）用的开工材料。**代码必须在 Kiro 里写**（比赛规则），这里只提供方向、规矩和每一步该对 Kiro 说什么。

## 开工包里有什么

| 位置 | 是什么 | 给谁看 |
|---|---|---|
| `kickoff/project-brief.md` | 项目说明书：问题证据、范围、6 条规则、数据结构、演示和测试计划 | Kiro + 评委（英文） |
| `.kiro/steering/` | 6 份"规矩文件"：产品、技术栈、目录结构、**医疗安全**、**隐私**、视觉风格。Kiro 每次干活都会自动读 | Kiro（英文） |
| `kickoff/spec-prompts.md` | 7 段（+1 段可选）开 spec 用的英文提示词，按顺序粘贴给 Kiro | 你 → Kiro |
| `kickoff/hooks.md` | 5 个自动钩子的英文描述，粘贴给 Kiro 自动生成 | 你 → Kiro |
| `.kiro/settings/mcp.json` | PaddleOCR MCP 插件的配置（现在是关闭状态，第 2 天打开），开发时给 Kiro 当"参考答案"用 | Kiro |
| `kickoff/eval-labels-template.csv` | 20 张测试证明的"标准答案"表格模板 | 你 |

---

## 今天（11 月 19 日）就要做的 5 件事

1. **申请 4,000 Kiro 额度**（截止：北京时间 **12 月 2 日凌晨 4 点**，审核要 ~2 个工作日）——在 Devpost 比赛页找 "Credit Request Form"，填你的 Kiro 用户 ID 就行。
2. **确认你的 Vercel 账号能用**——网站就放这里。现在是**纯静态网站**：PaddleOCR 直接在用户浏览器里读证明，没有服务器，也**不需要 AWS 账号**。⚠️ 任何密码都不要发到聊天里，也不要写进代码。
3. **装好工具**：
   - Kiro（kiro.dev 下载），用它 **打开文件夹 `D:\kiroween`**
   - Node.js LTS（nodejs.org）
   - Git（git-scm.com）+ 注册 GitHub 账号
4. **给 Kiro 发第一条消息**（在 Kiro 聊天框粘贴，搭项目骨架，先不做功能）：
   ```
   Read all files in .kiro/steering and kickoff/project-brief.md. Scaffold the project exactly as tech.md and structure.md describe: Vite + React + TypeScript (strict) + Tailwind, Vitest + fast-check, Dexie, the folder structure, npm scripts (dev, test, build, validate:glossary, eval as placeholders), an MIT LICENSE, and a .gitignore that does NOT ignore .kiro. Initialize git. Do not build any features yet. Show me what you created.
   ```
5. 在 Kiro 里看一眼左边的 **Steering**，确认 6 份规矩文件都在。

---

## 15 天排期（北京时间）

| 日期 | 做什么 | 用到的 Kiro 功能 |
|---|---|---|
| 11/19 | 上面 5 件事 | Steering |
| 11/20 | 收集 20 张公开老死亡证明 + 填 `eval-labels-template.csv`（见下文）；装 uv 和 Python 3.12，打开 MCP | MCP |
| 11/21 | Spec 1 family-graph（需求→设计→任务）；建好 hooks 1–4 | Specs、Hooks |
| 11/22 | 实现 family-graph，跑属性测试 | 属性测试（Correctness） |
| 11/23 | Spec 2 risk-rules + 实现；**逐条核对指南出处** | Specs、Hooks |
| 11/24 | Spec 3 老病名词典，先录 ~80 个词，每个带出处 | Specs、Hooks |
| 11/25–26 | Spec 4 读证明：浏览器里跑 PaddleOCR（图片不离开电脑）+ 按表格上的印刷标签自动找栏目 + 画框重读，先拿 3 张证明试 | Specs、PaddleOCR MCP |
| 11/27 | Spec 5 确认界面 + 连家谱 | Specs |
| 11/28 | Spec 6 家族树 + 问医生清单 + 可打印的家庭记录页 | Specs、Steering |
| 11/29 | Spec 7 对比测试（几个 PaddleOCR 模型版本 + Python 参考版）出准确率；做虚构演示家族 | PaddleOCR MCP |
| 11/30 | 部署上线、打磨界面、无障碍检查 | — |
| 12/1 | 修 bug、建 hook 5、写 README | Hooks |
| 12/2 | 录视频（< 3 分钟，传 YouTube 公开） | — |
| 12/3 | 写英文作品说明 + "Kiro 怎么用的"说明 + 博客 + 社交帖 | — |
| 12/4 | 最终检查，**最好当天晚上就提交**（硬截止 12/5 早 6 点） | — |

每天的固定节奏：**开 spec → 在 Review 里提意见 → 批准 → 让 Kiro 按 tasks 一个个做 → 跑测试 → 提交 git。**

---

## 11/20：收集 20 张测试证明

- **哪里找**：
  - 密苏里州档案馆（死亡满 50 年的证明，按姓名/年份搜，点开就是原件扫描）：https://www.sos.mo.gov/archives/resources/birthdeath/
  - 维基共享资源：宾夕法尼亚、纽约等州的老死亡证明分类
- **怎么挑**：1910 年代、1930 年代、1950 年代各几张；字迹好认和难认的都要；最好有几张死因是老病名（dropsy、apoplexy、consumption…）。
- **怎么标**：每张证明在表格里填一行（死者姓名、死亡日期、年龄、出生地、父亲姓名、母亲婚前姓名、死因、次要死因、病程等），**按原文抄，看不清就写 [?]**，同时记下来源网址和版权情况。
- 存到 `eval/` 文件夹。

## 11/20：打开 MCP 插件

1. 装 uv（在 PowerShell 运行）：
   ```powershell
   powershell -ExecutionPolicy ByPass -c "irm https://astral.sh/uv/install.ps1 | iex"
   ```
2. 装 Python 3.12（PaddleOCR 还不支持你电脑上的 3.14）：
   ```powershell
   uv python install 3.12
   ```
3. 打开 `.kiro/settings/mcp.json`，把 paddleocr 插件的 `"disabled": true` 改成 `false`，保存。Kiro 会自动连接（第一次会下载 PaddleOCR 模型，需要几分钟）。

---

## 提交前检查清单（对照比赛规则）

- [ ] GitHub **公开**仓库，根目录有 MIT `LICENSE`，仓库首页 About 栏能看到许可证
- [ ] 根目录有 `/.kiro`（specs、hooks、steering 都在），**没有被 .gitignore 忽略**
- [ ] 一个能打开的网站链接（Vercel）
- [ ] 演示视频 **< 3 分钟**、YouTube 公开、拍到真实运行画面、没有未授权音乐
- [ ] 英文文字说明：功能、为什么做、怎么用
- [ ] 英文 "How we used Kiro" 说明：specs、hooks、steering、MCP、属性测试（规则里列了评委想看的点）
- [ ] 选类别 **Resurrection**
- [ ] 加分项：博客（必须写明是为 Kiroween 2026 写的，提交期内发布）、社交帖（**必须以 #KiroweenHackathon26 开头**）
- [ ] 所有材料英文

## 我（Claude）还能帮你做的

- 核对每条规则的指南出处和年龄门槛
- 帮你看 Kiro 生成的 requirements / design，指出问题
- 卡住时帮你排查报错
- 起草英文说明、"How we used Kiro"、博客、视频脚本（最后由你在 Kiro 和 Devpost 里定稿）
