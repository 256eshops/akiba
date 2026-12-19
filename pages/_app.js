import { useEffect } from "react";
import "@fontsource/inter/latin-400.css";
import "@fontsource/inter/latin-600.css";
import "@fontsource-variable/dm-sans";
import "@openuidev/react-ui/components.css";
import "../market.css";
import Head from "next/head";
export default function App({ Component, pageProps }) {
  useEffect(() => {
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator)
      navigator.serviceWorker.register("/sw.js").catch(() => {});
  }, []);
  return (
    <>
      <Head>
        <title>AKIBA</title>
        <link rel="manifest" href="/manifest.webmanifest" />
        <link rel="icon" href="/images/akiba.svg" type="image/svg+xml" />
        <meta name="theme-color" content="#fffefa" />
      </Head>
      <Component {...pageProps} />
    </>
  );
}
