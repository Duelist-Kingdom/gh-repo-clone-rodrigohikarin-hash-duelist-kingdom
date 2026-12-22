import {response} from '../../../../lib/sync-http.mjs';
export const runtime='nodejs',dynamic='force-dynamic';
export function GET(){
  const configured=!!process.env.TURSO_DATABASE_URL&&!!process.env.TURSO_AUTH_TOKEN;
  return response({service:'avalon-connection-api',protocol:1,
    status:configured?'configured':'configuration_required',
    synchronization:'/api/sync',databaseConnectionVerified:false},configured?200:503);
}
