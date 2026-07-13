import { useEffect, useState } from "react";
import { AppShell } from "../components/AppShell/AppShell";
import { useSettingsStore } from "../stores/settingsStore";
import { updateWindowTitle } from "../services/windowService";
import { DEFAULT_FILE_NAME } from "./constants";

export default function App() {
  const hydrate = useSettingsStore((s) => s.hydrate);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    void (async () => {
      await hydrate();
      await updateWindowTitle(DEFAULT_FILE_NAME, false);
      setReady(true);
    })();
  }, [hydrate]);

  if (!ready) {
    return <div style={{ padding: 24 }}>Loading…</div>;
  }

  return <AppShell />;
}
