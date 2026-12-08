import StaffProfileFields from './StaffProfileFields';
import React, { useEffect, useState } from 'react';
import { api } from './api';
import { Field, Table } from './Fields';

export default function StaffAccess({ data, run, busy, allowRemove=true }) {
    const [invite, setInvite] = useState(false), [mail, setMail] = useState(null);
    const [form, setForm] = useState({ name: '', email: '', password: '', role: 'employee' });
    const [adding, setAdding] = useState(false), [showDisabled, setShowDisabled] = useState(false);
    useEffect(() => { api('/account-email-status').then(setMail).catch(() => setMail({ configured: false })); }, []);

    const members = (data.users || []).filter(user => user.role !== 'super_admin' && Boolean(user.disabled) === showDisabled);
    const disabledCount = (data.users || []).filter(user => user.role !== 'super_admin' && user.disabled).length;
    const remove = user => {
        const confirmed = window.confirm(`Удалить ${user.name} из активной команды? Его вход будет закрыт. Выработка, зарплата и история останутся в системе.`);
        if (!confirmed) return;
        run(() => api('/users/' + user.id + '/access', { disabled: true }, 'PATCH'), 'Сотрудник удалён из активной команды. История сохранена.');
    };
    const restore = user => run(() => api('/users/' + user.id + '/access', { disabled: false }, 'PATCH'), 'Доступ сотрудника восстановлен.');

    return <>
        <section className="op-card">
            <div className="op-section-heading"><h2>Доступ команды</h2><button onClick={() => setAdding(value => !value)}>{adding ? 'Закрыть' : '+ Сотрудник'}</button></div>
            {adding && <form onSubmit={event => {
                event.preventDefault();
                run(async () => {
                    await api(invite ? '/staff-invitations' : '/users', form);
                    setForm({ name: '', email: '', password: '', role: 'employee' }); setAdding(false);
                }, invite ? 'Приглашение отправлено на почту' : 'Доступ активен — сотрудник может войти');
            }}>
                <label className="op-check"><input type="checkbox" checked={invite} onChange={event => setInvite(event.target.checked)} />Активация по почте</label>
                {!invite && <p className="op-field-hint">Без письма: сотрудник сразу входит по логину и паролю.</p>}
                {invite && mail?.configured === false && <p className="op-missing">Почта не подключена. Создайте доступ с паролем.</p>}
                <Field label="Имя сотрудника" required value={form.name} onChange={event => setForm(f => ({ ...f, name: event.target.value }))} />
                <Field label={invite ? 'Email для активации' : 'Логин или email для входа'} required type={invite ? 'email' : 'text'} autoCapitalize="none" autoCorrect="off" autoComplete="username" value={form.email} onChange={event => setForm(f => ({ ...f, email: event.target.value }))} />
                {!invite && <Field label="Пароль, минимум 10 символов" required type="password" minLength={10} maxLength={72} autoComplete="new-password" value={form.password} onChange={event => setForm(f => ({ ...f, password: event.target.value }))} />}
                <Field label="Роль сотрудника"><select value={form.role} onChange={event => setForm(f => ({ ...f, role: event.target.value }))}><option value="employee">Работник производства</option><option value="representative">Торговый представитель</option></select></Field>
                {!invite && <StaffProfileFields form={form} onChange={(key, value) => setForm(f => ({ ...f, [key]: value }))} busy={busy} />}
                <button disabled={busy || form._photoBusy}>{invite ? 'Отправить приглашение' : 'Создать и активировать'}</button>
            </form>}
        </section>
        <section className="op-card">
            <div className="op-section-heading"><h2>Сотрудники</h2>{allowRemove && disabledCount > 0 && <button className="secondary" onClick={() => setShowDisabled(value => !value)}>{showDisabled ? 'К активным' : `Архив · ${disabledCount}`}</button>}</div>
            <Table mobileCards headers={['Имя', 'Логин', 'Роль', 'Что готовить', ...(allowRemove ? ['Доступ'] : [])]}>
                {members.map(user => <tr key={user.id}>
                    <td>{user.name}</td><td>{user.email}</td><td>{user.role === 'employee' ? 'Работник' : 'Представитель'}</td>
                    <td>{user.role === 'employee' && !showDisabled ? <label className="op-check"><input type="checkbox" aria-label={'Показывать задания: ' + user.name} checked={!!user.productionOrders} disabled={busy} onChange={event => run(() => api('/users/' + user.id + '/access', { productionOrders: event.target.checked }, 'PATCH'), 'Доступ к заданиям обновлён')} />Показывать заявки</label> : '—'}</td>
                    {allowRemove && <td>{showDisabled ? <button className="secondary" disabled={busy} onClick={() => restore(user)}>Восстановить</button> : <button className="ghost danger" disabled={busy} onClick={() => remove(user)}>Удалить</button>}</td>}
                </tr>)}
            </Table>
            {!members.length && <p className="op-muted">{showDisabled ? 'В архиве пока пусто.' : 'Активных сотрудников пока нет.'}</p>}
        </section>
    </>;
}
