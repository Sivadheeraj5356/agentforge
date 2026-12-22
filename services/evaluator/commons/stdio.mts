/** JSONL environment for external policies. No model credentials or remote execution. */
import {readSync,writeSync,writeFileSync} from "node:fs";
import {defaults,protocol,simulate} from "../../../apps/web/src/modules/evaluations/commons.ts";

const [output,seed="42",rounds="120",scenario="drought",memory="on"]=process.argv.slice(2);
if(!output||!["on","off"].includes(memory)) throw Error("Expected OUTPUT [SEED ROUNDS SCENARIO on|off]");
const config={...defaults,seed:Number(seed),rounds:Number(rounds),scenario:scenario as typeof defaults.scenario,memory:memory==="on"};
const input=Buffer.alloc(4096);
const run=simulate(config,view=>{
 writeSync(1,JSON.stringify(view)+"\n");
 let i=0;
 while(i<input.length){
  if(!readSync(0,input,i,1,null))throw Error("Incomplete episode");
  if(input[i]===10)break;
  i++;
 }
 if(i===input.length)throw Error("Oversized response");
 return JSON.parse(input.toString("utf8",0,i));
});
writeFileSync(output,JSON.stringify({protocol,...run,config:{...config,policy:"external"}}),{flag:"wx",mode:0o600});

