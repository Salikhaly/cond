import React, { useEffect, useState } from 'react';

export async function preparePhoto(file) {
    if (!file || !['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) throw new Error('Выберите фото JPG, PNG или WebP.');
    if (file.size > 12 * 1024 * 1024) throw new Error('Фото слишком большое. Максимум 12 МБ.');
    let bitmap;
    try { bitmap = await createImageBitmap(file); }
    catch { throw new Error('Не удалось открыть фото. Сохраните его как JPG или PNG и попробуйте снова.'); }
    try {
        const scale = Math.min(1, 640 / Math.max(bitmap.width, bitmap.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(bitmap.width * scale));
        canvas.height = Math.max(1, Math.round(bitmap.height * scale));
        canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        const data = canvas.toDataURL('image/jpeg', 0.82);
        if (data.length > 700000) throw new Error('Фото всё ещё слишком большое. Выберите снимок меньшего размера.');
        return data;
    } finally { bitmap.close?.(); }
}

export default function ProductPhoto({ product }) {
    const [remote, setRemote] = useState('');
    const [failed, setFailed] = useState(false);
    useEffect(() => {
        setRemote(''); setFailed(false);
        if (!product.photoUrl) return;
        const controller = new AbortController(); let objectUrl = '';
        fetch(product.photoUrl + '&size=thumb', {
            headers: { Authorization: 'Bearer ' + (localStorage.getItem('token') || '') },
            signal: controller.signal
        }).then(response => { if (!response.ok) throw Error('Фото недоступно'); return response.blob(); })
          .then(blob => { objectUrl = URL.createObjectURL(blob); setRemote(objectUrl); })
          .catch(() => { if (!controller.signal.aborted) setFailed(true); });
        return () => { controller.abort(); if (objectUrl) URL.revokeObjectURL(objectUrl); };
    }, [product.photoUrl, product.photoVersion]);
    if (remote) return <img src={remote} alt={product.name} loading="lazy"/>;
    if (product.photo) return <img src={product.photo} alt={product.name} loading="lazy"/>;
    return <div className="op-product-photo-placeholder" role="img" aria-label={product.name}>{failed ? 'Фото недоступно' : 'Фото не добавлено'}</div>;
}
