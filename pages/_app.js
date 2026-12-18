import Head from "next/head";
export default function App({ Component, pageProps }) {
  return (
    <>
      <Head>
        <title>Gumroad</title>
      </Head>
      <Component {...pageProps} />
    </>
  );
}
