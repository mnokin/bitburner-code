# Copilot instructions

## Project overview

- This repository contains JavaScript Netscript scripts for automating the game Bitburner.
- Runtime scripts live under `src/` and are synchronized into Bitburner. Keep repository paths and in-game script paths consistent; an in-game path such as `/js/example.js` maps to `src/js/example.js`.
- The project uses `NetscriptDefinitions.d.ts` and `NetscriptGlobals.d.ts` for API types and editor/type-check support.

## Making changes

- Follow the existing structure and style of the surrounding scripts. Keep changes focused and avoid unrelated refactors or new dependencies.
- Netscript entry points should use `export async function main(ns)` and the JSDoc `/** @param {NS} ns */` annotation, consistent with neighboring files.
- Check the local Netscript definitions before using or changing Bitburner APIs. Preserve the correct API names, argument types, return-value handling, and in-game file paths.
- Validate script arguments and required game/API capabilities before performing operations. Report unmet prerequisites clearly using the script's existing reporting style.
- Persistent automation loops should yield with `await ns.sleep(...)`; avoid busy loops and unnecessary repeated API work.
- Preserve existing gameplay behavior, resource limits, safety checks, and user-facing output unless the task explicitly asks to change them.
- Keep user-facing messages and comments consistent with the language and conventions of the file being edited.

## Verification

- For JavaScript or Netscript changes, run `npx tsc --noEmit` from the repository root when available.
- If a change affects runtime behavior, inspect the relevant entry points and call sites and add focused tests only when the repository has an appropriate test setup.
- Do not claim runtime behavior was tested in Bitburner unless it was actually run there.
