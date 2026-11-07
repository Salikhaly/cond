// Isolated local preview. No cloud synchronization, Telegram or mail delivery.
require('dotenv').config();const {Client}=require('pg'),{spawn}=require('child_process'),path=require('path'),fs=require('fs');
const database='cond_phone_test_'+Date.now(),pg=new Client({host:process.env.DB_HOST,port:process.env.DB_PORT,user:process.env.DB_USER,password:process.env.DB_PASSWORD,database:'postgres'});let web,db,server;
async function start(){
 await pg.connect();await pg.query('CREATE DATABASE "'+database+'"');delete process.env.DATABASE_URL;
 Object.assign(process.env,{DB_NAME:database,LOCAL_DEMO:'true',PUBLIC_DEMO:'false',TELEGRAM_ENABLED:'false',SYNC_AUTO:'false',SYNC_CLOUD_URL:'',SMTP_PASSWORD:'',COND_ALLOW_NEGATIVE_STOCK:'true',COND_SESSION_COOKIE:'cond_monthly_local',CLIENT_URL:'http://127.0.0.1:9003'});
 const app=require('../src/app'),ops=require('../src/services/operationsService'),M=require('../src/models/operations'),{User,Product}=require('../src/models/models');require('../src/models/accountLink');db=require('../src/database/sequelize');await db.sync();await require('../src/database/upgradeOperations')();await require('../src/database/seedLocal')();await require('../src/services/packCatalogService').ensure();await require('../src/services/packCatalogService').ensureBasePacks();
 const users=await User.findAll(),owner=users.find(u=>u.role==='super_admin').toJSON(),worker=users.find(u=>u.role==='employee').toJSON(),product=await Product.findOne(),date='2026-10-26';
 const output=await ops.production(worker,{productId:product.id,kg:10,date});await ops.postProduction(owner,output.id);await require('../src/services/expenseArticleService').ensure();
 const article=await M.ExpenseArticle.findOne({where:{name:'Плёнка',costGroup:'packaging'}});await require('../src/services/expenseService').create(owner,{articleId:article.id,name:'Плёнка — локальная проверка',amount:1000,date,method:'cash',recipient:'Тестовый поставщик'});
 const data=JSON.parse(JSON.stringify(await ops.dashboard(owner)));data.isOwner=true;data.tradeFinance=JSON.parse(JSON.stringify(await require('../src/services/tradeFinanceService').visible(owner)));
 const backup=path.resolve('../../deploy/backups');fs.mkdirSync(backup,{recursive:true});fs.writeFileSync(path.join(backup,'monthly-local-dashboard.json'),JSON.stringify(data));fs.writeFileSync(path.join(backup,'monthly-local-runtime.json'),JSON.stringify({database,url:'http://127.0.0.1:9003'}));
 server=app.listen(3003,'127.0.0.1');await new Promise(r=>server.once('listening',r));
 const log=fs.openSync(path.join(backup,'monthly-local-web.log'),'w');web=spawn(process.execPath,['scripts/local-web.js'],{cwd:path.resolve('../../front-main/front-main'),windowsHide:true,stdio:['ignore',log,log],env:{...process.env,WEB_PORT:'9003',API_PORT:'3003',WEB_HOST:'127.0.0.1'}});
 console.log('LOCAL READY http://127.0.0.1:9003 · isolated database '+database+' · report month 2026-10');
}
async function stop(){if(web)web.kill();if(server)await new Promise(r=>server.close(r));if(db)await db.close();await pg.end();process.exit();}
process.on('SIGINT',stop);process.on('SIGTERM',stop);start().catch(e=>{console.error(e.message);process.exitCode=1;});
