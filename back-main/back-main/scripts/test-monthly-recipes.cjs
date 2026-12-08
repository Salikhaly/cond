require('dotenv').config();const fs=require('fs'),path=require('path'),assert=require('assert/strict');
const runtime=JSON.parse(fs.readFileSync(path.resolve('../../deploy/backups/monthly-local-runtime.json'),'utf8'));delete process.env.DATABASE_URL;Object.assign(process.env,{DB_NAME:runtime.database,LOCAL_DEMO:'true',PUBLIC_DEMO:'false',COND_ALLOW_NEGATIVE_STOCK:'true'});
const db=require('../src/database/sequelize'),M=require('../src/models/operations'),L=require('../src/models/models'),ops=require('../src/services/operationsService');
async function test(){
 require('../src/services/monthlyLocalImport').localOnly();
 const source=JSON.parse(fs.readFileSync(path.resolve('../../deploy/backups/monthly-import-2026-10.json'),'utf8')),plan=require('../src/services/monthlyRecipePlan').plan(source),owner=(await L.User.findOne({where:{role:'super_admin'}})).toJSON();
 assert.equal(plan.recipes.filter(r=>!r.issues).length,3);assert.equal(plan.recipes.filter(r=>r.issues).length,2);
 for(const r of plan.recipes.filter(r=>!r.issues)){
  const product=await L.Product.findOne({where:{name:r.name}}),recipe=await M.Recipe.findOne({where:{productId:product.id}}),packs=await M.ProductPack.findAll({where:{productId:product.id}});
  assert.equal(Number(recipe.outputKg),r.outputKg);assert.ok(packs.length>=r.packs.length);
  for(const p of r.packs){const pack=packs.find(x=>Number(x.capacityKg)===p.kg),preview=await ops.preview(owner,{productId:product.id,packId:pack.id,boxes:p.boxes});assert.equal(preview.kg,r.outputKg);assert.equal(preview.packagingLines.length,1);assert.equal(preview.packagingLines[0].quantity,p.boxes);assert.equal(preview.laborCost,p.labor);assert.equal(preview.lines.length,r.lines.length);assert.equal(preview.costComplete,false);assert.equal(preview.costMode,'recipe');for(const line of recipe.lines){const found=preview.lines.find(l=>l.materialId===line.materialId);assert.equal(found.quantity,Number(line.quantity));}const one=await ops.preview(owner,{productId:product.id,packId:pack.id,boxes:1});assert.equal(one.packagingLines[0].quantity,1);assert.equal(one.kg,p.kg);}
 }
 assert.equal(await M.Receipt.count(),0);assert.equal(await M.Production.count(),0);assert.equal(await M.Payment.count(),0);assert.equal(await M.Material.count({where:{kind:'film'}}),0);
 assert.equal((await M.Material.findAll()).every(m=>Number(m.quantity)===0),true);
 for(const name of ['Косичка','Марципан']){const p=await L.Product.findOne({where:{name}});assert.equal(p?await M.Recipe.count({where:{productId:p.id}}):0,0);}
 console.log('PASS: 3 recipes, 4 packs; batch/one-box scaling; no duplicate packaging/labor; no fabricated stock, receipts, payroll or film; unresolved recipes held.');
}
test().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>db.close());
