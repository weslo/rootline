# Rootline: notes for coding agents

Read [CONTRIBUTING.md](CONTRIBUTING.md) first: layout, commands, how the CLI and
the viewer build run.

- **This repository is public.** Never add real family data: no real names,
  places, dates, documents or photos in code, tests, docs, commit messages or
  issues. Use the invented Ashdown family in `examples/demo-family/`.
- Never commit `.private-terms` or quote its contents. If the pre-commit hook
  blocks a commit, remove the term. Don't work around the hook.
- A private family site may run beside this repository and use it through
  `link:../rootline`. Don't open its dev server or read its data for engine work;
  run `pnpm demo` (add `--port <n>` if 5173 is taken) and reproduce on the demo.
- Run `pnpm lint`, `pnpm typecheck` and `pnpm test` before committing. Make one commit per
  logical change.
- When a visual or interaction change lands, update the matching section of
  DESIGN.md (components, header, options, zoom, how to read). PRODUCT.md holds
  the audience and principles.
