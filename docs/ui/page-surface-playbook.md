# Darpan Page Surface Playbook

Use this file as the shared contract reference before migrating or creating settings, static, and workflow pages in `darpan-ui`.

## Static surfaces

- Frame with `StaticPageFrame` and section blocks with `StaticPageSection`.
- Use `static-page-record-grid` for saved-record grids.
- Add `static-page-record-grid--fixed` only when the page needs a locked dashboard-style column count.
- Use `static-page-record-tile` for simple saved records.
- Use `static-page-list-tile`, `static-page-list-tile__title`, and `static-page-list-tile__meta` when the tile has secondary copy or metadata.
- Use `static-page-module-grid`, `static-page-module-tile`, and `static-page-module-tile--active` for in-surface navigation tiles.
- Use `static-page-summary-grid`, `static-page-summary-card`, and `static-page-summary-label` for read-only metadata cards.
- Use `static-page-list-toolbar` and `static-page-pager` for saved-list chrome instead of page-local toolbar classes.
- Use `static-page-action-tile` and `static-page-create-action` for primary create/open-workflow actions.
- Use `StaticEditableTitle` for editable item names on static detail pages. Keep the heading visually unchanged; the editable affordance is the text cursor, not input chrome.

## Workflow surfaces

- Frame workflow pages with `WorkflowPage`.
- Build steps with `WorkflowStepForm`.
- Default create-entry workflows to one question per step instead of full-form create screens.
- Keep the record name or identifier on the final create step unless the user explicitly asks for another order.
- Use `WorkflowShortcutChoiceCards` for stepped multiple-choice prompts that should present keyed `A / B / C` choices and advance immediately on click or shortcut-key selection.
- Do not invent page-local multiple-choice card variants when this keyed-choice workflow pattern fits the prompt.
- Use `workflow-form--compact` for dense settings flows.
- Add `workflow-form--edit-single-page` for edit screens that stay on one surface instead of stepping.
- Use `workflow-form-grid`, `workflow-form-grid--two`, and `workflow-form-grid--compact` before inventing page-local layout CSS.
- Use `workflow-form-textarea` and `workflow-form-textarea--single-row` before page-local textarea sizing.
- Default key, PEM, token, headers JSON, and similar settings textareas to `workflow-form-textarea--single-row` unless the user explicitly needs a taller field.
- Keep action buttons on shared `AppSaveAction` and `AppSelect`.

## Shared controls

- **Feature names are locked** (DAR-UI-184, Aditi 2026-12-10): Run (types Sync and Lifecycle; sub-feature **Routine**, the scheduled copy of a run) · Audit · Pulse · **Insight** (the tenant's own scheduled question). Visible text, mascot words, emails, chat cards, docs and CLI help say routine and insight; code ids, entities, services, route names and test ids keep `automation`/`query` (`ReconciliationAutomation`, `TenantQuery`, `reconciliation-automation*`). A NetSuite/SQL/GraphQL query is still a query. Guarded by `src/__tests__/featureNamesAreLocked.spec.ts`.
- Use `AppSelect` or `WorkflowSelect` for controlled select menus; do not fall back to native `<select>` on editable surfaces.
- Use `StaticEditableTitle` for inline title editing instead of page-local `contenteditable` handlers or bordered title inputs.
- Use `AppTableFrame` for editable table patterns and prefer shared table cell classes over scoped alignment fixes.
- Use `resolveRecordLabel()` for saved-record titles so pages stay resilient when descriptions are missing.
- **Edit buttons are icons, everywhere.** A control that edits, changes or renames something is the pencil `app-icon-action` (`<AppIcon name="edit" />`), never a text button reading "Edit", "Change", "Rename", "Change rules →" and the like. Its accessible name (`aria-label`, `title`) carries the words ("Change timezone", "Edit rules"). Where the same control adds when nothing exists, it is the plus icon (`plusIconPath`) with an "Add …" name. A fact cell or row that opens its own popup needs no edit control at all: the cell is the button (`StaticFactStrip`). Submit labels inside a workflow step ("Change" on a password step) are not edit buttons. `src/__tests__/editButtonsAreIcons.spec.ts` fails on a text edit button.
- **Icons are named, never drawn.** A page writes `<AppIcon name="settings" />`; `src/lib/icons.ts` holds each drawing once (its box, fill or stroke, weight and extra parts, such as the gear's hub). A new icon is a new entry there, in the design system's two families: filled on a 20-unit box, or stroked on a 20- or 24-unit box. One drawing per meaning. Guarded by `src/__tests__/iconsAreAppIcon.spec.ts` (DAR-UI-158).
- Every settings or record page opens with `StaticRecordTitle` (the name, caret-only in place, optional bare toggle) and `StaticFactStrip`.
- **An action the role can't take is disabled, never removed** (DAR-UI-173, Aditi 2026-12-03). A role flag (`canRunActiveTenantReconciliation`, `canEditTenantSettings`, `canManageConnections`, `canScheduleQueries`, `canManageApiKeys`, `canManageConfigSharing`, a page's `canEdit`) goes in `:disabled`, never in `v-if`/`v-show` on the action. The control carries `data-needs="run|edit|tenant-admin"`, the access it asks for, so the mascot can say what is missing; the page adds no words. A navigating action is `AppActionLink` with `:disabled` and `needs` (an anchor with no href while disabled). Disabled controls keep the pointer (`cursor: not-allowed`, no `pointer-events: none`) so hover still reaches the mascot. A role flag may still hide a whole section or an editor that only exists once editing has started, when its entry action is the disabled one; and conditions that are not the role (loading, nothing picked, already fixed) keep their own `v-if`.

## Reads

- **Lists and records read through the cache.** A page, composable or loader that shows a list or a record reads with `cachedRead` (`src/lib/api/readCache.ts`, DAR-UI-051): the copy from the last visit draws at once, then the fresh answer replaces it. A settings list passes `cacheKey` to `useSettingsPagedList`. Name the read once in `src/lib/api/queries.ts` (its key names the call and every parameter) and add the route to `src/router/dataPrefetch.ts`, so hovering a link warms it.
- The cache is per tab and cleared on every write, tenant switch, sign-in and sign-out, so nothing a user changed shows in its old form. Never keep a secret in it: `queries.chatSpaceNames` drops each space's webhook URL; the page that edits a space reads the full list live.
- Fresh-only reads, and nothing else: sign-in, create and edit wizards and forms (a fresh answer would undo typing; seed a draft with `readQueryOnce`), a poller after its first draw, and a live run's state. Each is listed with its reason in `src/__tests__/pageReadsAreCached.spec.ts`, which fails a file that reads without the cache (DAR-UI-170).

## Motion

Motion confirms, it never decorates. It may carry border, background, opacity, and scale or blur within 3% (`--motion-enter-scale`, `--motion-press-scale`, never below 0.97). Use the tokens in `src/style.css` (`--motion-*`, `--ease-*`), not literal durations or easings.

- **Entrances** ease out (`--ease-out`, `--motion-base`). Nothing appears from nothing: start at `--motion-enter-scale` with opacity 0.
- **Exits** run ~20% shorter than their entrance (`--motion-exit`).
- **On-screen moves** (a reserve opening, a column resizing) ease in-out (`--ease-in-out`).
- **Popovers and help plates** scale from the side of their trigger (`transform-origin` toward it). Edit popups are modals and stay centred.
- **Press feedback** is `scale(var(--motion-press-scale))` on `:active` for `app-icon-action--large` only, over `--motion-press`.
- **Success pulses once.** A success message scales to `--motion-pulse-scale` (1.03) and back over `--motion-pulse` as it appears; `.success-copy` carries it (`@keyframes motion-pulse`). One pulse, never a loop.
- **Icon swaps crossfade.** When one icon replaces another (a tick appearing, copy → check), the incoming icon starts at opacity 0, `--motion-enter-scale` and `blur(var(--motion-swap-blur))` and settles over `--motion-fast`; the outgoing one runs the reverse. The table checkbox tick (`.app-table__checkbox::after`) is the reference.
- **Held means no tween.** While something is dragged or held, its transition is `none`; it follows the pointer exactly.
- **Always instant:** the Cmd+K palette, text-input focus, keyboard-triggered actions, and select menus.
- **No bounce, stretch, arcs, stagger, rubber-banding, or hover lifts** (`translateY` on hover). The mascot is the one exception, the way `--mascot-rust` is the one hue.
- **The winter village's snow and its windy snowman are the one decoration that moves** (DAR-UI-179, Aditi 2026-12-07). From 15 December to 20 February (Aditi 2026-12-08), snow falls behind the page, and once a loop a gust from the left drops the left snowman's hat in the snow and he hops over, puts it back on and hops home, ending exactly where he started (Aditi 2026-12-08): transform and opacity only, a fixed set of flakes, the snowman still with his hat on under `prefers-reduced-motion`, all of it gone in print. It is a season's backdrop, not a state change, so nothing else may borrow it; `WinterVillage.vue` sits beside `DarpanMascot.vue` in the motion guard's exemptions.
- **Occasions join it, on their days only** (DAR-UI-182, Aditi 2026-12-08). `src/lib/occasions.ts` is the one calendar: New Year fireworks in the gutters (28 Dec – 3 Jan), the Sankranti kite play along the bottom (13–15 Jan), and the New Year welcome, confetti over the page for 4 s once per person on their first visit of 1–15 January (remembered on the account, never replayed). Scenes stay in the gutters and the strip, never mid-page; sky pieces need a 120 px gutter and phones get no scene. One show at a time: while a scene or the confetti plays, the snowman stands in his first frame with his hat on (`villageShow.ts`); the snow keeps falling. Under `prefers-reduced-motion` each holds one still frame and the confetti does not fall (Tara still says the greeting). `VillageFireworks.vue`, `VillageKitePlay.vue` and `NewYearWelcome.vue` share the village's exemption; nothing else may borrow it.
- **Tokens only.** No literal duration or curve (`160ms ease`) in any `transition` or `animation`; `src/__tests__/motionUsesTokens.spec.ts` sweeps `src/**/*.{css,vue}` and lists its few exceptions with reasons.
- `prefers-reduced-motion` collapses all of it (global rule at the end of `src/style.css`).

## Audit finding card

The finding detail (`AuditColumns.vue`, built from `src/lib/auditReport.ts` over the backend's `AuditReportAssembler.recordFacts`) follows one contract, so no finding reads emptier or stranger than another (DAR-BE-372, Aditi 2026-11-26).

1. **Only the compared systems.** The card speaks of the systems its check compares (`check.systems`: the systems its label names, else its statement, else its automation's sources), whether or not the check ran today. A HotWax-to-NetSuite finding never shows Shopify; a one-system check has one cell.
2. **Basics come from the read.** Each compared system's status, the amount and the day are filled from any field the check's read carries, including another system's word carried on a row (`omsItemStatusId` on a NetSuite line is HotWax's status). Every status, amount or date field a read gives is placed in `AuditReportAssembler.CARD_FIELDS`; `FindingCardRulesTests` fails on one that is not.
3. **Same rows per kind.** Order: Customer, Sales channel, Ship method. Return: Customer, Sales channel, Channel. Exchange: Customer, Sales channel, Warranty ID. Then anything else known (deposits).
4. **Reference ids.** The order name and the HotWax order id, the ids every system carries; no per-system id cards.
5. **Name records by their business id.** The headline and "Stuck on" name a line by its HotWax item (or the item its own headline names), an order by its name; never the finding id.
6. **No filler.** No "No status read", no "Other system", no dashed boxes for missing data.
7. **Missing is said.** A compared system that holds no record of it reads "Missing", never a dash. A dash is left only where a held record's read gave nothing, which rule 2 exists to prevent.

## Migration rules

- Split settings pages into static saved-record surfaces and workflow create/edit surfaces when the page is doing both jobs.
- Prefer adding a shared utility to `src/style.css` over a new page-local scoped style block when the pattern is likely to recur.
- If a page needs custom CSS, prove why the pattern is not reusable before keeping it local.
- Preserve route behavior and workflow-origin state when static pages launch workflows.
- Keep backend UI untouched; custom page behavior belongs in `darpan-ui`.

## Validation

- Add or update page tests that assert the shared contract classes are used.
- Run `npx vitest run <path>` for the touched pages/components first.
- Run `npm run check` (lint + type-check + vitest with coverage) before handoff.
- From the wrapper root, run `./plugins/darpan-workflows/scripts/check_repo_boundary.sh`.
- From the wrapper root, run `./plugins/darpan-workflows/scripts/run_ui_checks.sh`.
