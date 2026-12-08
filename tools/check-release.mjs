import assert from 'node:assert/strict';
import { readdir,readFile } from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('..',import.meta.url));
const forbid=[new RegExp(['tap','now'].join('\\s*'),'i'),new RegExp(['lark','suite'].join(''),'i'),new RegExp(['fei','shu'].join(''),'i'),new RegExp(['liu','1'].join(''),'i'),new RegExp(['Codex','DepthWork'].join(''),'i'),/[a-f0-9-]{36}~[a-f0-9]{32}/i,/(?:ghp_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{40,}|sk-(?:proj-)?[A-Za-z0-9_-]{35,}|BEGIN (?:RSA |OPENSSH |EC )?PRIVATE KEY)/,/[A-Z]:[\\/]+Users[\\/]+[^.]/,new RegExp(['刘','晨'].join('')),new RegExp(['红','猴子'].join(''))];
const allow=new Set(['.gitignore','LICENSE','README.md','SECURITY.md','package.json','demo/index.html','demo/demo.mjs','demo/style.css','src/workbench.js','src/native-host.mjs','src/cdp-client.mjs','src/sample-data.mjs','src/workspace-data.mjs','tools/check-release.mjs','tools/serve-demo.mjs','windows/start.ps1','examples/workspace.example.json','examples/projects.example.json','test/workspace.test.mjs']);
async function walk(dir){
  const items=await readdir(dir,{withFileTypes:true});
  for(const i of items){
    if(dir===root&&i.name==='.git')continue;
    const full=path.join(dir,i.name),rel=path.relative(root,full).split(path.sep).join('/');
    assert(!i.isSymbolicLink(),'No symlinks: '+rel);
    if(i.isDirectory()){await walk(full);continue;}
    assert(allow.delete(rel),'Unexpected bundled path: '+rel);
    const text=await readFile(full,'utf8');
    for(const re of forbid) assert(!re.test(text.replace(/base64,[A-Za-z0-9+/=]{100,}/g,'base64,embedded-art')),'Sensitive marker: '+rel+' '+re);
  }
}
await walk(root);
assert.equal(allow.size,0,'Missing source files: '+[...allow].join(','));
console.log('Checked 19 allowlisted source, example and documentation files.');

