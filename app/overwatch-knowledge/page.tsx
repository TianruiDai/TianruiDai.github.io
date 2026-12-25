import { guideName } from "@/data/ow/model";
import { cards } from "@/data/ow/guides";
import Directory from "./directory";

const title = guideName + " · Tianrui Dai";
const description = "守望先锋英雄手册。按职责和英雄查找基本功、基本玩法思路、小技巧和大招时机。";
export const metadata = { title, description, openGraph: { title, description } };

export default function Index() {
  return <Directory cards={cards} />;
}
