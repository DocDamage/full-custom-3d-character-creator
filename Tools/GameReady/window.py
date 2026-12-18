"""Local desktop front end launched from the Character Lab editor menu."""
from pathlib import Path
import json
import os
import shutil
import subprocess
import tkinter as tk
from tkinter import ttk, filedialog
import tempfile

HERE=Path(__file__).resolve().parent


class Window:
    def __init__(self,root):
        self.root=root
        root.title('Character Lab    /    Make Game Ready')
        root.resizable(True,False)
        root.minsize(630,480)
        root.columnconfigure(0,weight=1)
        frame=ttk.Frame(root,padding=22)
        frame.grid(sticky='nsew')
        frame.columnconfigure(1,weight=1)
        self.controls={}
        self.report=None
        self.process=None
        self.log=None
        def entry(row,label,key,picker=None):
            ttk.Label(frame,text=label).grid(row=row,column=0,sticky='w',pady=5)
            value=tk.StringVar()
            self.controls[key]=value
            ttk.Entry(frame,textvariable=value,width=45).grid(row=row,column=1,padx=10,sticky='ew')
            if picker:
                def select():
                    name=filedialog.askopenfilename(filetypes=[(label,picker)])
                    if name:
                        value.set(name)
                ttk.Button(frame,text='Choose…',command=select).grid(row=row,column=2)
        def tick(row,key,title):
            self.controls[key]=tk.BooleanVar()
            ttk.Checkbutton(frame,text=title,variable=self.controls[key]).grid(row=row,columnspan=3,sticky='w',pady=4)
        ttk.Label(frame,text='Make Game Ready',font=('Segoe UI Semibold',17)).grid(row=0,columnspan=3,sticky='w')
        ttk.Label(frame,text='Each run creates a new folder. Source meshes stay unchanged.').grid(row=1,columnspan=3,sticky='w',pady=(4,14))
        entry(2,'Model','input','*.glb *.vrm *.fbx *.obj')
        ttk.Label(frame,text='Destination').grid(row=3,column=0,sticky='w')
        self.target=tk.StringVar(value='unreal')
        ttk.Combobox(frame,state='readonly',textvariable=self.target,values=['unreal','unity','godot','blender','mixamo','vrm','glb']).grid(row=3,column=1,sticky='ew',padx=10,pady=5)
        entry(4,'VRM metadata','meta','*.json')
        entry(5,'LOD ratios  (0.5,0.25)','lod')
        tick(6,'uv','Unwrap missing primary UVs with xatlas')
        tick(7,'retopo','Retopologize a static copy and bake diffuse color in Blender')
        ttk.Separator(frame).grid(row=8,columnspan=3,sticky='ew',pady=10)
        ttk.Label(frame,text='Optional garment fit    /    exact node names in a shared bind pose').grid(row=9,columnspan=3,sticky='w')
        entry(10,'Body node','body')
        entry(11,'Layers, inner to outer (CSV)','layers')
        entry(12,'Clearance  (0–10 mm)','clearance')
        tick(13,'transfer','Transfer weights from the body to an unskinned garment')
        tick(14,'poses','Check garment clearance at five poses per animation')
        tick(15,'weightxfer','Use WeightXfer and compare with nearest-triangle weights')
        entry(16,'Shader from look','look','*.hcc')
        self.status=tk.StringVar(value='Ready')
        ttk.Label(frame,textvariable=self.status,wraplength=560).grid(row=17,columnspan=3,sticky='w',pady=14)
        self.run=ttk.Button(frame,text='Process copy',command=self.start)
        self.run.grid(row=18,column=0,sticky='w')
        self.open=ttk.Button(frame,text='Open output folder',state='disabled',command=lambda:os.startfile(self.report.parent))
        self.open.grid(row=18,column=1,sticky='e',padx=10)
        root.protocol('WM_DELETE_WINDOW',self.close)

    def start(self):
        if self.process:
            return
        source=Path(self.controls['input'].get())
        if not source.is_file():
            self.status.set('Choose a GLB, VRM, FBX or OBJ file.')
            return
        if not shutil.which('node') or not (HERE/'node_modules').is_dir():
            self.status.set('Install Node and run the Game Ready setup first.')
            return
        cmd=['node',str(HERE/'ready.mjs'),str(source.resolve()),'--target',self.target.get()]
        for key,var in self.controls.items():
            if key=='input' or not var.get():
                continue
            cmd.append('--'+key)
            if not isinstance(var,tk.BooleanVar):
                cmd.append(var.get().strip())
        self.log=tempfile.TemporaryFile()
        self.process=subprocess.Popen(cmd,cwd=HERE,stdout=self.log,stderr=subprocess.STDOUT,
                                     creationflags=getattr(subprocess,'CREATE_NO_WINDOW',0))
        self.status.set('Processing and validating…')
        self.run.configure(state='disabled')
        self.open.configure(state='disabled')
        self.root.after(300,self.poll)

    def poll(self):
        if self.process.poll() is None:
            self.root.after(300,self.poll)
            return
        self.process=None
        self.log.seek(0)
        lines=self.log.read().decode('utf8','replace').splitlines()
        self.log.close()
        self.run.configure(state='normal')
        self.report=Path(lines[-1]) if lines else None
        if not self.report or not self.report.is_file():
            self.status.set('Processing failed. '+' '.join(lines)[-240:])
            return
        result=json.loads(self.report.read_text(encoding='utf8'))
        self.open.configure(state='normal')
        if result['status']=='ok':
            stats=result['artifacts'][0]
            self.status.set(f"Created {result['delivery']}  ·  {stats['triangles']:,} triangles. "+
                            ' '.join(result['warnings']))
        else:
            self.status.set(result['error'][:280])

    def close(self):
        if self.process:
            self.status.set('Processing is still running. Close after validation finishes.')
        else:
            self.root.destroy()


if __name__=='__main__':
    view=tk.Tk()
    Window(view)
    view.mainloop()
