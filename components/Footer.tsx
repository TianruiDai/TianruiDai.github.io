import { profile } from "@/data/profile";
import { BookMark } from "./Engraving";

export function Footer() {
  return (
    <footer className="site-footer" lang="en">
      <a href="#top" title="Back to top"><BookMark />© {profile.copyrightYear} {profile.name}</a>
    </footer>
  );
}
