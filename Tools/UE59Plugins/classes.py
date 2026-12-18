import unreal
from pathlib import Path
import json
module_paths = [
    'FootContactCurves.FootContactCurvesModifier',
    'BitpartAIContent.BitpartActionHandlerSpeak',
    'BitpartAIEditor.BitpartPropValidator',
    'BitpartAIFramework.BitpartDataAsset',
    'BitpartAIGameplay.BitpartInputConfig',
    'BitpartAIRuntime.BitpartDirector',
    'BitpartAIStarterPack.StarterBlueprintFunctionLibrary',
    'CMC_PLUS.CMC_PLUS',
    'MeleeTrace.MeleeTraceComponent',
    'Paper2DPlus.Paper2DPlusCharacterProfileAsset',
    'Paper2DPlusBlueprintNodes.K2Node_SelectCharacterFromCatalog',
    'Paper2DPlusEditor.AsepriteFactory',
    'PaperZD.PaperZDAnimBP',
    'PaperZDEditor.PaperZDAnimBPFactory',
    'AutoSpline.ASSplineComponent',
    'AutoSplineEditor.ASToolWindow',
    'MaterialAssignment.MAFunctions',
    'ModularBuilding.MBToolData',
    'ObjectDistribution.ODToolWindow'
]
result = {}
for name in module_paths:
    cls = unreal.load_class(None, '/Script/' + name)
    result[name] = cls.get_path_name() if cls else None
(Path(unreal.Paths.convert_relative_path_to_full(unreal.Paths.project_saved_dir())) / 'reflection.json').write_text(json.dumps(result,indent=2))
missing=[k for k,v in result.items() if not v]
if missing: raise RuntimeError('Classes absent from reflection: ' + ', '.join(missing))
unreal.log('UE59_PLUGIN_CHECK: resolved %d script classes' % len(result))
