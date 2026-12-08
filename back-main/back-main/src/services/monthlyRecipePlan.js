// Explicit source coordinates; quantities are batch quantities, never receipts.
function plan(source){
 const sheet=name=>{const s=source.sheets.find(s=>s.name===name);if(!s)throw Error('Missing source sheet '+name);return (col,row)=>{const c=s.rows.find(r=>r.row===row)?.cells[col];return c?.cached??c?.value??null;};};
 const a=sheet('2'),b=sheet('Лист2');
 if(!String(a('A',9)).includes('Подлиза')||b('A',1)!=='Косичка')throw Error('Unexpected recipe layout');
 const line=(get,col,q,p,row)=>({name:String(get(col,row)||'').trim(),quantity:get(q,row),price:get(p,row),cell:col+row});
 const rows=(get,col,q,p,ns)=>ns.map(r=>line(get,col,q,p,r));
 const pod=rows(a,'A','B','C',[10,11,12,13]);
 return {source:source.name,sourceHash:source.sourceHash,recipes:[
  {name:'Подлиза с орехом',sheet:'2',outputKg:Number(a('C',17)),lines:pod,packs:[{kg:2.5,boxes:9,price:Number(a('C',15)),labor:Number(a('D',14))},{kg:1.5,boxes:15,price:Number(a('H',15)),labor:Number(a('I',14))}]},
  {name:'Сочный',sheet:'2',outputKg:Number(a('M',17)),lines:rows(a,'K','L','M',[10,11,12]),packs:[{kg:2.5,boxes:12,price:Number(a('M',15)),labor:Number(a('N',14))}]},
  {name:'Улитка',sheet:'Лист2',outputKg:Number(b('I',13)),lines:rows(b,'F','G','H',[2,3,4,5,6,7,8,9]),packs:[{kg:1,boxes:21,price:Number(b('H',10)),labor:0}],notes:['В исходнике оплата труда не указана; условия сотрудников не изменены.']},
  {name:'Косичка',sheet:'Лист2',outputKg:Number(b('D',16)),lines:rows(b,'A','B','C',[2,3,4,5,6,7,8,9,10,11]),sourceBoxes:35,issues:['Не указано количество воды','36 кг и 35 коробок: требуется вес коробки']},
  {name:'Марципан',sheet:'Лист2',outputKg:Number(b('N',15)),lines:rows(b,'K','L','M',[2,3,4,5,6,7,8,9,11,12]),packs:[{kg:1.5,boxes:14,price:Number(b('M',10)),labor:0}],issues:['Яйца: 0,03 × 22 ₸ — требуется подтверждение количества и единицы']}
 ],semiFinished:{name:'Масса',outputKg:Number(a('D',6)),lines:rows(a,'A','B','C',[2,3,4]),issues:['Цена воды не указана','Полуфабрикат не связан с автоматическим выпуском: нельзя одновременно списывать массу и её сырьё']}};
}
module.exports={plan};
