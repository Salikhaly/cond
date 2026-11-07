"""Prepare verified monthly journals and preserve every source sheet. Read-only XLSX."""
import datetime, hashlib, json, pathlib, sys
import openpyxl
for arg in sys.argv[1:]:
    path=pathlib.Path(arg); raw=path.read_bytes(); source_hash=hashlib.sha256(raw).hexdigest()
    formulas=openpyxl.load_workbook(path,data_only=False); values=openpyxl.load_workbook(path,data_only=True)
    month='2026-09' if path.name.startswith('9.') else '2026-10' if path.name.startswith('10.') else None
    if not month: raise ValueError('Expected September or October reference workbook')
    sheets=[]; records=[]; reviews=[]
    def serial(v): return v.isoformat() if isinstance(v,(datetime.date,datetime.datetime)) else v
    for sh in formulas:
        rows=[]
        for row in sh:
            cells={c.column_letter:{'value':serial(c.value),'cached':serial(values[sh.title][c.coordinate].value)} for c in row if c.value is not None}
            if cells: rows.append({'row':row[0].row,'cells':cells})
            for c in row:
                if c.data_type=='e' or values[sh.title][c.coordinate].data_type=='e': reviews.append({'sheet':sh.title,'cell':c.coordinate,'reason':'Ошибка формулы исходника; итог не импортирован'})
        sheets.append({'name':sh.title,'rowCount':sh.max_row,'columnCount':sh.max_column,'rows':rows})
        if sh.title not in ['продажа','расходы']: continue
        sale=sh.title=='продажа'; cols=['E','F','G'] if sale else ['D','E','F']; amount_col='H' if sale else 'G'
        for row in rows:
            get=lambda k:row['cells'].get(k,{}).get('cached')
            name=get('C'); amount=get(amount_col); date=get('B' if sale else 'A')
            if not isinstance(name,str) or not isinstance(amount,(int,float)) or not isinstance(date,str) or not date[:10].count('-')==2: continue
            try: datetime.date.fromisoformat(date[:10])
            except ValueError: continue
            factors=[get(c) for c in cols]
            if not all(isinstance(x,(float,int)) for x in factors) or abs(round(factors[0]*factors[1]*factors[2],2)-round(amount,2))>.011:
                reviews.append({'sheet':sh.title,'cell':amount_col+str(row['row']),'reason':'Количество × цена × число не совпадает с суммой. Нужна сверка'});continue
            if not date.startswith(month): reviews.append({'sheet':sh.title,'cell':('B' if sale else 'A')+str(row['row']),'reason':'Дата вне месяца имени файла: '+date[:10]})
            records.append({'key':sh.title+':'+str(row['row']),'kind':'sale' if sale else 'expense','sheet':sh.title,'row':row['row'],'date':date[:10],'name':name.strip(),'party':str(get('A' if sale else 'B') or '').strip(),'amount':round(amount,2),'factor':factors[0],'price':factors[1],'count':factors[2],'quantity':round(factors[0]*factors[2],4),'unit':get('D') if sale else None,'paymentNote':get('J') if sale else None})
    reviews.append({'sheet':'вафли','cell':'AO:BX','reason':'Блок 1500 ₸ сохранён без изменений и не начисляется — решение владельца'})
    for sh in sheets:
        if sh['name'] not in ['продажа','расходы']: reviews.append({'sheet':sh['name'],'cell':'','reason':'Все ячейки сохранены. До сопоставления сотрудника/товара/единицы не создаёт повторный выпуск или начисление'})
    payload={'id':source_hash,'sourceHash':source_hash,'name':path.name,'period':month,'records':records,'sheets':sheets,'reviews':reviews,'counts':{k:sum(r['kind']==k for r in records) for k in ['sale','expense']},'totals':{k:round(sum(r['amount'] for r in records if r['kind']==k),2) for k in ['sale','expense']}}
    dest=pathlib.Path('deploy/backups')/('monthly-import-'+month+'.json'); dest.parent.mkdir(parents=True,exist_ok=True);dest.write_text(json.dumps(payload,ensure_ascii=False,separators=(',',':')),encoding='utf8')
    print(json.dumps({'file':path.name,'sheets':len(sheets),'records':payload['counts'],'totals':payload['totals'],'reviewItems':len(reviews)},ensure_ascii=False))
