import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig(({ mode }) => {
    const env = loadEnv(mode, process.cwd(), '');
    const apiProxyTarget = env.VITE_API_PROXY_TARGET || 'https://petelka.shop';
    const allowedHost = new URL(apiProxyTarget).hostname;

    return {
        plugins: [react(), tailwindcss()],
        server: {
            allowedHosts: [allowedHost],
            proxy: {
                '/api': {
                    target: apiProxyTarget,
                    changeOrigin: true,
                    secure: false,
                },
                '/upload': {
                    target: apiProxyTarget,
                    changeOrigin: true,
                    secure: false,
                },
                '/media': {
                    target: apiProxyTarget,
                    changeOrigin: true,
                    secure: false,
                },
            },
        },
        build: {
            rollupOptions: {
                output: {
                    manualChunks: {
                        react: ['react', 'react-dom', 'react-router-dom'],
                        query: ['@tanstack/react-query'],
                        admin: ['react-dnd', 'react-dnd-html5-backend', 'browser-image-compression'],
                    },
                },
            },
        },
    };
});
