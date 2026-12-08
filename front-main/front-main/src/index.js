import React from 'react';
import ReactDOM from 'react-dom/client';
import {BrowserRouter} from "react-router-dom";

import App from "./app/App";

console.log("process.env.API_URL:", process.env.API_URL_DEV);

const root = ReactDOM.createRoot(document.getElementById("root"));
if (process.env.NODE_ENV === 'production') {
    if ('serviceWorker' in navigator) navigator.serviceWorker.getRegistrations()
        .then(registrations => Promise.all(registrations.map(registration => registration.unregister())))
        .catch(() => {});
    if ('caches' in window) caches.keys()
        .then(keys => Promise.all(keys.filter(key => key.startsWith('cond-shell-')).map(key => caches.delete(key))))
        .catch(() => {});
}

root.render(
    <BrowserRouter>
        <App />
    </BrowserRouter>
);

/*
▄───▄
█▀█▀█
█▄█▄█
─███──▄▄
─████▐█─█
─████───█
─▀▀▀▀▀▀▀
*/

