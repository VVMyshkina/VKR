import { onCLS, onINP, onLCP } from 'web-vitals';

const reportMetric = (name: string, value: number) => {
    const endpoint = import.meta.env.VITE_WEB_VITALS_ENDPOINT;
    if (!endpoint || typeof navigator === 'undefined') {
        return;
    }

    const payload = JSON.stringify({
        name,
        value,
        path: window.location.pathname,
        ts: Date.now(),
    });

    navigator.sendBeacon(endpoint, payload);
};

export const reportWebVitals = () => {
    onLCP((metric) => reportMetric(metric.name, metric.value));
    onINP((metric) => reportMetric(metric.name, metric.value));
    onCLS((metric) => reportMetric(metric.name, metric.value));
};
