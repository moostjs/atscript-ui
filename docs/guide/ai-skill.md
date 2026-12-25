---
description: Install the skills of Atscript UI, so that your coding agent knows how to build forms, tables and workflows with it.
---

# AI Skill

A skill is a short reference that a coding agent, such as Claude Code, Cursor or Codex, loads when it needs it. Atscript UI has five: an overview, forms, tables, workflows and styling. All of them cover Vue and React.

Run this in the folder of your project:

```bash
npx skills add moostjs/atscript-ui
```

The command asks which skills and which agents you want, and installs them. Restart the agent afterwards.

You do not have to call a skill. The agent loads it when your task is about a form, a table, a workflow or their look, and reads only the parts that this task needs.

[Atscript](https://atscript.dev/ai-skill), [Vunor](https://vunor.atscript.dev/resources/ai-skill), [Atscript DB](https://db.atscript.dev), [Moost](https://moost.org/#ai-agent-skill) and [Aooth](https://aooth.moost.org) have skills of their own.

For agents without skills there is the whole documentation as text: [llms.txt](https://ui.atscript.dev/llms.txt) lists the pages, and [llms-full.txt](https://ui.atscript.dev/llms-full.txt) has them in one file.
