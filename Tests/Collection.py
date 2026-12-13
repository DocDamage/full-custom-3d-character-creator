"""FBX reimport and motion checks for Samurai, Obsidian and Mirror."""
import sys
from pathlib import Path
sys.dont_write_bytecode=True
sys.path.insert(0,str(Path(__file__).resolve().parent))
from Dawnwarden import run
run(collection=True)
