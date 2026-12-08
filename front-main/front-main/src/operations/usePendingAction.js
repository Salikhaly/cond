import { useState } from 'react';

export function operationId() {
    return crypto.randomUUID?.() || '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, c =>
        (Number(c) ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> Number(c) / 4).toString(16));
}

// Confirmation state exists only while this screen is open. Business records
// are written to the server, never queued in browser storage.
export default function usePendingAction() {
    const [value, setValue] = useState(null);
    return [value, setValue, true];
}
