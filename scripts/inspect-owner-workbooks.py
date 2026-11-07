"""Read-only inspection of owner reference workbooks; never changes originals."""
import json, datetime, pathlib, sys, openpyxl
def value(v):
    return v.isoformat() if isinstance(v,(datetime.datetime,datetime.date)) else v
for path in map(pathlib.Path,sys.argv[1:]):
    book=openpyxl.load_workbook(path,data_only=False)
    cached=openpyxl.load_workbook(path,data_only=True)
    result={'file':str(path),'sheets':[]}
    for sh in book:
        rows=[]; formulas=[]; errors=[]
        for row in sh:
            cells={c.coordinate:{'v':value(c.value),'cached':value(cached[sh.title][c.coordinate].value)} for c in row if c.value is not None}
            if cells: rows.append(cells)
            formulas.extend({k:v} for k,v in cells.items() if isinstance(v['v'],str) and v['v'].startswith('='))
            errors.extend({k:v} for k,v in cells.items() if isinstance(v['cached'],str) and v['cached'].startswith(('#REF!','#DIV/0!','#VALUE!','#NAME?','#N/A')))
        item={'name':sh.title,'state':sh.sheet_state,'dimensions':sh.calculate_dimension(),'nonemptyRows':len(rows),'formulaCount':len(formulas),'merges':[str(r) for r in sh.merged_cells.ranges],'rows':rows,'errors':errors}
        result['sheets'].append(item)
        print(json.dumps({'file':path.name,**{k:item[k] for k in ['name','state','dimensions','nonemptyRows','formulaCount']},'labels':[ {k:v['v']} for r in rows[:3] for k,v in r.items() if isinstance(v['v'],str) and not v['v'].startswith('=')][:10],'errors':errors[:5]},ensure_ascii=False))
    out=pathlib.Path('deploy/backups/reference-'+path.stem+'.json');out.parent.mkdir(parents=True,exist_ok=True);out.write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding='utf8')
