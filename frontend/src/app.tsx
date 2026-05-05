import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { ProvidersProvider } from "@/context/ProvidersContext";
import { AppLayout } from "@/components/layout/AppLayout";
import { ConfigurationPage } from "@/pages/ConfigurationPage";
import { AgentPage } from "@/pages/AgentPage";
import { ReportsPage } from "@/pages/ReportsPage";
import { RAGPage } from "@/pages/RAGPage";

export function App() {
  return (
    <BrowserRouter>
      <ProvidersProvider>
        <Routes>
          <Route element={<AppLayout />}>
            <Route index element={<Navigate to="/configuration" replace />} />
            <Route path="/configuration" element={<ConfigurationPage />} />
            <Route path="/agent" element={<AgentPage />} />
            <Route path="/reports" element={<ReportsPage />} />
            <Route path="/rag" element={<RAGPage />} />
            <Route path="*" element={<Navigate to="/configuration" replace />} />
          </Route>
        </Routes>
      </ProvidersProvider>
    </BrowserRouter>
  );
}
