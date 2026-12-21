import {chat} from "../../../client/packages/core/src/llm";
import {runTool} from "../../../client/packages/core/src/tools";
import {isAllowed} from "../../../client/packages/core/src/router";
const model = {provider:"ollama",id:"qwen2.5-coder:7b",tier:"standard",cost:"local",free:true} as const;
if(!isAllowed(model,"free")) throw Error("Local model refused");
const task=await Bun.stdin.text();
const result=await chat(model,[
 {role:"system",content:"Produce the exact text file contents requested. Return only the raw file contents, no markdown, commands, filename, explanations or quotes."},
 {role:"user",content:task}
],undefined,{env:{},signal:AbortSignal.timeout(180000),fetchImpl:async(url,init)=>{
 if(String(url)!=="http://localhost:11434/v1/chat/completions")throw Error("Loopback only");
 return fetch("http://127.0.0.1:11434/v1/chat/completions",{...init,redirect:"error",body:JSON.stringify({...JSON.parse(String(init?.body)),temperature:0,max_tokens:512})});
}});
const content=result.message.content;
if(!content || content.length>4096) throw Error("Empty or oversized file");
const status=await runTool("write_file",{path:"answer",content},{cwd:process.cwd(),yolo:false,approve:async action=>action==="write answer"});
if(!status.startsWith("wrote answer ")) throw Error("Write refused");
