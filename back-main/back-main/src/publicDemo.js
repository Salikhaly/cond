const {Client}=require('pg');
const db=require('./database/sequelize');
require('./models/models');require('./models/operations');require('./models/sync');
const {State}=require('./models/sync');
const app=require('./app');
let ready;
const schemaKeys=['schema:returns:v1','schema:payroll-sales:v1','schema:trade-finance:v1','schema:stock-value:v1','schema:packaging:v1','schema:expenses:v1','schema:stock-counts:v1','schema:receipt-drafts:v1','schema:authority:v1','schema:daily-pay:v1','schema:cost-groups:v1','schema:mobile-money:v1','schema:receipt-packs-advances:v1','schema:supplier-prices:v1','schema:client-bonuses:v1','schema:advance-schedule:v1','schema:parents:v1','schema:act-register:v1','schema:staff-tasks-account-links:v1','schema:receipt-corrections-shared-box:v1','schema:material-cost-quality:v1','schema:client-price-catalog:v1'];
async function schemaReady(preserveExisting){
 const required=[...schemaKeys,...(preserveExisting?[]:[require('./services/packCatalogService').marker,require('./services/packCatalogService').baseMarker])];
 const base=preserveExisting?'supabase-existing-ready:v1':'public-demo-ready:v1';
 const rows=await State.findAll({attributes:['key'],raw:true});const present=new Set(rows.map(row=>row.key));
 return present.has(base)&&required.every(key=>present.has(key));
}
function validate(){
 if(process.env.PUBLIC_DEMO!=='true'||process.env.LOCAL_DEMO!=='true')throw Error('Public demo deployment requires explicit demo flags');
 if(!process.env.SECRET_KEY||process.env.SECRET_KEY.length<48)throw Error('A separate signing key is required');
 if(process.env.SYNC_CLOUD_URL||process.env.SYNC_ROLE==='cloud')throw Error('Public demo cannot connect to a working instance');
 if(process.env.ALLOW_LOCAL_PUBLIC_DEMO_TEST==='true'&&!process.env.VERCEL)return;
 const url=new URL(process.env.SUPABASE_DATABASE_URL||'');
 const poolerHost=process.env.SUPABASE_POOLER_HOST||'';
 if(poolerHost!=='aws-1-ap-southeast-2.pooler.supabase.com'||url.username!=='postgres.woebkxgfnanhniavcfwe')throw Error('The configured database must be the approved COND Supabase project');
 if(new URL(process.env.CLIENT_URL||'').protocol!=='https:')throw Error('Public demo requires HTTPS');
}
async function bootstrap(){
 validate();console.info('COND bootstrap: connecting to Supabase');await db.authenticate();console.info('COND bootstrap: database authenticated');
 const [stateSchema]=await db.query("SELECT to_regclass('public.sync_states') AS name");
 const recordedClean=stateSchema[0].name&&!!await State.findByPk('client-clean-start:v1');
 const [existing]=await db.query("SELECT EXISTS(SELECT 1 FROM public.users) OR EXISTS(SELECT 1 FROM public.products) OR EXISTS(SELECT 1 FROM public.materials) OR EXISTS(SELECT 1 FROM public.receipt_documents) OR EXISTS(SELECT 1 FROM public.shipment_orders) AS populated");
 const preserveExisting=Boolean(recordedClean||existing[0].populated);
 const [schema]=await db.query("SELECT to_regclass('public.products') AS products, COALESCE(to_regclass('public.selling_prices'),to_regclass('public.selling_price')) AS prices, to_regclass('public.receipt_documents') AS receipts");
 if(!preserveExisting&&schema[0].products&&schema[0].prices){await require('./services/workbookPriceCorrections').apply();}
 const [tables]=await db.query("SELECT to_regclass('public.sync_states') AS name");
 if(tables[0].name&&await schemaReady(preserveExisting))return;
 const lockUrl=new URL(process.env.SUPABASE_DATABASE_URL_UNPOOLED||process.env.SUPABASE_DATABASE_URL||'');
 lockUrl.hostname=process.env.SUPABASE_POOLER_HOST||lockUrl.hostname;
 const lock=new Client(process.env.ALLOW_LOCAL_PUBLIC_DEMO_TEST==='true'&&!process.env.VERCEL?{host:process.env.DB_HOST,port:process.env.DB_PORT,user:process.env.DB_USER,password:process.env.DB_PASSWORD,database:process.env.DB_NAME}:{connectionString:lockUrl.toString(),ssl:{require:true,rejectUnauthorized:false}});
 console.info('COND bootstrap: opening migration lock');await lock.connect();console.info('COND bootstrap: migration lock connection ready');
 try{
  await lock.query('SELECT pg_advisory_lock(42810277)');console.info('COND bootstrap: migration lock acquired');
  const check=await lock.query("SELECT to_regclass('public.sync_states') AS name");
  if(check.rows[0].name&&await schemaReady(preserveExisting))return;
  // The approved Supabase database already contains every registered COND
  // table. Avoid Sequelize's full-table introspection on each cold serverless
  // start; apply only the explicit, idempotent operational schema upgrades.
  console.info('COND bootstrap: applying operational schema upgrades');await require('./database/upgradeOperations')();console.info('COND bootstrap: schema upgrades complete');
  if(!preserveExisting&&!await State.findByPk('public-demo-ready:v1'))await require('./database/seedPublicDemo')();
  if(!preserveExisting)await require('./database/seedDemoPrices')();
  // A populated customer database owns its own packaging nomenclature. Do not
  // recreate legacy built-in boxes/film during a production bootstrap.
  if(!preserveExisting){
   await require('./services/packCatalogService').ensure();
   await require('./services/packCatalogService').ensureBasePacks();
  }
  await State.findOrCreate({where:{key:'schema:supplier-prices:v1'},defaults:{value:{version:1}}});
  await State.findOrCreate({where:{key:'schema:client-bonuses:v1'},defaults:{value:{version:1}}});
  await State.findOrCreate({where:{key:'schema:advance-schedule:v1'},defaults:{value:{version:1}}});
  await State.findOrCreate({where:{key:'schema:parents:v1'},defaults:{value:{version:1}}});
  await State.findOrCreate({where:{key:'schema:act-register:v1'},defaults:{value:{version:1}}});
  await State.findOrCreate({where:{key:'schema:staff-tasks-account-links:v1'},defaults:{value:{version:1}}});
  await State.findOrCreate({where:{key:'schema:material-cost-quality:v1'},defaults:{value:{version:1}}});
  await State.findOrCreate({where:{key:'schema:client-price-catalog:v1'},defaults:{value:{version:1}}});
  await State.findOrCreate({where:{key:'schema:receipt-corrections-shared-box:v1'},defaults:{value:{version:1}}});
  await State.findOrCreate({where:{key:'schema:mobile-money:v1'},defaults:{value:{version:1}}});
  await State.findOrCreate({where:{key:'schema:receipt-packs-advances:v1'},defaults:{value:{version:1}}});
  await State.findOrCreate({where:{key:'schema:daily-pay:v1'},defaults:{value:{version:1}}});
  await State.findOrCreate({where:{key:'schema:cost-groups:v1'},defaults:{value:{version:1}}});
  await State.findOrCreate({where:{key:'schema:authority:v1'},defaults:{value:{version:1}}});
  await State.findOrCreate({where:{key:'schema:receipt-drafts:v1'},defaults:{value:{version:1}}});
  await State.findOrCreate({where:{key:'schema:stock-counts:v1'},defaults:{value:{version:1}}});
  await State.findOrCreate({where:{key:'schema:expenses:v1'},defaults:{value:{version:1}}});
  await State.findOrCreate({where:{key:'schema:packaging:v1'},defaults:{value:{version:1}}});
  await State.findOrCreate({where:{key:'schema:stock-value:v1'},defaults:{value:{version:1}}});
  await State.findOrCreate({where:{key:'schema:trade-finance:v1'},defaults:{value:{version:1}}});
  await State.findOrCreate({where:{key:'schema:payroll-sales:v1'},defaults:{value:{version:1}}});
  await State.findOrCreate({where:{key:'schema:returns:v1'},defaults:{value:{version:1}}});
  if(preserveExisting)await State.findOrCreate({where:{key:'supabase-existing-ready:v1'},defaults:{value:{version:1}}});
 }finally{await lock.query('SELECT pg_advisory_unlock(42810277)');await lock.end();}
}
module.exports=async(req,res)=>{
 const pathname=new URL(req.url,'https://demo.invalid').pathname;
 if(pathname.startsWith('/api/sync')||pathname.startsWith('/api/auth/')&&!['/api/auth/refresh','/api/auth/logout'].includes(pathname)){res.statusCode=404;res.setHeader('Content-Type','application/json');res.end(JSON.stringify({message:'В демоверсии используйте вход по выбранной роли'}));return;}
 try{if(!ready)ready=bootstrap().catch(e=>{ready=null;throw e});await ready;
 const telegram=require('./services/telegramService');
 if(pathname.startsWith('/api/telegram/cron/')){
  const expected=process.env.CRON_SECRET;
  const supplied=req.headers.authorization||'';
  const hash=v=>require('crypto').createHash('sha256').update(v).digest();
  if(!expected||!require('crypto').timingSafeEqual(hash(supplied),hash('Bearer '+expected))){res.statusCode=401;res.setHeader('Content-Type','application/json');res.end(JSON.stringify({message:'Unauthorized'}));return;}
  if(req.method!=='GET'){res.statusCode=405;res.end();return;}
  const result=await telegram.tick({limit:4});res.setHeader('Content-Type','application/json');res.setHeader('Cache-Control','no-store');res.end(JSON.stringify(result));return;
 }
 if(process.env.VERCEL&&telegram.config().enabled&&telegram.config().ready){
  const work=new Promise(resolve=>res.once('finish',()=>{if(res.statusCode>=400)return resolve();telegram.tick({limit:3}).catch(()=>console.error('Telegram queue processing failed')).finally(resolve);}));
  require('@vercel/functions').waitUntil(work);
 }
 return app(req,res);}catch(e){console.error('Demo initialization:',e.stack||e.message);res.statusCode=503;res.setHeader('Content-Type','application/json');res.end(JSON.stringify({message:'Демоверсия запускается. Повторите через несколько секунд.'}));}
};
