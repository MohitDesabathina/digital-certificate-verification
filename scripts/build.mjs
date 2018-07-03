import {build} from "esbuild";
await build({entryPoints:["ui/main.tsx"],outfile:".runtime/app.js",bundle:true,minify:true,
  platform:"browser",target:"es2022",legalComments:"inline"});
