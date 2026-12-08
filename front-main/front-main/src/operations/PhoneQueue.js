import React, { useEffect, useState } from 'react';
import { queued, saveQueued } from './offline';
import { flushQueue, fmt } from './api';

const label = path => path.includes('/cash') ? 'Оплата / распределение' : path.includes('/receipt-drafts') ? 'Приход' : path.includes('/expenses') ? 'Расход' : path.includes('/wage-requests') ? 'Запрос по зарплате' : path.includes('/work-days') ? 'Отметка смены' : path.includes('/returns') ? 'Возврат' : path.includes('/post') ? 'Проведение выпуска' : path.includes('/productions') ? 'Выработка' : path.includes('/receipts') ? 'Приход' : path.includes('/advances') ? 'Аванс' : path.includes('/payments') ? 'Выплата' : path.includes('/orders') ? 'Заявка / отгрузка' : 'Операция';

export default function PhoneQueue({ refresh }) {
    const [rows, setRows] = useState([]), [sending, setSending] = useState(false), [error, setError] = useState('');
    const update = () => queued().then(setRows).catch(() => setRows([]));
    useEffect(() => { update(); }, []);
    if (!rows.length) return null;
    return <section className="op-card" aria-label="Перенос прежних записей">
        <h2>Записи старой версии · {rows.length}</h2>
        <p>Это записи, созданные до перехода на работу через сервер. Перенесите их при подключённом интернете. Новые действия сохраняются только на сервере.</p>
        {error && <p className="op-missing" role="alert">{error}</p>}
        {rows.map(row => <article className="op-record" key={row.id}>
            <div><strong>{label(row.path)}</strong><p>{new Date(row.created).toLocaleString('ru-RU')}{row.body.kg ? ` · ${fmt(row.body.kg)} кг` : ''}</p>{row.body.amount && <p>{fmt(row.body.amount)} ₸{row.body.salaryMonth ? ` за ${row.body.salaryMonth}` : ''}</p>}{row.error && <p role="alert">Не перенесено: {row.error}</p>}</div>
            {row.error && <button className="secondary" disabled={sending || !navigator.onLine} onClick={async () => { await saveQueued({ ...row, error: null }); await update(); }}>Повторить перенос</button>}
        </article>)}
        <button disabled={sending || !navigator.onLine} onClick={async () => {
            setSending(true); setError('');
            try { await flushQueue(); await update(); await refresh(); }
            catch (e) { setError(e.message || 'Не удалось перенести записи.'); }
            finally { setSending(false); }
        }}>{sending ? 'Переносим…' : 'Перенести записи на сервер'}</button>
        {!navigator.onLine && <p className="op-missing">Для переноса подключитесь к интернету.</p>}
    </section>;
}
