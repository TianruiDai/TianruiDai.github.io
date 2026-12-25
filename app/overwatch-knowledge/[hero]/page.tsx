import { notFound } from "next/navigation";
import { guideName } from "@/data/ow/model";
import { guides, cards } from "@/data/ow/guides";
import Detail from "./detail";

type Props = { params: Promise<{ hero: string }> };
export const dynamicParams = false;

export function generateStaticParams() {
  return guides.map(({slug}) => ({hero: slug}));
}

async function getGuide({params}: Props) {
  const {hero} = await params;
  return guides.find(g => g.slug === hero) ?? notFound();
}

export async function generateMetadata(props: Props) {
  const g = await getGuide(props);
  const title = [...new Set([g.zh,g.name])].join(" ") + " · " + guideName;
  const description = g.focus[0] + " · " + g.focus[1];
  return { title, description, openGraph: { title, description } };
}

export default async function Page(props: Props) {
  const hero = await getGuide(props);
  const siblings = cards.filter(h => h.role === hero.role);
  const pos = siblings.findIndex(h => h.slug === hero.slug);
  const adjacent = [-1,1].map(d => siblings[(pos + d + siblings.length) % siblings.length]);
  return <Detail hero={hero} adjacent={adjacent}/>;
}
