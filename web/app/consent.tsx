"use client";
import { useEffect, useState } from "react";
const id = process.env.NEXT_PUBLIC_GA_ID || "";
const configured = /^G-[A-Z0-9]+$/.test(id);
const key = "dmAnalytics41";
function clearCookies() {
  const host = location.hostname;
  for (const item of document.cookie.split(";")) {
    const name = item.trim().split("=")[0];
    if (name !== "_ga" && name !== "_ga_" + id.slice(2)) continue;
    for (const domain of ["", "; Domain=" + host])
      document.cookie = name + "=; Max-Age=0; Path=/" + domain;
  }
}
export default function Consent() {
  const [show, set] = useState(false);
  useEffect(() => {
    const open = () => set(true);
    window.addEventListener("dm:privacy", open);
    const path = location.pathname;
    if (
      configured &&
      [
        "/",
        "/pricing",
        "/faq",
        "/contact",
        "/privacy",
        "/terms",
        "/cookies",
      ].includes(path) &&
      !location.search &&
      !location.hash &&
      !(path === "/" && sessionStorage.getItem("documind-session"))
    ) {
      const choice = localStorage.getItem(key);
      if (!choice) set(true);
      else if (choice === "yes" && !document.getElementById("dm-ga")) {
        const w = window as any;
        w.dataLayer = w.dataLayer || [];
        function tag(..._args: any[]) {
          w.dataLayer.push(arguments);
        }
        tag("consent", "default", {
          analytics_storage: "granted",
          ad_storage: "denied",
          ad_user_data: "denied",
          ad_personalization: "denied",
        });
        tag("js", new Date());
        tag("config", id, {
          cookie_domain: "none",
          send_page_view: false,
          allow_google_signals: false,
          allow_ad_personalization_signals: false,
          page_referrer: "",
          page_location: location.origin + path,
        });
        tag("event", "page_view", {
          page_location: location.origin + path,
          page_referrer: "",
        });
        const s = document.createElement("script");
        s.id = "dm-ga";
        s.async = true;
        s.src = "https://www.googletagmanager.com/gtag/js?id=" + id;
        document.head.appendChild(s);
      }
    }
    return () => window.removeEventListener("dm:privacy", open);
  }, []);
  function choose(v: string) {
    localStorage.setItem(key, v);
    if (v === "no") {
      (window as any)["ga-disable-" + id] = true;
      clearCookies();
    }
    set(false);
    location.reload();
  }
  if (!show) return null;
  return (
    <aside className="consent41" aria-label="Cookie settings">
      <strong>Optional analytics</strong>
      <p>
        {configured
          ? "Allow Google Analytics to measure visits to public pages? You can change this choice at any time."
          : "Analytics is not configured. Essential workspace storage remains available."}{" "}
        <a href="/cookies">Cookie policy</a>
      </p>
      {configured ? (
        <>
          <button onClick={() => choose("no")}>Decline</button>
          <button onClick={() => choose("yes")}>Allow analytics</button>
        </>
      ) : (
        <button onClick={() => set(false)}>Close</button>
      )}
    </aside>
  );
}
