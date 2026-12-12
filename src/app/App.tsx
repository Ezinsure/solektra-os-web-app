import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { Shell } from "../components/Shell";
import { AuditPage } from "../pages/AuditPage";
import { CollaborationPage } from "../pages/CollaborationPage";
import { CompanyPage } from "../pages/CompanyPage";
import { EngineeringPage } from "../pages/EngineeringPage";
import { HomePage } from "../pages/HomePage";
import { LoginPage } from "../pages/LoginPage";
import { ForgotPasswordPage, ResetPasswordPage } from "../pages/PasswordResetPage";
import { PeoplePage } from "../pages/PeoplePage";
import { ProjectPage } from "../pages/ProjectPage";
import { ProfilePage } from "../pages/ProfilePage";
import { ReportsPage } from "../pages/ReportsPage";
import { WorkspacePage } from "../pages/WorkspacePage";
import { Toaster } from "../components/toast";
import { can, SessionProvider, useSession } from "../services/auth/session";

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false, staleTime: 20_000 } },
});

function RequireAuth({ children }: { children: React.ReactNode }) {
  const { profile, loading } = useSession();
  if (loading) {
    return <p className="p-8 text-[14px] text-neutral">Loading Solektra OS</p>;
  }
  if (!profile) {
    return <Navigate to="/login" replace />;
  }
  return children;
}

function RequirePermission({ permission, children }: { permission: string; children: React.ReactNode }) {
  const { profile } = useSession();
  if (!can(profile, permission)) {
    return <Navigate to="/" replace />;
  }
  return children;
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <SessionProvider>
        <Toaster />
        <BrowserRouter>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
            <Route path="/reset-password" element={<ResetPasswordPage />} />
            <Route
              element={
                <RequireAuth>
                  <Shell />
                </RequireAuth>
              }
            >
              <Route index element={<HomePage />} />
              <Route
                path="people"
                element={
                  <RequirePermission permission="users.view">
                    <PeoplePage />
                  </RequirePermission>
                }
              />
              <Route
                path="engineering"
                element={
                  <RequirePermission permission="projects.view">
                    <EngineeringPage />
                  </RequirePermission>
                }
              />
              <Route
                path="engineering/:projectId"
                element={
                  <RequirePermission permission="projects.view">
                    <ProjectPage />
                  </RequirePermission>
                }
              />
              <Route
                path="collaboration"
                element={
                  <RequirePermission permission="meetings.view">
                    <CollaborationPage />
                  </RequirePermission>
                }
              />
              <Route
                path="company"
                element={
                  <RequirePermission permission="departments.view">
                    <CompanyPage />
                  </RequirePermission>
                }
              />
              <Route
                path="reports"
                element={
                  <RequirePermission permission="reports.view">
                    <ReportsPage />
                  </RequirePermission>
                }
              />
              <Route
                path="audit"
                element={
                  <RequirePermission permission="audit.view">
                    <AuditPage />
                  </RequirePermission>
                }
              />
              <Route path="workspace" element={<WorkspacePage />} />
              <Route path="profile" element={<ProfilePage />} />
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </SessionProvider>
    </QueryClientProvider>
  );
}
