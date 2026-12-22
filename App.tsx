
import React, { useState, useEffect, PropsWithChildren } from 'react';
import { HashRouter as Router, Routes, Route, Navigate, useNavigate, useLocation } from 'react-router-dom';
import Layout from './components/Layout';
import Home from './pages/Home';
import Income from './pages/Income';
import Expenditure from './pages/Expenditure';
import Audit from './pages/Audit';
import Search from './pages/Search';
import About from './pages/About';
import DataEditor from './pages/DataEditor';
import Notebook from './pages/Notebook';
import Store from './pages/Store';
import DbAdministration from './pages/DbAdministration';
import { LanguageProvider } from './contexts/LanguageContext';
import { DateProvider } from './contexts/DateContext';
import { SidebarProvider } from './contexts/SidebarContext';
import { Login } from './pages/Login';
import { AdminDashboard } from './pages/AdminDashboard';
import AccessKeyRouteHandler from './components/AccessKeyRouteHandler';
import {
  clearViewerSessionAndData,
  isViewClosedPersisted,
  KEY_DELETED_EVENT,
  KEY_DELETED_MESSAGE_AM,
  KEY_DELETED_MESSAGE_EN,
  NEW_KEY_BUTTON_AM,
  NEW_KEY_BUTTON_EN,
  VIEW_CLOSED_EVENT,
  VIEW_CLOSED_MESSAGE_AM,
  VIEW_CLOSED_MESSAGE_EN,
} from './services/armsControl';
import { resetReadOnlyRefreshState, runLiveViewerControlCheck } from './services/readOnlyAutoRefresh';
import { Lock, LogIn } from 'lucide-react';

const ProtectedRoute = ({ isAuth, children }: PropsWithChildren<{ isAuth: boolean }>) => {
  if (!isAuth) return <Navigate to="/login" replace />;
  return <>{children}</>;
};

const AppContent: React.FC<{ 
  isAuth: boolean; 
  authRole: 'admin' | 'user' | null; 
  onLogin: (role: 'admin' | 'user') => void; 
  onLogout: () => void;
  deletedNotice: boolean;
  onDismissDeletedNotice: () => void;
}> = ({ isAuth, authRole, onLogin, onLogout, deletedNotice, onDismissDeletedNotice }) => {
    const navigate = useNavigate();
    const location = useLocation();
    const [isReadOnly, setIsReadOnly] = useState<boolean>(() => localStorage.getItem('arms_readonly_mode') === 'true');
    const [isViewClosed, setIsViewClosed] = useState<boolean>(() => isViewClosedPersisted());

    useEffect(() => {
      const syncFlags = () => {
        setIsReadOnly(localStorage.getItem('arms_readonly_mode') === 'true');
        setIsViewClosed(isViewClosedPersisted());
      };
      syncFlags();
      window.addEventListener('storage', syncFlags);
      window.addEventListener('arms_readonly_update', syncFlags);
      window.addEventListener(VIEW_CLOSED_EVENT, syncFlags);
      return () => {
        window.removeEventListener('storage', syncFlags);
        window.removeEventListener('arms_readonly_update', syncFlags);
        window.removeEventListener(VIEW_CLOSED_EVENT, syncFlags);
      };
    }, []);

    useEffect(() => {
      if (!isAuth || !isReadOnly) return;

      void runLiveViewerControlCheck();

      const handleFocusOrVisibility = () => {
        if (document.hidden) return;
        void runLiveViewerControlCheck();
      };
      const handleOnline = () => {
        void runLiveViewerControlCheck();
      };

      window.addEventListener('focus', handleFocusOrVisibility);
      document.addEventListener('visibilitychange', handleFocusOrVisibility);
      window.addEventListener('online', handleOnline);

      return () => {
        window.removeEventListener('focus', handleFocusOrVisibility);
        document.removeEventListener('visibilitychange', handleFocusOrVisibility);
        window.removeEventListener('online', handleOnline);
      };
    }, [isAuth, isReadOnly]);

    const handleNavigate = (p: string) => {
        navigate(`/${p}`);
    }

    const handleSignInWithNewKey = () => {
      resetReadOnlyRefreshState();
      clearViewerSessionAndData();
      onLogout();
      navigate('/login', { replace: true });
    };

    // Determine active page from URL for sidebar highlighting
    const getActivePage = () => {
        const path = location.pathname.substring(1);
        if (path === '') return 'home';
        return path.split('/')[0];
    };

    if (isAuth && isReadOnly && isViewClosed) {
      return (
        <div
          className="fixed inset-0 z-[9999] bg-slate-950 text-white flex items-center justify-center p-6"
          role="alertdialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md bg-slate-900 border border-amber-500/40 rounded-2xl p-6 sm:p-8 shadow-2xl text-center space-y-5">
            <div className="mx-auto w-14 h-14 rounded-full bg-amber-500/15 border border-amber-500/40 flex items-center justify-center text-amber-400">
              <Lock size={28} />
            </div>
            <div className="space-y-2">
              <p className="text-base sm:text-lg font-bold text-white leading-relaxed">
                {VIEW_CLOSED_MESSAGE_AM}
              </p>
              <p className="text-sm text-gray-300 leading-relaxed">
                {VIEW_CLOSED_MESSAGE_EN}
              </p>
            </div>
            <button
              type="button"
              onClick={handleSignInWithNewKey}
              className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-amber-600 hover:bg-amber-500 text-black font-bold text-sm transition cursor-pointer"
            >
              <LogIn size={16} />
              <span>{NEW_KEY_BUTTON_AM} / {NEW_KEY_BUTTON_EN}</span>
            </button>
          </div>
        </div>
      );
    }

    return (
      <>
        {deletedNotice && location.pathname === '/login' && (
          <div className="fixed top-4 left-1/2 -translate-x-1/2 z-[9000] w-[calc(100%-2rem)] max-w-md bg-red-950 border border-red-500/60 text-red-100 rounded-xl p-4 shadow-2xl flex items-start justify-between gap-3">
            <div className="space-y-1 text-xs leading-relaxed">
              <p className="font-bold">{KEY_DELETED_MESSAGE_AM}</p>
              <p className="text-red-200/90">{KEY_DELETED_MESSAGE_EN}</p>
            </div>
            <button
              type="button"
              onClick={onDismissDeletedNotice}
              className="text-red-200 hover:text-white font-bold text-xs px-2 py-1 rounded bg-red-900/60 shrink-0 cursor-pointer"
            >
              OK
            </button>
          </div>
        )}
        <Routes>
            <Route
              path="/access"
              element={
                <AccessKeyRouteHandler
                  isAuth={isAuth}
                  authRole={authRole}
                  onLogin={onLogin}
                />
              }
            />

            <Route 
              path="/login" 
              element={
                isAuth ? (
                  authRole === 'admin' ? <Navigate to="/admin-dashboard" replace /> : <Navigate to="/home" replace />
                ) : (
                  <Login onLoginSuccess={(role) => { onLogin(role); navigate(role === 'admin' ? '/admin-dashboard' : '/home'); }} />
                )
              } 
            />
            
            {/* Admin Dashboard */}
            <Route 
              path="/admin-dashboard" 
              element={
                <ProtectedRoute isAuth={isAuth && authRole === 'admin'}>
                  <AdminDashboard onLogout={onLogout} />
                </ProtectedRoute>
              } 
            />

            {/* User Workspace Routes */}
            <Route path="/*" element={
                <ProtectedRoute isAuth={isAuth && authRole === 'user'}>
                    <Layout activePage={getActivePage()} onNavigate={handleNavigate} onLogout={onLogout}>
                        <Routes>
                            <Route path="home" element={<Home />} />
                            <Route path="income" element={<Income />} />
                            <Route path="expenditure" element={<Expenditure />} />
                            <Route path="store" element={<Store />} />
                            <Route path="audit" element={<Audit />} />
                            <Route path="notebook" element={<Notebook />} />
                            <Route path="editor" element={<DataEditor />} />
                            <Route path="search" element={<Search />} />
                            <Route path="about" element={<About />} />
                            <Route path="dbadmin" element={<DbAdministration />} />
                            <Route path="*" element={<Navigate to="home" replace />} />
                        </Routes>
                    </Layout>
                </ProtectedRoute>
            } />
        </Routes>
      </>
    )
}

const App: React.FC = () => {
  // CRITICAL FIX: Initialize state from localStorage using simple multi-role check.
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() => {
    const auth = localStorage.getItem("arms_auth");
    return auth === "logged_in_admin" || auth === "logged_in_user";
  });

  const [authRole, setAuthRole] = useState<'admin' | 'user' | null>(() => {
    return localStorage.getItem("arms_auth_role") as 'admin' | 'user' | null;
  });

  const [deletedNotice, setDeletedNotice] = useState(false);

  // Wrapper to sync state with localStorage and handle roles
  const updateAuth = (role: 'admin' | 'user' | null) => {
    if (role) {
      setDeletedNotice(false);
      localStorage.setItem("arms_auth", role === 'admin' ? "logged_in_admin" : "logged_in_user");
      localStorage.setItem("arms_auth_role", role);
      setAuthRole(role);
      setIsAuthenticated(true);
    } else {
      resetReadOnlyRefreshState();
      clearViewerSessionAndData();
      localStorage.removeItem("arms_auth");
      localStorage.removeItem("arms_auth_role");
      sessionStorage.clear();
      setAuthRole(null);
      setIsAuthenticated(false);
    }
  };

  useEffect(() => {
    const handleDeleted = () => {
      updateAuth(null);
      setDeletedNotice(true);
    };
    window.addEventListener(KEY_DELETED_EVENT, handleDeleted);
    return () => {
      window.removeEventListener(KEY_DELETED_EVENT, handleDeleted);
    };
  }, []);

  return (
    <LanguageProvider>
      <DateProvider>
        <SidebarProvider>
          <Router>
              <AppContent
                isAuth={isAuthenticated}
                authRole={authRole}
                onLogin={updateAuth}
                onLogout={() => updateAuth(null)}
                deletedNotice={deletedNotice}
                onDismissDeletedNotice={() => setDeletedNotice(false)}
              />
          </Router>
        </SidebarProvider>
      </DateProvider>
    </LanguageProvider>
  );
};

export default App;
