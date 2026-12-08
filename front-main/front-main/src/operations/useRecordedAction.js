import usePendingAction, { operationId } from './usePendingAction';
import { api } from './api';

export default function useRecordedAction({ path, method='POST', run, onSaved, message='Записано' }) {
    const [pending, setPending] = usePendingAction();
    const finish = async (result, body) => { await onSaved(result, body); setPending(null); };

    const send = prepared => run(async () => {
        const operation = { ...prepared, attempted: true };
        setPending(operation);
        try {
            const result = await api(path, operation.body, method, operation.id);
            await finish(result, operation.body);
        } catch (error) {
            // Keep the same request ID in this screen so retry cannot create
            // a duplicate if the server committed before the connection failed.
            if (!error.network) setPending(null);
            throw error;
        }
    }, message);

    return {
        pending,
        stored: true,
        save: body => send({ id: operationId(), body }),
        retry: () => pending && send(pending)
    };
}
