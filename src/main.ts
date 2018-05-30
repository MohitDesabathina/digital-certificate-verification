import { mkdirSync } from "node:fs";
import { launch } from "./http.ts";
mkdirSync(".runtime",{recursive:true});
const app=await launch(".runtime/registry.sqlite");
console.log("Issuer desk",app.desk);
console.log("Verification",app.verification+"/verify");
process.once("SIGINT",()=>void app.close());
process.once("SIGTERM",()=>void app.close());
