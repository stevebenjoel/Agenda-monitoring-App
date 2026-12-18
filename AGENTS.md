# Keep help current

For every new feature or user-visible change, update the relevant FAQ question or answer and the matching documentation steps in `src/help.json` in the same change. Add a separate entry for each new task. Keep existing IDs stable so shared links continue to work. Both public pages render from this file.

Use the actual labels in the app, link to the feature, and describe permissions, availability and missing data where relevant. Check each changed topic at `/faq?topic=<id>` and `/documentation?topic=<id>`. Run `pnpm test:help`, then `pnpm build` and `pnpm test:public`. Review the accuracy of every affected entry even when automated checks pass.

GitHub checks changes in src, backend, research and data against the previous push or pull request base. New main navigation destinations need paired coverage. For a maintenance-only change with no effect on users, include a separate commit message line such as `Docs-impact: none — refactored the internal cache without changing behaviour` in each relevant commit. Never use this exception for a new feature.
