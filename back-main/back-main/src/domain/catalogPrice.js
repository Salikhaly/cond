// Pure pricing rules shared by the server and both catalogue interfaces.
const money=value=>Math.round((Number(value)+Number.EPSILON)*100)/100;
const valid=value=>value!==null&&value!==undefined&&value!==''&&Number.isFinite(Number(value))&&Number(value)>=0;
function applicable({rules=[],productId,customerId,outletId,onDate}){
 if(!customerId)return [];
 return rules.filter(r=>r.active!==false&&Number(r.productId)===Number(productId)&&String(r.customerId)===String(customerId)&&r.startsOn<=onDate&&(!r.outletId||String(r.outletId)===String(outletId))).sort((a,b)=>String(b.startsOn).localeCompare(String(a.startsOn))||Number(b.revision||0)-Number(a.revision||0)||String(b.createdAt||'').localeCompare(String(a.createdAt||'')));
}
function scoped(rows,outletId){return rows.find(r=>outletId&&r.outletId===outletId)||rows.find(r=>!r.outletId);}
function rateForKg(options){const rule=scoped(applicable(options).filter(r=>!r.packId),options.outletId);return rule?.priceUnavailable?null:rule&&valid(rule.price)?money(rule.price):valid(options.standardPrice)?money(options.standardPrice):null;}
function priceForPack(options){
 const rows=applicable(options),pack=options.pack;
 // Keep outlet-level prices more specific than the customer's default, but
 // within that scope use the newest rule. A newly entered per-kg price must
 // replace an older pack override instead of being hidden by it forever.
 const matchesPack=r=>!r.packId||String(r.packId)===String(pack.id);
 const outletRows=rows.filter(r=>options.outletId&&String(r.outletId)===String(options.outletId)&&matchesPack(r));
 const candidates=outletRows.length?outletRows:rows.filter(r=>!r.outletId&&matchesPack(r));
 const rule=candidates[0];
 if(rule?.priceUnavailable)return null;
 if(rule&&valid(rule.price))return rule.packId&&rule.priceUnit!=='kg'?money(rule.price):money(Number(rule.price)*Number(pack.capacityKg));
 if(valid(pack.salePrice))return money(pack.salePrice);
 return valid(options.standardPrice)?money(Number(options.standardPrice)*Number(pack.capacityKg)):null;
}
function visiblePackIds(options,packs=[]){
 const rows=applicable(options);
 if(!rows.length)return [];
 const outletRows=rows.filter(r=>options.outletId&&String(r.outletId)===String(options.outletId));
 const scope=outletRows.length?outletRows:rows.filter(r=>!r.outletId);
 const selected=new Set(scope.filter(r=>r.packId).map(r=>String(r.packId)));
 return selected.size?packs.filter(p=>selected.has(String(p.id))).map(p=>String(p.id)):packs.map(p=>String(p.id));
}
module.exports={priceForPack,rateForKg,visiblePackIds};
