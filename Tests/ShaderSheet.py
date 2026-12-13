"""Compose a labeled QA contact sheet from the unaltered captured WebGL frames. Requires ImageMagick."""
import sys,subprocess,json
from pathlib import Path
folder=Path(sys.argv[1])
labels=[(s['id'],s['label']) for s in json.loads(Path('SourceArt/ShaderStyles.json').read_text())['styles']]
labels[4:5]=[('PlainInk','Noir Ink'),('NoirInk','Noir Ink  /  Scarlet knot')]
args=['convert','-size','1650x1920','xc:#10171c','-font','DejaVu-Sans','-fill','#a0e2ce','-pointsize','20','-annotate','+41+50','CHARACTER LAB     /     FIT STUDIO',
  '-font','DejaVu-Sans-Bold','-fill','#f1f6f9','-pointsize','42','-annotate','+38+113','Shader styles',
  '-font','DejaVu-Sans','-fill','#b4c2c9','-pointsize','21','-annotate','+1090+109','SAMURAI     /     WALK     /     STUDIO LIGHT']
for i,(name,label) in enumerate(labels):
 x=40+i%4*397;y=154+i//4*582
 args+=['(',str(folder/(name+'.png')),'-crop','460x635+121+77','+repage','-resize','379x',')','-geometry',f'+{x}+{y}','-composite','-font','DejaVu-Sans-Bold','-fill','#ecf1f3' if i!=5 else '#ff8e90','-pointsize','21','-annotate',f'+{x}+{y+556}',label]
subprocess.run([*args,sys.argv[2]],check=True)
