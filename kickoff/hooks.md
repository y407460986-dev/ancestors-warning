# Hooks — create them in Kiro

How to use (中文说明): Kiro 面板里找到 **Agent Hooks** → 点 **+** → 选 **Ask Kiro to create a hook** → 把下面每条英文描述粘贴进去，Kiro 会自动生成 `.kiro/hooks/` 里的配置文件。建议在 **第 3 天**（开始写核心逻辑时）一次性建好前 4 个，第 5 个在准备提交前建。

---

1. **Core tests on save**
   > When I save any file under `src/core/`, run `npm test -- --run src/core` and show me the result. If a property-based test fails, show the shrunk failing example.

2. **Medical language check**
   > When I save any file under `src/content/` or `src/ui/`, review all user-facing text in that file against `.kiro/steering/medical-safety.md`. Point out any diagnostic wording ("you have", "you will get", risk percentages, "diagnosis") or missing "ask your doctor" framing, and propose a fix. Do not change files without asking.

3. **Glossary validation**
   > When `src/data/archaic-terms.json` is saved, run `npm run validate:glossary`. It must fail if any entry is missing a source, a modernMeaning, or a heritability class.

4. **Rule citation check**
   > When any file under `src/core/rules/` is saved, check that every rule exports a `citation` with title, organization, year, url and section, and that the age thresholds in code match the numbers written in the rule's citation notes. Report mismatches.

5. **Repo hygiene before submission** (create on Day 13)
   > When the agent finishes a task, check that `.kiro/` is not listed in `.gitignore`, that a LICENSE file exists at the repo root, that no file contains strings that look like API keys or secrets, and that no code under src/ sends user data or images over the network. Report any problem.
