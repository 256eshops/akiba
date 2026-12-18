import Head from "next/head";
export default function App({ Component, pageProps }) {
  return (
    <>
      <Head>
        <title>Gumroad</title>
        <link rel="stylesheet" href="/site.css" />
      </Head>
      <Component {...pageProps} />
    </>
  );
}
