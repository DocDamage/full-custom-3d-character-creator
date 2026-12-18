# Local UE 5.9 Marketplace plugin updates

This tool rebuilds the following Windows plugins from copies already installed through the Epic Games Launcher. It targets Unreal Engine **5.9.0, Win64, build 61469031**. CharacterLab itself can open without these optional plugins.

| Plugin | Installed version | Source engine |
|---|---|---|
| Foot Contact Curves | 1.0 | 5.7 |
| Bitpart AI SDK | 0.4.0 | 5.8 |
| CMC PLUS | 1.0.5 | 5.8 |
| Melee Trace | 1.4.3 | 5.8 |
| Paper2D Plus | 8.0.0 | 5.8 |
| PaperZD | 2.2.4 | 5.8 |
| Ultimate Level Art Tool | 1.3.1 | 5.8 |

## Reproduce the installation

Use Python 3.10 or newer and the C++ toolchain for UE 5.9. Close the editor for the build and installation. Use a short, empty work directory on the same drive as UE 5.9, outside the Git checkout. The work directory will contain local copies of the vendor packages.

Run these commands in PowerShell from the repository root. The first command checks all seven source versions, validates checksums and prepares copies. The next command builds editor and game modules, runs the staging checks and assembles packages. Installation is a separate step and stops if any of the plugin names already exist in the destination engine.

```powershell
$work = 'C:\UE59PluginBuild'
python Tools/UE59Plugins/update.py prepare --work $work
python Tools/UE59Plugins/update.py build --work $work
python Tools/UE59Plugins/update.py install --work $work
```

The default lookup checks the Epic Games folder in your home directory and then Program Files. Use `--ue57`, `--ue58` or `--ue59` to supply a different installation folder, such as `D:\Epic Games\UE_5.9`. Repeat the relevant overrides on subsequent commands.

For an existing installation, run just the verification step with a fresh work directory. It opens an offscreen editor with a separate project, checks module and class registration, and runs four automated tests. Inspect `Installed.log` and `Installed/index.json` in that directory.

```powershell
python Tools/UE59Plugins/update.py verify --work C:\UE59PluginCheck
```

Enable the desired plugins in **Edit > Plugins** in your own project. Enable PaperZD alongside Paper2D Plus for its animation integration. Restart Unreal when prompted.

## What changes

- The update recipe applies byte edits only to source files matching both the expected version and SHA-256 digest. It verifies the resulting files against the tested ports. The vendor packages, credentials and compiled Marketplace binaries stay local.
- PaperZD uses the Cascade runtime for legacy effects. CMC PLUS declares Plugin Utilities and uses the current movement-base API. CMC PLUS and Bitpart AI use explicit integer conversions in diagnostics.
- The tested Paper2D Plus package omitted its appearance compositor. The included local shader implements its drawing, palette, alpha and resolve passes. The tool keeps an existing shader if one is present.

The tested configuration loaded 21 modules, resolved 19 reflected classes and passed four checks in a clean project. Ten runtime modules compiled in both Windows Development and Shipping. These checks do not cover every editor feature, a packaged end-user game, external Bitpart AI services or visual comparison with the missing shader.
