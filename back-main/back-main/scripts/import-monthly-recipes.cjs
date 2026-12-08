require('dotenv').config();
const fs=require('fs'),path=require('path');
const runtime=JSON.parse(fs.readFileSync(path.resolve('../../deploy/backups/monthly-local-runtime.json'),'utf8'));
delete process.env.DATABASE_URL;Object.assign(process.env,{DB_NAME:runtime.database,LOCAL_DEMO:'true',PUBLIC_DEMO:'false'});
const db=require('../src/database/sequelize'),M=require('../src/models/operations'),L=require('../src/models/models');
const {plan}=require('../src/services/monthlyRecipePlan');
const source=JSON.parse(fs.readFileSync(path.resolve('../../deploy/backups/monthly-import-2026-10.json'),'utf8')),data=plan(source);
const key='monthly-recipes:v1:'+source.sourceHash;
const names={'Ун':'Мука','су':'Вода','туз':'Соль','кант':'Сахар','жумыртка':'Яйца','суйык май':'Масло растительное','дрожж':'Дрожжи','варенка':'Варёнка','Слойка':'Слойка','Масса':'Масса','мак':'Мак'};
async function main(){
 require('../src/services/monthlyLocalImport').localOnly();await db.authenticate();
 const result=await db.transaction(async transaction=>{
  await db.query('SELECT pg_advisory_xact_lock(42810377)',{transaction});
  const old=await M.LegacyLink.findByPk(key,{transaction});if(old)return {...old.data,repeated:true};
  const owner=await L.User.findOne({where:{role:'super_admin'},transaction}),imported=[],pending=[];
  const materials=await M.Material.findAll({transaction});
  async function material(name,unit,kind,price,capacityKg){
   let m=materials.find(m=>m.name===name);
   if(!m){m=await M.Material.create({name,unit,kind,capacityKg,quantity:0,unitCost:price??0,costComplete:price!==null&&price!==undefined},{transaction});materials.push(m);}
   return m;
  }
  for(const recipe of data.recipes){
   if(recipe.issues){pending.push(recipe);continue;}
   let product=await L.Product.findOne({where:{name:recipe.name},transaction});
   if(!product){product=await L.Product.create({name:recipe.name,weight:1,quantity:0,weightTotal:0,priceTotal:0,priceForEmployee:0,is_active:true,ingredients:[],additional:{stockVerified:false}},{transaction});await M.Stock.create({productId:product.id,kg:0,reservedKg:0},{transaction});}
   if(await M.Recipe.findOne({where:{productId:product.id},transaction}))throw Error('Existing recipe requires explicit comparison: '+recipe.name);
   const lines=[];
   for(const row of recipe.lines){if(!(Number(row.quantity)>0))throw Error('Missing quantity '+recipe.name+' '+row.cell);const name=names[row.name]||row.name,m=await material(name,row.name==='жумыртка'?'шт':row.name==='суйык май'?'л':'кг','raw',row.price);lines.push({materialId:m.id,quantity:Number(row.quantity)});}
   await M.Recipe.create({productId:product.id,outputKg:recipe.outputKg,lines,overhead:0,version:1,active:true},{transaction});
   await require('../src/services/manualCostService').save(owner,product.id,{manualCostEnabled:false},transaction);
   const packs=[];
   for(const p of recipe.packs){if(Math.abs(p.kg*p.boxes-recipe.outputKg)>0.0001)throw Error('Box weight mismatch '+recipe.name);const box=await material('Коробка '+p.kg+' кг · '+p.price+' ₸ (Excel)','шт','box',p.price,p.kg);
    const pack=await M.ProductPack.create({productId:product.id,boxMaterialId:box.id,capacityKg:p.kg,filmQtyM:0,laborPerBox:p.labor/p.boxes,overheadPerBox:0,active:true},{transaction});await M.PackStock.create({packId:pack.id,boxes:0,reservedBoxes:0},{transaction});packs.push({id:pack.id,...p});}
   await M.LegacyLink.create({id:'monthly-recipe-source:'+product.id,data:{...recipe,source:data.source,sourceHash:data.sourceHash,pricesAreReferences:true,stockVerified:false}},{transaction});
   imported.push({name:recipe.name,productId:product.id,outputKg:recipe.outputKg,ingredients:lines.length,packs});
  }
  const result={source:data.source,imported,pending,semiFinished:data.semiFinished,notes:['Остатки, приходы, денежные операции и зарплаты не создавались.','Цены материалов — справочные из Excel, не подтверждённые закупки. Общие материалы используют первую цену из датированного расчёта 19.10.2026; исходные цены каждого состава сохранены отдельно.','Оплата труда из Excel учтена в ставке коробки; индивидуальные условия сотрудников имеют приоритет.']};
  await M.LegacyLink.create({id:key,data:result},{transaction});return result;
 });
 fs.writeFileSync(path.resolve('../../deploy/backups/monthly-recipes-result.json'),JSON.stringify(result,null,2));console.log(JSON.stringify(result,null,2));
}
main().catch(e=>{console.error(e.message);process.exitCode=1;}).finally(()=>db.close());
