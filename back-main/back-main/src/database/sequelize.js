const {Sequelize}=require('sequelize');
const logger=require('../logger/winstonLogger');
const options={dialect:'postgres',logging:process.env.SQL_LOG==='true'?msg=>logger.info(msg):false};
const databaseUrl=process.env.SUPABASE_DATABASE_URL;
if(process.env.NODE_ENV==='production'&&(!databaseUrl||!process.env.SUPABASE_POOLER_HOST))throw new Error('SUPABASE_DATABASE_URL and SUPABASE_POOLER_HOST are required in production');
if(databaseUrl){
 const parsedUrl=new URL(databaseUrl);
 if(process.env.SUPABASE_POOLER_HOST)parsedUrl.hostname=process.env.SUPABASE_POOLER_HOST;
 module.exports=new Sequelize(parsedUrl.toString(),{...options,pool:{max:3,min:0,idle:10000,acquire:30000},dialectOptions:{ssl:{require:true,rejectUnauthorized:false}}});
}else{
 module.exports=new Sequelize(process.env.DB_NAME,process.env.DB_USER,process.env.DB_PASSWORD,{...options,host:process.env.DB_HOST||'localhost',port:process.env.DB_PORT});
}
