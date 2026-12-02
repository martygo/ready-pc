# GameFit spec test

One question: can Millennium's Lua backend run collect-specs.ps1 and receive its JSON?
It also shows a GameFit score box on Steam store game pages (see "Score box" below).

## You need (Windows)
- Millennium 3.4.0 or newer, installed in Steam: https://docs.steambrew.app/users/getting-started/installation
  (It changes the Steam client. The Steam Subscriber Agreement has not been checked for this.)
- Bun: https://bun.com

## Run
1. Unzip this folder. Open PowerShell inside it.
2. Run:  bun install
3. Run:  bun run build
   This should create dev.gamefit.spectest.star in Steam's millennium\plugins folder.
4. Fully exit Steam (also from the tray) and start it again.
5. In Millennium's settings, open Plugins, enable "GameFit spec test" and save.
   Restart Steam if asked, or if no result appears.
6. Wait about 2 minutes, then open Logs in Millennium's settings and choose this plugin.
7. Find the line that starts with: GAMEFIT RESULT

The test runs when the plugin's backend starts and there are no saved specs,
or the saved specs are more than 7 days old. Otherwise the log says "Using saved specs".
To run it again sooner, delete the "specs" key from this plugin's config in Millennium.

## Score box
On a game's store page, the right column shows a GameFit box with a score from 0 to 100,
under Steam's Metacritic box when there is one. "See details" lists each check.
- Checked: RAM, video memory, free disk space (the drive with the most free space),
  DirectX and Windows version / 64-bit. CPU and GPU models are listed but not scored.
- Each check: meets recommended = full points, meets only minimum = half points
  (full points if the game states no recommended). Checks the game does not state are skipped.
- On the first run the box says "Calculating..." for 1-2 minutes, then shows the score.
- The requirements are read in English from Steam's own store API (/api/appdetails).
  If that fails, the page's own requirements are used.

## Results
| You see | Meaning |
|---|---|
| PASS | The backend ran the script and decoded its JSON, with all main readings |
| PASS, BUT INCOMPLETE | JSON arrived, but some readings are empty. See "warnings" in the JSON |
| FAIL - step A | The backend could not run a simple PowerShell command |
| FAIL - step B | PowerShell worked, but the script or its JSON failed |
| "Step B: running..." and no result | Still running, or stuck. Wait a few minutes |
| Nothing from the plugin | It did not load, or "frontend loaded" never reached the backend |

## What it does on your PC
- Writes a temporary copy of the script (and an error file) in your TEMP folder, then removes both.
  If Steam closes during the test, these files (named gamefit-*) can stay there.
  So can the script's dxdiag report (specs-*.xml), which has your computer name.
- Starts that one PowerShell process with -ExecutionPolicy RemoteSigned. This allows a local,
  unsigned script and changes no PC setting. A company or Group Policy rule can still block it.
- The JSON goes to the Millennium log and is saved in this plugin's Millennium config.
- The only network request the plugin makes is the store page asking Steam's own store
  for the game's requirements. Your specs are never sent anywhere.
  Before you share the log, check error messages for your Windows user name.
- resources/collect-specs.ps1 is an unchanged copy of your script.
