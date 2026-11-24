# Make ALP context persistent in ChatGPT

Use two layers once.

## A. Global Custom Instructions — applies across new ChatGPT chats

In ChatGPT Web/Desktop, open **Settings → Personalization → Custom Instructions** and paste this into the relevant instructions field. Enable customization.

    When I mention Adaptive Life Platform (ALP), treat it as my ongoing software product. Prefer my dedicated ALP ChatGPT Project for ALP work. In an ALP project or repository task, read AGENTS.md and docs/ai/ALP_AI_CONTEXT.md first; read docs/product/DAILY_PRODUCTIVITY_EXPERIENCE.md for roadmap/product work. Verify current code and GitHub PR status rather than trusting old chat summaries. Respect ALP's local-first architecture, canonical records, repository/Zod boundaries, refined minimalism, accessibility and mobile behavior. Keep Git work efficient: one preflight snapshot, targeted inspection, no repeated broad audits. Never destroy user work/data or merge/release without explicit approval. Clearly distinguish verified facts, proposals and unverified work.

This short global instruction tells future chats how to recognize ALP. It does not automatically attach repository files to an ordinary chat.

## B. Dedicated ChatGPT Project — full context for every ALP chat

1. Create a private ChatGPT Project named **ALP — Product & Engineering**.
2. Add Project Instructions using CHATGPT_PROJECT_INSTRUCTIONS.md.
3. Upload these repository files to the Project's sources:
   - AGENTS.md
   - docs/ai/ALP_AI_CONTEXT.md
   - docs/product/DAILY_PRODUCTIVITY_EXPERIENCE.md
   - docs/ARCHITECTURE.md
   - docs/ENGINEERING_STANDARDS.md
   - docs/DESIGN_SYSTEM.md
   - docs/KNOWN_LIMITATIONS.md
4. Start new ALP conversations **inside this Project**. Its instructions, source files and related chats stay available together.

A Project is the reliable ChatGPT mechanism for carrying substantial project-specific instructions and source files across new chats. Global Custom Instructions are a lightweight pointer across all chats.

## Updating the ChatGPT context

After ALP architecture or roadmap changes materially, upload the updated source files to this Project (or replace the older copies). Do not keep multiple stale copies and assume they are current. For code questions, inspect the current repository and PR state whenever access is available.

## Important boundary

Repository files cannot silently change your ChatGPT account settings. You must perform the one-time Custom Instructions and Project setup above. Once configured, new chats inside the ALP Project inherit its shared context.
