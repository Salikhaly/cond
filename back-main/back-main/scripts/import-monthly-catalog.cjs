require('dotenv').config();const fs=require('fs'),path=require('path');
const read=p=>JSON.parse(fs.readFileSync(path.resolve('../../deploy/backups/'+p),'utf8')),runtime=read('monthly-local-runtime.json');delete process.env.DATABASE_URL;Object.assign(process.env,{DB_NAME:runtime.database,LOCAL_DEMO:'true',PUBLIC_DEMO:'false'});
const db=require('../src/database/sequelize'),M=require('../src/models/operations'),L=require('../src/models/models'),{plan,normalize}=require('../src/services/monthlyCatalogPlan');
async function main(){require('../src/services/monthlyLocalImport').localOnly();const items=plan(['09','10'].map(m=>read('monthly-import-2026-'+m+'.json')));
 const result=await db.transaction(async transaction=>{
  await db.query('SELECT pg_advisory_xact_lock(42810377)',{transaction});let addedProducts=0,addedPacks=0;
  const products=await L.Product.findAll({transaction}),materials=await M.Material.findAll({transaction}),records=[];
  for(const item of items){let p=products.find(p=>normalize(p.name)===normalize(item.name));if(!p){p=await L.Product.create({name:item.name,weight:1,quantity:0,weightTotal:0,priceTotal:0,priceForEmployee:0,is_active:true,ingredients:[],additional:{stockVerified:false,sourceWorkbookCatalog:true}},{transaction});await M.Stock.create({productId:p.id,kg:0,reservedKg:0},{transaction});products.push(p);addedProducts++;}
   const packs=await M.ProductPack.findAll({where:{productId:p.id},transaction});
   for(const kg of item.packs){if(packs.some(x=>Number(x.capacityKg)===kg))continue;const name='Коробка '+kg+' кг · из Excel (цена не указана)';let box=materials.find(m=>m.name===name);if(!box){box=await M.Material.create({name,kind:'box',unit:'шт',capacityKg:kg,quantity:0,unitCost:0,costComplete:false},{transaction});materials.push(box);}const pack=await M.ProductPack.create({productId:p.id,boxMaterialId:box.id,capacityKg:kg,filmQtyM:0,laborPerBox:0,overheadPerBox:0,active:true},{transaction});await M.PackStock.create({packId:pack.id,boxes:0,reservedBoxes:0},{transaction});packs.push(pack);addedPacks++;}
   await M.LegacyLink.upsert({id:'monthly-catalog-source:'+p.id,data:{...item,priceVerified:false,stockVerified:false,recipeInferred:false}},{transaction});records.push({productId:p.id,name:p.name,packs:packs.map(x=>Number(x.capacityKg)),hasRecipe:Boolean(await M.Recipe.findOne({where:{productId:p.id,active:true},transaction}))});
  }
  return {sourceItems:items.length,addedProducts,addedPacks,totalProducts:await L.Product.count({transaction}),totalPacks:await M.ProductPack.count({transaction}),recipes:await M.Recipe.count({where:{active:true},transaction}),records};
 });fs.writeFileSync(path.resolve('../../deploy/backups/monthly-catalog-result.json'),JSON.stringify(result,null,2));console.log(JSON.stringify(result,null,2));
}
main().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>db.close());
