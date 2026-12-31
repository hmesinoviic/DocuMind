import { notFound } from "next/navigation";
import { Frame, Questions, Pricing, Contact } from "../public";
const pages = {
  pricing: [
    "Compare plans",
    "Choose a DocuMind workspace by file size, document count and daily AI requests.",
    <Pricing />,
  ],
  faq: [
    "Frequently asked questions",
    "Learn how uploads, citations, quotas and account recovery work.",
    <Questions />,
  ],
  contact: [
    "Contact DocuMind",
    "Send a question, report a problem or ask about test access.",
    <Contact />,
  ],
  privacy: [
    "Privacy policy",
    "How DocuMind handles your information.",
    <>
      <h2>Who runs DocuMind?</h2>
      <p>
        Hasan Mesinovic operates this document workspace. Use the{" "}
        <a href="/contact">contact form</a> for privacy questions or a request
        about your account.
      </p>
      <h2>What we process</h2>
      <p>
        We use your name, email, password hash or Google identifier to provide
        an account. We keep session and device details, account events,
        settings, uploaded originals, extracted text, search vectors, questions,
        answers, study sets and sharing permissions to operate the features you
        use. Support messages and your contact address go to administrators.
        Contact addresses on public requests are unverified.
      </p>
      <h2>Services and sharing</h2>
      <p>
        Vercel serves the site, Render runs the API and Neon stores workspace
        data. Hosting providers can log IP addresses and request details. Resend
        processes email delivery. Google handles Google sign-in if enabled.
        Paddle Sandbox handles test checkout. Services may process information
        outside your country.
      </p>
      <p>
        AI requests can send selected passages, file names, questions and up to
        four earlier turns to the configured model provider, initially Groq.
        Full summaries can send all extracted sections. Only upload material you
        have permission to process. Avoid confidential or sensitive files. A
        shared link gives its holder access to the selected text or answer,
        subject to any password and expiry you set. Revoke links under Team.
      </p>
      <h2>Retention and choices</h2>
      <p>
        Regular workspace data is kept to deliver the service until you delete
        it or your account. Trash retains originals until permanently removed.
        Copies in answers, shared material saved by others, service logs and
        backups may remain separately. Demo accounts normally expire after 72
        hours. Old usage, error and notice records are scheduled for cleanup
        after 30 days. Public support requests are removed when closed or after
        30 days.
      </p>
      <p>
        We use account data to provide requested services and technical records
        to maintain reliability and prevent abuse. Optional analytics requires
        your consent. See <a href="/cookies">cookie settings</a>. Use Account to
        update, export or delete data. Download originals separately. Contact us
        for access, correction, restriction, objection or deletion requests. You
        can raise a concern with your local data protection authority.
      </p>
    </>,
  ],
  terms: [
    "Terms of use",
    "The rules for using this DocuMind workspace.",
    <>
      <h2>Using the service</h2>
      <p>
        Keep sign-in codes private and provide accurate account information.
        Only submit material you are allowed to upload, process with AI and
        share. You retain your rights in your content and allow us to store,
        process and display it to deliver the features you request.
      </p>
      <h2>Responsible use</h2>
      <p>
        Do not distribute harmful material, access other accounts without
        permission, circumvent quotas or disrupt the service. We may suspend
        accounts to address abuse or protect the service. Contact us to request
        a review.
      </p>
      <h2>Check your results</h2>
      <p>
        Extraction, summaries, translations, citations and study answers can be
        incomplete or wrong. Check original sources before relying on results.
        Keep your own copies of important work. Availability and limits can
        change.
      </p>
      <h2>Plans and cancellation</h2>
      <p>
        Free accounts have usage limits. Pro and Premium are test plans using
        simulated payments. Use test data only. End a test subscription in Plans
        before deleting your account. For help, use{" "}
        <a href="/contact">Contact</a>. These terms do not limit rights you have
        under applicable law.
      </p>
    </>,
  ],
  cookies: [
    "Cookie policy",
    "What this site stores in your browser.",
    <>
      <h2>Workspace storage</h2>
      <p>
        Session storage keeps your sign-in token and profile in this tab.
        Signing out removes the local session. Local storage remembers your
        theme and analytics choice until you change them or clear site data.
        Google sign-in and test checkout can use their own browser storage when
        loaded.
      </p>
      <h2>Optional analytics</h2>
      <p>
        When configured and accepted, Google Analytics uses identifiers such as
        _ga and _ga_* to measure visits to public pages. The site sends a page
        view with the public path, without query parameters or shared links.
        Google can receive technical information such as browser type and IP
        address. Analytics stays off on login, admin, shared documents and
        workspace screens.
      </p>
      <p>
        Use Cookie settings below to decline or withdraw consent. We stop future
        collection on this site and attempt to remove analytics cookies. Clear
        site data in your browser to remove any remaining identifiers.
        Withdrawing does not remove data already processed.
      </p>
    </>,
  ],
} as const;
export const dynamicParams = false;
export function generateStaticParams() {
  return Object.keys(pages).map((section) => ({ section }));
}
type Args = { params: Promise<{ section: string }> };
async function details({ params }: Args) {
  const { section } = await params;
  if (!Object.hasOwn(pages, section)) notFound();
  return { section, info: pages[section as keyof typeof pages] };
}
export async function generateMetadata(args: Args) {
  const {
    section,
    info: [title, description],
  } = await details(args);
  const url = "/" + section;
  return {
    title: title + " · DocuMind",
    description,
    alternates: { canonical: url },
    openGraph: { title, description, url, images: ["/preview"] },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: ["/preview"],
    },
  };
}
export default async function Page(args: Args) {
  const {
    section,
    info: [title, desc, body],
  } = await details(args);
  return (
    <Frame>
      <section className={"bound sub41 " + section}>
        <span className="kicker41">DOCUMIND　 /　 {section.toUpperCase()}</span>
        <h1>{title}</h1>
        <p>{desc}</p>
        {body}
      </section>
    </Frame>
  );
}
