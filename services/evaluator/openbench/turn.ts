import {chat} from "../../../client/packages/core/src/llm";

import {isAllowed} from "../../../client/packages/core/src/router";
const model = {provider:"ollama",id:"qwen2.5-coder:7b",tier:"standard",cost:"local",free:true} as const;
if(!isAllowed(model,"free")) throw Error("Local model refused");
const messages=await Bun.stdin.json();
const result=await chat(model,messages,undefined,{env:{},signal:AbortSignal.timeout(270000),fetchImpl:async(url,init)=>{
 if(String(url)!=="http://localhost:11434/v1/chat/completions")throw Error("Loopback only");
 return fetch("http://127.0.0.1:11434/v1/chat/completions",{...init,redirect:"error",body:JSON.stringify({...JSON.parse(String(init?.body)),temperature:0,seed:17,max_tokens:1200})});
}});
console.log(JSON.stringify(result.message.content));
