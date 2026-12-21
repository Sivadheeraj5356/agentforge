import {chat} from "./packages/core/src/llm";
import {runTool} from "./packages/core/src/tools";
import {isAllowed} from "./packages/core/src/router";
const model = {provider:"ollama", id:process.env.MODEL_SIZE==="7b"?"qwen2.5-coder:7b":"qwen2.5-coder:1.5b", tier:"standard", cost:"local", free:true} as const;
if (!isAllowed(model, "free")) throw Error("Local model refused");
const ctx={cwd:process.cwd(),yolo:false,approve:async (action:string)=>action==="edit solution.py"};
const source=await runTool("read_file",{path:"solution.py"},ctx);
const task=await runTool("read_file",{path:"instruction.txt"},ctx);
const result=await chat(model,[
 {role:"system",content:"Complete the Python return expression. Reply with only a single expression on one line. No markdown, explanation or function definition. Use only x, y, integer literals, + - * // % comparisons, min, max, abs and conditional expressions (A if condition else B). Never use /, math, round or helper functions. Check zero and boundary inputs silently. Replace None with the expression only."},
 {role:"user",content:task+"\n"+source}
],undefined,{env:{},signal:AbortSignal.timeout(180000),fetchImpl:async(url,init)=>{
 if(String(url)!=="http://localhost:11434/v1/chat/completions")throw Error("Only loopback allowed");
 const data=JSON.parse(String(init?.body));
 return fetch("http://127.0.0.1:11434/v1/chat/completions",{...init,redirect:"error",body:JSON.stringify({...data,temperature:0,seed:17,max_tokens:128})});
}});
const expr=(result.message.content??"").trim().replace(/^```(?:python|py)?\s*/i,"").replace(/\s*```$/,"").trim().replace(/^return\s+/,"");
if(expr && expr.length<=512 && !/[\r\n]/.test(expr)){
 const outcome=await runTool("edit_file",{path:"solution.py",old_text:"None",new_text:expr},ctx);
 if(outcome!=="edited solution.py")throw Error("Edit refused");
}
console.log(JSON.stringify({usage:result.usage,model:model.id}));
