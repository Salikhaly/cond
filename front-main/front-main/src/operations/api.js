let refreshing;
export async function request(path, body, method, operationId, sendingLegacyQueue=false) {
    const verb = method || (body === undefined ? 'GET' : 'POST');
    // The owner dashboard reads several related ledgers from Supabase. Give it
    // enough time to finish instead of turning a slow database round trip into
    // a false "no server connection" alert on mobile.
    const timeoutMs = path === '/operations/dashboard' ? 60000 : 12000;
    const send = () => fetch('/api' + path, {
        method: verb,
        credentials: 'include',
        signal: AbortSignal.timeout(timeoutMs),
        headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${localStorage.getItem('token') || ''}`,
            ...(operationId ? { 'X-Operation-Id': operationId } : {})
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) })
    });

    let response;
    try { response = await send(); }
    catch {
        const error = new Error(navigator.onLine
            ? 'Нет связи с сервером. Повторите позже.'
            : 'Нет интернета. Подключитесь к сети, чтобы продолжить.');
        error.network = true;
        throw error;
    }

    if (response.status === 401 && !['/operations/session', '/auth/login', '/auth/activate'].includes(path)) {
        if (!refreshing) refreshing = fetch('/api/auth/refresh', {
            credentials: 'include', signal: AbortSignal.timeout(12000)
        }).then(async r => {
            if (!r.ok) {
                if ([401,403].includes(r.status)) window.dispatchEvent(new Event('cond-session-ended'));
                const error = new Error(r.status >= 500 ? 'Сервер временно недоступен.' : 'Войдите в аккаунт.');
                error.network = r.status >= 500;
                throw error;
            }
            const data = await r.json();
            localStorage.setItem('token', data.accessToken);
        }).catch(error => {
            if (error instanceof TypeError || error.name === 'TimeoutError') error.network = true;
            throw error;
        }).finally(() => { refreshing = null; });
        await refreshing;
        response = await send();
    }

    // A refresh can succeed while the retried access token is still rejected
    // (for example, after a deployment or a revoked server session). Never
    // leave the app showing a blank workspace with a misleading network alert.
    if (response.status === 401 && !['/operations/session', '/auth/login', '/auth/activate'].includes(path)) {
        window.dispatchEvent(new Event('cond-session-ended'));
        throw new Error('Сеанс завершён. Войдите снова. Сохранённые на телефоне записи не удалены.');
    }

    let data;
    try { data = await response.json(); }
    catch {
        const error = new Error('Сервер не ответил. Повторите.');
        error.network = true;
        throw error;
    }
    if (!response.ok) {
        if (response.status >= 500) {
            const error = new Error('Сервер временно недоступен. Проверьте подключение и повторите.');
            error.network = true;
            throw error;
        }
        throw new Error(data.message || (response.status === 403 ? 'Нет доступа.' : 'Не получилось. Повторите.'));
    }
    return data;
}

// Transfer records left in the old offline queue. New requests never enter it.
let uploading;
export async function flushQueue() {
    if (uploading) return uploading;
    uploading = (async () => {
        const { queued, saveQueued, removeQueued, readCache, writeCache } = await import('./offline');
        for (const row of await queued()) {
            if (row.error) continue;
            try {
                let path = row.path, body = row.body;
                if (/^\/operations\/productions\//.test(path)) {
                    const id = path.split('/')[3], actual = await readCache(row.owner + ':id:' + id);
                    if (actual?.kind === 'late_request' && path.endsWith('/cancel')) {
                        path = '/operations/wage-requests/' + actual.id + '/reject';
                        body = { reason: 'Старая запись с телефона отменена после подключения к серверу' };
                    } else if (actual) path = path.replace(id, typeof actual === 'object' ? actual.id : actual);
                }
                const result = await request(path, body, row.method, row.id, true);
                if (row.path === '/operations/productions') await writeCache(row.owner + ':id:' + row.id, result.kind === 'late_request' ? { id: result.id, kind: result.kind } : result.id);
                await writeCache(row.owner + ':result:' + row.id, result);
                await removeQueued(row.id);
            } catch (error) {
                if (!error.network) await saveQueued({ ...row, error: error.message });
                break;
            }
        }
    })().finally(() => { uploading = null; });
    return uploading;
}

export const api = (path, body, method, operationId) => request('/operations' + path, body, method, operationId);
export const fmt = value => new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 4 }).format(Number(value || 0));
export const moneyFmt = value => new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 }).format(Number(value || 0));
export const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Qyzylorda', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
export async function downloadExchange() {
    const data = await api('/exchange');
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
    const a = document.createElement('a'); a.href = url; a.download = 'cond-exchange.json'; a.click(); URL.revokeObjectURL(url);
}
