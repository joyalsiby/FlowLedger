import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { OrvenContextMenuProvider } from "./components/ui/OrvenUI";
import "./index.css";

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <ErrorBoundary>
      <OrvenContextMenuProvider>
        <App />
      </OrvenContextMenuProvider>
    </ErrorBoundary>
  </React.StrictMode>
);
