import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {readWorkspace,sanitizeWorkspace} from '../src/workspace-data.mjs';
test('clean fallback, bounded owned inputs, and no credentials or unknown keys are forwarded',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'open-workbench-'));
  try{
    const file=join(dir,'workspace.json');
    const sample=await readWorkspace(file);
    assert.equal(sample.items.length,8);
    assert.equal(sample.dailyProjects.length,3);
    const data=sanitizeWorkspace({ignored:true,items:[{title:'Sample',secret:'private',sources:[{url:'https://example.org/a?token=hidden#anchor'},{url:'https://user:password@example.org/b'},{url:'file:///tmp/a'},{url:'https://example.org.evil.example/c'}]}]});
    assert.equal(data.items[0].secret,undefined);
    assert.equal(data.items[0].sources[0].url,'https://example.org/a');
    assert.equal(data.items[0].sources[1].available,false);
    assert.equal(data.items[0].sources[2].available,false);
    assert.equal(data.ignored,undefined);
    await writeFile(file,'not JSON');
    assert.equal((await readWorkspace(file)).unavailable,true);
  }finally{await rm(dir,{recursive:true,force:true});}
});
