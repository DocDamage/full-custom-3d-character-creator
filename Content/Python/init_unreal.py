"""Character Lab authoring tools. Runtime modules never launch an external program."""
import unreal as u


def register_game_ready():
    menus=u.ToolMenus.get()
    name='LevelEditor.MainMenu.Tools'
    menu=menus.extend_menu(name)
    section='CharacterLab'
    key='CharacterLabMakeGameReady'
    menus.remove_entry(name,section,key)
    entry=u.ToolMenuEntry(name=key,type=u.MultiBlockType.MENU_ENTRY)
    entry.set_label('Make Game Ready…')
    entry.set_tool_tip('Process a model in a new folder, with optional garment fitting, UVs and LODs.')
    # Spawn the desktop UI outside Unreal so numerical dependencies never enter its interpreter.
    entry.set_string_command(u.ToolMenuStringCommandType.PYTHON,'',"""
import unreal, subprocess
from pathlib import Path
folder=Path(unreal.Paths.convert_relative_path_to_full(unreal.Paths.project_dir()))/'Tools/GameReady'
python=folder/'.venv/Scripts/pythonw.exe'
if python.is_file():
    subprocess.Popen([str(python),str(folder/'window.py')],cwd=folder)
else:
    unreal.log_error('Run Tools/GameReady/Setup.ps1 before using Make Game Ready.')
""")
    menu.add_menu_entry(section,entry)
    key='CharacterLabImportLatest'
    menus.remove_entry(name,section,key)
    entry=u.ToolMenuEntry(name=key,type=u.MultiBlockType.MENU_ENTRY)
    entry.set_label('Import latest Game Ready FBX')
    entry.set_tool_tip('Outside Play, import the latest validated Unreal export into a new CharacterLab folder.')
    entry.set_string_command(u.ToolMenuStringCommandType.PYTHON,'',"""
import runpy, unreal
runpy.run_path(unreal.Paths.convert_relative_path_to_full(unreal.Paths.project_dir())+'Tools/Unreal/ImportReady.py',run_name='__main__')
""")
    menu.add_menu_entry(section,entry)
    menus.refresh_all_widgets()


register_game_ready()
