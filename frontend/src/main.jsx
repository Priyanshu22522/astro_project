import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from 'react-hot-toast';
import { AuthProvider } from './context/AuthContext';
import { CartProvider } from './context/CartContext';
import { LanguageProvider } from './context/LanguageContext';
import { ThemeProvider } from './context/ThemeContext';
import App from './App';
import './index.css';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 30_000,
      refetchOnWindowFocus: false,
    },
  },
});

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <QueryClientProvider client={queryClient}>
        <ThemeProvider>
          <LanguageProvider>
            <AuthProvider>
              <CartProvider>
                <App />
                <Toaster
                  position="bottom-right"
                  toastOptions={{
                    style: {
                      background: '#191c24',
                      color: '#f0ece4',
                      border: '1px solid #dbbc8252',
                      borderRadius: '0px',
                      fontSize: '13px',
                    },
                    success: {
                      iconTheme: { primary: '#efd18e', secondary: '#15120d' },
                    },
                    error: {
                      iconTheme: { primary: '#efa2a0', secondary: '#15120d' },
                    },
                  }}
                />
              </CartProvider>
            </AuthProvider>
          </LanguageProvider>
        </ThemeProvider>
      </QueryClientProvider>
    </BrowserRouter>
  </StrictMode>
);
