import React,{useEffect,useMemo,useState} from 'react';
import {api,today,moneyFmt} from './api';
import {Field,Table} from './Fields';

export default function ClientPrices({data,run,busy}){
    const [form,setForm]=useState({productId:'',packId:'',price:'',startsOn:today()}),[selected,setSelected]=useState(new Set()),[targetSearch,setTargetSearch]=useState(''),[savedHistory,setSavedHistory]=useState(null),[historyLoading,setHistoryLoading]=useState(true),[historyError,setHistoryError]=useState(''),[showAllHistory,setShowAllHistory]=useState(false);
    const customers=data.customers||[],outlets=data.outlets||[],products=data.products||[];
    const product=products.find(p=>String(p.id)===String(form.productId)),packs=product?.packs||[];
    const chosenCount=selected.size;
    const targets=useMemo(()=>[...selected].map(key=>{
        const [kind,id]=key.split(':');
        if(kind==='customer')return {customerId:id};
        const outlet=outlets.find(o=>String(o.id)===id);return outlet?{customerId:String(outlet.customerId),outletId:id}:null;
    }).filter(Boolean),[selected,outlets]);
    const toggle=(key,customerId)=>setSelected(current=>{
        const next=new Set(current);
        if(next.has(key))next.delete(key);else{
            next.add(key);
            if(key.startsWith('customer:'))outlets.filter(o=>String(o.customerId)===String(customerId)).forEach(o=>next.delete('outlet:'+o.id));
            else next.delete('customer:'+customerId);
        }
        return next;
    });
    const loadHistory=async()=>{setHistoryLoading(true);setHistoryError('');try{const rows=await api('/client-prices');if(!Array.isArray(rows))throw new Error('Сервер вернул неверный формат истории.');setSavedHistory(rows);}catch(e){setHistoryError(e.message||'Не удалось загрузить историю цен.');}finally{setHistoryLoading(false);}};
    useEffect(()=>{loadHistory();},[]);
    const history=(savedHistory??data.clientPrices??[]).filter(p=>!form.productId||String(p.productId)===String(form.productId)).sort((a,b)=>String(b.startsOn||'').localeCompare(String(a.startsOn||''))||String(b.createdAt||'').localeCompare(String(a.createdAt||''))||Number(b.revision||0)-Number(a.revision||0));
    const submit=e=>{e.preventDefault();if(!targets.length)return;run(async()=>{
        await api('/client-prices/bulk',{...form,productId:Number(form.productId),packId:form.packId||null,targets});
        await loadHistory();
        setForm(f=>({...f,price:''}));setSelected(new Set());
    },`Одинаковая цена назначена: ${targets.length} ${targets.length===1?'получателю':'получателям'}`);};
    const visibleCustomers=customers.filter(customer=>{
        const shops=outlets.filter(o=>String(o.customerId)===String(customer.id));
        return !targetSearch||customer.name.toLowerCase().includes(targetSearch.toLowerCase())||shops.some(o=>[o.name,o.address].join(' ').toLowerCase().includes(targetSearch.toLowerCase()));
    });
    return <section className="op-card"><h2>Индивидуальные цены</h2><p className="op-muted">Выбери товар и фасовку, затем получателей. Цена клиента действует во всех его магазинах, цена магазина — только в выбранной точке.</p>
    <div className="op-client-price-history"><div className="op-section-heading"><h3>История цен · {historyLoading?'…':history.length}</h3><div className="op-history-actions"><button type="button" className="secondary" disabled={historyLoading} onClick={loadHistory}>Обновить</button>{history.length>10&&<button type="button" className="secondary" onClick={()=>setShowAllHistory(v=>!v)}>{showAllHistory?'Свернуть':'Показать все'}</button>}</div></div>{historyError&&<p className="op-history-error" role="alert">{historyError}</p>}{history.length>0?<Table mobileCards headers={['Клиент','Магазин','Товар / фасовка','Цена','Статус','Действует с']}>{(showAllHistory?history:history.slice(0,10)).map(p=>{const item=products.find(x=>String(x.id)===String(p.productId)),pack=item?.packs?.find(x=>String(x.id)===String(p.packId));return <tr key={p.id}><td>{customers.find(c=>String(c.id)===String(p.customerId))?.name||'Клиент в архиве'}</td><td>{outlets.find(o=>String(o.id)===String(p.outletId))?.name||'Все магазины'}</td><td>{item?.name||'Товар в архиве'}{p.packId?' · '+(pack?.boxName||'фасовка')+(pack?' '+Number(pack.capacityKg).toLocaleString('ru-RU')+' кг':''):''}</td><td>{moneyFmt(p.price)} ₸ / {p.priceUnit==='kg'||!p.packId?'кг':'упаковка'}</td><td>{p.active===false?'В истории':'Активна'}</td><td>{p.startsOn}</td></tr>;})}</Table>:historyLoading?<p className="op-muted">Загружаем сохранённые цены…</p>:historyError?<p className="op-muted">Историю не удалось получить. Нажмите «Обновить».</p>:<p className="op-muted">Записей пока нет.</p>}</div>
    <form onSubmit={submit}>
    <div className="op-form-grid">
        <Field label="Товар"><select required value={form.productId} onChange={e=>setForm(f=>({...f,productId:e.target.value,packId:''}))}><option value="">Выберите товар</option>{products.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>
        <Field label="Фасовка товара"><select value={form.packId} disabled={!product} onChange={e=>setForm(f=>({...f,packId:e.target.value}))}><option value="">Цена за кг · для всех фасовок</option>{packs.map(pack=><option key={pack.id} value={pack.id}>{pack.boxName||'Упаковка'} · {Number(pack.capacityKg).toLocaleString('ru-RU')} кг</option>)}</select></Field>
        <Field label="Единая цена за кг, ₸" required type="number" min="0" step="0.01" value={form.price} onChange={e=>setForm(f=>({...f,price:e.target.value}))}/>
        <Field label="Действует с" type="date" required value={form.startsOn} onChange={e=>setForm(f=>({...f,startsOn:e.target.value}))}/>
    </div><p className="op-muted">Выбор фасовки ограничивает, что клиент увидит в каталоге. Сумма всегда считается за кг и умножается на вес коробки.</p>
      <div className="op-price-targets" aria-label="Клиенты и магазины">
        <div className="op-section-heading"><h3>Кому назначить</h3><span>{chosenCount ? `Выбрано: ${chosenCount}` : 'Можно выбрать несколько'}</span></div>
        <Field label="Найти клиента или магазин" type="search" value={targetSearch} onChange={e=>setTargetSearch(e.target.value)} placeholder="Начните вводить название"/>
        {!customers.length&&<p className="op-muted">Сначала добавьте клиента и магазин.</p>}
        {visibleCustomers.map(customer=>{
          const shops=outlets.filter(o=>String(o.customerId)===String(customer.id));
          const companyKey='customer:'+customer.id,companySelected=selected.has(companyKey);
          const selectedShops=shops.filter(shop=>selected.has('outlet:'+shop.id)).length;
          return <div className="op-price-customer" key={customer.id}>
            <label className="op-price-option op-price-company"><input type="checkbox" checked={companySelected} onChange={()=>toggle(companyKey,customer.id)}/><span><b>{customer.name}</b><small>Все магазины клиента</small></span></label>
            {!!shops.length&&<details className="op-price-shops"><summary>Магазины{selectedShops?` · выбрано ${selectedShops}`:` · ${shops.length}`}</summary><div>{shops.filter(shop=>!targetSearch||customer.name.toLowerCase().includes(targetSearch.toLowerCase())||[shop.name,shop.address].join(' ').toLowerCase().includes(targetSearch.toLowerCase())).map(shop=>{const key='outlet:'+shop.id;return <label className="op-price-option op-price-shop" key={shop.id}><input type="checkbox" checked={selected.has(key)} disabled={companySelected} onChange={()=>toggle(key,customer.id)}/><span><b>{shop.name}</b><small>{shop.address||'Адрес не указан'}</small></span></label>;})}</div></details>}
          </div>;
        })}
      </div>
      <div className="op-submit-row op-price-submit"><span>{chosenCount?`Одна цена · ${chosenCount} получ.`:'Выбери получателей'}</span><button disabled={busy||!targets.length||!form.productId||form.price===''}>Назначить цену{chosenCount>1?` · ${chosenCount}`:''}</button></div>
    </form>
    </section>;
}
