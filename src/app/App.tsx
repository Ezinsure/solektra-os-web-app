import { QueryClientProvider } from "@tanstack/react-query";
import { lazy, Suspense, type ReactNode } from "react";
import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { ErrorBoundary } from "../components/ErrorBoundary";
import { StartupScreen } from "../components/Skeleton";
import { Toaster } from "../components/toast";
import { ThemeProvider } from "../lib/theme";
import { LoginPage } from "../pages/LoginPage";
import { ForgotPasswordPage, ResetPasswordPage } from "../pages/PasswordResetPage";
import { can, SessionProvider, useSession } from "../services/auth/session";
import { queryClient } from "../services/queryClient";

// Every signed-in screen loads on demand, so the sign-in page stays small.
const Shell = lazy(() => import("../components/Shell").then((module) => ({ default: module.Shell })));
const AuditPage = lazy(() => import("../pages/AuditPage").then((module) => ({ default: module.AuditPage })));
const MeetingsPage = lazy(() => import("../pages/MeetingsPage").then((module) => ({ default: module.MeetingsPage })));
const MeetingPage = lazy(() => import("../pages/MeetingPage").then((module) => ({ default: module.MeetingPage })));
const CompanyPage = lazy(() => import("../pages/CompanyPage").then((module) => ({ default: module.CompanyPage })));
const EngineeringPage = lazy(() => import("../pages/EngineeringPage").then((module) => ({ default: module.EngineeringPage })));
const HomePage = lazy(() => import("../pages/HomePage").then((module) => ({ default: module.HomePage })));
const PeoplePage = lazy(() => import("../pages/PeoplePage").then((module) => ({ default: module.PeoplePage })));
const ProfilePage = lazy(() => import("../pages/ProfilePage").then((module) => ({ default: module.ProfilePage })));
const ProjectPage = lazy(() => import("../pages/ProjectPage").then((module) => ({ default: module.ProjectPage })));
const TicketPage = lazy(() => import("../pages/TicketPage").then((module) => ({ default: module.TicketPage })));
const ReportsPage = lazy(() => import("../pages/ReportsPage").then((module) => ({ default: module.ReportsPage })));
const WorkspacePage = lazy(() => import("../pages/WorkspacePage").then((module) => ({ default: module.WorkspacePage })));

function RequireAuth({ children }: { children: ReactNode }) {
  const { profile, loading } = useSession();
  const location = useLocation();
  if (loading) {
    return <StartupScreen />;
  }
  if (!profile) {
    // The sign-in page returns the user to this location afterwards.
    return <Navigate to="/login" replace state={{ from: `${location.pathname}${location.search}` }} />;
  }
  return children;
}

function RequirePermission({ permission, children }: { permission: string; children: ReactNode }) {
  const { profile } = useSession();
  if (!can(profile, permission)) {
    return <Navigate to="/" replace />;
  }
  return children;
}

function Guarded({ permission, children }: { permission: string; children: ReactNode }) {
  return <RequirePermission permission={permission}>{children}</RequirePermission>;
}

export function App() {
  return (
    <ErrorBoundary scope="app">
      <ThemeProvider>
        <QueryClientProvider client={queryClient}>
          <SessionProvider>
            <Toaster />
            <BrowserRouter>
              <Suspense fallback={<StartupScreen />}>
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
                        <Guarded permission="users.view">
                          <PeoplePage />
                        </Guarded>
                      }
                    />
                    <Route
                      path="engineering"
                      element={
                        <Guarded permission="projects.view">
                          <EngineeringPage />
                        </Guarded>
                      }
                    />
                    <Route
                      path="engineering/:projectId"
                      element={
                        <Guarded permission="projects.view">
                          <ProjectPage />
                        </Guarded>
                      }
                    />
                    <Route
                      path="engineering/:projectId/work/:workId"
                      element={
                        <Guarded permission="tasks.view">
                          <TicketPage />
                        </Guarded>
                      }
                    />
                    <Route
                      path="meetings"
                      element={
                        <Guarded permission="meetings.view">
                          <MeetingsPage />
                        </Guarded>
                      }
                    />
                    <Route
                      path="meetings/:meetingId"
                      element={
                        <Guarded permission="meetings.view">
                          <MeetingPage />
                        </Guarded>
                      }
                    />
                    <Route
                      path="company"
                      element={
                        <Guarded permission="departments.view">
                          <CompanyPage />
                        </Guarded>
                      }
                    />
                    <Route
                      path="reports"
                      element={
                        <Guarded permission="reports.view">
                          <ReportsPage />
                        </Guarded>
                      }
                    />
                    <Route
                      path="audit"
                      element={
                        <Guarded permission="audit.view">
                          <AuditPage />
                        </Guarded>
                      }
                    />
                    <Route path="workspace" element={<WorkspacePage />} />
                    <Route path="profile" element={<ProfilePage />} />
                  </Route>
                  <Route path="*" element={<Navigate to="/" replace />} />
                </Routes>
              </Suspense>
            </BrowserRouter>
          </SessionProvider>
        </QueryClientProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
