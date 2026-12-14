import {database} from '../../../lib/database.mjs';
import {handleSync} from '../../../lib/sync-http.mjs';
export const runtime='nodejs';
export const dynamic='force-dynamic';
async function handler(request){
  return handleSync(request,database);
}
export const GET=handler,PUT=handler;
