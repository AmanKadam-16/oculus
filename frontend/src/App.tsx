import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { useTheme } from "./hooks/useTheme";
import { Candidate } from "./pages/Candidate";
import { Home } from "./pages/Home";
import { Interviewer } from "./pages/Interviewer";

export function App() {
  const { mode, setMode } = useTheme();

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Home themeMode={mode} onThemeChange={setMode} />} />
        <Route
          path="/interviewer/:sessionId"
          element={<Interviewer themeMode={mode} onThemeChange={setMode} />}
        />
        <Route
          path="/candidate/:sessionId"
          element={<Candidate themeMode={mode} onThemeChange={setMode} />}
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
