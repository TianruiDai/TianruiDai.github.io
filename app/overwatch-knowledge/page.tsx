import { guideName } from "@/data/ow/model";
import { cards } from "@/data/ow/guides";
import Directory from "./directory";

const title = guideName + " · Tianrui Dai";
const description = "守望先锋英雄技巧手册。按职责查找实战判断、训练方法与教学视频。";
export const metadata = { title, description, openGraph: { title, description } };

export default function Index() {
  return <Directory cards={cards} />;
}
