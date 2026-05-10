// app/(app)/layout.tsx
"use client";

import { AppProvider } from "@shopify/polaris";
import { NavMenu } from "@shopify/app-bridge-react";
import en from "@shopify/polaris/locales/en.json";
import "@shopify/polaris/build/esm/styles.css";
import { useEffect, useState } from "react";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const [apiKey, setApiKey] = useState("");

  useEffect(() => {
    setApiKey(process.env.NEXT_PUBLIC_SHOPIFY_API_KEY ?? "");
  }, []);

  return (
    <AppProvider i18n={en}>
      {/* App Bridge Nav — shows up in Shopify Admin sidebar */}
      <NavMenu>
        <a href="/app" rel="home">Dashboard</a>
        <a href="/app/layouts">Layout Library</a>
        <a href="/app/analytics">Analytics</a>
        <a href="/app/import">Import</a>
        <a href="/app/embed">Embed Generator</a>
        <a href="/app/settings">Settings</a>
      </NavMenu>
      {children}
    </AppProvider>
  );
}
