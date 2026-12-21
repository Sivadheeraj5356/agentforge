import { chat } from "../../../client/packages/core/src/llm";
import { isAllowed } from "../../../client/packages/core/src/router";

const model = {provider:"ollama", id:"qwen2.5vl:3b", tier:"standard", cost:"local", free:true} as const;
if (!isAllowed(model, "free")) throw Error("Local model refused");
const {system, image, prompt} = await Bun.stdin.json();
const result = await chat(model, [
  {role:"system",content:system},
  {role:"user",content:prompt},
], undefined, {env:{}, signal:AbortSignal.timeout(300000), fetchImpl:async(url, init)=>{
  if(String(url)!=="http://localhost:11434/v1/chat/completions") throw Error("Loopback only");
  const body = JSON.parse(String(init?.body));
  body.messages[1].content = [
    {type:"image_url",image_url:{url:"data:image/png;base64,"+image}},
    {type:"text",text:prompt},
  ];
  return fetch("http://127.0.0.1:11434/v1/chat/completions",{
    ...init,redirect:"error",body:JSON.stringify({...body,max_tokens:32,temperature:0})
  });
}});
console.log(JSON.stringify(result.message.content));
