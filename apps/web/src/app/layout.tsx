import type { Metadata } from "next";
import type { ReactElement, ReactNode } from "react";
import "@fontsource/ibm-plex-sans/latin-400.css";
import "@fontsource/ibm-plex-sans/latin-500.css";
import "@fontsource/ibm-plex-sans/latin-600.css";
import "@fontsource/source-serif-4/latin-500.css";
import "@fontsource/source-serif-4/latin-600.css";
import "@fontsource/ibm-plex-mono/latin-400.css";
import "@fontsource/ibm-plex-mono/latin-500.css";
import "@agentforge/ui/globals.css";

import { ThemeProvider } from "@/components/theme-provider";

export const metadata: Metadata = {
  metadataBase: new URL("https://agentforge-omega-khaki.vercel.app"),
  title: {
    default: "AgentForge",
    template: "%s · AgentForge",
  },
  description:
    "Evaluation infrastructure for private AI agent work environments and reproducible trials.",
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    url: "https://agentforge-omega-khaki.vercel.app/",
    siteName: "AgentForge",
    title: "AgentForge",
    description:
      "Evaluation infrastructure for private AI agent work environments and reproducible trials.",
  },
  twitter: {
    card: "summary",
    title: "AgentForge",
    description:
      "Evaluation infrastructure for private AI agent work environments and reproducible trials.",
  },
  robots: { index: true, follow: true },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: ReactNode;
}>): ReactElement {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="min-h-dvh font-sans" suppressHydrationWarning>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@type": "WebApplication",
              name: "AgentForge",
              url: "https://agentforge-omega-khaki.vercel.app/",
              description:
                "Evaluation infrastructure for private AI agent work environments and reproducible trials.",
              applicationCategory: "DeveloperApplication",
              operatingSystem: "Any",
              author: {
                "@type": "Person",
                name: "Siva Dheeraj",
                url: "https://sivadheeraj.vercel.app/",
              },
            }),
          }}
        />
        <ThemeProvider>{children}</ThemeProvider>
      </body>
    </html>
  );
}
