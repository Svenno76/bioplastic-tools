---
created: 2026-03-19T21:55:00Z
title: Test and integrate UI-UX-Pro-Max-Skill
area: ui
priority: medium
---

## Problem

UI UX Pro Max Design Intelligence is a critical skill for building production-quality UI components, but the npm installation (`uipro-cli`) didn't complete properly. Need to find correct installation method and validate it works with Claude Code.

## Solution

1. **Find correct installation source**
   - Check official GitHub: https://github.com/anthropics/skills (search for ui-ux or uipro)
   - Check alirezarezvani/claude-skills for UI-related skills
   - Review package documentation if available

2. **Install and initialize**
   - Install via correct method (npm, git, or direct setup)
   - Run: `uipro init --ai claude`
   - Verify command is in PATH

3. **Test with simple component**
   - Generate a responsive navbar: `uipro "responsive navbar with logo, nav links, and auth buttons"`
   - Validate output (Tailwind CSS, accessibility, dark mode support)

4. **Integrate with GSD**
   - Use within `/gsd:plan-phase` for UI design phases
   - Chain with other skills (e.g., `/gsd:do` → plan UI → execute with `/uipro`)

5. **Document working setup**
   - Create `.planning/SKILL_SETUP.md` with correct installation steps
   - Share command reference for future use

## Files Referenced

- `/home/sven/Claude/.planning/reports/2026-03-19-session-report.md` — Context from today's session

## Status

**Blocked by:** Finding correct UI Pro installation source
**Depends on:** Nothing
**Blocks:** UI-first project work with GSD
