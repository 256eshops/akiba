import "@fontsource-variable/dm-sans";
import "@openuidev/react-ui/components.css";
import "../market.css";
import Head from "next/head";
export default function App({ Component, pageProps }) {
  return (
    <>
      <Head>
        <title>AKIBA</title>
        <link rel="icon" href="/images/akiba.svg" type="image/svg+xml" />
        <meta name="theme-color" content="#fffefa" />
      </Head>
      <Component {...pageProps} />
    </>
  );
}
