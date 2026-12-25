import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';

// Offline only. Restore into a new private directory and inspect before switching KAR_DATA_DIR.
export async function stageRecovery(source,destination){
  const manifest=JSON.parse(await readFile(resolve(source,'manifest.json'),'utf8'));
  if(!Object.hasOwn(manifest,'database.json'))throw Error('Missing database');
  await mkdir(destination,{mode:0o700});
  await mkdir(resolve(destination,'media'),{mode:0o700});
  for(const [file,hash] of Object.entries(manifest)){
    if(file!=='database.json'&&!/^media\/[a-zA-Z0-9_.-]+\.(png|webp|jpg|jpeg)$/i.test(file))throw Error('Invalid media path');
    const data=await readFile(resolve(source,file));
    if(createHash('sha256').update(data).digest('hex')!==hash)throw Error('Checksum mismatch');
    if(file==='database.json'){
      const db=JSON.parse(data);
      if(!Array.isArray(db.users)||!Array.isArray(db.contacts))throw Error('Invalid database');
    }
    await writeFile(resolve(destination,file),data,{flag:'wx',mode:0o600});
  }
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  if(process.argv.length!==4)throw Error('Usage: node scripts/stage-recovery.mjs SNAPSHOT NEW_PRIVATE_DIRECTORY');
  await stageRecovery(resolve(process.argv[2]),resolve(process.argv[3]));
  console.log('Copy staged. Verify offline before changing the data directory.');
}
