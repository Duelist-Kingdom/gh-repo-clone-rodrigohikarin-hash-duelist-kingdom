import {createClient} from '@libsql/client';
import {libsqlDatabase} from './libsql-database.mjs';
import {s3Bucket} from './s3-bucket.mjs';
import {hostedAuth} from './avalon-auth.mjs';
let environment;
export function runtimeEnvironment(env=process.env) {
  if(!env.AVALON_DATABASE_URL || !env.AVALON_AUTH_URL || !env.AVALON_AUTH_SECRET)throw Error('Configure banco, endereço e segredo do Avalon.');
  const local=env.AVALON_LOCAL==='1' && env.NODE_ENV!=='production' && !env.VERCEL;
  if(!local && !/^(libsql|https):\/\//.test(env.AVALON_DATABASE_URL))throw Error('O banco de produção precisa de conexão remota segura.');
  if(!local && !env.AVALON_DATABASE_AUTH_TOKEN)throw Error('Configure a credencial do banco remoto.');
  if(!local && new URL(env.AVALON_AUTH_URL).protocol!=='https:')throw Error('O endereço de produção exige HTTPS.');
  const client=createClient({url:env.AVALON_DATABASE_URL,authToken:env.AVALON_DATABASE_AUTH_TOKEN});
  return {...env,AVALON_LOCAL:local?'1':'0',DB:libsqlDatabase(client),BUCKET:s3Bucket(env)};
}
export function getRuntime(backgroundTask) {
  environment ||= runtimeEnvironment();
  return {db:environment.DB,bucket:environment.BUCKET,auth:hostedAuth(environment,backgroundTask)};
}
