import React,{useEffect,useState,useRef} from 'react';
import {loadProductImage,cropProductImage,validateProductImage} from './productImage';
import useRecordedAction from './useRecordedAction';
import ProductPhoto from './ProductPhoto';
import {Field} from './Fields';

export default function ProductPhotoEditor({product,data,run,busy,onBack}){
 const [draft,setDraft]=useState(null),[loading,setLoading]=useState(false),[error,setError]=useState(''),[crop,setCrop]=useState({x:50,y:50,rotation:0}),[image,setImage]=useState(null),[ready,setReady]=useState(false),[saved,setSaved]=useState(false),[rawFile,setRawFile]=useState(null);
 const baseVersion=useRef(Number(product.photoVersion||0));
 const record=useRecordedAction({path:'/products/'+product.id+'/display',method:'PATCH',data,run,message:'Фото товара сохранено',onSaved:async()=>{setDraft(null);setRawFile(null);setImage(null);setReady(false);setSaved(true);}});
 useEffect(()=>{if(!image)return;try{const value={...cropProductImage(image,crop),expectedPhotoVersion:baseVersion.current};setDraft(value);setReady(false);}catch(e){setError(e.message);}},[image,crop]);
 const prepare=async(file,fresh=false)=>{setLoading(true);setError('');setSaved(false);try{validateProductImage(file);if(fresh){baseVersion.current=Number(product.photoVersion||0);setDraft(null);setImage(null);setReady(false);}setRawFile(file);const source=await loadProductImage(file);setCrop({x:50,y:50,rotation:0});setImage(source);}catch(e){setError(e.message);}finally{setLoading(false);}};
 const pick=e=>{const file=e.target.files?.[0];e.target.value='';if(file)prepare(file,true);};
 const persist=value=>{setDraft(value);setRawFile(null);setReady(true);setImage(null);};
 if(record.pending)return <section className="op-card ux-record-status"><h2>{busy?'Сохраняем фото…':'Проверить сохранение фото'}</h2><p>{product.name}</p><p className="op-muted">Повтор использует прежний номер. Фотография не заменится дважды.</p><button disabled={busy} onClick={record.retry}>Проверить сохранение</button></section>;
 return <section className="op-card ux-photo-editor"><button className="ghost" onClick={onBack}>← К товару</button><h2>Фото · {product.name}</h2>{saved&&<p role="status" className="op-margin-positive">Фото сохранено</p>}{draft?.photo?<div className="ux-photo-crop"><img src={draft.photo} alt="Выбранный кадр"/></div>:<ProductPhoto product={product}/>}{loading&&<p role="status">Подготавливаем фото…</p>}{error&&<p role="alert" className="op-missing">{error}</p>}
 {rawFile&&!image&&!loading&&<p className="op-muted">Фото подготовлено на этой странице. Сохраните его на сервер.</p>}{image&&<div className="ux-crop-controls"><Field label="Кадр по горизонтали" type="range" min="0" max="100" value={crop.x} onChange={e=>setCrop(c=>({...c,x:Number(e.target.value)}))}/><Field label="Кадр по вертикали" type="range" min="0" max="100" value={crop.y} onChange={e=>setCrop(c=>({...c,y:Number(e.target.value)}))}/><button className="secondary" onClick={()=>setCrop(c=>({...c,rotation:c.rotation+1}))}>Повернуть</button><button onClick={()=>persist(draft)}>Выбрать этот кадр</button></div>}
 <div className="ux-photo-sources"><label className="ux-file-button">Снять фото<input aria-label="Снять фото товара" type="file" accept="image/*" capture="environment" disabled={busy||loading} onChange={pick}/></label><label className="ux-file-button secondary">Выбрать из галереи<input aria-label="Выбрать фото товара из галереи" type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif" disabled={busy||loading} onChange={pick}/></label></div>
 {draft&&ready&&<p className="op-muted">Чтобы сохранить фото, нужен интернет и доступ к серверу.</p>}{draft&&ready&&<button className="op-wide-action" disabled={busy||loading} onClick={()=>record.save(draft)}>Сохранить фото</button>}
 {(draft||rawFile)&&<button className="ghost" disabled={busy||loading} onClick={()=>{setDraft(null);setRawFile(null);setImage(null);setReady(false);setError('');baseVersion.current=Number(product.photoVersion||0);}}>Отменить выбор фото</button>}
 {(product.hasPhoto||product.photo)&&!draft&&!rawFile&&<details className="op-help"><summary>Убрать фото</summary><p>Товар, цены и состав сохранятся.</p><button className="secondary" disabled={busy||loading} onClick={()=>record.save({photo:'',thumbnail:'',expectedPhotoVersion:Number(product.photoVersion||0)})}>Подтвердить удаление фото</button></details>}
 </section>;
}
