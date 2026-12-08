import { useState } from 'react';

// Form values live only in the open screen; saving the record always requires
// an online server response.
export default function useDraft(_name, initial) {
    const [value, setValue] = useState(initial);
    return [value, setValue, true];
}

export function DraftNote() { return null; }
