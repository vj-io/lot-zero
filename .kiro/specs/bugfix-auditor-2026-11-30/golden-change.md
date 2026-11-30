# Golden CSV change for a human: `fixtures/golden/scenario-0412.csv`

BFA-R7 · FX-9 · BFA-R1 · FX-R1.1 · requirements 3.12, 3.14

Agents must not edit, regenerate or bypass anything under `fixtures/golden/` (the `guard-golden-fixtures` hook enforces this). A human applies the change below.

## Why

BFA-R1 (FX-R1.1, FX-R1.2): the FDA sortable spreadsheet must list every input lot of an in-scope transformation, including inputs that are not themselves in the trace. In scenario 0412 two Garden Kit transformations at Hollow Creek Plant 1 mix TLC-ROM-0412 with lettuce and carrot lots from outside the trace:

| Event | Batch record | Out-of-trace input lots added |
|-------|--------------|-------------------------------|
| `ev-04274` | BR-HC-20261124-02 (2026-11-24T11:40-08:00) | TLC-CAR-2506 160 LB, TLC-GRL-8268 380 LB |
| `ev-04475` | BR-HC-20261125-02 (2026-11-25T11:30-08:00) | TLC-CAR-7073 160 LB, TLC-GRL-0990 340 LB |

The fixed `buildRows` emits these 4 `input` rows. The golden file was written by the old pipeline, so it lacks them.

## Expected FX-9 failure until the change is applied

`packages/export/src/golden.test.ts` (`FX-R1: fresh export equals fixtures/golden/scenario-0412.csv`) fails. Measured on the fixed code:

- golden: 79 lines = header + **78** data rows
- fresh export: 83 lines = header + **82** data rows
- the diff contains only 4 added lines; no existing line is removed or changed, and the order of the existing 78 rows is unchanged

## How the diff was produced

A temporary Vitest file in `packages/export/src/` ran `toCsv(buildRows(trace(buildGraph(generateSeed(412)), SCENARIO_TLC, 'both'), dataset))` and wrote the result to `$TMPDIR/lotzero-scenario-0412.fixed.csv`. It was then compared with `diff -u` against the golden file. The temporary test and the temp CSV were deleted afterwards. Nothing under `fixtures/golden/` was written; `git status fixtures/` is clean.

## Line endings and trailing newline

The golden file and the fresh export both use **CRLF** (`\r\n`) on every line, including the last, and both end with a single trailing `\r\n` (last bytes `...,csv,1\r\n`). Each inserted line must end in `\r\n` too. Use the patch file below rather than copying from this Markdown, because editors and Markdown renderers usually drop the `\r`.

## The 4 lines to insert (byte-for-byte, each followed by `\r\n`)

Line numbers refer to the current golden file (line 1 = header).

1. After line 8, before line 9:
   ```
   transform,TLC-CAR-2506,input,Shredded carrot,160,LB,2026-11-24T11:40:00-08:00,Hollow Creek Plant 1 (GLN 0999900000017),,,,Batch Record,BR-HC-20261124-02,,,whatsapp,0.93
   ```
   - line 8 (above): `transform,TLC-SRM-5268,output,Shredded Romaine 2 lb,62,CA,2026-11-24T10:20:00-08:00,...,BR-HC-20261124-01,,,csv,1`
   - line 9 (below): `transform,TLC-GDK-3089,output,Garden Kit 10 oz,108,CA,2026-11-24T11:40:00-08:00,...,BR-HC-20261124-02,,,whatsapp,0.93`

2. After line 9, before line 10:
   ```
   transform,TLC-GRL-8268,input,Green leaf lettuce,380,LB,2026-11-24T11:40:00-08:00,Hollow Creek Plant 1 (GLN 0999900000017),,,,Batch Record,BR-HC-20261124-02,,,whatsapp,0.93
   ```
   - line 9 (above): `transform,TLC-GDK-3089,output,Garden Kit 10 oz,108,CA,2026-11-24T11:40:00-08:00,...`
   - line 10 (below): `transform,TLC-ROM-0412,input,"Romaine, whole head",405,LB,2026-11-24T11:40:00-08:00,...`

3. After line 21, before line 22:
   ```
   transform,TLC-CAR-7073,input,Shredded carrot,160,LB,2026-11-25T11:30:00-08:00,Hollow Creek Plant 1 (GLN 0999900000017),,,,Batch Record,BR-HC-20261125-02,,,whatsapp,0.85
   ```
   - line 21 (above): `transform,TLC-SRM-0277,output,Shredded Romaine 2 lb,50,CA,2026-11-25T10:05:00-08:00,...,BR-HC-20261125-01,,,csv,1`
   - line 22 (below): `transform,TLC-GDK-0644,output,Garden Kit 10 oz,80,CA,2026-11-25T11:30:00-08:00,...,BR-HC-20261125-02,,,whatsapp,0.85`

4. After line 22, before line 23:
   ```
   transform,TLC-GRL-0990,input,Green leaf lettuce,340,LB,2026-11-25T11:30:00-08:00,Hollow Creek Plant 1 (GLN 0999900000017),,,,Batch Record,BR-HC-20261125-02,,,whatsapp,0.85
   ```
   - line 22 (above): `transform,TLC-GDK-0644,output,Garden Kit 10 oz,80,CA,2026-11-25T11:30:00-08:00,...`
   - line 23 (below): `transform,TLC-ROM-0412,input,"Romaine, whole head",200,LB,2026-11-25T11:30:00-08:00,...`

Within each transformation the rows sort by TLC (code-unit order) after event time, CTE and before event id, role and unit: CAR < GDK < GRL < ROM. Column 11 (TLC Source) is empty on all 4, as on every existing transform `input` row. Columns 16–17 (source, confidence) are copied from the event, as on the neighbouring rows.

## Patch

`golden-change.patch` in this directory holds the same diff with the CRLF line endings intact. `git apply --check -v` and `patch --dry-run -p1` both report it applies cleanly to the current golden file. Apply it from the repo root:

```
git apply .kiro/specs/bugfix-auditor-2026-11-30/golden-change.patch
# or: patch -p1 < .kiro/specs/bugfix-auditor-2026-11-30/golden-change.patch
```

For reading, the diff (shown with LF here; the `.patch` file has CRLF on every content line):

```diff
--- a/fixtures/golden/scenario-0412.csv
+++ b/fixtures/golden/scenario-0412.csv
@@ -6,7 +6,9 @@
 transform,TLC-CSK-4390,output,Caesar Kit 12 oz,110,CA,2026-11-24T10:20:00-08:00,Hollow Creek Plant 1 (GLN 0999900000017),,,Hollow Creek Plant 1 (GLN 0999900000017),Batch Record,BR-HC-20261124-01,,,csv,1
 transform,TLC-ROM-0412,input,"Romaine, whole head",1640,LB,2026-11-24T10:20:00-08:00,Hollow Creek Plant 1 (GLN 0999900000017),,,,Batch Record,BR-HC-20261124-01,,,csv,1
 transform,TLC-SRM-5268,output,Shredded Romaine 2 lb,62,CA,2026-11-24T10:20:00-08:00,Hollow Creek Plant 1 (GLN 0999900000017),,,Hollow Creek Plant 1 (GLN 0999900000017),Batch Record,BR-HC-20261124-01,,,csv,1
+transform,TLC-CAR-2506,input,Shredded carrot,160,LB,2026-11-24T11:40:00-08:00,Hollow Creek Plant 1 (GLN 0999900000017),,,,Batch Record,BR-HC-20261124-02,,,whatsapp,0.93
 transform,TLC-GDK-3089,output,Garden Kit 10 oz,108,CA,2026-11-24T11:40:00-08:00,Hollow Creek Plant 1 (GLN 0999900000017),,,Hollow Creek Plant 1 (GLN 0999900000017),Batch Record,BR-HC-20261124-02,,,whatsapp,0.93
+transform,TLC-GRL-8268,input,Green leaf lettuce,380,LB,2026-11-24T11:40:00-08:00,Hollow Creek Plant 1 (GLN 0999900000017),,,,Batch Record,BR-HC-20261124-02,,,whatsapp,0.93
 transform,TLC-ROM-0412,input,"Romaine, whole head",405,LB,2026-11-24T11:40:00-08:00,Hollow Creek Plant 1 (GLN 0999900000017),,,,Batch Record,BR-HC-20261124-02,,,whatsapp,0.93
 ship,TLC-SRM-5268,subject,Shredded Romaine 2 lb,62,CA,2026-11-25T05:20:00-08:00,Hollow Creek Plant 1 (GLN 0999900000017),Hollow Creek Plant 1 (GLN 0999900000017),Northgate DC (GLN 0999900000031),Hollow Creek Plant 1 (GLN 0999900000017),ASN,ASN-HC-20261125-03,,,x12,1
 ship,TLC-CSK-4390,subject,Caesar Kit 12 oz,45,CA,2026-11-25T05:37:00-08:00,Hollow Creek Plant 1 (GLN 0999900000017),Hollow Creek Plant 1 (GLN 0999900000017),Northgate DC (GLN 0999900000031),Hollow Creek Plant 1 (GLN 0999900000017),ASN,ASN-HC-20261125-01,,,x12,1
@@ -19,7 +21,9 @@
 transform,TLC-CSK-0931,output,Caesar Kit 12 oz,120,CA,2026-11-25T10:05:00-08:00,Hollow Creek Plant 1 (GLN 0999900000017),,,Hollow Creek Plant 1 (GLN 0999900000017),Batch Record,BR-HC-20261125-01,,,csv,1
 transform,TLC-ROM-0412,input,"Romaine, whole head",1955,LB,2026-11-25T10:05:00-08:00,Hollow Creek Plant 1 (GLN 0999900000017),,,,Batch Record,BR-HC-20261125-01,,,csv,1
 transform,TLC-SRM-0277,output,Shredded Romaine 2 lb,50,CA,2026-11-25T10:05:00-08:00,Hollow Creek Plant 1 (GLN 0999900000017),,,Hollow Creek Plant 1 (GLN 0999900000017),Batch Record,BR-HC-20261125-01,,,csv,1
+transform,TLC-CAR-7073,input,Shredded carrot,160,LB,2026-11-25T11:30:00-08:00,Hollow Creek Plant 1 (GLN 0999900000017),,,,Batch Record,BR-HC-20261125-02,,,whatsapp,0.85
 transform,TLC-GDK-0644,output,Garden Kit 10 oz,80,CA,2026-11-25T11:30:00-08:00,Hollow Creek Plant 1 (GLN 0999900000017),,,Hollow Creek Plant 1 (GLN 0999900000017),Batch Record,BR-HC-20261125-02,,,whatsapp,0.85
+transform,TLC-GRL-0990,input,Green leaf lettuce,340,LB,2026-11-25T11:30:00-08:00,Hollow Creek Plant 1 (GLN 0999900000017),,,,Batch Record,BR-HC-20261125-02,,,whatsapp,0.85
 transform,TLC-ROM-0412,input,"Romaine, whole head",200,LB,2026-11-25T11:30:00-08:00,Hollow Creek Plant 1 (GLN 0999900000017),,,,Batch Record,BR-HC-20261125-02,,,whatsapp,0.85
 ship,TLC-SRM-5268,subject,Shredded Romaine 2 lb,5,CA,2026-11-25T11:32:00-08:00,Northgate DC (GLN 0999900000031),Northgate DC (GLN 0999900000031),Lantern Market #13 (GLN 0999900001135),Hollow Creek Plant 1 (GLN 0999900000017),BOL,BOL-NG-200530,,,csv,1
 ship,TLC-SRM-5268,subject,Shredded Romaine 2 lb,10,CA,2026-11-25T11:34:00-08:00,Northgate DC (GLN 0999900000031),Northgate DC (GLN 0999900000031),Lantern Market #12 (GLN 0999900001128),Hollow Creek Plant 1 (GLN 0999900000017),BOL,BOL-NG-200520,,,x12,1
```

## What does not change

- `fixtures/golden/scenario-0412.json` needs no change. `packages/seed/src/golden.test.ts` (TE-10) passes on the fixed code: the scenario summary (lots, locations, pounds, mass balance flag on `ev-04266`) is unchanged.
- BFA-R2 changes no golden row: scenario 0412 has no TLC with more than one (role, unit) in the same event.
- BFA-R6 changes no golden row: the scenario 0412 trace has no `cool` or `initial_pack` row, so columns 11 and 15 of existing rows are unchanged.
- BFA-R3, R4 and R5 do not touch the CSV (mass balance status, gaps and location pounds are not export columns).

## Verify after applying

```
pnpm vitest run packages/export/src/golden.test.ts
```

Expected: `FX-R1: fresh export equals fixtures/golden/scenario-0412.csv` passes.

## Comparison with the preview in requirements.md 3.12

The real output matches the preview exactly: same 4 lines, same content, same positions (around existing lines 9, 10, 22 and 23). One wording difference: 3.12 says the existing 11:40 and 11:30 rows "move into the shown order". In the real diff they do not move; the new rows are inserted between them and every existing row keeps its relative order.

Location difference to flag: requirements 3.12 says the expected change is recorded "in `docs/`"; task 4 places this note in the spec directory. It currently lives only here. Copy or link it from `docs/` if the requirement wording is to be met literally.
