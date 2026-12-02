# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

A [Millennium](https://docs.steambrew.app) Steam-client plugin (`millennium.toml`, id `dev.readypc`). It started as a feasibility test (can Millennium's Lua backend run `resources/collect-specs.ps1` and receive its JSON?) and now also shows a ReadyPC compatibility score box on Steam store game pages. Windows only.

## Commands

- `bun install` — install deps (`@steambrew/starlight` is the build tool).
- `bun run build` — runs `starlight pack`; writes `dev.readypc.star` into Steam's `millennium\plugins` folder (`output_path = "auto"`).

- `npx starlight pack -o <existing-dir>` — build somewhere else (e.g. to check output without touching Steam); `npx starlight inspect <file.star>` lists the sections (Backend / Frontend / Webkit / Assets).

There are no tests or linters (`npx -p typescript tsc --noEmit -p .` typechecks). `webkit/score.ts` is pure and can be exercised with a throwaway script via `node_modules/.bin/bun`. Verification is otherwise manual: restart Steam fully, enable the plugin in Millennium settings, wait ~2 minutes, then read the plugin's Millennium log for the line starting `READYPC RESULT` (PASS / PASS, BUT INCOMPLETE / FAIL - step A / FAIL - step B — meanings are tabled in README.md). If you change result strings, keep README.md's table in sync.

## Architecture

- `frontend/index.tsx` does nothing visible, but must exist: Millennium only calls the backend's `on_frontend_loaded` after a frontend loads.
- `backend/main.lua` — `on_load` must call `millennium.ready()` quickly (Millennium expects it within seconds). The specs script runs from `on_frontend_loaded` instead, guarded by `has_run` because the Steam UI can reload (dxdiag can take over a minute).
- **Backend → page calls**: Millennium exposes *global* Lua functions annotated `---@ffi` (not fields of the table `main.lua` returns), called positionally as `backend.<name>(...)` from frontend/webkit code. starlight generates the `backend` typings into `.millennium/types/backend/index.d.ts` on build. `get_specs()` returns a JSON string, but the page may receive it already decoded as an object, so handle both.
- `backend/specs.lua` — caches the script's JSON in the plugin's Millennium config (`specs`, `specs_time`) and only reruns it when missing or older than 7 days, because `utils.exec` blocks the whole Lua backend while the script runs (calls from the page wait or fail during that time; the page retries every 15 s).
- `backend/spec_test.lua` — `run()` returns the JSON text or `false`, and logs the `READYPC RESULT` line. Two steps:
  - **A**: run a trivial `powershell.exe -Command` to prove process launch works.
  - **B**: read the script from the plugin package via `millennium.assets.read` (it is listed under `[assets]` in `millennium.toml`), write it to `%TEMP%\readypc-<uuid>.ps1`, run it with `-ExecutionPolicy RemoteSigned -File`, redirect stderr to a sibling `.err.txt`, delete both files, then validate the JSON keys (`cpu, gpus, ramGB, os, directX, disks, warnings`).
- `utils.exec` runs `cmd.exe /c <command>` and returns only stdout, so stderr is captured via a `2>` file redirect, and `< NUL` keeps PowerShell from waiting on input. Strip a UTF-8 BOM before decoding.
- JSON is decoded with cjson (`require("json")`); JSON `null` becomes `json.null`, not `nil`, so type checks (`type(x) == "table"` etc.) are used rather than nil checks.
- `webkit/index.ts` (`[webkit]` in `millennium.toml`) runs in Steam's store pages with raw DOM only (no React); its default export is the entry. On `store.steampowered.com/app/<id>` it inserts `#readypc_badge` under Steam's `#game_area_metascore` block (or at the top of `.rightcol.game_meta_data`). Requirements come from `/api/appdetails?appids=<id>&l=english` (English labels regardless of page language), falling back to the page's `.game_area_sys_req` lists.
- `webkit/score.ts` — pure scoring: RAM, VRAM (explicit VRAM wording first, else the smallest bare size on the Graphics line), free disk (largest drive), DirectX, Windows version/64-bit. Recommended met = 1, minimum only = 0.5 (1 if no recommended stated), else 0; unstated/unparsable requirements show ✓ (`notStated`) but are excluded from the score; video memory is unscored when all PC cards are built-in; and a stated requirement with an unknown PC value scores 0; CPU is estimated from the model name by `webkit/cpu.ts` (hand-picked weights, no benchmark data; unrecognised = unknown); GPU likewise by `webkit/gpu.ts`.
- `resources/collect-specs.ps1` is meant to be an **unchanged copy of the user's script** — don't edit it to make the test pass; adjust the Lua side instead. Each reading is wrapped in `Read-Safe` so failures become `null` plus a `warnings` entry. It shells out to `dxdiag /whql:off /x` (90 s timeout) and deletes the XML report, which contains the computer name.

## Type stubs

`.millennium/lsp/` holds generated type definitions for the Millennium Lua modules (`lua-types/`: `millennium`, `utils`, `logger`, `cjson`, …) and the TS `millennium` package (mapped in `tsconfig.json`). Check these for available APIs rather than guessing.

## Constraints from README

- The specs must never leave the PC. The only network request allowed is the store page asking Steam's own store API for requirements.
- Only remove files the plugin itself created.
