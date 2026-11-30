# 05 — LOT ZERO Kiro Power: install and first trace

Run on 2026-11-30 with `kiro-cli 3.7.1` (v3 engine) in a scratch directory outside this repository:
`/var/folders/tm/0m008b4d4l94lzr7md9m9kvh0000gn/T/lotzero-power-iFNW` (empty; no `.kiro/`, no build, no local MCP server).
The power is `powers/lotzero/` (Agent Plugins format: `plugin.json`, `mcp.json`, `skills/fsma204-trace/`), and its only MCP
server is the hosted Streamable HTTP endpoint `https://lot-zero.onrender.com/api/mcp`.

Output below is trimmed from `--output-format stream-json` to the install, the tool calls and the answer.

## 1. Install

```console
$ cd /var/folders/tm/0m008b4d4l94lzr7md9m9kvh0000gn/T/lotzero-power-iFNW
$ kiro-cli powers install /Users/mac/Documents/Projects/kiro/lot-zero/powers/lotzero
Installed power "lotzero"
$ cat ~/.kiro/powers/installed.json
{ "installedPowers": [ { "name": "lotzero" } ] }
$ ls ~/.kiro/powers/installed/lotzero
mcp.json  plugin.json  skills
```

The install is user-level (`~/.kiro/powers/`), not per directory. As the docs say for the Agent Plugins format, the MCP
server was not written into `~/.kiro/settings/mcp.json`; Kiro manages it with the power.

## 2. First headless chat: failed on tool approval

```console
$ kiro-cli chat --v3 --no-interactive --trust-tools='@power-lotzero-lotzero,@lotzero,fs_read' --output-format stream-json \
    "Using the LOT ZERO power's tools, trace TLC-ROM-0412 both ways and list the affected stores. Name each tool you call."
```

What failed, exactly:

```text
tool_call         Kiro Powers  {"id":"plugin::lotzero::skill::fsma204-trace"}
tool_call_update  failed       "The permission request failed before it was answered, so this call did not run; the user did not reject it."
tool_call         @lotzero/lotzero/trace_lot  {"tlc":"TLC-ROM-0412","direction":"both"}
tool_call_update  failed       (same message, twice)
stderr: [denied] tool permission approval is not supported in non-interactive mode.
        Use --trust-tools=kiro_powers to auto-approve this tool, or --trust-all-tools to auto-approve every tool.
```

Kiro activated the power from the prompt's keywords and found its skill and `trace_lot`, but in a headless run two
approvals are needed and I had guessed the wrong names: loading a power's skill is the built-in `kiro_powers` tool, and
the power's MCP tools are named `@<power>/<server>/<tool>` (`@lotzero/lotzero/trace_lot`), not
`@power-lotzero-lotzero/...`. Interactive users get an approval prompt instead and are not affected.

## 3. Second headless chat: success

```console
$ kiro-cli chat --v3 --no-interactive --trust-tools='kiro_powers,@lotzero/*' --output-format stream-json \
    "Using the LOT ZERO power's tools, trace TLC-ROM-0412 both ways and list the affected stores. Name each tool you call."
```

Tool calls (session `sess_29c0a790-3554-47aa-9da4-9ae273e076fd`, 0.95 credits):

```text
tool_call         Kiro Powers                  {"id":"plugin::lotzero::skill::fsma204-trace"}            completed
tool_call         Tool Load                    {"id":"plugin::lotzero::tool::lotzero::trace_lot"}        completed
tool_call         @lotzero/lotzero/trace_lot   {"tlc":"TLC-ROM-0412","direction":"both"}                 completed
                  → {"rootTlc":"TLC-ROM-0412","direction":"both","lots":[{"tlc":"TLC-ROM-0412","depth":0,"side":"root",…
```

Counted from that tool result (not from the answer): 7 affected lots (root + forward), 30 affected locations,
25 affected stores, `truncated: false`, engine time 54.24 ms on the hosted server.

Answer (verbatim):

> I called one tool, `trace_lot`, with `tlc: "TLC-ROM-0412"` and `direction: "both"`. It did not truncate.
>
> **Backward (sources)**
> - The root lot is TLC-ROM-0412 (Romaine, whole head). Its TLC Source is Marrow Field (farm), 4,200 lb.
> - It then went through Coldharbour Cooling (cooler), 4,200 lb.
> - The trace returned no separate `back` lots.
>
> **Forward (affected lots)**
> All six lots were produced at Hollow Creek Plant 1 (processor), which took in 4,200 lb and put out 4,824 lb.
> - TLC-CSK-0931 and TLC-CSK-4390 (Caesar Kit 12 oz)
> - TLC-GDK-0644 and TLC-GDK-3089 (Garden Kit 10 oz)
> - TLC-SRM-0277 and TLC-SRM-5268 (Shredded Romaine 2 lb)
>
> **Distribution centers reached**
> - Northgate DC
> - Southmere DC
>
> **Affected stores**
> The stores reached are Lantern Market #01, #02, #03, #06, #08, #09, #11, #12, #13, #14, #15, #16, #20, #25, #26, #27, #29, #30, #31, #33, #35, #37, #38, #39 and #40. That is 25 stores.
>
> **Mass balance**
> Transformation event ev-04266 is flagged. It was at Hollow Creek Plant 1 on 2026-11-24 at 10:20 (-08:00), with 1,640 lb in and 1,734 lb out. The other three events (ev-04274, ev-04458, ev-04475) are not flagged.
>
> I did not call any other tool.

The 25 stores and the 7 lots match the README's measured demo numbers and the counts taken from the raw tool result.

## What was fixed along the way

- **Headless trust names** (section 2): the README and the `/kiro` page give the working form,
  `--trust-tools='kiro_powers,@lotzero/*'`.
- **A miscount in the answer.** An earlier successful run (same prompt, `--trust-tools='kiro_powers,@lotzero,@lotzero/*,@lotzero/lotzero/*'`, before this fix) listed the
  right 25 stores but first wrote "Affected stores (28)" and then corrected itself in the same answer. The skill now
  says to state a count only after listing the items and to make it the number listed. The power was reinstalled
  (`kiro-cli powers uninstall lotzero` then `install`) and section 3 is the run after that change.

## Not verified here

- Install from the IDE Powers panel (Add Custom Power → Import power from a folder / repository URL). The folder is
  the same `plugin.json` package, so it should work, but this session only had the CLI.
- Install from a GitHub URL: works only once `powers/lotzero/` is pushed to the public repository.
