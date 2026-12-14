import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import crypto from 'node:crypto';
const root=path.dirname(fileURLToPath(import.meta.url));
const manifest=JSON.parse(await fs.readFile(path.join(root,'manifesto.json'),'utf8'));
const out=path.join(root,'restaurados');await fs.mkdir(out,{recursive:true});
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
for(const bundle of manifest){const chunks=[];for(const part of bundle.parts){if(path.basename(part.file)!==part.file)throw Error('Nome de parte inválido');const bytes=await fs.readFile(path.join(root,part.file));if(bytes.length!==part.bytes||hash(bytes)!==part.sha256)throw Error('Parte inválida: '+part.file);chunks.push(bytes);}const bytes=Buffer.concat(chunks);if(bytes.length!==bundle.bytes||hash(bytes)!==bundle.sha256)throw Error('Bundle inválido');const dest=path.join(out,bundle.file);if(await fs.stat(dest).catch(()=>null)){if(hash(await fs.readFile(dest))!==bundle.sha256)throw Error('Já existe um arquivo diferente: '+dest);}else await fs.writeFile(dest,bytes,{flag:'wx'});console.log('Verificado: '+bundle.file);}
