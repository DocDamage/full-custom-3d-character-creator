"""Compile the shared material expression as an isolated HLSL pixel shader using libshaderc.

This smoke test exercises HLSL syntax, pins and SPIR-V generation. It does not
exercise the Unreal importer, shader permutations, Unreal cook or Windows GPU.
"""
from pathlib import Path
import ctypes as c
import ctypes.util
import re

root=Path(__file__).resolve().parents[1]
source=(root/'Tools/Unreal/CharacterSurface.hlsl').read_text()
importer=(root/'Tools/Unreal/ImportLab.py').read_text()
runtime=(root/'Plugins/HumanCharacterCreator/Source/CharacterCreatorRuntime/Private/HccShader.cpp').read_text()
names=sorted(set(re.findall(r'\bHcc\w+',source)))
assert all("'"+n+"'" in importer for n in names)
pins={'HccBase','HccView','HccNormal','HccRest','HccGlow','HccUV'}
assert set(names)-pins==set(re.findall(r'Set\(TEXT\("(Hcc\w+)"',runtime))
stub='cbuffer Inputs {\n'+''.join(('float2 ' if n=='HccUV' else 'float3 ')+n+';\n' for n in names)
stub+='};\nfloat3 main() : SV_Target0 {\n'+source+'\n}'
libname=ctypes.util.find_library('shaderc') or ctypes.util.find_library('shaderc_shared')
if not libname:raise SystemExit('Install libshaderc or run the Unreal shader compiler instead')
lib=c.CDLL(libname)
def api(name,output,*args):
    fn=getattr(lib,'shaderc_'+name)
    fn.restype=output
    fn.argtypes=args
    return fn
P,C,I,Z=c.c_void_p,c.c_char_p,c.c_int,c.c_size_t
compiler=api('compiler_initialize',P)()
options=api('compile_options_initialize',P)()
api('compile_options_set_source_language',None,P,I)(options,1) # shaderc_source_language_hlsl
raw=stub.encode('utf8')
handle=api('compile_into_spv',P,P,C,Z,I,C,C,P)(compiler,raw,len(raw),1,b'Surface.hlsl',b'main',options)
try:
    if api('result_get_compilation_status',I,P)(handle):
        raise RuntimeError(api('result_get_error_message',C,P)(handle).decode())
    size=api('result_get_length',Z,P)(handle)
    assert size>0
    print('PASS',len(names),'pins and standalone HLSL fragment shader,',size,'SPIR-V bytes')
finally:
    api('result_release',None,P)(handle)
    api('compile_options_release',None,P)(options)
    api('compiler_release',None,P)(compiler)
