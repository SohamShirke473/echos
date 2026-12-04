---
name: conversation-forms
description: Build forms for this project from conversation requirements, using its React Hook Form, Zod, ShadCN, and Next.js server-action conventions. Use for dialogs, pages, settings, onboarding, and CRUD forms.
---

# Project forms

Use the conversation for product requirements and this repository for implementation patterns.

1. Extract fields, required status, defaults, validation, presets, submit/cancel behavior, and success/error states from the full conversation. Don’t invent business rules; ask only when a missing decision materially affects behavior.
2. Inspect the related schema, action, UI primitives, and nearby code. Use `src/components/bot-dialog.tsx`, `src/lib/bot-input.ts`, and `src/actions/bot.ts` as examples, not as templates for unrelated fields.
3. For Shadcn, load the project `shadcn` skill, check `components.json` and installed components, consult the relevant component docs, and compose with the documented APIs. Use `FieldGroup` and `Field` for form layout, `data-invalid` on invalid fields, and `aria-invalid` on their controls. Add `FieldLabel`, `FieldDescription`, and `FieldError` where useful. Give each dialog an accessible title, and use component variants and semantic tokens.
4. Use React Hook Form with `zodResolver` and a shared Zod schema where appropriate. Infer types from the schema; validate again on the server. Use `Controller` for custom controls, not automatically for every native input.
5. Follow this project’s Next.js guidance in `AGENTS.md` and read the relevant installed docs before using Next APIs. For server actions, derive Clerk identity/authorization server-side; never trust submitted user IDs. Return safe, predictable errors and refresh affected data after success.
6. Make pending, validation, action-error, success, cancel, and reset behavior clear and accessible. Keep mobile dialogs usable. Presets should not alter unrelated fields. Use the `impeccable` skill when a visual reference is supplied.
7. Run focused lint/type checks and relevant tests/build. Keep changes scoped and report assumptions or checks not run.
