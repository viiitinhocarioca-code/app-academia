import "dotenv/config";
import {setTimeout as delay} from "node:timers/promises";
import {db} from "../../src/lib/db";
import {publishDueScheduledPlans} from "../../src/modules/periodization/service";

const stop=new AbortController();
process.once("SIGINT",()=>stop.abort());
process.once("SIGTERM",()=>stop.abort());
async function main(){
 const once=process.argv.includes("--once");
 do{
   try{
     const {count}=await publishDueScheduledPlans();
     console.log(new Date().toISOString(),"Fichas publicadas",count);
   }catch{
     console.error("Falha na publicação programada. Confira a conexão e a configuração do banco.");
     if(once){process.exitCode=1;return}
   }
   if(once)return;
   await delay(60000,undefined,{signal:stop.signal}).catch(()=>{});
 }while(!stop.signal.aborted);
}
main().finally(()=>db.$disconnect());
