const normalize=v=>String(v||'').trim().toLocaleLowerCase('ru').replace(/ё/g,'е').replace(/\s+/g,' ');
function plan(sources){
 const items=new Map(),add=(name,kg,evidence)=>{name=String(name).trim().replace(/\s+/g,' ');const key=normalize(name);let item=items.get(key);if(!item){item={name,packs:[],evidence:[]};items.set(key,item);}item.evidence.push(evidence);if(kg>0&&!item.packs.includes(kg))item.packs.push(kg);};
 for(const source of sources){
  for(const r of source.records.filter(r=>r.kind==='sale'))add(r.name,r.unit==='кг'?Number(r.factor):null,{source:source.name,sheet:r.sheet,row:r.row,kind:'sale'});
  for(const s of source.sheets){
   // Staff waffle rows have the same numeric shape but contain people, not products.
   const val=(r,col)=>r?.cells[col]?.cached??r?.cells[col]?.value;
   const productTable=!s.name.includes('вафли')&&s.rows.some(r=>[1,2,4].includes(r.row)&&normalize(val(r,'B'))==='наименование'&&[1,'1'].includes(val(r,'D')));
   if(!productTable)continue;
   for(const r of s.rows){const name=val(r,'B'),kg=val(r,'C'),n=val(r,'A');if(typeof name==='string'&&typeof kg==='number'&&kg>0&&typeof n==='number')add(name,kg,{source:source.name,sheet:s.name,row:r.row,kind:'pack'});}
  }
 }
 // Recipe-only goods without sales also belong in the catalog; unknown box weight stays empty.
 for(const source of sources)for(const s of source.sheets.filter(s=>s.name==='Лист2'))for(const col of ['A','F','K']){const r=s.rows.find(r=>r.row===1),name=r?.cells[col]?.value;if(name)add(name,null,{source:source.name,sheet:s.name,row:1,kind:'recipe'});}
 return [...items.values()].map(i=>({...i,packs:i.packs.sort((a,b)=>a-b)}));
}
module.exports={plan,normalize};
