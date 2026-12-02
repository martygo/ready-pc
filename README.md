# ReadyPC

ReadyPC is a Millennium plugin for Steam on Windows. On a game's store page it shows a
score from 0 to 100 for how well your PC meets the game's stated requirements.

**It is a basic check: CPU and graphics card models are not compared.** A score of 100
does not guarantee that a game will run well.

## You need
- Windows
- Millennium 3.4.0 or newer: https://docs.steambrew.app/users/getting-started/installation
  (Millennium changes the Steam client.)
- Bun, to build the plugin: https://bun.com

## Install
1. Open PowerShell in this folder.
2. Run `bun install`, then `bun run build`. This creates `dev.readypc.star` in Steam's
   `millennium\plugins` folder.
3. Fully exit Steam (also from the tray) and start it again.
4. In Millennium's settings, open Plugins, enable **ReadyPC** and save.

## Using it
Open a game's store page. The box is in the right column. The first time, your PC specs
are read, which takes about 2 minutes. "See details" lists each check.

## The score
- Checked: RAM, video memory, free disk space, DirectX, and Windows version / 64-bit.
- Meeting the recommended requirement gives full points, meeting only the minimum gives
  half. If a game states only a minimum, meeting it gives full points.
- Requirements the game does not state, or that cannot be read, are skipped.
- Video memory counts only when the game's text clearly says it is video memory.
- Free disk space is taken from your drive with the most free space.
- CPU and graphics card names are listed but not scored.

## Your data
- ReadyPC reads your CPU, graphics cards, RAM, Windows version, DirectX version and free
  disk space.
- These are saved in the plugin's Millennium config and never sent anywhere.
- The only network request is the store page asking Steam's own store for the game's
  requirements.
- To read the specs it runs `resources/collect-specs.ps1` in PowerShell, with
  `-ExecutionPolicy RemoteSigned` for that process only. Temporary files in your TEMP
  folder are removed afterwards. If Steam closes meanwhile, files named `readypc-*` or
  `specs-*.xml` can stay there. The latter contains your computer name.

## Limits
- Saved specs are reused for 7 days, so free disk space can be out of date. To refresh
  sooner, delete the `specs` key from the plugin's config and restart Steam.
- Steam's plugin backend is busy while the specs are being read.
- If reading fails, it is tried again the next time Steam starts.

## Troubleshooting
Open Logs in Millennium's settings, choose ReadyPC and look for `READYPC RESULT`.

| You see | Meaning |
|---|---|
| PASS | All main specs were read |
| PASS, BUT INCOMPLETE | Some specs could not be read, so some checks are skipped |
| FAIL - step A | PowerShell could not be run |
| FAIL - step B | PowerShell worked, but the specs script failed |
| "Using saved specs" | Nothing was re-read; saved specs are in use |

Before sharing a log, check error messages for your Windows user name.
