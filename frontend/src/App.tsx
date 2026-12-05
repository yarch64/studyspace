import { lazy, Suspense, useEffect } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";

import { AppShell } from "./components/layout/AppShell";
import { Spinner } from "./components/ui/Button";
import { Toaster } from "./components/ui/Toaster";
import { LoginPage } from "./features/auth/LoginPage";
import { ProtectedRoute } from "./features/auth/ProtectedRoute";
import { RegisterPage } from "./features/auth/RegisterPage";
import { DashboardPage } from "./features/dashboard/DashboardPage";
import { DiscussionPage } from "./features/discussions/DiscussionPage";
import { DiscussionsPage } from "./features/discussions/DiscussionsPage";
import { DocumentPage } from "./features/documents/DocumentPage";
import { DocumentsPage } from "./features/documents/DocumentsPage";
import { NotificationsPage } from "./features/notifications/NotificationsPage";
import { ProfilePage } from "./features/profile/ProfilePage";
import { RoomPage } from "./features/rooms/RoomPage";
import { RoomsPage } from "./features/rooms/RoomsPage";
import { SearchPage } from "./features/search/SearchPage";
import { StatisticsPage } from "./features/statistics/StatisticsPage";
import { NotFoundPage } from "./pages/NotFoundPage";
import { useAuthStore } from "./stores/auth";

const NotesPage = lazy(() =>
  import("./features/notes/NotesPage").then((module) => ({
    default: module.NotesPage,
  })),
);
const NoteEditorPage = lazy(() =>
  import("./features/notes/NoteEditorPage").then((module) => ({
    default: module.NoteEditorPage,
  })),
);
const GraphPage = lazy(() =>
  import("./features/notes/GraphPage").then((module) => ({
    default: module.GraphPage,
  })),
);

export default function App() {
  const bootstrap = useAuthStore((state) => state.bootstrap);

  useEffect(() => {
    void bootstrap();
  }, [bootstrap]);

  return (
    <BrowserRouter>
      <Suspense
        fallback={
          <div className="flex min-h-screen items-center justify-center text-muted">
            <Spinner className="h-6 w-6" />
          </div>
        }
      >
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route element={<ProtectedRoute />}>
            <Route path="/app" element={<AppShell />}>
              <Route index element={<DashboardPage />} />
              <Route path="rooms" element={<RoomsPage />} />
              <Route path="rooms/:roomId" element={<RoomPage />} />
              <Route path="notes" element={<NotesPage />} />
              <Route path="notes/graph" element={<GraphPage />} />
              <Route path="notes/:noteId" element={<NoteEditorPage />} />
              <Route path="discussions" element={<DiscussionsPage />} />
              <Route
                path="discussions/:discussionId"
                element={<DiscussionPage />}
              />
              <Route path="ai" element={<DocumentsPage />} />
              <Route path="ai/:documentId" element={<DocumentPage />} />
              <Route path="search" element={<SearchPage />} />
              <Route path="statistics" element={<StatisticsPage />} />
              <Route path="notifications" element={<NotificationsPage />} />
              <Route path="profile" element={<ProfilePage />} />
            </Route>
          </Route>
          <Route path="/" element={<Navigate to="/app" replace />} />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </Suspense>
      <Toaster />
    </BrowserRouter>
  );
}
