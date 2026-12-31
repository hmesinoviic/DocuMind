import Client from "../client";
export const metadata = {
  robots: { index: false, follow: false },
  alternates: { canonical: null },
};
export default function Page() {
  return <Client entry="register" />;
}
