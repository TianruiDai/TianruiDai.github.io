import Link from "next/link";
import { profile } from "@/data/profile";
import { Monogram, Icon } from "./Instruments";

export function Footer() {
  return (
    <footer className="site-footer" lang="en">
      <div className="wrap">
        <Link prefetch={false} href="/#top"><Monogram />© {profile.copyrightYear} {profile.name}</Link>
        <a href="#top" className="up-link">Back to top <Icon name="arrow" /></a>
      </div>
    </footer>
  );
}
