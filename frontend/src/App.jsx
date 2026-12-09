import React from 'react';
import { BrowserRouter } from 'react-router-dom';
import { ToastProvider } from './context/ToastContext.jsx';
import { MemberAppProvider } from './context/MemberAppContext.jsx';
import AppRoutes from './routes/AppRoutes.jsx';

export default function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <MemberAppProvider>
          <AppRoutes />
        </MemberAppProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}
