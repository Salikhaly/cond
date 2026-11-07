// Reference-file migration for an explicitly disposable LOCAL database only.
const {createHash,randomUUID}=require('crypto'),db=require('../database/sequelize'),M=require('../models/operations'),L=require('../models/models');
const normalize=v=>String(v||'').trim().toLocaleLowerCase('ru').replace(/\s+/g,' ');
function localOnly(){if(!/^cond_phone_test_\d+$/.test(db.config.database||'')||process.env.LOCAL_DEMO!=='true'||process.env.PUBLIC_DEMO==='true')throw Error('Monthly reference import is restricted to an isolated local database');}
async function importMonthly(source){
 localOnly();require('./historyWorkbookService').validate(source);
 return db.transaction(async transaction=>{
  await db.query('SELECT pg_advisory_xact_lock(42810377)',{transaction});
  const marker='monthly-native:'+source.sourceHash,old=await M.LegacyLink.findByPk(marker,{transaction});if(old)return {...old.data,repeated:true};
  const prior=await M.HistoryWorkbook.findOne({where:{name:source.name},transaction});if(prior&&prior.sourceHash!==source.sourceHash)throw Error('Changed workbook requires a new comparison, not automatic reimport');
  await require('./historyWorkbookService').importWorkbook(source,transaction);
  const admin=await L.User.findOne({where:{role:'super_admin'},transaction}),rep=await L.User.findOne({where:{role:'representative'},transaction});if(!admin||!rep)throw Error('Local owner and representative accounts required');
  const products=await L.Product.findAll({transaction}),customers=await M.Customer.findAll({transaction}),relations=await L.BusinessRelation.findAll({transaction});
  const productMap=new Map(products.map(p=>[normalize(p.name),p])),customerMap=new Map(customers.map(c=>[normalize(c.name),c])),relationMap=new Map(relations.map(c=>[normalize(c.name),c]));
  const [category]=await L.OutcomeCategory.findOrCreate({where:{name:'Excel · требуется назначение'},transaction});let sales=0,expenses=0;
  for(const row of source.records){
   const trace='monthly-row:'+createHash('sha256').update(source.sourceHash+':'+row.key).digest('hex');
   if(row.kind==='expense'){
    const out=await L.Outcome.create({recipient:row.party||'Не указан',name:row.name,weight:row.factor,unitPrice:row.price,quantity:Math.max(1,Math.round(row.count)),totalAmount:row.amount,date:row.date,outcomeCategoryId:category.id},{transaction});
    await M.ExpenseMeta.create({outcomeId:out.id,kind:'unknown',category:row.party||'Без назначения',subcategory:row.name,method:'unknown',comment:source.name+' · '+row.sheet+'!G'+row.row+' · назначение и способ оплаты не подтверждены',actorId:admin.id,actorName:admin.name},{transaction});
    await M.LegacyLink.create({id:trace,data:{source:source.name,sheet:row.sheet,row:row.row,outcomeId:out.id,kind:'expense'}},{transaction});expenses++;continue;
   }
   let product=productMap.get(normalize(row.name));if(!product){product=await L.Product.create({name:row.name,weight:1,quantity:0,weightTotal:0,priceTotal:0,priceForEmployee:0,is_active:true,ingredients:[],additional:{sourceWorkbook:source.name,stockVerified:false}},{transaction});productMap.set(normalize(row.name),product);await M.Stock.create({productId:product.id,kg:0,reservedKg:0},{transaction});}
   let customer=customerMap.get(normalize(row.party));if(!customer){customer=await M.Customer.create({name:row.party||'Клиент из Excel',debtScope:'company'},{transaction});customerMap.set(normalize(row.party),customer);}
   let relation=relationMap.get(normalize(row.party));if(!relation){relation=await L.BusinessRelation.create({name:row.party||'Клиент из Excel',category:'clients',is_active:true},{transaction});relationMap.set(normalize(row.party),relation);}
   const kg=row.unit==='кг'?row.quantity:0,id=randomUUID(),order=await M.Order.create({id,userId:rep.id,company:customer.name,status:'shipped',deliveryDate:row.date,shippedAt:new Date(row.date+'T12:00:00+05:00'),total:row.amount,note:'Исторический импорт · '+source.name+' · '+row.key+' · оплаты и начальные остатки не сверены',lines:[{productId:product.id,name:product.name,kg,price:row.price,unit:row.unit,sourceWeight:row.factor,sourceCount:row.count,sourcePrice:row.price}]},{transaction});
   const income=await L.Income.create({productId:product.id,businessRelationId:relation.id,weight:row.factor,quantity:row.count,totalWeight:kg,unitPrice:row.price,totalAmount:row.amount,date:row.date},{transaction});
   await M.LegacyLink.create({id:'shipment:'+id+':'+product.id,data:{incomeId:income.id,source:row.key,unit:row.unit,historical:true}},{transaction});
   await M.LegacyLink.create({id:trace,data:{source:source.name,sheet:row.sheet,row:row.row,orderId:order.id,incomeId:income.id,kind:'sale',paymentNote:row.paymentNote||null,paymentVerified:false,stockVerified:false}},{transaction});sales++;
  }
  const result={source:source.name,period:source.period,sheets:source.sheets.length,sales,expenses,totals:source.totals,reviews:source.reviews,excludedWaffleBlock:'1500 ₸ — сохранён без начислений',paymentsVerified:false,stockVerified:false};
  await M.LegacyLink.create({id:marker,data:result},{transaction});return result;
 });
}
async function read(actor,query={}){
 localOnly();await require('./authorityService').owner(actor);
 if(query.id)return require('./historyWorkbookService').read(actor,query);
 const rows=await M.HistoryWorkbook.findAll({attributes:['id','name','period','payload'],order:[['period','ASC']]});return rows.map(r=>({id:r.id,name:r.name,period:r.period,counts:r.payload.counts,totals:r.payload.totals,reviews:r.payload.reviews,sheets:r.payload.sheets.map(s=>({name:s.name,rowCount:s.rowCount,columnCount:s.columnCount}))}));
}
module.exports={importMonthly,read,localOnly};
