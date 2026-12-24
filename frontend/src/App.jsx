import { Suspense } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { ProtectedRoute } from "./router/ProtectedRoute";
import { AppShell } from "./components/layout/AppShell";
import { useAuth } from "./context/AuthContext";
import { useLanguage } from "./context/LanguageContext";
import { LoginPage } from "./pages/auth/LoginPage";
import { ForgotPasswordPage } from "./pages/auth/ForgotPasswordPage";
import { ResetPasswordPage } from "./pages/auth/ResetPasswordPage";
import { RegisterPage } from "./pages/auth/RegisterPage";
import { DashboardPage } from "./pages/dashboard/DashboardPage";
import { MessagesPage } from "./pages/messages/MessagesPage";
import { RequestsPage } from "./pages/requests/RequestsPage";
import { DocumentsPage } from "./pages/documents/DocumentsPage";
import { ArchivePage } from "./pages/archive/ArchivePage";
import { NotificationsPage } from "./pages/notifications/NotificationsPage";
import { ProfilePage } from "./pages/profile/ProfilePage";
import { UsersPage } from "./pages/users/UsersPage";
import { ReportsPage } from "./pages/reports/ReportsPage";
import { AdminPage } from "./pages/admin/AdminPage";
import { VerifyPage } from "./pages/verify/VerifyPage";
import { ChunkErrorBoundary } from "./components/ui/ChunkErrorBoundary";
import { lazyWithReload } from "./utils/lazyWithReload";

// The landing page pulls in animation libraries, so signed-in users never download it.
const LandingPage = lazyWithReload(() => import("./pages/landing/LandingPage").then((module) => ({ default: module.LandingPage })));

export default function App() {
  const { user, loading } = useAuth();
  const { t } = useLanguage();

  // Guests see the public landing page at "/", signed-in users see the dashboard there.
  const loader = <div className="page-loader">{t("route.forbiddenLoading")}</div>;
  let homeElement = <AppShell />;
  if (loading) {
    homeElement = loader;
  } else if (!user) {
    homeElement = (
      <ChunkErrorBoundary>
        <Suspense fallback={loader}>
          <LandingPage />
        </Suspense>
      </ChunkErrorBoundary>
    );
  }

  return (
    <Routes>
      <Route path="/login" element={user ? <Navigate to="/" replace /> : <LoginPage />} />
      <Route path="/register" element={user ? <Navigate to="/" replace /> : <RegisterPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />
      {/* Public: opened by the QR code of an official PDF. */}
      <Route path="/verify" element={<VerifyPage />} />
      <Route path="/verify/:code" element={<VerifyPage />} />

      <Route path="/" element={homeElement}>
        <Route index element={<DashboardPage />} />
      </Route>

      <Route element={<ProtectedRoute />}>
        <Route element={<AppShell />}>
          <Route path="/messages" element={<MessagesPage />} />
          <Route path="/requests" element={<RequestsPage />} />
          <Route path="/documents" element={<DocumentsPage />} />
          <Route path="/archive" element={<ArchivePage />} />
          <Route path="/notifications" element={<NotificationsPage />} />
          <Route path="/profile" element={<ProfilePage />} />
        </Route>
      </Route>

      <Route element={<ProtectedRoute roles={["ADMIN", "HR"]} />}>
        <Route element={<AppShell />}>
          <Route path="/users" element={<UsersPage />} />
        </Route>
      </Route>

      <Route element={<ProtectedRoute roles={["ADMIN", "DIRECTOR", "ACADEMIC_OFFICE", "HR", "ACCOUNTANT"]} />}>
        <Route element={<AppShell />}>
          <Route path="/reports" element={<ReportsPage />} />
        </Route>
      </Route>

      <Route element={<ProtectedRoute roles={["ADMIN"]} />}>
        <Route element={<AppShell />}>
          <Route path="/admin" element={<AdminPage />} />
        </Route>
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
