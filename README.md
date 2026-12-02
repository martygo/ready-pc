# ReadyPC

ReadyPC is a Millennium plugin for Steam on Windows. On a game's store page it shows a
score from 0 to 100 for how well your PC meets the game's stated requirements.

**It is a basic check: the CPU and graphics card are only roughly estimated.** A score of 100 does not guarantee that a game will run well.

## Example
![ReadyPC score box on a Steam store page](docs/example.png)

The box on the right, with "See details" open.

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
- Checked: CPU (estimate), graphics card (estimate), RAM, video memory, free disk space, DirectX, and Windows version / 64-bit.
- Meeting the recommended requirement gives full points, meeting only the minimum gives
  half. If a game states only a minimum, meeting it gives full points.
- A requirement the game does not state, or that ReadyPC cannot read, counts as met.
  If no requirements can be loaded at all, no score is shown.
- If the game states a requirement but your PC's value is unknown (not read, or a name
  ReadyPC does not recognise), that check scores 0.
- Video memory is read from the game's text. A size next to a card name on the graphics
  line, such as "GTX 1060 6GB", counts as video memory; with several, the smallest counts.
  This can occasionally misread a requirement.
- Free disk space is taken from your drive with the most free space.
- The CPU is estimated from its model name (Intel Core, AMD Ryzen and FX), using
  ReadyPC's own rough weights, not benchmark results. With several listed, the slowest
  counts. Other processors are not recognised.
- The graphics card is estimated the same way (GeForce, Radeon, Intel Arc and common
  built-in graphics). With several listed, the slowest counts; if your PC has several,
  your fastest counts.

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
| PASS, BUT INCOMPLETE | Some specs could not be read, so those checks score 0 when a game requires them |
| FAIL - step A | PowerShell could not be run |
| FAIL - step B | PowerShell worked, but the specs script failed |
| "Using saved specs" | Nothing was re-read; saved specs are in use |

Before sharing a log, check error messages for your Windows user name.

## License
[MIT](LICENSE). The license does not cover the Steam page and game artwork shown in
`docs/example.png`, which belong to their owners.
