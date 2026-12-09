# Gold Ledger v2.0 — Workspace Rules & Invariants

Always follow these rules when working on `Gold Ledger v2.0`:

## 1. Language & Communication
- Respond concisely in **Persian (Farsi)** unless asked otherwise, with clickable `file:///` markdown links for all referenced files.

## 2. Mandatory 4-File Version Bump Rule
- **Version Scheme:** Always use the **`v2.585.XX`** numbering scheme (zero-padded two-digit patch, starting from `2.585.01` → `2.585.02` → `2.585.03`, etc.).
- After any code change intended for release/commit, bump the version consistently in ALL 4 places:
1. `package.json` (`"version"`)
2. `vite.config.ts` (fallback string `pkg.version || '...'`)
3. `public/ledger/app.html` (all `?v=...` asset query strings — 16 occurrences)
4. `src/data/releaseNotes.json` (new Persian release entry at the top of the array)

## 3. Core Accounting & Data Invariants (NEVER Violate)
- **Rial Storage & Toman Rounding:** All monetary values (`irr`) are stored internally as integer Rials (`MAX_SAFE_MONEY_RIAL`). In Toman mode (`LEDGER_STATE.cur === 'irt'`), always round totals/amounts to multiples of 10 Rials via `roundMoneyByCurrency(...)` (zero 1–9 Rial dust).
- **Strict Gold vs. Silver Isolation:** Silver units (`ag`, `agb`, `agm`, group `'sv'`) MUST NEVER be included in `computeGoldWeightSummary` (750 gold). Silver uses its own independent `computeSilverWeightSummary` (999-equivalent).
- **Melted Gold Identity (`Eng + Lab`):** A melted gold lot is uniquely identified by `(شماره انگ + نام آزمایشگاه)` via `makeMeltedLotKey(st, lab)`. Lab name (`fl2` / `mg_lab_*`) is mandatory for melted gold receive/pay (except `pendAssay` temporary mode). Unassayed `pendAssay` pieces without Eng+Lab are excluded from ready-to-pay Safe stock and combination suggestions.
- **CSV Unit Precedence (`resolveCsvUnit`):** Exact matches in `LEDGER_STATE.units` must run before generic substring heuristics (`آبشده` / `متفرقه`) so silver (`ag`, `agm`) is never misclassified as gold (`g`, `gm`).
- **Settlement Date Lock (`p.lockTs`):** Enforce `getPersonLockError` across submit, edit, void, delete, date/note edit, lab purity adjustment, check clear/bounce, and both parties of transfers/two-sided trades.
- **Mobile & RTL:** Keep `#tabs` (7 tabs) using `repeat(7, minmax(0, 1fr))` with `min-width: 0`, `<LedgerFrame>` using `h-dvh`/`h-full`, partial DOM updates on search inputs (never `renderApp()` inside `oninput`), and `.safe-tabs, .safe-subnav, .subtabs` excluded from page-level touch swipe.

## 4. Test & Build Verification (Required Before Commit)
1. Syntax check all ledger scripts: `Get-ChildItem public\ledger\*.js | ForEach-Object { node --check $_.FullName }`
2. Run QA test suite: `npm test` (must pass 100% — baseline is 44/44 tests in `tests/ledger-qa.mjs`).
3. Type check: `npm run lint` (`tsc --noEmit`).
4. Production + PWA build: `npm run build`.
5. **Test Harness Gotchas (`tests/ledger-qa.mjs`):**
   - `T12` asserts `recvFormHtml.includes("toggleSubTransactionMode('tr')")`.
   - `T31` asserts Home DOM order `idxHc < idxRec < idxFin` (keep extra Home side cards inside `home-side` after `finQuickCard`).
   - Use `assert.equal(arr.length, 0)` instead of `deepStrictEqual([], [])` across Node `vm` realms.
   - Always pass `-c safe.directory="D:/Antigravity Projects/Gold Ledger v2.0"` to `git` commands inside the Windows sandbox, and run `git push` outside the sandbox with `$env:GCM_INTERACTIVE="never"; $env:GIT_TERMINAL_PROMPT="0"`.
