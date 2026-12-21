import { runTool } from "./tools";
import { readdir, lstat } from "node:fs/promises";
import { join } from "node:path";

const cwd = process.argv[2] ?? "/workspace";
const ctx = {cwd, yolo:false, approve:async (action:string)=>action.startsWith("edit ")};
let scanned=0, changed=0, entries=0;
async function inspect(folder:string, depth:number) {
 for(const entry of await readdir(join(cwd,folder),{withFileTypes:true})){
  if (++entries>500 || scanned>=40 || changed>=4) return;
  if(entry.isSymbolicLink() || /^(\.|test|__|vendor|node_modules|venv)/i.test(entry.name)) continue;
  const path=join(folder,entry.name);
  if(entry.isDirectory() && depth<3) await inspect(path,depth+1);
  if(!entry.isFile() || !path.endsWith(".py") || path.endsWith("_test.py")) continue;
  const info=await lstat(join(cwd,path));
  if(info.size>59000 || info.nlink!==1) continue;
  const source=await runTool("read_file",{path},ctx);
  scanned++;
  if(!/offset/i.test(source)) continue;
  const plan=Bun.spawnSync(["python","-I",join(import.meta.dir,"plan.py")],{stdin:Buffer.from(source),stdout:"pipe",stderr:"pipe"});
  if(!plan.success) continue;
  const edits=JSON.parse(plan.stdout.toString());
  if(edits.length!==1) continue;
  const [old_text,new_text]=edits[0];
  const result=await runTool("edit_file",{path,old_text,new_text},ctx);
  if(result.startsWith("edited "))changed++;
 }
}
await inspect("",0);
console.log(JSON.stringify({agent:"shellcode-sql-v1",scanned,changed}));
