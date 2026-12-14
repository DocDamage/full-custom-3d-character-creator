"""Reproduce the local Win64 plugin ports from installed Marketplace sources."""
import argparse
import hashlib
import json
from pathlib import Path
import re
import shutil
import subprocess
import xml.etree.ElementTree as ET

HERE = Path(__file__).resolve().parent
SPECS = json.loads((HERE / "updates.json").read_bytes())
BUILD_ID = "61469031"
SHADER = Path("Shaders/Private/Paper2DPlusAppearanceComposite.usf")


def require(condition, message):
    if not condition:
        raise RuntimeError(message)


def read(path):
    return json.loads(path.read_text(encoding="utf-8-sig"))


def write(path, obj):
    path.write_text(json.dumps(obj, ensure_ascii=False, indent=2) + "\n", encoding="utf8", newline="\r\n")


def sha(data):
    return hashlib.sha256(data).hexdigest()


def find_engine(version):
    roots = [Path.home() / "Epic Games", Path("C:/Program Files/Epic Games")]
    return next((p / ("UE_" + version) for p in roots if (p / ("UE_" + version)).exists()),
                roots[0] / ("UE_" + version))


def apply_edits(data, record, name):
    # Byte offsets always refer to the unmodified source. Check both sides.
    require(sha(data) == record["before"], f"Unexpected vendor revision in {name}")
    limit = len(data)
    for start, length, insert in reversed(record["edits"]):
        require(0 <= start <= start + length <= limit, f"Invalid edit range in {name}")
        data = data[:start] + insert.encode() + data[start + length:]
        limit = start
    require(sha(data) == record["after"], f"Incorrect UE 5.9 patch result for {name}")
    return data


def prepare(args, work):
    sources = {}
    for name, spec in SPECS.items():
        version = spec["source_engine"]
        installation = args.ue57 if version == "5.7" else args.ue58
        market = installation / "Engine/Plugins/Marketplace"
        candidates = list(market.glob("*/" + name + ".uplugin"))
        require(len(candidates) == 1, f"Expected one {name} descriptor in {market}")
        source = candidates[0]
        d = read(source)
        require(d["VersionName"] == spec["version"] and d["EngineVersion"] == version + ".0",
                f"Check {name} version against README.md")
        require(not d.get("PreBuildSteps") and not d.get("PostBuildSteps"),
                f"Unexpected custom build steps in {name}")
        for rel, record in spec["files"].items():
            apply_edits((source.parent / rel).read_bytes(), record, rel)
        sources[name] = source

    host = work / "Host"
    require(not work.exists() or not any(work.iterdir()), "Use an empty build directory")
    host.mkdir(parents=True)
    (host / "Content").mkdir()
    (host / "Config").mkdir()
    (host / "Config/DefaultEngine.ini").write_text(
        "[/Script/EngineSettings.GameMapsSettings]\nGameDefaultMap=/Engine/Maps/Entry\n"
        "EditorStartupMap=/Engine/Maps/Entry\n", encoding="utf8")
    project = dict(FileVersion=3, EngineAssociation="5.9", Category="Tests",
                   Plugins=[dict(Name=k, Enabled=True) for k in sources])
    write(host / "Host.uproject", project)
    for name, descriptor in sources.items():
        root = host / "Plugins" / name
        shutil.copytree(descriptor.parent, root,
                        ignore=shutil.ignore_patterns("Intermediate", "Saved", "Binaries",
                                                     "DerivedDataCache", ".vs", ".git", "__pycache__"))
        d = read(descriptor)
        d.update(EngineVersion="5.9.0", Installed=True)
        d.pop("EnabledByDefault", None)
        if name == "PaperZD":
            d.setdefault("Plugins", []).append(dict(Name="Cascade", Enabled=True))
        if name == "CMC_PLUS":
            d.setdefault("Plugins", []).append(dict(Name="PluginUtils", Enabled=True,
                                                   TargetAllowList=["Editor"]))
        write(root / descriptor.name, d)
        for rel, record in SPECS[name]["files"].items():
            file = root / rel
            file.write_bytes(apply_edits(file.read_bytes(), record, rel))
        if name == "Paper2DPlus" and not (root / SHADER).exists():
            (root / SHADER).parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(HERE / SHADER.name, root / SHADER)
        print("Prepared", name, d["VersionName"])


def prepare_game(work):
    """Precompile all runtime modules in one batch per game configuration."""
    game = work / "GameHost"
    game.mkdir(exist_ok=True)
    (game / "Content").mkdir(exist_ok=True)
    (game / "Config").mkdir(exist_ok=True)
    project = read(work / "Host/Host.uproject")
    runtime = []
    for item in project["Plugins"]:
        name = item["Name"]
        root = work / "Host/Plugins" / name
        d = read(root / (name + ".uplugin"))
        mods = [m["Name"] for m in d["Modules"] if m["Type"] == "Runtime"]
        if not mods:
            continue
        runtime.append(item)
        dest = game / "Plugins" / name
        shutil.copytree(root / "Source", dest / "Source", dirs_exist_ok=True)
        write(dest / (name + ".uplugin"), d)
        for module in mods:
            rules, = (dest / "Source").rglob(module + ".Build.cs")
            pattern = (r"(public\s+" + re.escape(module) +
                       r"\s*\(\s*ReadOnlyTargetRules\s+Target(?:Rules)?\s*\)"
                       r"\s*:\s*base\s*\(\s*Target(?:Rules)?\s*\)\s*\{)")
            body, count = re.subn(pattern, r"\1\n        bPrecompile = true;",
                                  rules.read_text(encoding="utf-8-sig"))
            require(count == 1, f"Unexpected constructor in {rules}")
            rules.write_text(body, encoding="utf-8")
    project["Plugins"] = runtime
    write(game / "GameHost.uproject", project)


def compile_target(engine, work, config, editor=False):
    host = "Host" if editor else "GameHost"
    label = "Editor" if editor else config
    manifest = work / (label + ".xml")
    command = [str(engine / "Build/BatchFiles/Build.bat"),
               "UnrealEditor" if editor else "UnrealGame", "Win64", config,
               "-Project=" + str(work / host / (host + ".uproject")), "-NoHotReload",
               "-NoHotReloadFromIDE", "-NoEngineChanges", "-DisableAdaptiveUnity",
               "-ForceUnity", "-WaitMutex", "-MaxParallelActions=3", "-Manifest=" + str(manifest)]
    if not editor:
        command += ["-NoLink", "-NoSharedPCH"]
    subprocess.run(command, cwd=work, check=True)


def copy_product(src, dest, relative):
    src, dest = src / relative, dest / relative
    require(src.is_file() and src.stat().st_size, f"Missing build product: {src}")
    dest.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(src, dest)


def bundle(work):
    products = [Path(s.text) for s in ET.parse(work / "Editor.xml").iter("string") if s.text]
    for name in SPECS:
        src = work / "Host/Plugins" / name
        game = work / "GameHost/Plugins" / name
        dest = work / "Packages" / name
        d = read(src / (name + ".uplugin"))
        mods = read(src / "Binaries/Win64/UnrealEditor.modules")
        require(mods["BuildId"] == BUILD_ID, f"Incompatible editor binary for {name}")
        shutil.copytree(src, dest, ignore=shutil.ignore_patterns("Intermediate", "Binaries", "Saved"))
        if name == "PaperZD":
            base = dest / "Config/BasePaperZD.ini"
            if base.is_file() and base.read_bytes() == (dest / "Config/DefaultPaperZD.ini").read_bytes():
                base.unlink()
        for path in products:
            if path.is_relative_to(src) and path.suffix in {".dll", ".lib", ".pdb", ".modules", ".uclasses"}:
                copy_product(src, dest, path.relative_to(src))
        for platform, parent in [("UnrealEditor", src), ("UnrealGame", game)]:
            inc = Path("Intermediate/Build/Win64") / platform / "Inc"
            if (parent / inc).exists():
                shutil.copytree(parent / inc, dest / inc)
        for m in d["Modules"]:
            module = m["Name"]
            dll = dest / "Binaries/Win64" / mods["Modules"][module]
            lib = dest / "Intermediate/Build/Win64/x64/UnrealEditor/Development" / module / dll.with_suffix(".lib").name
            require(dll.is_file() and lib.is_file(), f"Missing editor products for {module}")
            if m["Type"] != "Runtime":
                continue
            for cfg in ["Development", "Shipping"]:
                folder = Path("Intermediate/Build/Win64/x64/UnrealGame") / cfg / module
                manifest = folder / (module + ".precompiled")
                objects = read(game / manifest)["OutputFiles"]
                require(objects, f"Empty manifest: {manifest}")
                for obj in objects:
                    relative = (game / folder / obj).resolve().relative_to(game)
                    copy_product(game, dest, relative)
                copy_product(game, dest, manifest)
        print("Packaged", name)



def verify(engine, work, installed):
    label = "Installed" if installed else "Staged"
    project = work / ("Check" if installed else "Host")
    root = engine / "Plugins/Marketplace" if installed else project / "Plugins"
    if installed:
        require(not project.exists(), "Use a fresh verification directory for the installation check")
        project.mkdir(parents=True, exist_ok=True)
        (project / "Content").mkdir(exist_ok=True)
        (project / "Config").mkdir(exist_ok=True)
        (project / "Config/DefaultEngine.ini").write_text(
            "[/Script/EngineSettings.GameMapsSettings]\nEditorStartupMap=/Engine/Maps/Entry\n", encoding="utf8")
        write(project / "Check.uproject", dict(FileVersion=3, EngineAssociation="5.9",
              Plugins=[dict(Name=k, Enabled=True) for k in [*SPECS, "PythonScriptPlugin"]]))
    log = work / (label + ".log")
    tests = "Bitpart.Runtime.VersionUtils+Paper2DPlus.AnimationMap.Stability.FirstLayoutIgnoresOtherGroups"
    check = ""
    if installed:
        shutil.copy2(HERE / "classes.py", work / "classes.py")
        check = "py " + (work / "classes.py").as_posix() + ","
    subprocess.run([str(engine / "Binaries/Win64/UnrealEditor-Cmd.exe"),
                    str(project / (project.name + ".uproject")), "-RenderOffscreen", "-NoLiveCoding",
                    "-unattended", "-NoSplash", "-nop4", "-nosound", "-NoRestoreOpenAssetTabs",
                    "-NoLogTimes", "-NoAutoReimport", "-abslog=" + str(log),
                    "-ExecCmds=" + check + "Automation RunTests " + tests + ";Quit",
                    "-TestExit=Automation Test Queue Empty", "-ReportExportPath=" + (work / label).as_posix()],
                   cwd=work, check=True)
    lines = log.read_text(encoding="utf8", errors="replace").replace("\\", "/").splitlines()
    for name in SPECS:
        for m in read(root / name / (name + ".uplugin"))["Modules"]:
            module = m["Name"]
            suffix = f"/{name}/Binaries/Win64/UnrealEditor-{module}.dll"
            require(any(f"InternalLoadLibrary: '{module}'" in line and suffix in line
                        and (not installed or "/Engine/Plugins/Marketplace/" in line) for line in lines),
                    f"Unloaded module: {module}")
    report = read(work / label / "index.json")
    require(report["succeeded"] + report.get("succeededWithWarnings", 0) == 4 and not report["failed"],
            f"Check {label}/index.json")
    if installed:
        require(any("UE59_PLUGIN_CHECK: resolved 19 script classes" in s for s in lines),
                "Missing script classes. Check Installed.log")
    print(label, "plugin tests passed")


def check_destination(engine):
    root = engine / "Plugins"
    conflicts = [f for f in root.rglob("*.uplugin") if f.stem in SPECS]
    require(not conflicts, f"Existing engine plugins will not be replaced: {conflicts}")
    for name in SPECS:
        require(not (root / "Marketplace" / name).exists(), f"Destination already exists: {name}")


def install(engine, work):
    """Publish each verified package as one directory on the engine volume."""
    market = engine / "Plugins/Marketplace"
    check_destination(engine)
    source = work / "Packages"
    require(source.drive.lower() == market.drive.lower(), "Use the engine drive for --work")
    require(market.resolve() == market, "Check the destination. Marketplace must not be a redirect.")
    for name in SPECS:
        path = source / name
        require(path.resolve() == path and (path / (name + ".uplugin")).is_file(), f"Missing package: {name}")
        require(read(path / "Binaries/Win64/UnrealEditor.modules")["BuildId"] == BUILD_ID, name)
    market.mkdir(exist_ok=True)
    for name in SPECS:
        target = market / name
        require(not target.exists(), f"Destination already exists: {name}")
        (source / name).rename(target)
        print("Installed", target)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action", choices=["prepare", "build", "install", "verify"])
    parser.add_argument("--work", required=True, type=Path)
    parser.add_argument("--ue57", type=Path, default=find_engine("5.7"))
    parser.add_argument("--ue58", type=Path, default=find_engine("5.8"))
    parser.add_argument("--ue59", type=Path, default=find_engine("5.9"))
    args = parser.parse_args()
    work = args.work.resolve()
    engine = (args.ue59 / "Engine").resolve()
    require(not work.is_relative_to(HERE.parents[1]), "Use a work directory outside the checkout")
    require(not any(c in str(work) for c in ' ,;&|%<>"'), "Use a short build path without spaces or shell characters")
    require(read(engine / "Binaries/Win64/UnrealEditor.modules")["BuildId"] == BUILD_ID,
            "This recipe targets the UE 5.9.0 Win64 launcher build 61469031")
    if args.action == "prepare":
        prepare(args, work)
    elif args.action == "build":
        check_destination(engine)
        require(not (work / "Packages").exists(), "Use a fresh staging directory")
        compile_target(engine, work, "Development", editor=True)
        prepare_game(work)
        for cfg in ["Development", "Shipping"]:
            compile_target(engine, work, cfg)
        verify(engine, work, installed=False)
        bundle(work)
    elif args.action == "install":
        require(not (work / "Check").exists(), "Check directory already exists")
        install(engine, work)
        verify(engine, work, installed=True)
    else:
        verify(engine, work, installed=True)


if __name__ == "__main__":
    main()
