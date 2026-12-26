import RoomLab from "../physim/room/editor";
import "../physim/room/room.css";

const title="DuckWalk · Tianrui Dai";
const description="在浏览器布置房间，体验 MicroDuck 的 AI 避障和步行仿真。";
export const metadata={title,description,openGraph:{title,description},alternates:{canonical:"https://tianruidai.github.io/duckwalk/"}};
export default function Page(){return <RoomLab/>;}
