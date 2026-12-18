import { build } from 'esbuild';
import { cp, rm } from 'node:fs/promises';
await build({entryPoints:['cloud/handlers.ts'],bundle:true,platform:'node',target:'node24',
  format:'cjs',outfile:'build/lambda/handlers.cjs',minify:true,legalComments:'eof'});
// Vite hashes asset names. Drop prior generated assets before packaging this build.
await rm('build/lambda/web',{recursive:true,force:true});
await cp('build/web','build/lambda/web',{recursive:true});
