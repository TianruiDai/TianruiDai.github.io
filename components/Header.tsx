import Link from "next/link";
import { profile } from "@/data/profile";
import { ThemeToggle } from "@/components/ThemeToggle";

export function Header() {
  return (
    <header className="site-header">
      <div className="site-header-inner">
        <Link href="/" className="site-logo">
          {profile.name}
        </Link>
        <nav className="site-nav">
          <Link href="/#about">About</Link>
          <Link href="/#publications">Publications</Link>
          <a href="/keyboard/" title="青轴打字机">Keyboard</a>
          <ThemeToggle />
        </nav>
      </div>
    </header>
  );
}
