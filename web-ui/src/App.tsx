import React, { Suspense, lazy } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import Footer from './components/Footer';
import Header from './components/Header';
import { AuthProvider, useAuth } from './contexts/AuthContext.tsx';
import { CartProvider, useCart } from './contexts/CartContext.tsx';
import AdminPanel from './pages/AdminPanel.tsx';
import CategoryProducts from './pages/CategoryProducts.tsx';
import ContactPage from './pages/ContactPage.tsx';
import LoginPage from './pages/LoginPage.tsx';
import OrderPage from './pages/OrderPage.tsx';
import ProductCard from './pages/ProductCard.tsx';
import ProductCatalog from './pages/ProductCatalog.tsx';
import RegisterPage from './pages/Register.tsx';
import ShoppingCartPage from './pages/ShoppingCartPage.tsx';
import YarnCatalog from './pages/YarnCatalog.tsx';
import { queryClient } from './shared/api/queryClient';
import { PageSeo } from './shared/seo/PageSeo';
import { ToastProvider } from './shared/ui/ToastProvider';
import { isAdminToken } from './utils/auth.ts';

const SvgEditorPage = lazy(() => import('./pages/SvgRedactor.tsx'));

const RouteSeo: React.FC<
    React.PropsWithChildren<{ title: string; description: string; path: string; robots?: string }>
> = ({ title, description, path, robots, children }) => (
    <>
        <PageSeo title={title} description={description} path={path} robots={robots} />
        {children}
    </>
);

const RequireAuth: React.FC<React.PropsWithChildren> = ({ children }) => {
    const { token } = useAuth();
    const location = useLocation();

    if (!token) {
        return <Navigate to="/login" replace state={{ from: location.pathname }} />;
    }

    return <>{children}</>;
};

const RequireAdmin: React.FC<React.PropsWithChildren> = ({ children }) => {
    const { token } = useAuth();

    if (!token) {
        return <Navigate to="/login" replace />;
    }

    if (!isAdminToken(token)) {
        return <Navigate to="/" replace />;
    }

    return <>{children}</>;
};

const AppShell: React.FC = () => {
    const { token, logout } = useAuth();
    const { totalItems } = useCart();
    const svgEditorRoute = (
        <RouteSeo
            title="Конфигуратор изделия — Петелька"
            description="Интерактивный конфигуратор вязаных изделий: выберите форму, размер, узор и пряжу — получите расчёт расхода и стоимости."
            path="/editor"
        >
            <Suspense fallback={null}>
                <SvgEditorPage />
            </Suspense>
        </RouteSeo>
    );

    return (
        <div className="app-shell">
            <Header
                cartItemCount={totalItems}
                isAuthenticated={Boolean(token)}
                isAdmin={isAdminToken(token)}
                onLogout={logout}
            />
            <main className="app-main">
                <Routes>
                    <Route path="/" element={<ProductCatalog />} />
                    <Route
                        path="/login"
                        element={
                            <RouteSeo
                                title="Login"
                                description="Sign in to your Petelka account."
                                path="/login"
                                robots="noindex,nofollow"
                            >
                                <LoginPage />
                            </RouteSeo>
                        }
                    />
                    <Route
                        path="/register"
                        element={
                            <RouteSeo
                                title="Register"
                                description="Create a Petelka account."
                                path="/register"
                                robots="noindex,nofollow"
                            >
                                <RegisterPage />
                            </RouteSeo>
                        }
                    />
                    <Route path="/product/:slug" element={<ProductCard token={token} />} />
                    <Route
                        path="/cart"
                        element={
                            <RequireAuth>
                                <ShoppingCartPage />
                            </RequireAuth>
                        }
                    />
                    <Route
                        path="/admin"
                        element={
                            <RequireAdmin>
                                <RouteSeo
                                    title="Admin"
                                    description="Petelka admin panel."
                                    path="/admin"
                                    robots="noindex,nofollow"
                                >
                                    <AdminPanel token={token} />
                                </RouteSeo>
                            </RequireAdmin>
                        }
                    />
                    <Route path="/category/:slug" element={<CategoryProducts token={token} />} />
                    <Route path="/yarn" element={<YarnCatalog token={token} />} />
                    <Route path="/order-info" element={<OrderPage />} />
                    <Route path="/contact-info" element={<ContactPage />} />
                    <Route path="/editor" element={svgEditorRoute} />
                    <Route path="/redactor" element={svgEditorRoute} />
                    <Route path="*" element={<Navigate to="/" replace />} />
                </Routes>
            </main>
            <Footer />
        </div>
    );
};

const App: React.FC = () => (
    <QueryClientProvider client={queryClient}>
        <AuthProvider>
            <ToastProvider>
                <CartProvider>
                    <BrowserRouter>
                        <AppShell />
                    </BrowserRouter>
                </CartProvider>
            </ToastProvider>
        </AuthProvider>
    </QueryClientProvider>
);

export default App;
